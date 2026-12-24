# Changelog

All notable changes to **`flow-gemini-extension`** are documented here. Built on top of [`GTAI-1/flow-mcp`](https://github.com/GTAI-1/flow-mcp) (ISC License).

## [Unreleased]
### Added
- **Adobe Stock Studio (`/stock`, `src/stock.ts`, `studio/stock.html`)**: Obsidian Glass workspace for generating Adobe Stock-compliant prompts from a reference image (Gemini AI), live compliance scoring (title `≤ 200`, `25–49` keywords, brand/artist/anti-rejection checks, mandatory AI & fictional-people checklists), direct 0-credit Flow generation into `Stock/`, local submission tracker (`Draft` → `Approved`/`Rejected`), and UTF-8 BOM `adobe-stock-metadata-EN.csv` export.
- **`fish.ai` Real-Time Voice Agents (`src/fish-agents.ts`, `Flow Studio → Agents` / `/#agents`)**: live OpenAPI-verified `/v1/agent/*` management (dual scope detection `agents` vs `tts:write`, live LLM models & templates, create/publish/delete agents, and server-side WebRTC session token creation). Updated `saveFishKey()` in `src/fish.ts` to accept both TTS-scoped and Voice Agents-scoped keys.
- **Account Email, Credits & Scrollable Project Tracker** (`src/chrome.ts`, `src/flow.ts`, `src/core.ts`, `src/remote.ts`, `/`, `/images`): auto-detects and persists each account's real Google email, display name, plan (`PRO`/`FREE`/`ULTRA`), credit balance, reset date, active project, and full project list (`account_scan`, `projects`, `project_open`), with scrollable accounts & projects lists and header dropdowns (`email · credits cr`, `📁 project`).
- **Multi-account Google Flow switcher** (`src/chrome.ts`, `src/core.ts`, `Flow Studio` header dropdown + `/#keys` + `Images Studio` header): manage multiple persistent isolated Chrome profiles (`accounts`, `account_add`, `account_switch`, `account_remove`) and switch accounts in 1 click without logging out.
- **1-click `＋ New Flow project` button** directly inside the `No project open` banner (`/`) and header (`/images`), turning both views green immediately.
- **Obsidian Glass `Flow Studio` redesign (`/`)** matching `Images Studio` (`/images`), with cohesive glassmorphism cards, cyan/indigo accents, full-width Voice dropdown, and direct `Open Google Flow ↗` call-to-action when no project is open.
### Fixed
- **`pickPreferredFlowPage()`** (`src/chrome.ts`): always attaches to an open `/project/` tab instead of an idle `flow.google.com/?hl=en` home tab (fixes status staying stuck red).
- **`Fish Audio` & `ElevenLabs` key verification + Windows `removelogo` path escaping** (`src/fish.ts`, `src/elevenlabs.ts`, `src/assemble.ts`).
- **Keys, Plans & Connections Hub (`#keysDlg` / `/#keys`)**: auto-detects what is ready locally (free local **Kokoro TTS** vs **Google Flow** vs optional API engines **Google AI Studio**, **Fish Audio**, **ElevenLabs**), auto-selects a ready voice engine on load, stores keys locally (`0600`), syncs `#keys` hash on open/close/`hashchange`, and provides direct 1-click links to sign in or create API keys (including `Get free key ↗` inside `Images Studio`'s Gemini Vision inline key card).
- **ElevenLabs TTS engine (`elevenlabs`)** (`src/elevenlabs.ts`, `flow_narrate`, `flow_voices`, `Flow Studio → Voice`): models `eleven_v3` / `eleven_v4` / `eleven_multilingual_v2` / `eleven_flash_v2_5`, preset voices + custom `voice_id`, inline audio tags, and `0600` local key storage (`~/.flow-mcp/elevenlabs-key`).
- **Fish Audio TTS engine (`fish`)** alongside **Kokoro** and **Google AI Studio** (`src/fish.ts`, `flow_narrate`, `flow_voices`, `Flow Studio → Voice`): multilingual FR/AR/EN, models `s3-pro` / `s2.1-pro` / `s2-pro`, optional cloned/library `reference_id`, inline emotion tags (`[whisper]`, `[laugh]`), and key validation/storage (`0600` in `~/.flow-mcp/fish-key`).
- **Next-Gen `Images Studio` v2 (`/images`)** redesign (dark obsidian glass aesthetic, ambient cyan/indigo glow, separate from Film Studio).
- **Unified grouped Smart Tool dropdown** inside Circle-to-Edit (`Manual Draw`: Circle, Box, Freehand Pen | `Magic · Auto-Detect`: **Magic Wand** offline flood-fill with sensitivity slider, **Auto-Detect Objects** lazy COCO-SSD local AI, and **Gemini Vision Scan** semantic AI via `POST /api/vision_detect` & `src/vision.ts`).
- Inline secret-safe Google AI Studio key setup card (validated & stored `0600` in `~/.flow-mcp/gemini-key`).
- Badge clamping fix so numbered markers stay fully visible on edge-to-edge detected zones.
- Unit tests for `parseVisionBoxes()` (`43/43` tests passing).
- Dedicated **Images Studio** page (`/images`) separated from Film Studio, with `Model`, 14 formats, `Count (1–4)`, `1K`/`2K` quality, **Bulk Batch (up to 50 parallel images)**, reusable **Character creation/chips**, and reference uploads.
- **Circle-to-Edit** multi-zone color-coded visual annotation editor: draw circles, boxes, or freehand pen loops in distinct auto-rotating colors, attach a note to each zone, and submit **clean original + color-coded guide** in a single 0-credit Nano Banana 3 edit pass.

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
