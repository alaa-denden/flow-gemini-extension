import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { geminiKey } from "./gemini.js";

export type StockStatus = "Draft" | "Ready CSV" | "Uploaded" | "In Review" | "Approved" | "Rejected";

export interface StockItem {
  id: string;
  filename: string;
  folder: string;
  title: string;
  keywords: string[];
  prompt: string;
  aiGenerated: boolean;
  hasPeople: boolean;
  status: StockStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StockComplianceResult {
  score: number;
  ok: boolean;
  errors: string[];
  warnings: string[];
}

export interface StockPromptSuggestion {
  prompt: string;
  title: string;
  keywords: string[];
  asset_type: "Photo" | "Illustration" | "Vector";
  uniqueness_score: number;
  has_people: boolean;
}

const FORBIDDEN_PROMPT_PHRASES = [
  "in the style of",
  "inspired by",
  "trending on artstation",
  "octane render",
  "unreal engine",
  "photorealistic 8k",
  "8k photorealistic",
  "by greg rutkowski",
  "by annie leibovitz",
];

const FORBIDDEN_BRAND_WORDS = [
  "apple", "iphone", "ipad", "macbook", "airpods", "nike", "adidas", "puma", "gucci", "prada",
  "louis vuitton", "rolex", "chanel", "bmw", "mercedes", "ferrari", "lamborghini", "tesla",
  "coca-cola", "pepsi", "starbucks", "mcdonalds", "disney", "marvel", "pixar", "pokemon",
  "nintendo", "playstation", "xbox", "google", "microsoft", "instagram", "tiktok", "youtube",
  "facebook", "netflix", "spotify", "amazon", "bitcoin",
];

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

const STOCK_VISION_MODEL = process.env.FLOW_MCP_GEMINI_VISION ?? "gemini-2.5-flash";

export function normalizeKeywords(raw: string | string[]): string[] {
  const arr = Array.isArray(raw) ? raw : raw.split(/[,;\n]+/);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of arr) {
    const kw = item.trim().toLowerCase().replace(/\s+/g, " ");
    if (!kw || seen.has(kw)) continue;
    seen.add(kw);
    out.push(kw);
  }
  return out;
}

export function auditStockCompliance(input: {
  title?: string;
  keywords?: string | string[];
  prompt?: string;
  aiGenerated?: boolean;
  hasPeople?: boolean;
}): StockComplianceResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  let score = 100;

  const title = (input.title ?? "").trim();
  const prompt = (input.prompt ?? "").trim();
  const kws = normalizeKeywords(input.keywords ?? []);
  const hayAll = `${title} ${prompt} ${kws.join(" ")}`.toLowerCase();

  if (!title) {
    errors.push("Missing English title.");
    score -= 25;
  } else if (title.length > 200) {
    errors.push(`Title too long (${title.length}/200 chars).`);
    score -= 20;
  } else if (title.length < 25) {
    warnings.push("Title is very short — put subject first, then style/use.");
    score -= 5;
  }

  if (kws.length > 49) {
    errors.push(`Too many keywords (${kws.length}/49 max).`);
    score -= 20;
  } else if (kws.length < 25) {
    warnings.push(`Only ${kws.length} keywords (Adobe Stock sweet spot: 25–49).`);
    score -= 10;
  }

  const rawKwList = Array.isArray(input.keywords)
    ? input.keywords.map((s) => s.trim().toLowerCase()).filter(Boolean)
    : (input.keywords ?? "").split(/[,;\n]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (rawKwList.length > kws.length) {
    warnings.push(`Removed ${rawKwList.length - kws.length} duplicate keyword(s).`);
    score -= 3;
  }

  for (const phrase of FORBIDDEN_PROMPT_PHRASES) {
    if (prompt.toLowerCase().includes(phrase)) {
      errors.push(`Anti-rejection risk: forbidden phrase "${phrase}" in prompt.`);
      score -= 15;
    }
  }

  for (const brand of FORBIDDEN_BRAND_WORDS) {
    const re = new RegExp(`\\b${brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    if (re.test(hayAll)) {
      errors.push(`Trademark / brand risk detected: "${brand}". Remove it before submitting.`);
      score -= 20;
    }
  }

  if (input.aiGenerated === false) {
    warnings.push('Adobe Stock requires ticking "Created using generative AI tools" for AI assets.');
    score -= 10;
  }
  if (input.hasPeople) {
    warnings.push('Person detected — remember to tick "People and Property are fictional" on upload.');
  }

  return {
    score: Math.max(0, Math.min(100, score)),
    ok: errors.length === 0,
    errors,
    warnings,
  };
}

const csvCell = (val: string) => `"${val.replace(/"/g, '""')}"`;

// Official Adobe Stock Contributor CSV format (UTF-8 BOM, Filename,Title,Keywords).
export function formatAdobeStockCsv(items: { filename: string; title: string; keywords: string | string[] }[]): string {
  const header = "Filename,Title,Keywords";
  const rows = items.map((it) => {
    const fn = it.filename.trim();
    const title = it.title.trim().slice(0, 200);
    const kws = normalizeKeywords(it.keywords).slice(0, 49).join(", ");
    return `${csvCell(fn)},${csvCell(title)},${csvCell(kws)}`;
  });
  return "\uFEFF" + [header, ...rows].join("\r\n") + "\r\n";
}

export function trackerPath(stockDir: string): string {
  return join(stockDir, "_tracker.json");
}

export function loadStockTracker(stockDir: string): StockItem[] {
  const file = trackerPath(stockDir);
  if (!existsSync(file)) return [];
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8")) as unknown;
    return Array.isArray(parsed) ? (parsed as StockItem[]) : [];
  } catch {
    return [];
  }
}

