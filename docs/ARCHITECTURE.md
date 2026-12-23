# Architecture

<img src="../assets/ui-probe.png" alt="Live UI canary probe" width="100%" />

This document explains how **`flow-gemini-extension`** connects Gemini CLI to Google Flow and local media tools while keeping credits safe, secrets out of chat, and Windows/macOS/Linux behavior consistent.

---

## High-Level System Flow

```mermaid
flowchart LR
  User["User (Terminal)"] --> GeminiCLI["Gemini CLI (0.72+)"]
  GeminiCLI -->|"loads"| Ext["gemini-extension.json + GEMINI.md + commands/flow/*.toml"]
  GeminiCLI -->|"stdio JSON-RPC"| Boot["scripts/start-mcp.mjs"]
  Boot -->|"sanitizes env & imports"| MCP["dist/index.js (MCP Server)"]

  MCP -->|"0 credits, local"| Doctor["src/doctor.ts (flow_doctor, flow_cost_plan)"]
  MCP -->|"0 credits, read-only"| Probe["src/ui-probe.ts (flow_ui_probe)"]
  MCP -->|"0 credits, local"| Media["FFmpeg / ffprobe / whisper.cpp / Kokoro TTS"]
  MCP -->|"CDP 127.0.0.1:9333"| Chrome["Dedicated Chrome Profile (~/.flow-mcp)"]
  Chrome -->|"Human-paced real UI"| Flow["Google Flow (flow.google.com)"]
```

---

## Credit-Safe Execution Sequence

```mermaid
sequenceDiagram
  participant U as User
  participant G as Gemini CLI
  participant M as flow-gemini MCP
  participant F as Google Flow (Chrome)

  U->>G: /flow:free-short "topic"
  G->>M: flow_doctor()
  M-->>G: Node/Chrome/FFmpeg/Disk readiness
  G->>M: flow_techniques()
  M-->>G: Verified camera preset IDs
  G->>M: flow_cost_plan(scenes, plan="free")
  M-->>G: Estimated range, warnings, optimizations
  G-->>U: Review storyboard & credit cost
  U->>G: Approved
  G->>M: flow_ui_probe() (if layout drift suspected)
  M->>F: Read-only DOM check
  F-->>M: Layout + controls booleans
  G->>M: flow_generate(scenes, max_credits)
  M->>F: Reads live quote before spending
  F-->>M: Downloaded media -> moveFile() (EXDEV-safe)
  G->>M: flow_narrate / flow_transcribe / flow_captions / flow_assemble
  M-->>U: Final MP4 (-14 LUFS, 0 extra credits)
```

---

## Key Modules

| Module | Responsibility | Touches Chrome? |
| --- | --- | --- |
| `scripts/start-mcp.mjs` | Validates `node_modules/` and `dist/index.js`, strips empty/unexpanded `${...}` manifest env vars before startup, never pollutes stdout. | No |
| `src/doctor.ts` | `runDoctor()` environment diagnostics (secret-safe) + `planCost()` deterministic credit estimator and `free`/`pro`/`ultra` budget optimizer. | No |
| `src/ui-probe.ts` | `sanitizeFlowUrl()`, `classifyFlowLayout()`, and live read-only `probeFlowUi()` canary producing sanitized GitHub issue Markdown. | Yes (read-only) |
| `src/platform.ts` | Cross-platform Trash/Recycle Bin, zip extraction, browser opener, and `moveFile()` (`renameSync` with `EXDEV` copy+unlink fallback). | No |
| `src/chrome.ts` | Dedicated Chrome profile launcher, CDP connector, and `?hl=en` selector normalization. | Yes |
| `src/flow.ts` | Upstream `GTAI-1/flow-mcp` Flow automation (classic + agent-first layouts, collections, character locks). | Yes |
| `src/assemble.ts`, `src/captions.ts`, `src/kokoro.ts`, `src/presenter.ts` | Local post-production: FFmpeg assembly, `-14 LUFS`, watermark cleanup, `whisper.cpp` word timings, captions, and Kokoro TTS. | No |
| `src/index.ts` | MCP tool registration + `patient()` slow-call task wrapper (`45s` timeout safety). | Router |

---

## Design Principles

1. **Zero silent credit loss**: Estimate with `flow_cost_plan`, enforce `max_credits` against Flow's live quote, recover downloads via `flow_download`.
2. **Fail fast on UI drift**: `flow_ui_probe` reports broken/moved controls immediately instead of waiting on 30-second timeouts.
3. **Zero credential or anti-bot bypass**: User signs in manually; no CAPTCHA or paywall evasion; `GEMINI_API_KEY` stays in system keychain and is never echoed.
4. **Pure local post-production**: Narration, transcription, captions, and final mastering consume zero Flow credits.
