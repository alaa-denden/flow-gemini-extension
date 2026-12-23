# Security Policy

## Secret & Session Hygiene

- **Never commit** `.env`, `~/.flow-mcp/`, `chrome-profile/`, API keys, or cookies.
- Store optional `GEMINI_API_KEY` via Gemini CLI keychain settings (`gemini extensions config flow-gemini`) or Flow Studio settings — never paste it into chat prompts.
- `flow_doctor` only reports `gemini_api_key_set: true | false` and never returns key contents.
- Chrome runs in an isolated profile (`~/.flow-mcp/chrome-profile`); your personal browser profile is never accessed.
- No anti-bot or CAPTCHA evasion is implemented or accepted in PRs.

## Reporting a Vulnerability

Please report security issues privately via GitHub Security Advisories on this repository before opening a public issue.
