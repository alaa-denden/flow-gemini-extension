# VERIFY.md

## Verification Summary (Windows 11, Node v22.23.5, Gemini CLI 0.72.0)

| Check | Result | Evidence |
| --- | --- | --- |
| TypeScript strict build (`tsc`) | PASS | Exit code `0` inside `npm test` |
| Unit tests (`node --test`) | PASS | `38/38` passed, `0` failed (`1812ms`) across 15 suites |
| Upstream tests preserved | PASS | All `28` upstream `unit.test.mjs` tests still pass |
| New extension tests | PASS | `10` new tests in `test/extension.test.mjs` pass |
| Gemini CLI manifest validation | PASS | `gemini extensions validate .` → `Extension . has been successfully validated.` |
| `scripts/start-mcp.mjs` syntax | PASS | `node --check scripts/start-mcp.mjs` → exit code `0` |
| Live `flow_doctor` smoke test | PASS | Detected Node v22.23.5, Chrome, FFmpeg/ffprobe 8.1.2, 60.41 GB free, `whisper` missing hint, `gemini_api_key_set: false` |
| Live `flow_cost_plan` smoke test | PASS | Estimated 24 credits for 8s 720p Omni clip and caught invalid technique `"dolly-in"` |
| Secret leak test | PASS | Sentinel `GEMINI_API_KEY` never appeared in serialized `runDoctor()` output |

## Post-Verification Fix
- Fixed `scripts/start-mcp.mjs` to delete empty or unresolved `${...}` environment variables passed by `gemini-extension.json` before importing `dist/index.js`, protecting defaults like `CDP_PORT=9333` and `~/flow-mcp-out`.
