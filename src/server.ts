import { randomBytes, randomUUID } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { basename, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { CACHE_DIR as CAPTIONS_DIR } from "./captions.js";
import { HOME_DIR } from "./chrome.js";
import { OUTPUT_ROOT, projectDir, shapes, type Core } from "./core.js";
import { detectObjectsWithGemini } from "./vision.js";
import { analyzeReferenceForStock, auditStockCompliance, loadStockTracker, normalizeKeywords, saveStockTracker, writeAdobeStockCsv, type StockItem, type StockStatus } from "./stock.js";
import { createFishAgent, createFishAgentSession, deleteFishAgent, fishAgentsOverview, publishFishAgent } from "./fish-agents.js";

export const PORT = Number(process.env.FLOW_MCP_PORT ?? 8787);
export const TOKEN_FILE = join(HOME_DIR, "token");
const UPLOAD_DIR = join(HOME_DIR, "uploads");
const STUDIO_HTML = fileURLToPath(new URL("../studio/index.html", import.meta.url));
const IMAGES_HTML = fileURLToPath(new URL("../studio/images.html", import.meta.url));
const STOCK_HTML = fileURLToPath(new URL("../studio/stock.html", import.meta.url));
const MAX_UPLOAD = 200 * 1024 * 1024;

const MIME: Record<string, string> = {
  ".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime", ".gif": "image/gif",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp",
  ".mp3": "audio/mpeg", ".wav": "audio/wav", ".m4a": "audio/mp4",
};

const json = (res: ServerResponse, code: number, data: unknown) => {
  res.writeHead(code, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(data));
};

function readBody(req: IncomingMessage, limit: number): Promise<Buffer> {
  return new Promise((ok, fail) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > limit) {
        fail(new Error("Body too large."));
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => ok(Buffer.concat(chunks)));
    req.on("error", fail);
  });
}

const inside = (file: string, dir: string) => resolve(file).startsWith(resolve(dir) + sep);

function sendMedia(req: IncomingMessage, res: ServerResponse, file: string) {
  if (!(inside(file, OUTPUT_ROOT) || inside(file, UPLOAD_DIR) || inside(file, CAPTIONS_DIR)) || !existsSync(file)) return json(res, 404, { error: "Not found." });
  const { size } = statSync(file);
  const type = MIME[extname(file).toLowerCase()] ?? "application/octet-stream";
  const range = req.headers.range?.match(/bytes=(\d*)-(\d*)/);
  if (range) {
    const start = range[1] ? Number(range[1]) : 0;
    const end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    res.writeHead(206, { "content-type": type, "accept-ranges": "bytes", "content-range": `bytes ${start}-${end}/${size}`, "content-length": end - start + 1 });
    return createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { "content-type": type, "accept-ranges": "bytes", "content-length": size });
  createReadStream(file).pipe(res);
}

export type ServerRole = "owner" | "client" | "none";

