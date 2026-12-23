# Free-Plan Hybrid Video Playbook

<img src="../assets/pipeline.png" alt="Hybrid free-plan AI video pipeline" width="100%" />

Google Flow's free tier gives **50 credits/day** (subject to Google's current limits). You do **not** need to bypass limits or buy an external video API to ship polished vertical Shorts — combine **0-credit Flow images**, **1–2 targeted video clips**, and **0-credit local post-production**.

---

## Cost Breakdown (Omni 1.2 Flash vs Nano Banana vs Local Tools)

| Asset / Step | Credits | Notes |
| --- | --- | --- |
| Nano Banana image (any of 14 aspect ratios) | **0** | Use `flow_agent_images` for 4+ parallel scenes |
| Omni 1.2 Flash `360p` (up to 10s) | **1 credit/s** | e.g., 10s = **10 credits** |
| Omni 1.2 Flash `720p` (up to 10s) | **3 credits/s** | e.g., 8s = **24 credits**, 10s = **30 credits** |
| Omni 1.2 Flash `720p` (11–15s) | **6 credits/s after 10s** | Avoid >10s on a free budget (15s = **60 credits**!) |
| Veo 3.1 Lite (8s) | **5–10 credits** | Depends on Google AI plan |
| Kokoro local narration (28 voices) | **0** | Runs locally on your computer |
| `whisper.cpp` transcription & captions | **0** | ~100 languages, local |
| FFmpeg assembly, music ducking, `-14 LUFS`, end card | **0** | Local mastering |

---

## Winning 50-Credit Recipe (30–45s Vertical 9:16 Short)

| Beat | Tool | Duration / Qty | Cost |
| --- | --- | --- | --- |
| 1. Hook hero motion shot | `flow_generate` (`360p`, `10s`) OR `720p` `8s` | 1 clip | `10` (or `24`) |
| 2. Storyboard stills (6–10 beats) | `flow_agent_images` (`9:16`) | 6–10 images | **0** |
| 3. Closing motion shot | `flow_generate` (`360p`, `10s`) OR `720p` `6s` | 1 clip | `10` (or `18`) |
| 4. Voiceover | `flow_narrate` (`engine: "kokoro"`) | Full script | **0** |
| 5. Reviewable word timings | `flow_transcribe` | 1 pass | **0** |
| 6. Styled short-form captions | `flow_captions` (`style: "bold"`) | 1 render | **0** |
| 7. Master export (`-14 LUFS`) | `flow_assemble` | 1 MP4 | **0** |
| **Total** | | | **20–42 / 50 credits** |

Run it directly in Gemini CLI:

```text
/flow:free-short Your topic here
```

---

## Golden Rules to Save Credits

1. **Always run `flow_cost_plan(plan: "free")` first** — catches `>10s` price spikes and suggests `360p` drafts.
2. **Never regenerate a failed download** — check `flow_assets` and pull the existing clip free with `flow_download`.
3. **Never mix `reference_images` and `first_frame` on a video scene** in the standard composer — Flow drops the references silently; `flow_cost_plan` flags this before you spend.
4. **Check `flow_ui_probe` after any timeout** — never retry blindly after a Flow UI change.
