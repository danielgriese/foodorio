/** Source platform facet values; pure, shared by server and client. */
export type SourcePlatform = { value: string; label: string };

/**
 * The Source platform of a Recipe: Instagram, Cookidoo, TikTok, a photo
 * or book Capture, pasted text, written by hand, or the website domain.
 */
export function sourcePlatform(
  normalizedUrl: string | null | undefined,
  publisher?: string | null,
  kind?: string | null,
): SourcePlatform {
  if (kind === "text") {
    return { value: "text", label: "Pasted text" };
  }

  if (kind === "manual") {
    return { value: "manual", label: "Written by hand" };
  }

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
    return { value: "photo", label: "Photo / book" };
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
