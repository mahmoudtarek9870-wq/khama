function sanitizePublicUrl(raw: string | undefined): string {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    return "";
  }
  return "";
}

function normalizeWhatsAppDigits(raw: string | undefined): {
  local: string;
  intl: string;
  display: string;
  configured: boolean;
} {
  const trimmed = raw?.trim() ?? "";
  const digits = (trimmed || "201030990879").replace(/\D/g, "");
  let intl = "201030990879";
  if (/^01[0125]\d{8}$/.test(digits)) {
    intl = `2${digits}`;
  } else if (/^201[0125]\d{8}$/.test(digits)) {
    intl = digits;
  }

  const local = intl.startsWith("20") ? intl.slice(1) : "01030990879";
  const display = `+20 ${local.slice(1, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
  return {
    local,
    intl,
    display,
    configured: Boolean(trimmed || process.env.NEXT_PUBLIC_WHATSAPP_NUMBER !== ""),
  };
}

const explicitSupportWhatsapp = process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP;
const configuredWhatsAppRaw =
  explicitSupportWhatsapp?.trim() ||
  process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.trim();

const wa = normalizeWhatsAppDigits(configuredWhatsAppRaw);

export const SITE_CONTACT = {
  whatsappLocal: wa.local,
  whatsappIntl: wa.intl,
  whatsappDisplay: wa.display,
  whatsappUrl: `https://wa.me/${wa.intl}`,
  hasWhatsApp:
    explicitSupportWhatsapp !== undefined
      ? explicitSupportWhatsapp.trim().length > 0 &&
        explicitSupportWhatsapp.trim().toLowerCase() !== "off"
      : true,
  supportEmail:
    process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || "support@mersal.eg",
  supportHoursAr: "يومياً 10:00 ص – 10:00 م (بتوقيت القاهرة)",
  supportHoursEn: "Daily 10:00 AM – 10:00 PM Cairo Time",
  locationAr: "القاهرة، مصر",
  locationEn: "Cairo, Egypt",
} as const;

export type SocialChannelId = "whatsapp" | "facebook" | "instagram" | "tiktok";

export interface SocialChannelItem {
  id: SocialChannelId;
  labelAr: string;
  labelEn: string;
  url: string;
}

export const SOCIAL_CHANNELS: ReadonlyArray<SocialChannelItem> = [
  {
    id: "whatsapp",
    labelAr: "واتساب",
    labelEn: "WhatsApp",
    url: SITE_CONTACT.whatsappUrl,
  },
  {
    id: "facebook",
    labelAr: "فيسبوك",
    labelEn: "Facebook",
    url: sanitizePublicUrl(process.env.NEXT_PUBLIC_FACEBOOK_URL),
  },
  {
    id: "instagram",
    labelAr: "إنستجرام",
    labelEn: "Instagram",
    url: sanitizePublicUrl(process.env.NEXT_PUBLIC_INSTAGRAM_URL),
  },
  {
    id: "tiktok",
    labelAr: "تيك توك",
    labelEn: "TikTok",
    url: sanitizePublicUrl(process.env.NEXT_PUBLIC_TIKTOK_URL),
  },
];
