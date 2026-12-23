# FAQ

### Does this bypass Google Flow paywalls, quotas, or CAPTCHAs?
**No.** It drives the real Flow interface inside your own signed-in Chrome profile at human pace and respects your actual account credits and plan limits. It does nothing to evade reCAPTCHA, anti-bot checks, or payment walls.

### Why did Google Flow time out or fail to click a button?
Google updates Flow's frontend frequently. Run **`/flow:probe`** (`flow_ui_probe`) immediately: it tells you whether Flow switched between `classic` and `agent-first` layouts (or signed out / switched language) and prints a sanitized Markdown report you can paste into a GitHub issue.

### A clip finished generating, but the file didn't save — do I pay again?
**No.** Call `flow_assets` to confirm the clip is in your project grid, then call `flow_download` to save it for **0 credits**.

### I got an `EXDEV: cross-device link not permitted` error on Windows.
Fixed since `v0.2.0` via `moveFile()` in `src/platform.ts`, which falls back to copy + unlink when Chrome's temp download directory and `FLOW_MCP_OUTPUT` live on different drives (e.g., `C:\` and `D:\`).

### Can I keep `GEMINI_API_KEY` completely out of chat and Git?
Yes. Local **Kokoro** voices need **no API key**. If you want Google AI Studio TTS voices, run:
```bash
gemini extensions config flow-gemini
```
Gemini CLI stores `secure: true` settings in your system keychain, and `flow_doctor` only reports `gemini_api_key_set: true | false`.

### Why didn't `gemini extensions install` run `npm install`?
For security and transparency, `scripts/start-mcp.mjs` never silently executes network installs during MCP startup. Run `npm run setup` (`npm ci && npm run build`) once inside the extension folder.

### Does it work with Claude Code and Codex too?
Yes. It remains a standard stdio MCP server (`node dist/index.js`).

### Why keep the folder out of OneDrive (Windows) or Desktop/Documents (macOS)?
Cloud-synced or OS-protected folders can hold files online-only or return `EPERM` when an AI app launches the MCP server. Use `C:\Users\<you>\projects\flow-gemini-extension` or `~/projects/flow-gemini-extension`.

### What are the Terms of Service risks?
This automates Google Flow's web interface. Google may change the UI or restrict automation at any time. Use on your own account at your own risk.
