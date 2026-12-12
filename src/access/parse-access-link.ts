/**
 * Reads the access key out of what a member pastes on the signed-out screen:
 * the full personal access link (".../enter/<key>") or the bare key. Pure.
 * Returns null when the text holds no plausible key.
 */
const KEY_PATTERN = /^[A-Za-z0-9._~-]{8,200}$/;

export function parseAccessKey(input: string): string | null {
  const text = input.trim();
  if (!text) {
    return null;
  }

  const linked = text.match(/\/enter\/([^/?#\s]+)/);
  const candidate = linked ? decodeURIComponent(linked[1]) : text;

  return KEY_PATTERN.test(candidate) ? candidate : null;
}
