import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, describe, test } from "node:test";

const scratch = mkdtempSync(join(tmpdir(), "flow-gemini-test-"));
process.env.FLOW_MCP_HOME = join(scratch, "home");
process.env.FLOW_MCP_OUTPUT = join(scratch, "out");
after(() => rmSync(scratch, { recursive: true, force: true }));

const { moveFile } = await import("../dist/platform.js");
const { estimateSceneCredits, planCost, runDoctor } = await import("../dist/doctor.js");
const { classifyFlowLayout, sanitizeFlowUrl } = await import("../dist/ui-probe.js");
const { parseVisionBoxes } = await import("../dist/vision.js");
const { FISH_DEFAULT_MODEL, FISH_MODELS, fishKey } = await import("../dist/fish.js");
const { ELEVENLABS_DEFAULT_MODEL, ELEVENLABS_MODELS, elevenLabsKey } = await import("../dist/elevenlabs.js");
const { addFlowAccount, listFlowAccounts, pickPreferredFlowPage, removeFlowAccount, updateFlowAccountMeta } = await import("../dist/chrome.js");
const { parseAccountPanelText } = await import("../dist/flow.js");
const { auditStockCompliance, formatAdobeStockCsv, parseStockSuggestions } = await import("../dist/stock.js");
const { buildFishAgentPayload } = await import("../dist/fish-agents.js");

const root = resolve(import.meta.dirname, "..");

describe("moveFile", () => {
  test("moves a file to a new path and removes source", () => {
    const src = join(scratch, "a.txt");
    const dst = join(scratch, "b.txt");
    writeFileSync(src, "hello flow");
    moveFile(src, dst);
    assert.equal(existsSync(src), false);
    assert.equal(readFileSync(dst, "utf8"), "hello flow");
  });
});