// Serves the Studio panel and a JSON API on localhost. Returns "client" when another flow-mcp process already
// owns the port (that process owns the Flow tab and the queue), "none" when the port is taken by something else.
export async function startServer(core: Core): Promise<ServerRole> {
  mkdirSync(UPLOAD_DIR, { recursive: true });
  const token = randomBytes(24).toString("hex");
  const allowedHosts = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);

  const server = createServer(async (req, res) => {
    try {
      // The Host check blocks DNS-rebinding; the token blocks other local pages from driving the queue.
      if (!allowedHosts.has(req.headers.host ?? "")) return json(res, 403, { error: "Bad host." });
      const url = new URL(req.url ?? "/", `http://${req.headers.host}`);

      if (req.method === "GET" && url.pathname === "/api/health") return json(res, 200, { name: "flow-mcp" });
      if (url.pathname === "/favicon.ico") return void res.writeHead(204).end();
      if (req.method === "GET" && url.pathname === "/") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
        return res.end(readFileSync(STUDIO_HTML, "utf8").replace("__FLOW_TOKEN__", token));
      }
      if (req.method === "GET" && (url.pathname === "/images" || url.pathname === "/images/")) {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
        return res.end(readFileSync(IMAGES_HTML, "utf8").replace("__FLOW_TOKEN__", token));
      }
      if (req.method === "GET" && (url.pathname === "/stock" || url.pathname === "/stock/")) {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
        return res.end(readFileSync(STOCK_HTML, "utf8").replace("__FLOW_TOKEN__", token));
      }

      const given = req.headers["x-flow-token"] ?? url.searchParams.get("token");
      if (given !== token) return json(res, 401, { error: "Missing or wrong token." });

      if (req.method === "GET" && url.pathname === "/media") return sendMedia(req, res, url.searchParams.get("path") ?? "");

      if (req.method === "POST" && url.pathname === "/api/upload") {
        const name = basename(url.searchParams.get("name") ?? "upload").replace(/[^\w.-]+/g, "_");
        const path = join(UPLOAD_DIR, `${randomBytes(4).toString("hex")}-${name}`);
        writeFileSync(path, await readBody(req, MAX_UPLOAD));
        return json(res, 200, { path });
      }

      if (req.method === "POST" && url.pathname === "/api/vision_detect") {
        const raw = (await readBody(req, 64 * 1024)).toString() || "{}";
        const { path: targetPath } = z.object({ path: z.string().min(1) }).parse(JSON.parse(raw));
        if (!(inside(targetPath, OUTPUT_ROOT) || inside(targetPath, UPLOAD_DIR)) || !existsSync(targetPath)) {
          return json(res, 404, { error: "Image not found inside output or upload directory." });
        }
        return json(res, 200, await detectObjectsWithGemini(targetPath));
      }

      // Adobe Stock Studio endpoints (never touch Chrome or Flow queue unless user clicks Generate).
      if (req.method === "POST" && url.pathname === "/api/stock_list") {
        const raw = (await readBody(req, 64 * 1024)).toString() || "{}";
        const { folder } = z.object({ folder: z.string().min(1).default("Stock") }).parse(JSON.parse(raw));
        const dir = projectDir(folder);
        const items = loadStockTracker(dir).map((it) => ({ ...it, compliance: auditStockCompliance(it) }));
        return json(res, 200, { folder, dir, items });
      }
      if (req.method === "POST" && url.pathname === "/api/stock_save") {
        const raw = (await readBody(req, 1024 * 1024)).toString() || "{}";
        const itemSchema = z.object({
          id: z.string().optional(),
          filename: z.string().min(1).max(160),
          folder: z.string().min(1).max(80).default("Stock"),
          title: z.string().max(300).default(""),
          keywords: z.union([z.string(), z.array(z.string())]).default([]),
          prompt: z.string().max(4000).default(""),
          aiGenerated: z.boolean().default(true),
          hasPeople: z.boolean().default(false),
          status: z.enum(["Draft", "Ready CSV", "Uploaded", "In Review", "Approved", "Rejected"]).default("Draft"),
          notes: z.string().max(600).optional(),
        });
        const body = z.object({ folder: z.string().min(1).default("Stock"), item: itemSchema }).parse(JSON.parse(raw));
        const dir = projectDir(body.folder);
        const list = loadStockTracker(dir);
        const now = new Date().toISOString();
        const kws = normalizeKeywords(body.item.keywords).slice(0, 49);
        const id = body.item.id || randomUUID().slice(0, 8);
        const idx = list.findIndex((x) => x.id === id);
        const saved: StockItem = {
          id,
          filename: body.item.filename.trim(),
          folder: body.folder,
          title: body.item.title.trim(),
          keywords: kws,
          prompt: body.item.prompt.trim(),
          aiGenerated: body.item.aiGenerated,
          hasPeople: body.item.hasPeople,
          status: body.item.status as StockStatus,
          ...(body.item.notes ? { notes: body.item.notes } : {}),
          createdAt: idx >= 0 ? list[idx].createdAt : now,
          updatedAt: now,
        };
        if (idx >= 0) list[idx] = saved;
        else list.unshift(saved);
        saveStockTracker(dir, list);
        return json(res, 200, { item: { ...saved, compliance: auditStockCompliance(saved) }, count: list.length });
      }
      if (req.method === "POST" && url.pathname === "/api/stock_delete") {
        const raw = (await readBody(req, 64 * 1024)).toString() || "{}";
        const { folder, id } = z.object({ folder: z.string().min(1).default("Stock"), id: z.string().min(1) }).parse(JSON.parse(raw));
        const dir = projectDir(folder);
        const next = loadStockTracker(dir).filter((x) => x.id !== id);
        saveStockTracker(dir, next);
        return json(res, 200, { deleted: id, count: next.length });
      }
      if (req.method === "POST" && url.pathname === "/api/stock_analyze") {
        const raw = (await readBody(req, 64 * 1024)).toString() || "{}";
        const { path: targetPath, count } = z.object({ path: z.string().min(1), count: z.number().int().min(1).max(10).default(4) }).parse(JSON.parse(raw));
        if (!(inside(targetPath, OUTPUT_ROOT) || inside(targetPath, UPLOAD_DIR)) || !existsSync(targetPath)) {
          return json(res, 404, { error: "Reference image not found inside output or upload directory." });
        }
        return json(res, 200, await analyzeReferenceForStock(targetPath, count));
      }
      if (req.method === "POST" && url.pathname === "/api/stock_export_csv") {
        const raw = (await readBody(req, 64 * 1024)).toString() || "{}";
        const { folder } = z.object({ folder: z.string().min(1).default("Stock") }).parse(JSON.parse(raw));
        const dir = projectDir(folder);
        const items = loadStockTracker(dir);
        return json(res, 200, writeAdobeStockCsv(dir, items));
      }

      // Fish AI (fish.ai) Real-Time Voice Agents endpoints (same FISH_API_KEY, /v1/agent/*).
      if (req.method === "POST" && url.pathname === "/api/fish_agents_overview") {
        return json(res, 200, await fishAgentsOverview());
      }
      if (req.method === "POST" && url.pathname === "/api/fish_agent_create") {
        const raw = (await readBody(req, 128 * 1024)).toString() || "{}";
        const args = z.object({
          name: z.string().min(1).max(80),
          description: z.string().max(400).optional(),
          system_prompt: z.string().max(8000).optional(),
          first_message: z.string().max(500).optional(),
          speaking_language: z.string().max(16).optional(),
          llm_model: z.string().max(80).optional(),
          voice_id: z.string().max(80).optional(),
          template: z.string().max(80).optional(),
        }).parse(JSON.parse(raw));
        return json(res, 200, await createFishAgent(args));
      }
      if (req.method === "POST" && url.pathname === "/api/fish_agent_publish") {
        const raw = (await readBody(req, 64 * 1024)).toString() || "{}";
        const { agent_id } = z.object({ agent_id: z.string().min(1) }).parse(JSON.parse(raw));
        return json(res, 200, await publishFishAgent(agent_id));
      }
      if (req.method === "POST" && url.pathname === "/api/fish_agent_session") {
        const raw = (await readBody(req, 64 * 1024)).toString() || "{}";
        const { agent_id, metadata } = z.object({ agent_id: z.string().min(1), metadata: z.record(z.string(), z.unknown()).optional() }).parse(JSON.parse(raw));
        return json(res, 200, await createFishAgentSession(agent_id, metadata));
      }
      if (req.method === "POST" && url.pathname === "/api/fish_agent_delete") {
        const raw = (await readBody(req, 64 * 1024)).toString() || "{}";
        const { agent_id } = z.object({ agent_id: z.string().min(1) }).parse(JSON.parse(raw));
        return json(res, 200, await deleteFishAgent(agent_id));
      }

      const method = url.pathname.match(/^\/api\/(\w+)$/)?.[1] as keyof Core | undefined;
      if (req.method === "POST" && method && typeof core[method] === "function") {
        const raw = (await readBody(req, 1024 * 1024)).toString() || "{}";
        const shape = (shapes as Record<string, z.ZodRawShape>)[method];
        const args = shape ? z.object(shape).parse(JSON.parse(raw)) : undefined;
        return json(res, 200, await (core[method] as (a: unknown) => Promise<unknown>)(args));
      }
      json(res, 404, { error: "Not found." });
    } catch (err) {
      const message = err instanceof z.ZodError ? err.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") : err instanceof Error ? err.message : String(err);
      json(res, 400, { error: message });
    }
  });

  const listening = await new Promise<boolean>((ok) => {
    server.once("error", () => ok(false));
    server.listen(PORT, "127.0.0.1", () => ok(true));
  });
  if (listening) {
    mkdirSync(HOME_DIR, { recursive: true });
    writeFileSync(TOKEN_FILE, token, { mode: 0o600 });
    return "owner";
  }
  // The port is taken. Who has it matters enormously: becoming a second LOCAL core means two processes drive the same
  // Flow tab with separate queues, which is how a shot got generated and charged twice while flow_status reported an
  // empty queue (2026-09-20). Claude Desktop starts several of these at once and the owner is often still booting, or
  // busy inside a Playwright call, so one 2 s health check timing out proves nothing.
  for (let attempt = 0; attempt < 8; attempt++) {
    const other = (await fetch(`http://127.0.0.1:${PORT}/api/health`, { signal: AbortSignal.timeout(3000) }).then(
      (r) => r.json(),
      () => null,
    )) as { name?: string } | null;
    if (other?.name === "flow-mcp") return "client";
    // A valid answer from something that is NOT us means the port belongs to an unrelated program, and driving Flow
    // locally is safe.
    if (other) return "none";
    await new Promise((r) => setTimeout(r, 1500));
  }
  // Never confirmed, but something holds the port and it is most likely a busy sibling. Defer to it: a client whose
  // calls fail loudly is far better than a second process silently spending the user's credits.
  return "client";
}
