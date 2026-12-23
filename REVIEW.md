# REVIEW.md

## Standards & Spec Review

- **Scope discipline**: Targeted v0.3.0 additions (`src/ui-probe.ts`, plan-aware optimizer in `src/doctor.ts`, `commands/flow/probe.toml`, `commands/flow/free-short.toml`, `scripts/start-mcp.mjs`, `moveFile` helper in `src/platform.ts`, 5 call sites in `src/flow.ts`, 3 tool registrations in `src/index.ts`, Gemini CLI manifest/commands/docs). Zero unnecessary refactors to upstream code.
- **License & Attribution**: Original `LICENSE` (ISC, Copyright (c) 2026 GTAI-1) preserved intact; `README.md` explicitly credits `GTAI-1/flow-mcp`.
- **Security**:
  - Zero API keys, Chrome profiles, or credentials committed.
  - `flow_doctor` exposes only boolean `gemini_api_key_set`.
  - No anti-bot or CAPTCHA bypass added or modified.
  - `scripts/start-mcp.mjs` never auto-executes network installs or writes non-JSON-RPC output to stdout.
  - `scripts/start-mcp.mjs` sanitizes empty/unexpanded env vars before launching MCP server.
- **Cross-platform safety**:
  - `moveFile()` prevents Windows `EXDEV` cross-drive download failures.
  - `gemini-extension.json` uses `${extensionPath}` for portable path resolution.
  - OS-specific hints (`winget`, `brew`, `apt`) in `flow_doctor`.

## Open Items Requiring User Action
- Run `gh auth login` to authenticate GitHub CLI, then create and push the public GitHub repository (exact commands provided).
- Optional: run `npm run login` once to sign into Google Flow manually and test live generation end-to-end.
- Optional: open a PR upstream to `GTAI-1/flow-mcp` with the `moveFile` `EXDEV` fix and `flow_doctor` / `flow_cost_plan` tools.
