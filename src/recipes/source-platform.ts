/** Source platform facet values; pure, shared by server and client. */
export type SourcePlatform = { value: string; label: string };

/**
 * The Source platform of a Recipe: Instagram, Cookidoo, TikTok, a photo
 * or book Capture (no web URL), or the website domain.
 */
export function sourcePlatform(
  normalizedUrl: string | null | undefined,
  publisher?: string | null,
): SourcePlatform {
  let host: string | null = null;

  try {
    const url = new URL(normalizedUrl ?? "");
    host = url.protocol.startsWith("http")
      ? url.hostname.replace(/^www\./, "")
      : null;
  } catch {
    host = null;
  }

  if (!host) {
    return { value: "photo", label: "Photo or book" };
  }

  if (host === "instagram.com" || host.endsWith(".instagram.com")) {
    return { value: "instagram", label: "Instagram" };
  }

  if (host.startsWith("cookidoo.")) {
    return { value: "cookidoo", label: "Cookidoo" };
  }

  if (host === "tiktok.com" || host.endsWith(".tiktok.com")) {
    return { value: "tiktok", label: "TikTok" };
  }

  return { value: host, label: publisher?.trim() || host };
}
