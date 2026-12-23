# Contributing to flow-gemini-extension

Thanks for helping improve Google Flow tooling for the Gemini CLI community!

## High-Value Areas for Contributors

1. **Windows / Linux / macOS reports** — Run `/flow:doctor` and share OS-specific path or shell quirks.
2. **Flow UI selector updates** — Google Flow updates its layout frequently; PRs updating `src/flow.ts` with clear before/after notes are hugely helpful.
3. **Slash commands & workflows** — Practical `.toml` recipes in `commands/flow/` (e.g. UGC ads, explainer shorts, loop packs).
4. **Tests** — Add pure unit tests in `test/` for any new helper or edge case.
5. **Upstream alignment** — Keep credit/attribution to `GTAI-1/flow-mcp` intact and share broadly useful fixes back upstream when appropriate.

## Local Setup

```bash
npm ci
npm run build
npm test
gemini extensions validate .
```

## Pull Request Checklist

- [ ] `npm test` passes locally.
- [ ] `gemini extensions validate .` passes if manifest, `GEMINI.md`, or `commands/` changed.
- [ ] No API keys, cookies, Chrome profiles, or personal file paths committed.
- [ ] Short description explaining **why** and **how you tested it** (include OS and Node version).
