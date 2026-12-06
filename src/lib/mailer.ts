import crypto from "node:crypto";

export interface DevOutboxMessage {
  id: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  createdAt: string;
}

const MAX_DEV_OUTBOX = 50;
const devEmailOutbox: DevOutboxMessage[] = [];

export function getDevEmailOutboxForTests(): DevOutboxMessage[] {
  return process.env.NODE_ENV === "production" ? [] : [...devEmailOutbox];
}

export function clearDevEmailOutboxForTests(): void {
  devEmailOutbox.length = 0;
}

export function escapeEmailHtml(input: string): string {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

export function resolveAppBaseUrl(request?: Request): string {
  const configured =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.APP_BASE_URL?.trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return `${parsed.protocol}//${parsed.host}`;
      }
    } catch {
      // fall through
    }
  }

  if (request) {
    const rawHost =
      request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
      request.headers.get("host")?.trim() ||
      "";
    if (/^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(rawHost)) {
      const protoHeader =
        request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase() ?? "";
      const proto =
        protoHeader === "https" || protoHeader === "http"
          ? protoHeader
          : rawHost.startsWith("localhost") || rawHost.startsWith("127.0.0.1")
          ? "http"
          : "https";
      return `${proto}://${rawHost}`;
    }
  }

  const vercelHost =
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() ||
    process.env.VERCEL_URL?.trim();
  if (vercelHost && /^[a-zA-Z0-9.-]+$/.test(vercelHost)) {
    return `https://${vercelHost}`;
  }

  return "http://127.0.0.1:3000";
}

export interface SendTransactionalEmailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export async function sendTransactionalEmail(
  input: SendTransactionalEmailInput
): Promise<{ ok: boolean; provider: "resend" | "dev-outbox" | "error" }> {
  const cleanTo = sanitizeHeaderValue(input.to);
  const cleanSubject = sanitizeHeaderValue(input.subject);

  if (!cleanTo || !cleanTo.includes("@")) {
    return { ok: false, provider: "error" };
  }

  const resendKey = process.env.RESEND_API_KEY?.trim();
  const fromAddress = sanitizeHeaderValue(
    process.env.MAIL_FROM?.trim() ||
      process.env.EMAIL_FROM?.trim() ||
      "MERSAL <onboarding@resend.dev>"
  );

  if (resendKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [cleanTo],
          subject: cleanSubject,
          html: input.html,
          text: input.text,
        }),
      });
      if (!res.ok) {
        console.warn("[mailer] Resend API returned non-OK status:", res.status);
        return { ok: false, provider: "error" };
      }
      return { ok: true, provider: "resend" };
    } catch (err) {
      console.warn(
        "[mailer] Resend request error:",
        err instanceof Error ? err.message : "unknown"
      );
      return { ok: false, provider: "error" };
    }
  }

  if (process.env.NODE_ENV !== "production") {
    if (devEmailOutbox.length >= MAX_DEV_OUTBOX) {
      devEmailOutbox.shift();
    }
    devEmailOutbox.push({
      id: crypto.randomUUID(),
      to: cleanTo,
      subject: cleanSubject,
      html: input.html,
      text: input.text,
      createdAt: new Date().toISOString(),
    });
    console.info(`[mailer:dev] Queued email to ${cleanTo} (${cleanSubject})`);
    return { ok: true, provider: "dev-outbox" };
  }

  // Production without RESEND_API_KEY configured: fail softly without logging sensitive tokens
  console.warn(
    `[mailer] RESEND_API_KEY missing in production; skipped email delivery for subject "${cleanSubject}"`
  );
  return { ok: false, provider: "error" };
}

export async function sendPasswordResetEmail(params: {
  to: string;
  name: string;
  resetUrl: string;
  locale?: "ar" | "en";
}) {
  const isEn = params.locale === "en";
  const safeName = escapeEmailHtml(params.name || (isEn ? "there" : "بك"));
  const safeUrl = escapeEmailHtml(params.resetUrl);

  const subject = isEn
    ? "MERSAL — Reset Your Password"
    : "مرسال | MERSAL — إعادة تعيين كلمة المرور";

  const html = `
<!doctype html>
<html dir="${isEn ? "ltr" : "rtl"}" lang="${isEn ? "en" : "ar"}">
  <body style="font-family:Arial,sans-serif;background:#FAF8F5;color:#141414;padding:24px;">
    <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #E6E0D6;border-radius:16px;padding:28px;">
      <p style="font-size:12px;letter-spacing:1.5px;font-weight:bold;color:#A45A45;margin:0 0 12px;">MERSAL | مرسال</p>
      <h1 style="font-size:20px;margin:0 0 12px;">${
        isEn ? `Hello ${safeName},` : `أهلاً ${safeName}،`
      }</h1>
      <p style="font-size:14px;line-height:1.6;color:#44403C;margin:0 0 20px;">
        ${
          isEn
            ? "We received a request to reset your MERSAL account password. Click the button below within 30 minutes to choose a new password."
            : "تلقينا طلباً لإعادة تعيين كلمة مرور حسابك في مرسال. اضغط على الزر التالي خلال 30 دقيقة لتعيين كلمة مرور جديدة."
        }
      </p>
      <a href="${safeUrl}" style="display:inline-block;background:#141414;color:#ffffff;text-decoration:none;font-weight:bold;font-size:14px;padding:12px 24px;border-radius:999px;">
        ${isEn ? "Reset Password" : "إعادة تعيين كلمة المرور"}
      </a>
      <p style="font-size:12px;color:#78716C;margin:20px 0 0;">
        ${
          isEn
            ? "If you did not request this, you can safely ignore this email."
            : "إذا لم تطلب هذا التغيير، يمكنك تجاهل هذه الرسالة بأمان."
        }
      </p>
    </div>
  </body>
</html>`.trim();

  const text = isEn
    ? `Hello ${params.name},\nReset your MERSAL password within 30 minutes: ${params.resetUrl}`
    : `أهلاً ${params.name}،\nلإعادة تعيين كلمة مرورك في مرسال خلال 30 دقيقة افتح الرابط التالي:\n${params.resetUrl}`;

  return sendTransactionalEmail({
    to: params.to,
    subject,
    html,
    text,
  });
}

