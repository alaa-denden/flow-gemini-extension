<div align="center">

<img src="assets/banner.png" alt="flow-gemini banner" width="100%" />

# flow-gemini-extension

**A first-class Gemini CLI Extension & MCP server for [Google Flow](https://flow.google.com/)** — built on top of [`GTAI-1/flow-mcp`](https://github.com/GTAI-1/flow-mcp) (ISC License) with live UI drift detection, credit-safe `free / pro / ultra` budget optimization, local diagnostics, FFmpeg/whisper/Kokoro post-production, and Windows `EXDEV` fixes.

<p>
  <a href="https://github.com/alaa-denden/flow-gemini-extension/releases/tag/v0.3.0"><img src="https://img.shields.io/badge/release-v0.3.0-38BDF8?style=flat-square" alt="Release v0.3.0" /></a>
  <img src="https://img.shields.io/badge/node-%3E%3D22-34D399?style=flat-square&logo=node.js&logoColor=white" alt="Node >= 22" />
  <img src="https://img.shields.io/badge/Gemini_CLI-Extension-818CF8?style=flat-square" alt="Gemini CLI Extension" />
  <img src="https://img.shields.io/badge/tests-45%2F45_passing-34D399?style=flat-square" alt="Tests 45/45 passing" />
  <img src="https://img.shields.io/badge/platform-Windows_%7C_macOS_%7C_Linux-64748B?style=flat-square" alt="Cross-platform" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-ISC-F59E0B?style=flat-square" alt="License ISC" /></a>
  <a href="https://www.youtube.com/@%D8%B9%D9%84%D8%A7%D8%A1_%D8%A7%D9%84%D8%AF%D9%8A%D9%86_%D8%AF%D9%86%D8%AF%D9%86"><img src="https://img.shields.io/badge/YouTube-%40%D8%B9%D9%84%D8%A7%D8%A1_%D8%A7%D9%84%D8%AF%D9%8A%D9%86_%D8%AF%D9%86%D8%AF%D9%86-FF0000?style=flat-square&logo=youtube&logoColor=white" alt="YouTube @علاء_الدين_دندن" /></a>
</p>

<p>
  <a href="#quick-start">Quick Start</a> •
  <a href="docs/GETTING-STARTED-FR.md">Guide FR</a> •
  <a href="docs/FREE-PLAN-PLAYBOOK.md">Free-Plan Playbook</a> •
  <a href="docs/ARCHITECTURE.md">Architecture</a> •
  <a href="docs/FAQ.md">FAQ</a> •
  <a href="ROADMAP.md">Roadmap</a>
</p>

</div>

---

> **FR :** Extension **Gemini CLI** complète pour **Google Flow** (sans clé API vidéo payante), avec sonde UI en direct (`flow_ui_probe`), estimation & optimisation de crédits (`flow_cost_plan`), diagnostic local (`flow_doctor`), voix off Kokoro, sous-titres `whisper.cpp`, montage FFmpeg `-14 LUFS` et correctif Windows `EXDEV`. Voir le **[Guide complet en français](docs/GETTING-STARTED-FR.md)**.

---

## Why `flow-gemini-extension`?

Google Flow changes its web UI frequently, breaking browser-based tools with silent 30-second timeouts — and wasted credits happen fast without pre-flight planning. This extension builds directly on [`GTAI-1/flow-mcp`](https://github.com/GTAI-1/flow-mcp) to solve the top pain points reported by the community:

| Capability | Upstream `flow-mcp` | `flow-gemini-extension` |
| --- | :---: | :---: |
| Dedicated **Images Studio** (`/images`) with bulk batch (up to 50), characters & `1K`/`2K` | — | Yes |
| **Circle-to-Edit** multi-zone color-coded canvas annotations (edit N objects in 1 shot!) | — | Yes |
| Obsidian Glass **Flow Studio** + **Keys & Plans Hub** (`/#keys`) with auto-detect & 1-click key links | — | Yes |
| **4 Voice Engines**: Kokoro (local free), Google AI Studio, **Fish Audio**, **ElevenLabs** | 2 engines | **4 engines** |
| Native `gemini-extension.json` + `GEMINI.md` + keychain settings | — | Yes |
| Built-in Gemini CLI `/flow:*` slash commands | — | **8 commands** |
| `flow_ui_probe` live UI layout canary + sanitized issue report | — | Yes |
| `flow_cost_plan` dry-run estimator (`free` / `pro` / `ultra`) | — | Yes |
| `flow_doctor` cross-platform environment diagnostic | — | Yes |
| Windows cross-drive `EXDEV` download fix (`moveFile`) | Open PR #68 | Fixed |
| Safe stdio bootstrap (`scripts/start-mcp.mjs`) | — | Yes |
| Verified on real Windows 11 (`45/45` tests) | Untested | Verified |
| Works with Claude Code & Codex (stdio MCP) | Yes | Yes |

---

## Visual Tour

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/ui-probe.png" alt="Live Flow UI Canary Probe" width="100%" />
      <p align="center"><strong>Live UI Canary (<code>flow_ui_probe</code>)</strong><br/>Detects <code>classic</code>, <code>agent-first</code>, <code>home</code>, <code>signed-out</code>, or <code>unknown</code> layouts and outputs a sanitized Markdown report with zero emails, cookies, or private UUIDs.</p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/pipeline.png" alt="Free-Plan Hybrid Video Pipeline" width="100%" />
      <p align="center"><strong>Free-Plan Hybrid Pipeline (<code>/flow:free-short</code>)</strong><br/>Combines 0-credit Nano Banana stills, 1–2 short Flow hero clips, and 0-credit local Kokoro voiceover, <code>whisper.cpp</code> captions, and FFmpeg <code>-14 LUFS</code> mastering.</p>
    </td>
  </tr>
</table>

---

## Architecture at a Glance

```mermaid
flowchart LR
  User["Terminal User"] --> CLI["Gemini CLI (0.72+)"]
  CLI --> Boot["scripts/start-mcp.mjs"]
  Boot --> MCP["dist/index.js (MCP Server)"]
  MCP --> Local["flow_doctor · flow_cost_plan"]
  MCP --> Media["FFmpeg · whisper.cpp · Kokoro TTS"]
  MCP --> Probe["flow_ui_probe (read-only)"]
  MCP -->|"CDP 127.0.0.1:9333"| Chrome["Dedicated Chrome Profile"]
  Chrome --> Flow["Google Flow"]
```

Deep dive in **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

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
git clone https://github.com/alaa-denden/flow-gemini-extension.git
cd flow-gemini-extension
npm run setup
gemini extensions link .
```

> **Windows:** keep outside OneDrive-synced folders (Desktop/Documents). `C:\Users\<you>\projects\flow-gemini-extension` works cleanly.
>
> **macOS:** keep outside `~/Desktop`, `~/Documents`, or `~/Downloads` (TCC permissions).

Or install via Gemini CLI directly, then run `npm run setup` once inside the installed folder:

```bash
gemini extensions install https://github.com/alaa-denden/flow-gemini-extension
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

### Credit-Safety & Ethics

- `flow_cost_plan` checks budgets (`free`, `pro`, `ultra`) and Flow composer limits *before* anything is queued.
- `flow_generate` always reads Flow's live quote and skips any scene above `max_credits`.
- Failed downloads never trigger paid regeneration — `flow_download` recovers them for 0 credits.
- Runs one generation at a time at human pace; **does nothing to bypass reCAPTCHA, paywalls, quotas, or authentication**.

---

## Documentation

- [Guide de démarrage rapide (FR)](docs/GETTING-STARTED-FR.md)
- [Free-Plan Hybrid Video Playbook](docs/FREE-PLAN-PLAYBOOK.md)
- [Architecture & Sequence Diagrams](docs/ARCHITECTURE.md)
- [FAQ & Troubleshooting](docs/FAQ.md)
- [Roadmap](ROADMAP.md) · [Changelog](CHANGELOG.md)
- [Contributing](CONTRIBUTING.md) · [Code of Conduct](CODE_OF_CONDUCT.md) · [Security Policy](SECURITY.md)

---

## Development & Tests

```bash
npm run build
npm test
gemini extensions validate .
```

## Maintainer & Channel

- **Creator / Maintainer:** **علاء الدين دندن**
- **YouTube:** [youtube.com/@علاء_الدين_دندن](https://www.youtube.com/@%D8%B9%D9%84%D8%A7%D8%A1_%D8%A7%D9%84%D8%AF%D9%8A%D9%86_%D8%AF%D9%86%D8%AF%D9%86)
- **GitHub:** [علاء الدين دندن](https://github.com/alaa-denden)

> Follow on YouTube for demos, tutorials, and updates · Suivez la chaîne pour les démos et tutos · تابع القناة للشروحات والتحديثات.

## Attribution & License

Released under the [ISC License](LICENSE). Built on top of [`GTAI-1/flow-mcp`](https://github.com/GTAI-1/flow-mcp) — Copyright (c) 2026 GTAI-1. All upstream copyright notices are preserved.

This tool automates Google Flow's web interface through your own Chrome session. Google may change that UI at any time, and automated use may conflict with Google's terms of service. Use on your own account at your own risk.
