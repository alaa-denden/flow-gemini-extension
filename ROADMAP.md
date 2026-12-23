# Roadmap

### Shipped — `v0.3.0` (2026-12-23)
- Native Gemini CLI Extension (`gemini-extension.json`, `GEMINI.md`, 8 `/flow:*` slash commands).
- `flow_ui_probe` read-only UI canary with sanitized GitHub issue report.
- `flow_cost_plan` dry-run estimator + `free` / `pro` / `ultra` budget optimizer.
- `flow_doctor` cross-platform environment diagnostics (secret-safe).
- Windows cross-drive `EXDEV` fix (`moveFile()`).
- Safe stdio launcher (`scripts/start-mcp.mjs`).
- 41 unit tests + Ubuntu/macOS/Windows CI matrix.

### Planned — `v0.4.0`
- [ ] Real-machine verification reports from **Linux** and **macOS** contributors (`/flow:probe` + `/flow:doctor`).
- [ ] `flow_open_project` tool to switch cleanly between existing Flow projects.
- [ ] Optional multi-client token sync polish across concurrent Gemini CLI + Studio sessions.
- [ ] Selector resilience pack for the latest Flow `2026-12` UI updates (community PRs welcome!).
- [ ] More slash-command recipes (e.g., `/flow:ugc-ad`, `/flow:explainer`, `/flow:loop`).

### Future Ideas — `v0.5.0+`
- [ ] One-command local storyboard preview (HTML grid of 0-credit stills + timing sheet before video generation).
- [ ] Automated nightly/weekly selector compatibility documentation.

Want to help? Look for **`good first issue`** labels or share your `/flow:probe` output!
