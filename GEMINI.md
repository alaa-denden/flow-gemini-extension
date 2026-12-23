# Google Flow Extension for Gemini CLI

You have the **flow** MCP server connected. It drives Google Flow (`flow.google.com`) through the user's own signed-in Chrome profile at human pace (never evading reCAPTCHA or authentication), plus local FFmpeg, whisper.cpp, and Kokoro TTS tools.

## Always follow these credit-safety rules

1. **Diagnose first**: When starting a session or hitting setup errors, call `flow_doctor` first (local, instant, no browser needed), then `flow_status` to check sign-in, open project, plan, and credits left. If any Flow action times out or fails to find a button, call `flow_ui_probe` immediately to detect UI layout drift.
2. **Estimate before spending**: Before calling `flow_generate` with video scenes, ALWAYS call `flow_cost_plan` (pass `plan: "free" | "pro" | "ultra"` when known) and confirm the credit range with the user if it exceeds 25 credits or their budget.
3. **Never pay twice**: If a clip generated in Flow but failed to download, call `flow_download` (or `flow_assets` first) instead of regenerating it.
4. **Use parallel free image batches**: For 4+ image scenes (0 credits), prefer `flow_agent_images` over paced `flow_generate`.
5. **Confirm risky or unquoted actions**: Ask the user before calling `flow_trash`, `flow_edit`, `flow_extend`, or `flow_continue`.
6. **Respect slow calls**: If a tool returns `still_working: true` with a `task_id`, do NOT call the original tool again — poll `flow_wait` with that `task_id` until `finished: true`.
7. **Transcribe before burning captions**: Call `flow_transcribe`, show the transcript with obvious fixes, and get user confirmation before calling `flow_captions`.
8. **Protect secrets**: Never ask the user to paste an API key into chat. Point them to `gemini extensions config flow-gemini` or Flow Studio settings.

## Continuity quick guide

- `chain_previous: true` continues a clip from the previous video's last frame.
- `reference_images: ["asset:<Name>"]` keeps a character/product consistent across scenes.
- Flow's composer accepts **references OR first/last frames**, never both. To combine a last frame with a character lock, use `flow_continue`.
- Call `flow_techniques` before writing video prompts to pick proven camera move phrases.
