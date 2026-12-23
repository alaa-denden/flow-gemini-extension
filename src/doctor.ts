import { execFileSync } from "node:child_process";
import { accessSync, constants, existsSync, statfsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { CDP_PORT, CHROME_PATHS, HOME_DIR, PROFILE_DIR } from "./chrome.js";
import { geminiKey } from "./gemini.js";
import { fishKey } from "./fish.js";
import { elevenLabsKey } from "./elevenlabs.js";
import { kokoroReady } from "./kokoro.js";
import { COMPUTER, FFMPEG_HINT, IS_MAC, IS_WIN } from "./platform.js";
import { techniqueById } from "./techniques.js";

const WHISPER_HINT = IS_MAC
  ? "brew install whisper-cpp"
  : IS_WIN
    ? "Download whisper-cli.exe from https://github.com/ggml-org/whisper.cpp/releases and add it to PATH"
    : "Install whisper-cli (whisper.cpp) and add it to PATH";

const CHROME_HINT = IS_MAC
  ? "Install Google Chrome or set FLOW_MCP_CHROME"
  : IS_WIN
    ? "winget install Google.Chrome (or set FLOW_MCP_CHROME)"
    : "Install google-chrome or set FLOW_MCP_CHROME";

const NODE_HINT = "Install Node.js 22 or newer (https://nodejs.org/)";

export interface ToolProbe {
  found: boolean;
  binary?: string;
  version?: string;
  hint?: string;
}

export function probeBinary(candidates: string[], versionArgs: string[] = ["-version"], hint?: string): ToolProbe {
  for (const bin of candidates) {
    try {
      const out = execFileSync(bin, versionArgs, {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        timeout: 5000,
        windowsHide: true,
      });
      const firstLine = out.split(/\r?\n/).find((l) => l.trim().length > 0)?.trim();
      return { found: true, binary: bin, version: firstLine };
    } catch {
      // Try next candidate
    }
  }
  return { found: false, ...(hint ? { hint } : {}) };
}

function checkWritable(dir: string): { exists: boolean; writable: boolean; free_gb?: number } {
  const exists = existsSync(dir);
  let target = dir;
  if (!exists) {
    // Walk up until an existing parent is found to probe writability and free space without creating directories.
    let cur = dir;
    while (!existsSync(cur)) {
      const parent = join(cur, "..");
      if (parent === cur) break;
      cur = parent;
    }
    target = cur;
  }
  let writable = false;
  try {
    accessSync(target, constants.W_OK);
    writable = true;
  } catch {
    writable = false;
  }
  let free_gb: number | undefined;
  try {
    const fsStats = statfsSync(target);
    free_gb = Number(((fsStats.bavail * fsStats.bsize) / 1024 ** 3).toFixed(2));
  } catch {
    // statfsSync unavailable on some virtual paths
  }
  return { exists, writable, ...(free_gb !== undefined ? { free_gb } : {}) };
}

export async function runDoctor(outputRoot: string) {
  const nodeMajor = Number(process.versions.node.split(".")[0]);
  const nodeOk = nodeMajor >= 22;

  const chromePath = CHROME_PATHS.find((p) => existsSync(p));
  let cdpReachable = false;
  try {
    const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`, { signal: AbortSignal.timeout(1200) });
    cdpReachable = res.ok;
  } catch {
    cdpReachable = false;
  }

  const ffmpegBin = process.env.FLOW_MCP_FFMPEG ?? "ffmpeg";
  const ffprobeBin = process.env.FLOW_MCP_FFPROBE ?? "ffprobe";
  const ffmpeg = probeBinary([ffmpegBin], ["-version"], FFMPEG_HINT);
  const ffprobe = probeBinary([ffprobeBin], ["-version"], FFMPEG_HINT);
  const whisper = probeBinary(
    [process.env.FLOW_MCP_WHISPER, "whisper-cli", "whisper-cpp"].filter((x): x is string => Boolean(x)),
    ["--help"],
    WHISPER_HINT,
  );

  const output = checkWritable(outputRoot);
  const home = {
    path: HOME_DIR,
    exists: existsSync(HOME_DIR),
    chrome_profile_exists: existsSync(PROFILE_DIR),
  };

  const next_steps: string[] = [];
  if (!nodeOk) next_steps.push(NODE_HINT);
  if (!chromePath) next_steps.push(CHROME_HINT);
  if (chromePath && !home.chrome_profile_exists) next_steps.push("Run `npm run login` once and sign in to Google Flow manually in the dedicated Chrome window.");
  else if (chromePath && !cdpReachable) next_steps.push("Flow Chrome is not running right now. Run `npm run login` or let a Flow tool launch Chrome on demand.");
  if (!ffmpeg.found || !ffprobe.found) next_steps.push(`Install FFmpeg for assembly/audio/captions: ${FFMPEG_HINT}`);
  if (!whisper.found) next_steps.push(`Optional (for captions/transcription): ${WHISPER_HINT}`);
  if (!output.writable) next_steps.push(`Output folder "${outputRoot}" is not writable. Set FLOW_MCP_OUTPUT to a writable folder.`);
  if (output.free_gb !== undefined && output.free_gb < 2) next_steps.push(`Low disk space (${output.free_gb} GB free). Video downloads and local speech/voice models need ~2-5 GB.`);

  return {
    platform: process.platform,
    computer: COMPUTER,
    node: { version: process.version, ok: nodeOk, ...(nodeOk ? {} : { hint: NODE_HINT }) },
    chrome: { found: Boolean(chromePath), ...(chromePath ? { path: chromePath } : { hint: CHROME_HINT }) },
    cdp: { port: CDP_PORT, reachable: cdpReachable },
    ffmpeg,
    ffprobe,
    whisper: { found: whisper.found, ...(whisper.binary ? { binary: whisper.binary } : {}), ...(whisper.found ? {} : { hint: WHISPER_HINT }) },
    kokoro_ready: kokoroReady(),
    gemini_api_key_set: Boolean(geminiKey()),
    fish_api_key_set: Boolean(fishKey()),
    elevenlabs_api_key_set: Boolean(elevenLabsKey()),
    output_dir: { path: outputRoot, ...output },
    home_dir: home,
    ready_for_flow: nodeOk && Boolean(chromePath),
    ready_for_post_production: ffmpeg.found && ffprobe.found,
    ready_for_captions: ffmpeg.found && whisper.found,
    next_steps,
  };
}

export interface CostPlanSceneInput {
  prompt: string;
  type?: "video" | "image";
  model?: string;
  aspect_ratio?: string;
  duration?: number;
  resolution?: "360p" | "720p";
  max_credits?: number;
  variants?: number;
  first_frame?: string;
  last_frame?: string;
  reference_images?: string[];
  technique?: string;
  chain_previous?: boolean;
}

const CLASSIC_ASPECT_SET = new Set(["16:9", "9:16", "4:3", "3:4", "1:1"]);
const VIDEO_ASPECT_SET = new Set(["16:9", "9:16"]);

export function estimateSceneCredits(scene: CostPlanSceneInput): { min: number; max: number; basis: string } {
  const variants = scene.variants ?? 1;
  if ((scene.type ?? "video") === "image") {
    return { min: 0, max: 0, basis: "Flow images cost 0 credits" };
  }
  const model = (scene.model ?? "").toLowerCase();
  const duration = scene.duration ?? 8;
  const resolution = scene.resolution ?? "720p";

  if (model.includes("veo")) {
    return { min: 5 * variants, max: 10 * variants, basis: `Veo 3.1 Lite estimate: 5-10 credits per ${duration}s clip x ${variants} (depends on plan)` };
  }

  // Omni 1.2 Flash pricing documented by Flow: 720p = 3/s up to 10s, 6/s after 10s; 360p = 1/3 of 720p.
  const base720 = duration <= 10 ? duration * 3 : 30 + (duration - 10) * 6;
  const perVariant = resolution === "360p" ? Math.ceil(base720 / 3) : base720;
  return {
    min: perVariant * variants,
    max: perVariant * variants,
    basis: `Omni ${resolution} ${duration}s (${base720 <= 30 ? "3/s" : "3/s up to 10s + 6/s after"} at 720p${resolution === "360p" ? ", 1/3 at 360p" : ""}) x ${variants}`,
  };
}

export type FlowPlanTier = "free" | "pro" | "ultra";

export const PLAN_DEFAULT_BUDGETS: Record<FlowPlanTier, number> = {
  free: 50,
  pro: 1000,
  ultra: 12500,
};

export function planCost(input: {
  scenes: CostPlanSceneInput[];
  max_credits?: number;
  plan?: FlowPlanTier;
  budget_credits?: number;
}) {
  const defaultCap = input.max_credits ?? 25;
  const plan = input.plan;
  const budgetCredits = input.budget_credits ?? (plan ? PLAN_DEFAULT_BUDGETS[plan] : undefined);
  const errors: string[] = [];
  const warnings: string[] = [];
  const tips: string[] = [];
  const optimizations: string[] = [];
  let minTotal = 0;
  let maxTotal = 0;
  let optimizedMaxTotal = 0;
  let imageScenes = 0;
  let videoScenes = 0;

  const scenes = input.scenes.map((s, idx) => {
    const n = idx + 1;
    const type = s.type ?? "video";
    if (type === "image") imageScenes++;
    else videoScenes++;

    const sceneErrors: string[] = [];
    const sceneWarnings: string[] = [];

    if (type === "video" && s.aspect_ratio && !VIDEO_ASPECT_SET.has(s.aspect_ratio)) {
      sceneErrors.push(`Scene ${n}: video comes only in 16:9 or 9:16 (got ${s.aspect_ratio}).`);
    }
    if (type === "image" && s.aspect_ratio && !CLASSIC_ASPECT_SET.has(s.aspect_ratio) && s.model && !/nano banana\s*(3|2\.1)/i.test(s.model)) {
      sceneErrors.push(`Scene ${n}: aspect ratio ${s.aspect_ratio} needs Nano Banana 3 (default) or 2.1, not "${s.model}".`);
    }
    if (s.chain_previous) {
      if (idx === 0) sceneErrors.push(`Scene ${n}: chain_previous needs a preceding video scene.`);
      else if ((input.scenes[idx - 1].type ?? "video") !== "video") sceneErrors.push(`Scene ${n}: chain_previous requires scene ${n - 1} to be a video.`);
      if (s.first_frame) sceneErrors.push(`Scene ${n}: cannot combine chain_previous with first_frame.`);
    }
    if (s.technique && !techniqueById(s.technique)) {
      sceneErrors.push(`Scene ${n}: unknown technique "${s.technique}".`);
    }

    const hasFrames = Boolean(s.first_frame || s.last_frame || s.chain_previous);
    if (type === "video" && hasFrames && s.reference_images?.length) {
      sceneWarnings.push(`Scene ${n}: Flow's composer accepts references OR frames, never both. Reference images will be skipped; use flow_continue for both.`);
    }
    if (type === "video" && (s.resolution ?? "720p") === "720p" && (s.duration ?? 8) > 10) {
      sceneWarnings.push(`Scene ${n}: Omni 720p doubles to 6 credits/s after 10s (${estimateSceneCredits(s).max} credits). Consider 360p draft or <=10s.`);
    }

    const est = estimateSceneCredits(s);
    const cap = s.max_credits ?? defaultCap;
    if (type === "video" && est.max > cap) {
      sceneWarnings.push(`Scene ${n}: estimated max ${est.max} credits exceeds safety cap max_credits=${cap}; Flow will skip it unless you raise max_credits or shorten duration/resolution.`);
    }

    let optimizedEstMax = est.max;
    if (type === "video" && (s.resolution ?? "720p") === "720p" && !(s.model ?? "").toLowerCase().includes("veo")) {
      const draftDuration = Math.min(s.duration ?? 8, 10);
      const draftEst = estimateSceneCredits({ ...s, duration: draftDuration, resolution: "360p" }).max;
      if (draftEst < optimizedEstMax) {
        optimizedEstMax = draftEst;
        optimizations.push(`Scene ${n}: switch to 360p${(s.duration ?? 8) > 10 ? " and <=10s" : ""} draft (${est.max} -> ${draftEst} credits, saves ${est.max - draftEst}).`);
      }
    }

    minTotal += est.min;
    maxTotal += est.max;
    optimizedMaxTotal += optimizedEstMax;
    errors.push(...sceneErrors);
    warnings.push(...sceneWarnings);

    return {
      scene: n,
      type,
      model: s.model ?? (type === "image" ? "Nano Banana 3 (default)" : "Flow default (Omni 1.2 Flash)"),
      duration: type === "video" ? (s.duration ?? 8) : undefined,
      resolution: type === "video" ? (s.resolution ?? "720p") : undefined,
      variants: s.variants ?? 1,
      cap,
      estimated_credits: est,
      errors: sceneErrors,
      warnings: sceneWarnings,
    };
  });

  if (imageScenes >= 4) {
    tips.push(`You have ${imageScenes} image scenes (0 credits). Consider flow_agent_images for parallel batch generation (faster than paced flow_generate).`);
  }
  if (defaultCap === 0) {
    tips.push("max_credits=0 is active: quote-only dry run — no credits will be spent.");
  }
  const overBudget = budgetCredits !== undefined && maxTotal > budgetCredits;
  if (overBudget) {
    warnings.push(`Estimated max (${maxTotal} credits) exceeds ${plan ? `${plan} plan ` : ""}budget (${budgetCredits} credits).`);
    tips.push("To stay strictly within your allowance: convert static story beats to 0-credit Nano Banana images, keep video to 1-2 short hero clips, and finish narration/captions/assembly locally with Kokoro + whisper.cpp + FFmpeg (0 credits).");
  }
  if (plan === "free") {
    tips.push("Free plan mode (50 credits/day default): prioritize 0-credit images + local FFmpeg assembly; reserve credits for key moving hero shots.");
  }

  return {
    ok: errors.length === 0,
    ...(plan ? { plan } : {}),
    ...(budgetCredits !== undefined ? { budget_credits: budgetCredits, remaining_budget_min: budgetCredits - maxTotal, over_budget: overBudget } : {}),
    total_scenes: input.scenes.length,
    image_scenes: imageScenes,
    video_scenes: videoScenes,
    effective_default_cap: defaultCap,
    estimated_credits: { min: minTotal, max: maxTotal },
    ...(optimizations.length ? { optimized_max_credits: optimizedMaxTotal, optimizations } : {}),
    note: "Estimates only — flow_generate always verifies Flow's live credit quote before spending.",
    errors,
    warnings,
    tips,
    scenes,
  };
}
