/**
 * Limits of the voice filter, shared by the microphone button (client) and
 * the server. Pure: no provider import.
 */

/** The button stops the recording after this many seconds. */
export const VOICE_MAX_RECORDING_SECONDS = 15;

/**
 * The server rejects larger recordings. 15 s at 256 kbit/s is 480 KB; the
 * button records at 64 kbit/s (about 120 KB for 15 s), so a valid
 * recording stays far below the cap.
 */
export const VOICE_MAX_AUDIO_BYTES = 600_000;

/** Voice filter requests per member in one minute. */
export const VOICE_RATE_LIMIT = 10;

/**
 * Recording formats the server accepts, by base type (codec parameters are
 * dropped). iOS Safari records `audio/mp4` (AAC); Firefox `audio/ogg`;
 * Chrome `audio/webm` or, in newer versions, `audio/mp4`.
 */
export const VOICE_AUDIO_TYPES = [
  "audio/mp4",
  "audio/x-m4a",
  "audio/aac",
  "audio/mpeg",
  "audio/ogg",
  "audio/webm",
  "audio/wav",
  "audio/x-wav",
  "audio/flac",
  "audio/aiff",
] as const;

/** `audio/mp4;codecs=mp4a.40.2` → `audio/mp4`; null when not accepted. */
export function voiceAudioType(mimeType: string): string | null {
  const base = mimeType.split(";")[0]!.trim().toLowerCase();
  return (VOICE_AUDIO_TYPES as readonly string[]).includes(base) ? base : null;
}

/** Recorder formats in order of preference; the first one the browser supports wins. */
export const VOICE_RECORDER_TYPES = [
  "audio/mp4",
  "audio/ogg;codecs=opus",
  "audio/webm;codecs=opus",
  "audio/webm",
] as const;