export async function sendEmailVerificationOtp(params: {
  to: string;
  name: string;
  code: string;
  locale?: "ar" | "en";
}) {
  const isEn = params.locale === "en";
  const safeName = escapeEmailHtml(params.name || (isEn ? "there" : "بك"));
  const safeCode = escapeEmailHtml(params.code);

  const subject = isEn
    ? "MERSAL — Verify Your Email Address"
    : "مرسال | MERSAL — كود تأكيد البريد الإلكتروني";

  const html = `
<!doctype html>
<html dir="${isEn ? "ltr" : "rtl"}" lang="${isEn ? "en" : "ar"}">
  <body style="font-family:Arial,sans-serif;background:#FAF8F5;color:#141414;padding:24px;">
    <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #E6E0D6;border-radius:16px;padding:28px;">
      <p style="font-size:12px;letter-spacing:1.5px;font-weight:bold;color:#A45A45;margin:0 0 12px;">MERSAL | مرسال</p>
      <h1 style="font-size:20px;margin:0 0 12px;">${
        isEn ? `Welcome, ${safeName}!` : `أهلاً بك يا ${safeName} في مرسال!`
      }</h1>
      <p style="font-size:14px;line-height:1.6;color:#44403C;margin:0 0 20px;">
        ${
          isEn
            ? "Use the 6-digit verification code below within 10 minutes to verify your email address and activate your MERSAL account:"
            : "استخدم كود التحقق التالي المكون من 6 أرقام خلال 10 دقائق لتأكيد بريدك الإلكتروني وتفعيل حسابك في مرسال:"
        }
      </p>
      <div style="background:#FAF8F5;border:1px solid #E6E0D6;border-radius:12px;padding:16px;text-align:center;font-family:monospace;font-size:28px;font-weight:bold;letter-spacing:6px;color:#141414;">
        ${safeCode}
      </div>
      <p style="font-size:12px;color:#78716C;margin:20px 0 0;">
        ${
          isEn
            ? "If you did not create an account on MERSAL, please ignore this message."
            : "إذا لم تقم بإنشاء حساب في مرسال، يمكنك تجاهل هذه الرسالة بأمان."
        }
      </p>
    </div>
  </body>
</html>`.trim();

  const text = isEn
    ? `Welcome ${params.name},\nYour MERSAL email verification code (valid 10 minutes): ${params.code}`
    : `أهلاً بك يا ${params.name}،\nكود تأكيد بريدك الإلكتروني في مرسال (صالح لمدة 10 دقائق): ${params.code}`;

  return sendTransactionalEmail({
    to: params.to,
    subject,
    html,
    text,
  });
}

export async function sendVendorActivationEmail(params: {
  to: string;
  storeName: string;
  ownerName: string;
  activationUrl: string;
  locale?: "ar" | "en";
}) {
  const isEn = params.locale === "en";
  const safeStore = escapeEmailHtml(params.storeName);
  const safeOwner = escapeEmailHtml(params.ownerName || params.storeName);
  const safeUrl = escapeEmailHtml(params.activationUrl);

  const subject = isEn
    ? `MERSAL — Your Store "${sanitizeHeaderValue(params.storeName)}" Is Approved! Set Your Password`
    : `مرسال | MERSAL — تمت الموافقة على متجر "${sanitizeHeaderValue(params.storeName)}"! فعّل حسابك الآن`;

  const html = `
<!doctype html>
<html dir="${isEn ? "ltr" : "rtl"}" lang="${isEn ? "en" : "ar"}">
  <body style="font-family:Arial,sans-serif;background:#FAF8F5;color:#141414;padding:24px;">
    <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #E6E0D6;border-radius:16px;padding:28px;">
      <p style="font-size:12px;letter-spacing:1.5px;font-weight:bold;color:#A45A45;margin:0 0 12px;">MERSAL PARTNERS | شركاء مرسال</p>
      <h1 style="font-size:20px;margin:0 0 12px;">${
        isEn ? `Congratulations, ${safeOwner}!` : `مبروك يا ${safeOwner}!`
      }</h1>
      <p style="font-size:14px;line-height:1.6;color:#44403C;margin:0 0 20px;">
        ${
          isEn
            ? `Your store <strong>${safeStore}</strong> has been approved on MERSAL. Set your account password within 72 hours to access your Vendor Dashboard.`
            : `تم اعتماد متجرك <strong>${safeStore}</strong> على منصة مرسال بنجاح. اضغط على الزر التالي خلال 72 ساعة لتعيين كلمة المرور والدخول إلى لوحة التاجر.`
        }
      </p>
      <a href="${safeUrl}" style="display:inline-block;background:#141414;color:#ffffff;text-decoration:none;font-weight:bold;font-size:14px;padding:12px 24px;border-radius:999px;">
        ${isEn ? "Activate Vendor Account" : "تفعيل حساب التاجر"}
      </a>
    </div>
  </body>
</html>`.trim();

  const text = isEn
    ? `Your store "${params.storeName}" is approved on MERSAL! Set your password within 72 hours: ${params.activationUrl}`
    : `مبروك! تم اعتماد متجرك "${params.storeName}" على مرسال. عيّن كلمة مرورك خلال 72 ساعة عبر الرابط:\n${params.activationUrl}`;

  return sendTransactionalEmail({
    to: params.to,
    subject,
    html,
    text,
  });
}

