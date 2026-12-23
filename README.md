# flow-gemini-extension

**A first-class Gemini CLI Extension & MCP server for [Google Flow](https://flow.google.com/)** — built on top of [`GTAI-1/flow-mcp`](https://github.com/GTAI-1/flow-mcp) (ISC License) with native Gemini CLI packaging, credit-safe dry-run planning, cross-platform diagnostics, real Windows verification, and cross-drive download fixes.

> **FR :** Extension **Gemini CLI** complète pour **Google Flow** (sans clé API vidéo payante), avec estimation de crédits avant génération (`flow_cost_plan`), diagnostic local (`flow_doctor`), voix off Kokoro, sous-titres `whisper.cpp`, montage FFmpeg et correctifs Windows.

---

## Why this extension?

Upstream `GTAI-1/flow-mcp` is awesome, and this edition focuses on what **Gemini CLI** and **Windows/Linux/macOS** users need right out of the box:

- **Native Gemini CLI Extension**: `gemini-extension.json`, `GEMINI.md` credit-safety playbook, interactive keychain `settings`, and `/flow:*` slash commands.
- **NEW `flow_ui_probe` MCP tool (canary)**: Instantly detects Google Flow's live layout (`classic`, `agent-first`, `home`, `signed-out`, or `unknown`), checks visible UI controls *before* 30-second timeouts, and returns a sanitized Markdown snippet ready to paste into a GitHub issue (never reads emails, cookies, prompts, or private URLs).
- **NEW `flow_cost_plan` MCP tool**: Dry-run credit estimator, plan-aware budget optimizer (`plan: "free" | "pro" | "ultra"` or `budget_credits`), and storyboard pitfall checker *before* spending a single credit (detects `references + frames` conflicts, `>10s` 720p price jumps, invalid aspect ratios, `max_credits` overflows, and suggests 360p drafts / free parallel `flow_agent_images` batches).
- **NEW `flow_doctor` MCP tool**: Instant local diagnostics for Node >= 22, Chrome path, CDP port, `ffmpeg`/`ffprobe`, `whisper-cli`, Kokoro voice readiness, output folder writability/free GB, and `GEMINI_API_KEY` presence (never prints secrets).
- **Cross-drive Windows fix (`EXDEV`)**: Safe `moveFile()` helper falls back to copy + unlink when Chrome's temp download folder and `FLOW_MCP_OUTPUT` live on different drives.
- **Safe stdio bootstrap**: `scripts/start-mcp.mjs` checks dependencies/build cleanly on stderr without corrupting MCP JSON-RPC stdout.
- **Verified on real Windows 11** (`tsc` + `node --test`, `gemini extensions validate`).
- **Works with Claude Code & Codex too**: still a standard stdio MCP server (`dist/index.js`).

---

## Requirements

| Tool | Required? | Notes |
| --- | --- | --- |
| **Node.js 22+** | Yes | Tested on `v22.23.5` |
| **Gemini CLI** | For extension install | Tested on `0.72.0` |
| **Google Chrome** | Yes (for Flow) | Dedicated profile in `~/.flow-mcp/chrome-profile` |
| **Google account** | Yes (for Flow) | Free accounts include daily Flow credits |
| **FFmpeg / ffprobe** | Optional | Local clip assembly, audio ducking, `-14 LUFS`, captions |
| **whisper.cpp (`whisper-cli`)** | Optional | Local free transcription & captions (~100 languages) |
| **Google AI Studio key** | Optional | Only for Google TTS voices; local Kokoro TTS needs no key |

---

## Quick Start

### 1. Clone, build, and link into Gemini CLI

```bash
git clone https://github.com/<your-username>/flow-gemini-extension.git
cd flow-gemini-extension
npm run setup
gemini extensions link .
```

> **Windows tip:** keep this folder outside OneDrive-synced directories (Desktop/Documents). `C:\Users\<you>\projects\flow-gemini-extension` works well.
>
> **macOS tip:** keep it outside `~/Desktop`, `~/Documents`, or `~/Downloads` (TCC permissions).

Or install via Gemini CLI directly, then build once inside the installed folder:

```bash
gemini extensions install https://github.com/<your-username>/flow-gemini-extension
```

### 2. Run diagnostics & sign in once

Inside Gemini CLI:

```text
/flow:doctor
```

Then open the dedicated Flow Chrome window and sign in manually (the server never sees your password):

```bash
npm run login
```

---

## Slash Commands (Gemini CLI)

| Command | What it does |
| --- | --- |
| `/flow:doctor` | Check Node, Chrome, CDP port, FFmpeg, whisper.cpp, disk space, and setup steps |
| `/flow:probe` | Canary-check live Flow UI layout & generate a sanitized selector bug report |
| `/flow:status` | Check Flow sign-in, open project, plan, credits remaining, and job queue |
| `/flow:storyboard <topic>` | Draft prompts using `flow_techniques`, validate with `flow_cost_plan`, wait for OK |
| `/flow:free-short <topic>` | Build a 9:16 Short staying strictly inside a Free plan (50 credits/day) |
| `/flow:captions <video>` | Transcribe locally, review wording with you, then burn styled captions |
| `/flow:assemble <project>` | Assemble clips with optional voiceover, music ducking, and `-14 LUFS` loudness |
| `/flow:techniques [category]` | List built-in camera move and transition prompt presets |

---

## New MCP Tools Added

| Tool | Cost | Purpose |
| --- | --- | --- |
| `flow_doctor` | 0 (local) | Full cross-platform readiness check & OS-specific install hints |
| `flow_ui_probe` | 0 (read-only) | Live Flow UI layout canary & sanitized GitHub issue report |
| `flow_cost_plan` | 0 (dry run) | Credit range estimate, `free/pro/ultra` budget optimizer & pitfall checker |

All upstream `flow-mcp` tools are included (`flow_status`, `flow_generate`, `flow_wait`, `flow_cancel`, `flow_retry`, `flow_assets`, `flow_download`, `flow_agent_images`, `flow_edit`, `flow_extend`, `flow_continue`, `flow_trash`, `flow_character`, `flow_character_edit`, `flow_characters`, `flow_new_project`, `flow_techniques`, `flow_narrate`, `flow_voices`, `flow_assemble`, `flow_transcribe`, `flow_captions`, `flow_presenter`).

### Credit-Safety Design

- `flow_cost_plan` checks budgets and Flow composer limits *before* anything is queued.
- `flow_generate` always reads Flow's live quote and skips any scene above `max_credits`.
- Failed downloads never trigger paid regeneration — `flow_download` recovers them for 0 credits.
- Runs one generation at a time at human pace; does nothing to bypass reCAPTCHA or authentication.

---

## Development & Tests

```bash
npm run build
npm test
gemini extensions validate .
```

## Contributing

Contributions are very welcome — especially **macOS/Linux/Windows real-machine reports**, new Gemini CLI slash commands, and selector updates when Google Flow refreshes its UI. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Security

Never paste API keys into chat. Store optional `GEMINI_API_KEY` via `gemini extensions config flow-gemini` (system keychain) or Flow Studio settings. See [SECURITY.md](SECURITY.md).

## Attribution & License

Released under the [ISC License](LICENSE). Built on top of [`GTAI-1/flow-mcp`](https://github.com/GTAI-1/flow-mcp) — Copyright (c) 2026 GTAI-1. All upstream copyright notices are preserved.

This tool automates Google Flow's web UI through your own Chrome session. Google may change that UI at any time, and automated use may conflict with Google's terms of service. Use on your own account at your own risk.
