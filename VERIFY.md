# VERIFY.md

## v0.3.0 Verification Summary (Windows 11, Node v22.23.5, Gemini CLI 0.72.0)

| Check | Result | Evidence |
| --- | --- | --- |
| TypeScript strict build (`tsc`) | PASS | Exit code `0` inside `npm test` |
| Unit tests (`node --test`) | PASS | `41/41` passed, `0` failed (`881ms`) across 16 suites |
| Upstream tests preserved | PASS | All `28` upstream `unit.test.mjs` tests still pass |
| New extension tests | PASS | `13` new tests in `test/extension.test.mjs` pass (incl. `flow_ui_probe` & `free` plan optimizer) |
| Gemini CLI manifest validation | PASS | `gemini extensions validate .` → `Extension . has been successfully validated.` |
| Live Gemini CLI link | PASS | `flow-gemini` linked live to `C:\Users\inves\projects\flow-gemini-extension` |
| Live `flow_cost_plan` (`plan: "free"`) smoke test | PASS | Flagged `72 > 50` over-budget and proposed `optimized_max_credits: 20` (saving 52 credits) |
| Secret scan | PASS | Zero API keys/tokens found |

## Post-Verification Fix
- Fixed `scripts/start-mcp.mjs` to delete empty or unresolved `${...}` environment variables passed by `gemini-extension.json` before importing `dist/index.js`, protecting defaults like `CDP_PORT=9333` and `~/flow-mcp-out`.
