import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, hashPassword } from "@/lib/auth";
import { buildBrandAssetUrl } from "@/lib/garment-svg";
import { getDefaultCommissionRate } from "@/lib/constants";
import { assertSameOrigin } from "@/lib/http";
import {
  readKycSidecarOwner,
  resolveSafeKycFile,
} from "@/lib/kyc-storage";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { generateAsciiSlug } from "@/lib/slugs";
import { vendorApplySchema } from "@/lib/validations";

export async function POST(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const applyLimit = checkRateLimit({
      key: `vendor-apply:${getClientIp(request)}`,
      limit: 10,
      windowMs: 15 * 60 * 1000,
      message: "تم تجاوز الحد المسموح لتقديم طلبات المتاجر مؤقتاً",
    });
    if (applyLimit.response) return applyLimit.response;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "صيغة البيانات غير صالحة" },
        { status: 400 }
      );
    }
    const parsed = vendorApplySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات الطلب غير مكتملة" },
        { status: 400 }
      );
    }

    const currentUser = await getCurrentUser();
    const data = parsed.data;

    // Validate ownership if KYC keys are attached with application (IDOR defense)
    const attachedKycKeys = [
      data.kycNationalIdFrontUrl,
      data.kycNationalIdBackUrl,
    ].filter((k): k is string => Boolean(k));

    if (attachedKycKeys.length > 0) {
      if (!currentUser) {
        return NextResponse.json(
          { error: "يجب تسجيل الدخول لإرفاق مستندات التوثيق مع الطلب" },
          { status: 401 }
        );
      }
      for (const kycKey of attachedKycKeys) {
        const resolved = resolveSafeKycFile(kycKey);
        const owner = resolved ? await readKycSidecarOwner(resolved.key) : null;
        if (!owner || owner.ownerUserId !== currentUser.id) {
          return NextResponse.json(
            { error: "أحد مستندات التوثيق المرفقة لا يخص حسابك الحالي" },
            { status: 403 }
          );
        }
      }
    }
    const slug = generateAsciiSlug({
      englishText: data.storeNameEn,
      primaryText: data.storeName,
      fallbackPrefix: "brand",
    });

    const email = data.email.toLowerCase();

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      if (!currentUser || currentUser.id !== existingUser.id) {
        return NextResponse.json(
          {
            error:
              "هذا البريد الإلكتروني مسجل بالفعل — يرجى تسجيل الدخول به أولاً أو استخدام بريد آخر",
          },
          { status: 409 }
        );
      }

      const existingVendor = await prisma.vendor.findUnique({
        where: { userId: existingUser.id },
      });
      if (existingVendor) {
        return NextResponse.json(
          { error: "يوجد طلب براند مسجل بهذا البريد الإلكتروني بالفعل" },
          { status: 409 }
        );
      }
    }

    const acceptedTermsAt = new Date();

    const vendor = await prisma.$transaction(async (tx) => {
      const owner =
        existingUser ??
        (await tx.user.create({
          data: {
            name: data.ownerName,
            email,
            phone: data.phone,
            passwordHash: hashPassword(crypto.randomBytes(24).toString("hex")),
            role: "VENDOR",
            mustSetPassword: true,
          },
        }));

      if (
        existingUser &&
        currentUser?.id === existingUser.id &&
        existingUser.role === "CUSTOMER"
      ) {
        await tx.user.update({
          where: { id: existingUser.id },
          data: { role: "VENDOR" },
        });
      }

      return tx.vendor.create({
        data: {
          userId: owner.id,
          storeName: data.storeName,
          storeNameEn: data.storeNameEn ?? null,
          slug,
          logoUrl: buildBrandAssetUrl({
            kind: "logo",
            name: data.storeName,
            bg: "#18181B",
            fg: "#FAF8F5",
          }),
          coverUrl: buildBrandAssetUrl({
            kind: "cover",
            name: data.storeName,
            subtitle: "EMERGING EGYPTIAN BRAND",
            bg: "#27272A",
            fg: "#FAF8F5",
          }),
          bio: data.bio,
          returnPolicy: data.returnPolicy,
          socialHandle: data.socialHandle,
          founderName: data.ownerName,
          pickupGovernorate: data.pickupGovernorate,
          governorate: data.pickupGovernorate,
          targetAudience: data.targetAudience,
          acceptedTermsAt,
          kycStatus: data.kycNationalIdFrontUrl ? "PENDING_REVIEW" : "NOT_SUBMITTED",
          kycNationalIdFrontUrl: data.kycNationalIdFrontUrl ?? null,
          kycNationalIdBackUrl: data.kycNationalIdBackUrl ?? null,
          kycSubmittedAt: data.kycNationalIdFrontUrl ? new Date() : null,
          commissionRate: getDefaultCommissionRate(),
          telegramLinkToken: `khm_${crypto.randomBytes(8).toString("hex")}`,
          freeShippingThreshold: 1500,
          status: "PENDING",
          isVerified: false,
        },
      });
    });

    return NextResponse.json(
      {
        vendor: {
          id: vendor.id,
          storeName: vendor.storeName,
          slug: vendor.slug,
          status: vendor.status,
          pickupGovernorate: vendor.pickupGovernorate,
          targetAudience: vendor.targetAudience,
        },
        message: "تم استلام طلب انضمام متجرك بنجاح! سيقوم فريق مرسال بمراجعته قريباً.",
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "حدث خطأ أثناء إرسال الطلب، حاول مرة أخرى" },
      { status: 500 }
    );
  }
}