export function saveStockTracker(stockDir: string, items: StockItem[]): void {
  mkdirSync(stockDir, { recursive: true });
  writeFileSync(trackerPath(stockDir), JSON.stringify(items, null, 2), "utf8");
}

export function writeAdobeStockCsv(stockDir: string, items: StockItem[]): { path: string; count: number; issues: { filename: string; errors: string[] }[] } {
  mkdirSync(stockDir, { recursive: true });
  const issues = items
    .map((it) => ({ filename: it.filename, errors: auditStockCompliance(it).errors }))
    .filter((x) => x.errors.length > 0);
  const path = join(stockDir, "adobe-stock-metadata-EN.csv");
  writeFileSync(path, formatAdobeStockCsv(items), "utf8");
  return { path, count: items.length, issues };
}

export function parseStockSuggestions(rawText: string): StockPromptSuggestion[] {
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
  const arr = Array.isArray(parsed) ? parsed : [];
  const out: StockPromptSuggestion[] = [];
  for (const row of arr.slice(0, 12)) {
    if (!row || typeof row !== "object") continue;
    const o = row as Record<string, unknown>;
    const prompt = String(o.prompt ?? "").trim();
    const title = String(o.title ?? "").trim().slice(0, 200);
    const keywords = normalizeKeywords(Array.isArray(o.keywords) ? o.keywords.map(String) : String(o.keywords ?? "")).slice(0, 49);
    if (!prompt || !title) continue;
    const t = String(o.asset_type ?? "Photo");
    const asset_type = t === "Illustration" || t === "Vector" ? t : "Photo";
    const uniqueness_score = Math.max(1, Math.min(100, Math.round(Number(o.uniqueness_score) || 85)));
    out.push({ prompt, title, keywords, asset_type, uniqueness_score, has_people: Boolean(o.has_people) });
  }
  return out;
}

export async function analyzeReferenceForStock(imagePath: string, count = 4): Promise<{ model: string; suggestions: StockPromptSuggestion[] }> {
  const key = geminiKey();
  if (!key) {
    throw new Error("NO_GEMINI_KEY: Set a free Google AI Studio key in Flow Studio → Keys & Accounts (/#keys) to auto-generate Adobe Stock prompts from a reference image.");
  }
  const safeCount = Math.max(1, Math.min(10, Math.round(count)));
  const mimeType = MIME_BY_EXT[extname(imagePath).toLowerCase()] ?? "image/jpeg";
  const b64 = readFileSync(imagePath).toString("base64");

  const instruction =
    `You are an Adobe Stock commercial creative director. Analyze this reference image (subject, composition, lighting, color palette, mood). ` +
    `Create ${safeCount} ORIGINAL, commercially valuable English variations inspired by its aesthetic (never near-duplicates, 100% anonymized). ` +
    `STRICT LEGAL RULES: NO brand names, NO logos, NO trademarked designs, NO famous people, NO artist names, NO "in the style of", NO "trending on artstation", NO "octane render", NO "photorealistic 8k". Use real optical photography language (lens, aperture, soft natural daylight, tactile texture). ` +
    `Return ONLY a JSON array of ${safeCount} objects, each with: ` +
    `{"prompt": "100-170 word English visual prompt for Nano Banana 3", "title": "English commercial title <= 190 chars, subject first", "keywords": ["30 to 40 ranked lowercase English keywords, no duplicates, no brands"], "asset_type": "Photo"|"Illustration"|"Vector", "uniqueness_score": 80..98, "has_people": true|false}.`;

  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${STOCK_VISION_MODEL}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ parts: [{ inlineData: { mimeType, data: b64 } }, { text: instruction }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.5 },
    }),
    signal: AbortSignal.timeout(45_000),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: { message?: string };
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  if (!res.ok) throw new Error(data.error?.message || `Gemini Stock analysis failed (HTTP ${res.status}).`);
  const raw = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("\n") ?? "[]";
  return { model: STOCK_VISION_MODEL, suggestions: parseStockSuggestions(raw) };
}
