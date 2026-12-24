import { execFile } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { HOME_DIR } from "./chrome.js";

const run = promisify(execFile);
const FFMPEG = process.env.FLOW_MCP_FFMPEG ?? "ffmpeg";
const FFPROBE = process.env.FLOW_MCP_FFPROBE ?? "ffprobe";
const KEY_FILE = join(HOME_DIR, "elevenlabs-key");

export const ELEVENLABS_MODELS = ["eleven_v3", "eleven_v4", "eleven_multilingual_v2", "eleven_flash_v2_5"] as const;
export type ElevenLabsModel = (typeof ELEVENLABS_MODELS)[number];
export const ELEVENLABS_DEFAULT_MODEL: ElevenLabsModel = "eleven_v3";
export const ELEVENLABS_DEFAULT_VOICE = "JBFqnCBsd6RMkjVDRZzb"; // George (official ElevenLabs default)

export const ELEVENLABS_PRESET_VOICES = [
  { id: "JBFqnCBsd6RMkjVDRZzb", label: "George — warm narrator" },
  { id: "EXAVITQu4vr4xnSDxMaL", label: "Sarah — calm & clear" },
  { id: "TX3LPaxmHKxFdv7VOQHJ", label: "Liam — energetic young male" },
  { id: "pNInz6obpgDQGcFmaJgB", label: "Adam — deep narration" },
  { id: "21m00Tcm4TlvDq8ikWAM", label: "Rachel — versatile female" },
] as const;

export const elevenLabsKey = (): string | undefined => {
  const key = (process.env.ELEVENLABS_API_KEY ?? (existsSync(KEY_FILE) ? readFileSync(KEY_FILE, "utf8") : "")).trim();
  if (!key || key.length < 16 || /^(YOUR|PASTE|<|\$)/i.test(key) || /_KEY|KEY_HERE|EXAMPLE/i.test(key)) return undefined;
  return key;
};

// Validates the key with ElevenLabs before writing it user-only (~/.flow-mcp/elevenlabs-key).
// Deliberately never exposed as an MCP tool so the key never enters chat history.
export async function saveElevenLabsKey(raw: string): Promise<{ saved: true; ending: string }> {
  const key = raw.trim();
  if (!/^[A-Za-z0-9._~+/=-]{16,512}$/.test(key) || /^(YOUR|PASTE|<|\$)/i.test(key) || /_KEY|KEY_HERE|EXAMPLE/i.test(key)) {
    throw new Error("That doesn't look like an ElevenLabs API key. Copy it from https://elevenlabs.io/app/settings/api-keys with no spaces.");
  }
  const res = await fetch("https://api.elevenlabs.io/v1/models", {
    headers: { "xi-api-key": key },
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!res) throw new Error("Couldn't reach ElevenLabs to verify the key. Check your internet connection.");
  if (res.status === 401) {
    // Scoped keys with only text_to_speech enabled return 401 on /v1/models; probe TTS with an empty body (0 credits).
    const probe = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${ELEVENLABS_DEFAULT_VOICE}`, {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(15_000),
    }).catch(() => null);
    if (!probe || (probe.status !== 422 && probe.status !== 400 && !probe.ok)) {
      const detail = probe ? await probe.text().catch(() => "") : "";
      if (/missing_permissions|text_to_speech/i.test(detail)) {
        throw new Error('ElevenLabs key is missing the "text_to_speech" permission. Enable it at https://elevenlabs.io/app/settings/api-keys.');
      }
      throw new Error(`ElevenLabs rejected that key (HTTP ${probe?.status ?? res.status}). Your previous key, if any, is unchanged.`);
    }
  } else if (!res.ok) {
    throw new Error(`ElevenLabs rejected that key (HTTP ${res.status}). Your previous key, if any, is unchanged.`);
  }
  mkdirSync(dirname(KEY_FILE), { recursive: true });
  writeFileSync(KEY_FILE, key, { mode: 0o600 });
  chmodSync(KEY_FILE, 0o600);
  return { saved: true, ending: key.slice(-4) };
}

export async function speakWithElevenLabs(
  text: string,
  voiceId: string | undefined,
  target: string,
  model: ElevenLabsModel = ELEVENLABS_DEFAULT_MODEL,
): Promise<{ output: string; duration: number; model: ElevenLabsModel; voice: string }> {
  const key = elevenLabsKey();
  if (!key) {
    throw new Error("No ElevenLabs API key set. Paste it in Flow Studio → Voice → ElevenLabs (or set ELEVENLABS_API_KEY).");
  }
  const chosenVoice = voiceId?.trim() || ELEVENLABS_DEFAULT_VOICE;
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(chosenVoice)) {
    throw new Error(`Invalid ElevenLabs voice_id "${chosenVoice}".`);
  }
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(chosenVoice)}`, {
    method: "POST",
    headers: {
      "xi-api-key": key,
      "Content-Type": "application/json",
      Accept: "audio/mpeg",
    },
    body: JSON.stringify({
      text,
      model_id: model,
      output_format: "mp3_44100_128",
      voice_settings: {
        stability: 0.5,
        similarity_boost: 0.75,
      },
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`ElevenLabs TTS failed (HTTP ${res.status})${errText ? `: ${errText.slice(0, 200)}` : "."}`);
  }
  const mp3Path = `${target}.eleven.mp3`;
  try {
    mkdirSync(dirname(target), { recursive: true });
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 100) throw new Error("ElevenLabs returned an empty audio file.");
    writeFileSync(mp3Path, buf);
    await run(FFMPEG, ["-v", "error", "-y", "-i", mp3Path, "-c:a", "aac", "-b:a", "192k", target], { timeout: 60_000 });
    const { stdout } = await run(
      FFPROBE,
      ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", target],
      { encoding: "utf8", timeout: 15_000 },
    );
    const duration = Number(stdout.trim()) || 0;
    return { output: target, duration, model, voice: chosenVoice };
  } finally {
    rmSync(mp3Path, { force: true });
  }
}
