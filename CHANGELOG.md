# Changelog

All notable changes to **`flow-gemini-extension`** are documented here. Built on top of [`GTAI-1/flow-mcp`](https://github.com/GTAI-1/flow-mcp) (ISC License).

## [0.3.0] - 2026-12-23
### Added
- `flow_ui_probe` read-only Flow UI canary (`src/ui-probe.ts`) detecting `classic`, `agent-first`, `home`, `signed-out`, and `unknown` layouts and producing a sanitized GitHub issue report.
- Plan-aware budget optimization in `flow_cost_plan` (`plan: "free" | "pro" | "ultra"`, `budget_credits`, `optimized_max_credits`, `optimizations`).
- New slash commands: `/flow:probe` and `/flow:free-short`.
- Unit tests for `sanitizeFlowUrl`, `classifyFlowLayout`, and free-plan budget optimization (`41/41` tests total).
- Documentation suite: `docs/GETTING-STARTED-FR.md`, `docs/ARCHITECTURE.md`, `docs/FREE-PLAN-PLAYBOOK.md`, `docs/FAQ.md`, `ROADMAP.md`, `CHANGELOG.md`, `CODE_OF_CONDUCT.md`, and visual assets in `assets/`.

## [0.2.0] - 2026-12-23
### Added
- Native Gemini CLI Extension manifest (`gemini-extension.json`), `GEMINI.md` playbook, and 6 slash commands (`/flow:doctor`, `/flow:status`, `/flow:storyboard`, `/flow:captions`, `/flow:assemble`, `/flow:techniques`).
- `flow_doctor` cross-platform environment diagnostic tool (`src/doctor.ts`).
- `flow_cost_plan` dry-run credit estimator and storyboard pitfall checker.
- Safe stdio launcher (`scripts/start-mcp.mjs`) that strips empty/unexpanded template env vars.
- Community polish: `CONTRIBUTING.md`, `SECURITY.md`, GitHub issue/PR templates, and cross-platform CI.

### Fixed
- Windows cross-drive `EXDEV` crash when moving downloaded clips across drives via `moveFile()` (`src/platform.ts`, 5 call sites in `src/flow.ts`).

## Upstream Base — `GTAI-1/flow-mcp`
- Core Flow automation, Flow Studio local panel, Kokoro local narration, `whisper.cpp` transcription/captions, FFmpeg assembly, and `28` upstream unit tests (Copyright (c) 2026 GTAI-1, ISC License).
