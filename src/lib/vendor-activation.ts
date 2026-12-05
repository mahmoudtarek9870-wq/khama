import { prisma } from "@/lib/prisma";
import { generateOpaqueAuthToken } from "@/lib/auth";
import { resolveAppBaseUrl, sendVendorActivationEmail } from "@/lib/mailer";

const VENDOR_ACTIVATION_TTL_MS = 72 * 60 * 60 * 1000;

export async function issueAndSendVendorActivation(params: {
  vendorId: string;
  request?: Request;
  locale?: "ar" | "en";
}): Promise<{ ok: boolean; provider: string; error?: string }> {
  const vendor = await prisma.vendor.findUnique({
    where: { id: params.vendorId },
    select: {
      id: true,
      storeName: true,
      status: true,
      userId: true,
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          isActive: true,
          mustSetPassword: true,
        },
      },
    },
  });

  if (!vendor || !vendor.user.isActive) {
    return { ok: false, provider: "error", error: "المتجر أو المالك غير موجود" };
  }

  if (vendor.status !== "APPROVED") {
    return {
      ok: false,
      provider: "error",
      error: "يجب اعتماد المتجر أولاً قبل إرسال رابط التفعيل",
    };
  }

  const { rawToken, tokenHash } = generateOpaqueAuthToken();
  const now = new Date();
  const expiresAt = new Date(Date.now() + VENDOR_ACTIVATION_TTL_MS);

  await prisma.$transaction(async (tx) => {
    await tx.authToken.updateMany({
      where: {
        userId: vendor.userId,
        purpose: "VENDOR_ACTIVATION",
        usedAt: null,
      },
      data: { usedAt: now },
    });

    await tx.authToken.create({
      data: {
        userId: vendor.userId,
        purpose: "VENDOR_ACTIVATION",
        tokenHash,
        expiresAt,
      },
    });
  });

  const baseUrl = resolveAppBaseUrl(params.request);
  const activationUrl = `${baseUrl}/auth/reset-password?token=${encodeURIComponent(
    rawToken
  )}&mode=activate`;

  const result = await sendVendorActivationEmail({
    to: vendor.user.email,
    storeName: vendor.storeName,
    ownerName: vendor.user.name,
    activationUrl,
    locale: params.locale,
  });

  return result;
}
