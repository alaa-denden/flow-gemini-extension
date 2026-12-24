# WORKLOG.md

- 2026-12-23: Cloned `GTAI-1/flow-mcp` (ISC License) into `C:\Users\inves\projects\flow-gemini-extension`.
- 2026-12-23: Installed npm dependencies; verified Node `v22.23.5` and Gemini CLI `0.72.0`.
- 2026-12-23: Baseline `npm test` passed on Windows (`28/28` tests, `773ms`).
- 2026-12-23: Audited `src/*.ts` for cross-platform `renameSync` / `EXDEV` issues (5 sites in `src/flow.ts`).
- 2026-12-23: Implemented `moveFile` (`EXDEV` fix), `src/doctor.ts` (`flow_doctor`, `flow_cost_plan`), `scripts/start-mcp.mjs`, `gemini-extension.json`, `GEMINI.md`, 6 slash commands, `test/extension.test.mjs`, and community/CI docs.
- 2026-12-23: Verified `npm test` (38/38 pass), `gemini extensions validate .` (pass), and live Windows `flow_doctor` / `flow_cost_plan` smoke tests.
- 2026-12-23: Hardened `scripts/start-mcp.mjs` to strip empty/uninterpolated env vars before starting the MCP server.
- 2026-12-23: Linked `flow-gemini` locally into Gemini CLI `0.72.0` (`Extension "flow-gemini" linked successfully and enabled.`).
- 2026-12-23: Researched top real open issues on `ffroliva/gflow-cli` (#559: 133 comments, #639: 29) and `GTAI-1/flow-mcp` (5/5 top issues = Flow UI drift).
- 2026-12-23: Added v0.3.0 features: `flow_ui_probe` canary (`src/ui-probe.ts`), `plan: "free" | "pro" | "ultra"` budget optimizer in `flow_cost_plan`, `/flow:probe` & `/flow:free-short` slash commands, and unit tests.
- 2026-12-23: Added dedicated `/images` Images Studio, Circle-to-Edit multi-zone annotations, Magic Wand / COCO-SSD / Gemini Vision Scan, Fish Audio (`src/fish.ts`), and ElevenLabs (`src/elevenlabs.ts`).
- 2026-12-23: Redesigned `Flow Studio` (`/`) with Obsidian Glass theme matching `/images`, added Keys/Plans & Connections Hub (`/#keys`) with auto-detect & direct links, `autoSelectReadyVoiceEngine()`, full-width `#n_voice`, `#keys` hash sync, and verified `45/45` tests + headless Chrome screenshots (zero `pageerror`s).
- 2026-12-24: Fixed Fish `tts:write` scope check, ElevenLabs restricted-key check, and Windows `removelogo` escaping (`9b66315`); fixed open `/project/` tab detection via `pickPreferredFlowPage()`, added multi-account Chrome profile switcher + 1-click `＋ New Project` button (`47/47` tests, live green `Ready · 1 014 credits` verified in Chrome on `/` and `/images`).
- 2026-12-24: Added real account email/plan/credits/reset extraction (`parseAccountPanelText`, `readHomeAccountLabel`), background-tab project tracker (`listProjects`, `openProject`), `account_scan`/`projects`/`project_open` endpoints (+ `RemoteCore` parity), persisted metadata per account, and scrollable accounts/projects UI in `/` & `/images` (`48/48` tests, live-verified `livreur.com@gmail.com · PRO · 1 014 cr` + 6 projects).
- 2026-12-24: Added dedicated **Adobe Stock Studio** (`/stock`, `src/stock.ts`, `studio/stock.html`) with Gemini reference-to-prompt analysis, live anti-rejection compliance checker, tracker, and UTF-8 BOM CSV export; plus **`fish.ai` Real-Time Voice Agents** (`src/fish-agents.ts`, `/#agents`, dual-scope `saveFishKey()` in `src/fish.ts`). Verified `52/52` tests and live Chrome UI (`Voice Agents (fish.ai): Connected` with 12 live models & 10 templates, `0` JS errors).