export async function sendVendorKycStatusEmail(params: {
  to: string;
  storeName: string;
  ownerName: string;
  decision: "APPROVE" | "REJECT";
  reason?: string | null;
  portalUrl: string;
  locale?: "ar" | "en";
}) {
  const isEn = params.locale === "en";
  const isApproved = params.decision === "APPROVE";
  const safeStore = escapeEmailHtml(params.storeName);
  const safeOwner = escapeEmailHtml(params.ownerName || params.storeName);
  const safeReason = params.reason ? escapeEmailHtml(params.reason) : "";
  const safeUrl = escapeEmailHtml(params.portalUrl);

  const subject = isEn
    ? isApproved
      ? `MERSAL — Verification Approved for "${sanitizeHeaderValue(params.storeName)}"`
      : `MERSAL — Verification Needs Updates for "${sanitizeHeaderValue(params.storeName)}"`
    : isApproved
    ? `مرسال | MERSAL — تم اعتماد توثيق متجر "${sanitizeHeaderValue(params.storeName)}" بنجاح`
    : `مرسال | MERSAL — مطلوب تعديل في بيانات توثيق متجر "${sanitizeHeaderValue(params.storeName)}"`;

  const bodyCopy = isEn
    ? isApproved
      ? `Your identity verification and payout setup for <strong>${safeStore}</strong> are approved. You can now publish live products in your Vendor Dashboard.`
      : `Your verification submission for <strong>${safeStore}</strong> needs updates before activation.${safeReason ? `<br/><br/><strong>Admin note:</strong> ${safeReason}` : ""}`
    : isApproved
    ? `تمت مراجعة واعتماد مستندات التوثيق وبيانات التحصيل لمتجرك <strong>${safeStore}</strong> بنجاح. يمكنك الآن نشر المنتجات وإدارة المبيعات مباشرة من لوحة التاجر.`
    : `تحتاج بيانات توثيق الهوية لمتجرك <strong>${safeStore}</strong> إلى تعديل قبل التفعيل.${safeReason ? `<br/><br/><strong>سبب الملاحظة:</strong> ${safeReason}` : ""}`;

  const html = `
<!doctype html>
<html dir="${isEn ? "ltr" : "rtl"}" lang="${isEn ? "en" : "ar"}">
  <body style="font-family:Arial,sans-serif;background:#FAF8F5;color:#141414;padding:24px;">
    <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #E6E0D6;border-radius:16px;padding:28px;">
      <p style="font-size:12px;letter-spacing:1.5px;font-weight:bold;color:#A45A45;margin:0 0 12px;">MERSAL PARTNERS | شركاء مرسال</p>
      <h1 style="font-size:20px;margin:0 0 12px;">${
        isEn ? `Hello ${safeOwner},` : `أهلاً ${safeOwner}،`
      }</h1>
      <p style="font-size:14px;line-height:1.6;color:#44403C;margin:0 0 20px;">${bodyCopy}</p>
      <a href="${safeUrl}" style="display:inline-block;background:#141414;color:#ffffff;text-decoration:none;font-weight:bold;font-size:14px;padding:12px 24px;border-radius:999px;">
        ${isEn ? "Open Vendor Dashboard" : "فتح لوحة التاجر"}
      </a>
    </div>
  </body>
</html>`.trim();

  const text = isEn
    ? `${isApproved ? "Verification approved" : "Verification requires updates"} for ${params.storeName}.${params.reason ? ` Note: ${params.reason}` : ""} ${params.portalUrl}`
    : `${isApproved ? "تم اعتماد التوثيق" : "يرجى تحديث بيانات التوثيق"} لمتجر ${params.storeName}.${params.reason ? ` السبب: ${params.reason}` : ""}\n${params.portalUrl}`;

  return sendTransactionalEmail({
    to: params.to,
    subject,
    html,
    text,
  });
}