describe("runDoctor", () => {
  test("reports local environment without leaking GEMINI_API_KEY", async () => {
    const prev = process.env.GEMINI_API_KEY;
    const sentinel = "test-sentinel-key-never-leak-98765";
    process.env.GEMINI_API_KEY = sentinel;
    try {
      const report = await runDoctor(join(scratch, "out"));
      const serialized = JSON.stringify(report);
      assert.equal(report.node.ok, true);
      assert.equal(report.gemini_api_key_set, true);
      assert.equal(serialized.includes(sentinel), false);
      assert.equal(typeof report.ready_for_flow, "boolean");
      assert.equal(typeof report.ready_for_post_production, "boolean");
      assert.equal(typeof report.ready_for_captions, "boolean");
      assert.equal(Array.isArray(report.next_steps), true);
      assert.equal(report.output_dir.writable, true);
    } finally {
      if (prev === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prev;
    }
  });
});

describe("estimateSceneCredits", () => {
  test("images cost 0 credits", () => {
    assert.deepEqual(estimateSceneCredits({ prompt: "fox", type: "image" }), {
      min: 0,
      max: 0,
      basis: "Flow images cost 0 credits",
    });
  });

  test("Omni 1.2 Flash 720p pricing: 3/s up to 10s, 6/s after", () => {
    assert.equal(estimateSceneCredits({ prompt: "a", type: "video", duration: 10, resolution: "720p" }).max, 30);
    assert.equal(estimateSceneCredits({ prompt: "a", type: "video", duration: 15, resolution: "720p" }).max, 60);
    assert.equal(estimateSceneCredits({ prompt: "a", type: "video", duration: 8, resolution: "720p", variants: 2 }).max, 48);
  });

  test("Omni 1.2 Flash 360p is one third of 720p", () => {
    assert.equal(estimateSceneCredits({ prompt: "a", type: "video", duration: 9, resolution: "360p" }).max, 9);
  });

  test("Veo 3.1 Lite returns 5-10 range per variant", () => {
    const est = estimateSceneCredits({ prompt: "a", type: "video", model: "Veo 3.1 - Lite", variants: 2 });
    assert.equal(est.min, 10);
    assert.equal(est.max, 20);
  });
});

describe("planCost", () => {
  test("detects errors, warnings, and image-batch tips", () => {
    const plan = planCost({
      max_credits: 25,
      scenes: [
        { type: "video", prompt: "s1", aspect_ratio: "21:9", chain_previous: true, technique: "bogus" },
        { type: "video", prompt: "s2", duration: 12, resolution: "720p", first_frame: "/a.png", reference_images: ["asset:Hero"] },
        { type: "image", prompt: "i1", aspect_ratio: "4:5", model: "Nano Banana Pro" },
        { type: "image", prompt: "i2" },
        { type: "image", prompt: "i3" },
        { type: "image", prompt: "i4" },
      ],
    });
    assert.equal(plan.ok, false);
    assert.equal(plan.image_scenes, 4);
    assert.equal(plan.video_scenes, 2);
    assert.ok(plan.errors.some((e) => e.includes("16:9 or 9:16")));
    assert.ok(plan.errors.some((e) => e.includes("chain_previous needs a preceding video scene")));
    assert.ok(plan.errors.some((e) => e.includes("unknown technique")));
    assert.ok(plan.errors.some((e) => e.includes("Nano Banana 3")));
    assert.ok(plan.warnings.some((w) => w.includes("references OR frames")));
    assert.ok(plan.warnings.some((w) => w.includes("doubles to 6 credits/s")));
    assert.ok(plan.warnings.some((w) => w.includes("exceeds safety cap")));
    assert.ok(plan.tips.some((t) => t.includes("flow_agent_images")));
  });

  test("approves valid zero-credit dry run", () => {
    const plan = planCost({
      max_credits: 0,
      scenes: [{ type: "image", prompt: "clean product shot on dark slate" }],
    });
    assert.equal(plan.ok, true);
    assert.deepEqual(plan.estimated_credits, { min: 0, max: 0 });
    assert.ok(plan.tips.some((t) => t.includes("quote-only dry run")));
  });

  test("free plan tier flags over-budget storyboards and suggests credit-saving optimizations", () => {
    const plan = planCost({
      plan: "free",
      scenes: [
        { type: "video", prompt: "hero 1", duration: 10, resolution: "720p" },
        { type: "video", prompt: "hero 2", duration: 12, resolution: "720p" },
      ],
    });
    assert.equal(plan.plan, "free");
    assert.equal(plan.budget_credits, 50);
    assert.equal(plan.over_budget, true);
    assert.equal(plan.estimated_credits.max, 72);
    assert.equal(plan.optimized_max_credits, 20);
    assert.equal(plan.optimizations.length, 2);
    assert.ok(plan.warnings.some((w) => w.includes("free plan budget (50 credits)")));
  });
});

describe("flow_ui_probe pure helpers", () => {
  test("sanitizeFlowUrl strips account indices and project UUIDs", () => {
    assert.deepEqual(
      sanitizeFlowUrl("https://flow.google.com/u/2/project/123e4567-e89b-12d3-a456-426614174000?hl=en&secret=abc"),
      { host_kind: "flow.google.com", route_pattern: "/u/<n>/project/<uuid>" },
    );
  });

  const baseControls = {
    prompt_box: false,
    agent_toggle: false,
    agent_instructions: false,
    settings_trigger: false,
    start_generation: false,
    new_project_button: false,
    projects_tab: false,
    create_collection: false,
    toggle_library: false,
    download_button: false,
    slash_commands_hint: false,
    sign_in_button: false,
  };

  test("classifies classic, agent-first, signed-out, and unknown layouts cleanly", () => {
    const classic = classifyFlowLayout({
      url: "https://flow.google.com/project/123e4567-e89b-12d3-a456-426614174000",
      lang: "en",
      controls: { ...baseControls, prompt_box: true, agent_toggle: true, settings_trigger: true },
    });
    assert.equal(classic.layout, "classic");
    assert.equal(classic.in_project, true);
    assert.match(classic.issue_report_markdown, /123e4567/.test(classic.issue_report_markdown) ? /NEVER_MATCH/ : /<uuid>/);

    const agentFirst = classifyFlowLayout({
      url: "https://flow.google.com/project/123e4567-e89b-12d3-a456-426614174000",
      lang: "fr",
      controls: { ...baseControls, prompt_box: true, slash_commands_hint: true },
    });
    assert.equal(agentFirst.layout, "agent-first");
    assert.ok(agentFirst.warnings.some((w) => w.includes("English")));

    const signedOut = classifyFlowLayout({
      url: "https://accounts.google.com/signin/v2/identifier",
      lang: "en",
      controls: { ...baseControls, sign_in_button: true },
    });
    assert.equal(signedOut.layout, "signed-out");

    const unknown = classifyFlowLayout({
      url: "https://flow.google.com/project/123e4567-e89b-12d3-a456-426614174000",
      lang: "en",
      controls: { ...baseControls },
    });
    assert.equal(unknown.layout, "unknown");
    assert.ok(unknown.warnings.some((w) => w.includes("Unrecognized Flow layout")));
  });
});

describe("Gemini CLI extension packaging", () => {
  test("gemini-extension.json has required fields and valid MCP entry", () => {
    const manifest = JSON.parse(readFileSync(join(root, "gemini-extension.json"), "utf8"));
    assert.equal(manifest.name, "flow-gemini");
    assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
    assert.equal(manifest.contextFileName, "GEMINI.md");
    assert.ok(manifest.mcpServers?.flow?.command === "node");
    assert.ok(existsSync(join(root, "GEMINI.md")));
    assert.ok(existsSync(join(root, "scripts", "start-mcp.mjs")));
  });

  test("all slash command TOML files declare description and prompt", () => {
    const cmdDir = join(root, "commands", "flow");
    const files = readdirSync(cmdDir).filter((f) => f.endsWith(".toml"));
    assert.ok(files.length >= 5);
    for (const f of files) {
      const content = readFileSync(join(cmdDir, f), "utf8");
      assert.match(content, /^description\s*=\s*".+"/m, `${f} missing description`);
      assert.match(content, /^prompt\s*=\s*"""/m, `${f} missing prompt`);
    }
  });
});

describe("parseVisionBoxes (Gemini Vision Scan)", () => {
  test("parses fenced JSON, clamps bounds, and drops invalid boxes", () => {
    const raw = "```json\n" + JSON.stringify([
      { label: "wooden table", box_2d: [600, -10, 1020, 990] },
      { label: "tiny noise", box_2d: [100, 100, 102, 102] },
      { label: "", box_2d: [10, 10, 500, 500] },
      { label: "hanging lantern", box_2d: [120, 700, 460, 910] },
    ]) + "\n```";
    const out = parseVisionBoxes(raw);
    assert.deepEqual(out, [
      { label: "wooden table", box_2d: [600, 0, 1000, 990] },
      { label: "hanging lantern", box_2d: [120, 700, 460, 910] },
    ]);
  });

  test("returns empty array on malformed JSON", () => {
    assert.deepEqual(parseVisionBoxes("not json"), []);
  });
});

describe("pickPreferredFlowPage and multi-account store", () => {
  test("prefers an open /project/ tab over idle Flow home tabs", () => {
    const pages = [
      { url: () => "https://flow.google.com/?hl=en" },
      { url: () => "https://flow.google.com/project/abc-123" },
      { url: () => "https://flow.google.com/about" },
    ];
    assert.equal(pickPreferredFlowPage(pages)?.url(), "https://flow.google.com/project/abc-123");
    assert.equal(pickPreferredFlowPage([pages[2], pages[0]])?.url(), "https://flow.google.com/?hl=en");
    assert.equal(pickPreferredFlowPage([{ url: () => "https://example.com" }]), undefined);
  });

  test("adds and removes isolated account slots and persists email/credits metadata", () => {
    const init = listFlowAccounts();
    assert.equal(init.active, "default");
    const { account } = addFlowAccount("Studio Pro Backup");
    updateFlowAccountMeta(account.id, {
      email: "backup@example.com",
      plan: "PRO",
      credits: 450,
      projects: [{ id: "123e4567-e89b-12d3-a456-426614174000", title: "Launch Reel", url: "https://flow.google.com/project/123e4567-e89b-12d3-a456-426614174000" }],
    });
    const saved = listFlowAccounts().accounts.find((a) => a.id === account.id);
    assert.equal(saved?.email, "backup@example.com");
    assert.equal(saved?.credits, 450);
    assert.equal(saved?.projects?.length, 1);
    assert.throws(() => removeFlowAccount("default"));
    removeFlowAccount(account.id);
    assert.equal(listFlowAccounts().accounts.some((a) => a.id === account.id), false);
  });

  test("parseAccountPanelText extracts display name, email, plan, credits and reset line", () => {
    const sample = "close\nCreator Name\ncreator@example.com\nPRO\nSwitch account\nmovie_filter_auto\n1,014 Google Flow credits\nResets Jan 7 at 6:14 AM\nUpgrade";
    assert.deepEqual(parseAccountPanelText(sample), {
      display_name: "Creator Name",
      email: "creator@example.com",
      plan: "PRO",
      credits_remaining: 1014,
      reset_text: "Resets Jan 7 at 6:14 AM",
    });
  });
});

describe("Adobe Stock compliance, CSV & fish.ai agent payload", () => {
  test("auditStockCompliance catches brands, forbidden phrases, keyword limits and AI disclosure", () => {
    const clean = auditStockCompliance({
      title: "Handmade ceramic coffee mugs on pale wooden table in soft morning light",
      keywords: Array.from({ length: 28 }, (_, i) => `keyword${i + 1}`),
      prompt: "Soft natural daylight close-up of handmade ceramic mugs on pale oak table, 50mm lens",
      aiGenerated: true,
      hasPeople: false,
    });
    assert.equal(clean.ok, true);
    assert.equal(clean.score, 100);

    const risky = auditStockCompliance({
      title: "Nike shoe photo",
      keywords: ["shoe", "shoe", "red"],
      prompt: "Sneaker in the style of a famous photographer",
      aiGenerated: false,
      hasPeople: true,
    });
    assert.equal(risky.ok, false);
    assert.ok(risky.errors.some((e) => e.includes("nike")));
    assert.ok(risky.errors.some((e) => e.includes("in the style of")));
  });

  test("formatAdobeStockCsv outputs UTF-8 BOM and RFC 4180 quoting", () => {
    const csv = formatAdobeStockCsv([
      { filename: "scene-01.jpeg", title: 'Warm "tea" cup, morning', keywords: ["tea", "tea", "cup"] },
    ]);
    assert.ok(csv.startsWith("\uFEFFFilename,Title,Keywords\r\n"));
    assert.ok(csv.includes('"scene-01.jpeg","Warm ""tea"" cup, morning","tea, cup"'));
  });

  test("parseStockSuggestions parses fenced JSON cleanly", () => {
    const out = parseStockSuggestions("```json\n" + JSON.stringify([{ prompt: "Minimal desk setup in warm daylight", title: "Minimal desk setup", keywords: ["desk", "minimal"], asset_type: "Photo", uniqueness_score: 92, has_people: false }]) + "\n```");
    assert.equal(out.length, 1);
    assert.equal(out[0].uniqueness_score, 92);
  });

  test("buildFishAgentPayload matches PublicAgentCreatePayload OpenAPI schema", () => {
    const payload = buildFishAgentPayload({
      name: "Support FR",
      description: "Real-time voice helper",
      system_prompt: "Speak French concisely.",
      first_message: "Bonjour !",
      speaking_language: "fr",
      llm_model: "google/gemini-3.5-flash-lite",
    });
    assert.equal(payload.name, "Support FR");
    assert.equal(payload.config.prompt.system_prompt, "Speak French concisely.");
    assert.equal(payload.config.voice.speaking_language, "fr");
    assert.equal(payload.config.llm.model, "google/gemini-3.5-flash-lite");
  });
});

describe("Fish Audio TTS helper", () => {
  test("exposes s3-pro default model and validates FISH_API_KEY without leaking", async () => {
    assert.equal(FISH_DEFAULT_MODEL, "s3-pro");
    assert.ok(FISH_MODELS.includes("s3-pro"));
    const prev = process.env.FISH_API_KEY;
    try {
      process.env.FISH_API_KEY = "YOUR_FISH_KEY_HERE";
      assert.equal(fishKey(), undefined);
      const sentinel = "fish-sentinel-secret-99887766";
      process.env.FISH_API_KEY = sentinel;
      assert.equal(fishKey(), sentinel);
      const report = await runDoctor(join(scratch, "out"));
      assert.equal(report.fish_api_key_set, true);
      assert.equal(JSON.stringify(report).includes(sentinel), false);
    } finally {
      if (prev === undefined) delete process.env.FISH_API_KEY;
      else process.env.FISH_API_KEY = prev;
    }
  });
});

describe("ElevenLabs TTS helper", () => {
  test("exposes eleven_v3 default model and validates ELEVENLABS_API_KEY without leaking", async () => {
    assert.equal(ELEVENLABS_DEFAULT_MODEL, "eleven_v3");
    assert.ok(ELEVENLABS_MODELS.includes("eleven_multilingual_v2"));
    const prev = process.env.ELEVENLABS_API_KEY;
    try {
      process.env.ELEVENLABS_API_KEY = "YOUR_ELEVENLABS_KEY_HERE";
      assert.equal(elevenLabsKey(), undefined);
      const sentinel = "xi-sentinel-secret-11223344";
      process.env.ELEVENLABS_API_KEY = sentinel;
      assert.equal(elevenLabsKey(), sentinel);
      const report = await runDoctor(join(scratch, "out"));
      assert.equal(report.elevenlabs_api_key_set, true);
      assert.equal(JSON.stringify(report).includes(sentinel), false);
    } finally {
      if (prev === undefined) delete process.env.ELEVENLABS_API_KEY;
      else process.env.ELEVENLABS_API_KEY = prev;
    }
  });
});
