# PLAN.md — flow-gemini-extension

## Goal
Package and extend `GTAI-1/flow-mcp` (ISC License) into a first-class, Windows-verified **Gemini CLI Extension** (`gemini-extension.json` + `GEMINI.md` + `/flow:*` slash commands) with real community-requested improvements, ready to publish on GitHub.

## Reconnaissance Findings
- Upstream repo: `GTAI-1/flow-mcp` (1,599 stars, 430 forks, ISC License, TypeScript, Node >= 22).
- Existing gaps found:
  1. No Gemini CLI extension manifest (`gemini-extension.json`), `GEMINI.md`, or `.toml` slash commands.
  2. README states Windows branch has never been run on a real PC yet.
  3. Cross-drive `renameSync` calls in `src/flow.ts` (PR #68) throw `EXDEV` when Chrome temp downloads and `FLOW_MCP_OUTPUT` are on different drives (common on Windows).
  4. No built-in environment doctor tool (`flow_doctor`) to diagnose Node, Chrome, CDP port, FFmpeg, whisper.cpp, disk space, and setup steps across Windows/macOS/Linux.
  5. No dry-run storyboard credit estimator / pitfall validator (`flow_cost_plan`) before spending credits.
- Local environment verified: Windows 11, Node `v22.23.5`, Gemini CLI `0.72.0`, baseline `npm test` passes `28/28`.

## Architecture Changes
1. **`src/platform.ts`** — Add `moveFile(src, dest)` helper falling back to copy + unlink on `EXDEV`.
2. **`src/flow.ts`** — Replace cross-drive `renameSync` calls (5 sites) with `moveFile`.
3. **`src/doctor.ts`** — New pure/local module implementing:
   - `runDoctor()`: cross-platform environment check without ever exposing API key values.
   - `planCost(args)`: deterministic credit range estimator & Flow pitfall validator.
4. **`src/core.ts`** — Export `shapes.doctor` and `shapes.cost_plan`, wire `doctorHere` and `costPlanHere` on `LocalCore`.
5. **`src/index.ts`** — Register `flow_doctor` and `flow_cost_plan` MCP tools (read-only).
6. **`scripts/start-mcp.mjs`** — Safe stdio launcher verifying dependencies/build before starting `dist/index.js` without corrupting stdout.
7. **`gemini-extension.json`**, **`GEMINI.md`**, **`commands/flow/*.toml`** — Native Gemini CLI Extension package.
8. **Community polish** — `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, issue/PR templates, CI matrix checking build, tests, and `gemini extensions validate`.
9. **Tests** — `test/extension.test.mjs` covering `moveFile`, `runDoctor`, `planCost`, manifest, and slash commands.

## Verification Gates
- `npm run build` passes cleanly with strict TypeScript.
- `npm test` passes all existing + new unit tests.
- `gemini extensions validate .` passes with Gemini CLI `0.72.0`.
- `flow_doctor` and `flow_cost_plan` smoke-tested directly via Node on Windows.
- Zero leaked secrets or unattributed code (ISC notice preserved for `GTAI-1`).
