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
