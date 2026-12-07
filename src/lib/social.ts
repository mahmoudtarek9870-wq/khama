export interface NormalizedSocialProfile {
  handle: string;
  display: string;
  url: string;
  platform: "instagram" | "tiktok" | "other";
}

/**
 * Normalizes messy merchant social inputs (e.g. full URLs like
 * "https://www.instagram.com/mahmoudc_c/", "@ /https://...", or "@brand")
 * into a clean `@handle` display string and safe HTTPS profile URL.
 */
export function parseSocialHandle(
  raw: string | null | undefined
): NormalizedSocialProfile | null {
  if (!raw || typeof raw !== "string") return null;

  let cleaned = raw.trim();
  if (!cleaned) return null;

  // Strip corrupt prefixes like "@ /https://..." or "@ https://..."
  cleaned = cleaned.replace(/^(?:@\s*\/?\s*)+/i, "").trim();
  if (!cleaned) return null;

  // Block dangerous URI schemes immediately
  const lower = cleaned.toLowerCase();
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("data:") ||
    lower.startsWith("vbscript:")
  ) {
    return null;
  }

  // Convert bare domain inputs ("instagram.com/foo", "www.tiktok.com/@foo") into parseable URLs
  if (/^(?:www\.)?(?:instagram\.com|instagr\.am|tiktok\.com|fb\.com|facebook\.com)\//i.test(cleaned)) {
    cleaned = `https://${cleaned}`;
  }

  if (/^https?:\/\//i.test(cleaned)) {
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        return null;
      }
      const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
      const segments = parsed.pathname
        .split("/")
        .map((s) => s.trim())
        .filter(Boolean);

      if (host === "instagram.com" || host === "instagr.am") {
        // Handle /_u/handle or /handle paths cleanly
        const rawSeg =
          segments[0] === "_u" ? segments[1] ?? "" : segments[0] ?? "";
        const handle = rawSeg.replace(/^@+/, "").replace(/[^a-zA-Z0-9._-]/g, "");
        if (!handle || handle.length < 2) return null;
        return {
          handle,
          display: `@${handle}`,
          url: `https://www.instagram.com/${handle}/`,
          platform: "instagram",
        };
      }

      if (host === "tiktok.com") {
        const rawSeg = segments[0] ?? "";
        const handle = rawSeg.replace(/^@+/, "").replace(/[^a-zA-Z0-9._-]/g, "");
        if (!handle || handle.length < 2) return null;
        return {
          handle,
          display: `@${handle}`,
          url: `https://www.tiktok.com/@${handle}`,
          platform: "tiktok",
        };
      }

      const fallbackSeg = (segments[0] ?? host).replace(/^@+/, "");
      const safeFallback = fallbackSeg.replace(/[^a-zA-Z0-9._-]/g, "");
      if (!safeFallback) return null;
      return {
        handle: safeFallback,
        display: `@${safeFallback}`,
        url: `https://${parsed.host}${parsed.pathname}`,
        platform: "other",
      };
    } catch {
      return null;
    }
  }

  // Plain handle string ("mahmoudc_c" or "@mahmoudc_c")
  const handle = cleaned.replace(/^[@/\s]+/, "").replace(/[^a-zA-Z0-9._-]/g, "");
  if (!handle || handle.length < 2) return null;
  return {
    handle,
    display: `@${handle}`,
    url: `https://www.instagram.com/${handle}/`,
    platform: "instagram",
  };
}

/**
 * Canonical value saved to database (`@handle` for Instagram so UI/links stay
 * clean, and full safe HTTPS URL for TikTok or other platforms).
 */
export function normalizeSocialHandleForSave(
  raw: string | null | undefined
): string | null {
  const parsed = parseSocialHandle(raw);
  if (!parsed) return null;
  return parsed.platform === "instagram" ? parsed.display : parsed.url;
}
