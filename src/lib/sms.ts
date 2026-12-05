import crypto from "node:crypto";
import { maskEgyptPhone, toInternationalEgyptPhone } from "@/lib/phone";

export interface DevSmsOutboxEntry {
  id: string;
  phone: string;
  code: string;
  purpose: "LOGIN" | "VERIFY_PHONE";
  provider: string;
  createdAt: string;
}

const MAX_DEV_SMS = 50;
const devSmsOutbox: DevSmsOutboxEntry[] = [];

export function getDevSmsOutboxForTests(): DevSmsOutboxEntry[] {
  return process.env.NODE_ENV === "production" ? [] : [...devSmsOutbox];
}

export function clearDevSmsOutboxForTests(): void {
  devSmsOutbox.length = 0;
}

export async function sendPhoneOtpMessage(params: {
  phone: string;
  code: string;
  purpose: "LOGIN" | "VERIFY_PHONE";
  locale?: "ar" | "en";
}): Promise<{ ok: boolean; provider: "whatsapp" | "webhook" | "console" | "error" }> {
  const providerRaw = (process.env.OTP_PROVIDER?.trim() || "console").toLowerCase();
  const intlPhone = toInternationalEgyptPhone(params.phone);
  const isEn = params.locale === "en";
  const textBody = isEn
    ? `Your MERSAL verification code is ${params.code}. Valid for 5 minutes.`
    : `كود التحقق الخاص بك في مرسال (MERSAL) هو: ${params.code}. صالح لمدة 5 دقائق.`;

  if (providerRaw === "whatsapp") {
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
    const apiKey = process.env.OTP_API_KEY?.trim();
    if (!phoneNumberId || !apiKey) {
      console.warn("[sms] WhatsApp provider selected but credentials missing");
      return { ok: false, provider: "error" };
    }
    try {
      const res = await fetch(
        `https://graph.facebook.com/v20.0/${encodeURIComponent(phoneNumberId)}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: intlPhone,
            type: "text",
            text: { body: textBody },
          }),
        }
      );
      if (!res.ok) {
        console.warn("[sms] WhatsApp API failed with status:", res.status);
        return { ok: false, provider: "error" };
      }
      return { ok: true, provider: "whatsapp" };
    } catch (err) {
      console.warn(
        "[sms] WhatsApp error:",
        err instanceof Error ? err.message : "unknown"
      );
      return { ok: false, provider: "error" };
    }
  }

  if (providerRaw === "sms" || providerRaw === "webhook" || providerRaw === "victorylink") {
    const apiUrl = process.env.OTP_API_URL?.trim();
    const apiKey = process.env.OTP_API_KEY?.trim();
    if (!apiUrl || !apiKey) {
      console.warn("[sms] Custom SMS/webhook provider selected but OTP_API_URL/OTP_API_KEY missing");
      return { ok: false, provider: "error" };
    }
    try {
      const res = await fetch(apiUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "X-API-Key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          to: intlPhone,
          localPhone: params.phone,
          purpose: params.purpose,
          code: params.code,
          message: textBody,
        }),
      });
      if (!res.ok) {
        console.warn("[sms] Gateway API failed with status:", res.status);
        return { ok: false, provider: "error" };
      }
      return { ok: true, provider: "webhook" };
    } catch (err) {
      console.warn(
        "[sms] Gateway error:",
        err instanceof Error ? err.message : "unknown"
      );
      return { ok: false, provider: "error" };
    }
  }

  // Console / development fallback
  if (process.env.NODE_ENV !== "production") {
    if (devSmsOutbox.length >= MAX_DEV_SMS) {
      devSmsOutbox.shift();
    }
    devSmsOutbox.push({
      id: crypto.randomUUID(),
      phone: params.phone,
      code: params.code,
      purpose: params.purpose,
      provider: "console",
      createdAt: new Date().toISOString(),
    });
    console.info(
      `[sms:dev] OTP sent to ${maskEgyptPhone(params.phone)} (${params.purpose}): ${params.code}`
    );
    return { ok: true, provider: "console" };
  }

  // Production with console fallback: avoid logging plaintext OTP codes to stdout
  console.info(
    `[sms] OTP dispatched via console adapter for ${maskEgyptPhone(params.phone)} (${params.purpose})`
  );
  return { ok: true, provider: "console" };
}
