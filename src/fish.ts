import { execFile } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { HOME_DIR } from "./chrome.js";

const run = promisify(execFile);
const FFMPEG = process.env.FLOW_MCP_FFMPEG ?? "ffmpeg";
const FFPROBE = process.env.FLOW_MCP_FFPROBE ?? "ffprobe";
const KEY_FILE = join(HOME_DIR, "fish-key");

export const FISH_MODELS = ["s3-pro", "s2.1-pro", "s2-pro"] as const;
export type FishModel = (typeof FISH_MODELS)[number];
export const FISH_DEFAULT_MODEL: FishModel = "s3-pro";

export const fishKey = (): string | undefined => {
  const key = (process.env.FISH_API_KEY ?? (existsSync(KEY_FILE) ? readFileSync(KEY_FILE, "utf8") : "")).trim();
  if (!key || key.length < 16 || /^(YOUR|PASTE|<|\$)/i.test(key) || /_KEY|KEY_HERE|EXAMPLE/i.test(key)) return undefined;
  return key;
};

// Validates the key against Fish Audio before saving it to a user-only file (~/.flow-mcp/fish-key).
// Deliberately never exposed as an MCP tool so the key never enters chat history.
export async function saveFishKey(raw: string): Promise<{ saved: true; ending: string; scopes: { tts: boolean; agents: boolean } }> {
  const key = raw.trim();
  if (!/^[A-Za-z0-9._~+/=-]{16,512}$/.test(key) || /^(YOUR|PASTE|<|\$)/i.test(key) || /_KEY|KEY_HERE|EXAMPLE/i.test(key)) {
    throw new Error("That doesn't look like a Fish Audio / Fish AI API key. Copy it from https://fish.audio/app/api-keys/ with no spaces.");
  }
  // /model is publicly readable without auth, so probe both TTS (empty body, 0 credits) and Voice Agents (/v1/agent/agents).
  const headers = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  const [ttsRes, agentRes] = await Promise.all([
    fetch("https://api.fish.audio/v1/tts", { method: "POST", headers: { ...headers, model: FISH_DEFAULT_MODEL }, body: "{}", signal: AbortSignal.timeout(15_000) }).catch(() => null),
    fetch("https://api.fish.audio/v1/agent/agents", { method: "GET", headers, signal: AbortSignal.timeout(15_000) }).catch(() => null),
  ]);
  if (!ttsRes && !agentRes) throw new Error("Couldn't reach Fish Audio / Fish AI to verify the key. Check your internet connection.");
  const ttsOk = Boolean(ttsRes && [200, 400, 422].includes(ttsRes.status));
  const agentsOk = Boolean(agentRes && agentRes.ok);
  if (!ttsOk && !agentsOk) {
    if (ttsRes?.status === 401 || agentRes?.status === 401) {
      throw new Error("Fish Audio / Fish AI rejected that key (HTTP 401 Invalid Token). Your previous key, if any, is unchanged.");
    }
    if (ttsRes?.status === 403) {
      const scope = ttsRes.headers.get("x-fish-required-scope") || "tts:write";
      throw new Error(`Fish key is valid, but missing both Voice Agents and "${scope}" scopes. Edit it at https://fish.audio/app/api-keys/.`);
    }
    throw new Error(`Fish Audio rejected that key (HTTP ${ttsRes?.status ?? agentRes?.status}). Your previous key, if any, is unchanged.`);
  }
  mkdirSync(dirname(KEY_FILE), { recursive: true });
  writeFileSync(KEY_FILE, key, { mode: 0o600 });
  chmodSync(KEY_FILE, 0o600);
  return { saved: true, ending: key.slice(-4), scopes: { tts: ttsOk, agents: agentsOk } };
}

export async function speakWithFish(
  text: string,
  referenceId: string | undefined,
  target: string,
  model: FishModel = FISH_DEFAULT_MODEL,
): Promise<{ output: string; duration: number; model: FishModel }> {
  const key = fishKey();
  if (!key) {
    throw new Error("No Fish Audio API key set. Paste it in Flow Studio → Voice → Fish Audio (or set FISH_API_KEY).");
  }
  const payload: Record<string, unknown> = {
    text,
    format: "mp3",
    ...(referenceId?.trim() ? { reference_id: referenceId.trim() } : {}),
  };
  const res = await fetch("https://api.fish.audio/v1/tts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      model,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Fish Audio TTS failed (HTTP ${res.status})${errText ? `: ${errText.slice(0, 200)}` : "."}`);
  }
  const mp3Path = `${target}.fish.mp3`;
  try {
    mkdirSync(dirname(target), { recursive: true });
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 100) throw new Error("Fish Audio returned an empty audio file.");
    writeFileSync(mp3Path, buf);
    // Match Kokoro/Gemini output format (.m4a AAC) so flow_assemble handles all three engines identically.
    await run(FFMPEG, ["-v", "error", "-y", "-i", mp3Path, "-c:a", "aac", "-b:a", "192k", target], { timeout: 60_000 });
    const { stdout } = await run(
      FFPROBE,
      ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", target],
      { encoding: "utf8", timeout: 15_000 },
    );
    const duration = Number(stdout.trim()) || 0;
    return { output: target, duration, model };
  } finally {
    rmSync(mp3Path, { force: true });
  }
}
