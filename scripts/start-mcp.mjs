import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// Strip empty or uninterpolated template values injected by extension manifests so defaults (e.g. port 9333,
// ~/flow-mcp-out) remain intact instead of turning into "" or NaN.
for (const key of ["GEMINI_API_KEY", "FISH_API_KEY", "ELEVENLABS_API_KEY", "FLOW_MCP_OUTPUT", "FLOW_MCP_CHROME", "FLOW_MCP_CDP_PORT"]) {
  const val = process.env[key];
  if (val !== undefined && (val.trim() === "" || /^\$\{.+\}$/.test(val.trim()))) {
    delete process.env[key];
  }
}

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const entry = join(root, "dist", "index.js");
const sdk = join(root, "node_modules", "@modelcontextprotocol", "sdk");

if (!existsSync(sdk) || !existsSync(entry)) {
  process.stderr.write(
    [
      "[flow-gemini] Dependencies or build output are missing.",
      `Run this once inside "${root}":`,
      "  npm ci && npm run build",
      "Then restart Gemini CLI (or run /mcp refresh).",
      "",
    ].join("\n"),
  );
  process.exit(1);
}

await import(pathToFileURL(entry).href);
