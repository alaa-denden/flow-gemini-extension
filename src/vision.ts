import { readFileSync } from "node:fs";
import { extname } from "node:path";
import { geminiKey } from "./gemini.js";

export interface DetectedObject {
  label: string;
  /** Normalized coordinates [ymin, xmin, ymax, xmax] in 0..1000 (standard Gemini box_2d format). */
  box_2d: [number, number, number, number];
}

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

const VISION_MODEL = process.env.FLOW_MCP_GEMINI_VISION ?? "gemini-2.5-flash";

// Pure parser so unit tests cover messy/fenced LLM JSON responses without hitting the network.
export function parseVisionBoxes(rawText: string): DetectedObject[] {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return [];
  }
  const items = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray((parsed as { objects?: unknown }).objects)
      ? (parsed as { objects: unknown[] }).objects
      : [];
  const out: DetectedObject[] = [];
  for (const item of items.slice(0, 25)) {
    if (!item || typeof item !== "object") continue;
    const label = String((item as { label?: unknown }).label ?? "").trim().slice(0, 60);
    const box = (item as { box_2d?: unknown }).box_2d;
    if (!label || !Array.isArray(box) || box.length !== 4) continue;
    const nums = box.map((n) => Math.max(0, Math.min(1000, Number(n))));
    if (nums.some((n) => !Number.isFinite(n))) continue;
    const [ymin, xmin, ymax, xmax] = nums;
    if (ymax <= ymin + 5 || xmax <= xmin + 5) continue;
    out.push({ label, box_2d: [Math.round(ymin), Math.round(xmin), Math.round(ymax), Math.round(xmax)] });
  }
  return out;
}

export async function detectObjectsWithGemini(imagePath: string): Promise<{ model: string; objects: DetectedObject[] }> {
  const key = geminiKey();
  if (!key) {
    throw new Error("NO_GEMINI_KEY: Set a free Google AI Studio key in Images Studio (or GEMINI_API_KEY) to use Gemini Vision Scan.");
  }
  const ext = extname(imagePath).toLowerCase();
  const mimeType = MIME_BY_EXT[ext] ?? "image/jpeg";
  const b64 = readFileSync(imagePath).toString("base64");

  const body = {
    contents: [
      {
        parts: [
          { inlineData: { mimeType, data: b64 } },
          {
            text:
              "Detect the main distinct visual objects, people, props, lighting fixtures, furniture, signs, sky elements, or background regions in this image (up to 15). " +
              "Return ONLY a JSON array where each element has {\"label\": short descriptive English name, \"box_2d\": [ymin, xmin, ymax, xmax]} with integers scaled 0 to 1000.",
          },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: "application/json",
      temperature: 0.1,
    },
  };

  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${VISION_MODEL}:generateContent`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-goog-api-key": key,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25_000),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: { message?: string };
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  if (!res.ok) {
    throw new Error(data.error?.message || `Gemini Vision request failed (HTTP ${res.status}).`);
  }
  const raw = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("\n") ?? "[]";
  return { model: VISION_MODEL, objects: parseVisionBoxes(raw) };
}
