const EGYPT_MOBILE_REGEX = /^01[0125]\d{8}$/;

function toAsciiDigits(input: string): string {
  return input
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0));
}

/**
 * Normalizes Egyptian mobile numbers (+2010..., 002010..., 2010..., 10..., 010...)
 * to canonical local format `01XXXXXXXXX`, or returns `null` if invalid.
 */
export function normalizeEgyptPhone(raw: string): string | null {
  if (!raw || typeof raw !== "string") return null;

  const ascii = toAsciiDigits(raw).replace(/[\u200E\u200F\u202A-\u202E]/g, "");
  const trimmed = ascii.trim();
  const hasPlusPrefix = trimmed.startsWith("+");
  let digits = trimmed.replace(/\D/g, "");

  if (!digits) return null;

  if (digits.startsWith("0020")) {
    digits = digits.slice(4);
  } else if (digits.startsWith("20") && (hasPlusPrefix || digits.length >= 12)) {
    digits = digits.slice(2);
  }

  if (digits.length === 10 && digits.startsWith("1")) {
    digits = `0${digits}`;
  }

  return EGYPT_MOBILE_REGEX.test(digits) ? digits : null;
}

export function isValidEgyptPhone(raw: string): boolean {
  return normalizeEgyptPhone(raw) !== null;
}

export function maskEgyptPhone(normalizedPhone: string): string {
  if (normalizedPhone.length < 7) return "***";
  return `${normalizedPhone.slice(0, 3)}****${normalizedPhone.slice(-4)}`;
}

export function toInternationalEgyptPhone(normalizedPhone: string): string {
  return normalizedPhone.startsWith("0")
    ? `20${normalizedPhone.slice(1)}`
    : normalizedPhone;
}
