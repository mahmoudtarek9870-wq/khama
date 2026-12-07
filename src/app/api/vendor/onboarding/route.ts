import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireVendorSession } from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import {
  normalizePayoutDestination,
  vendorOnboardingSchema,
} from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";
import {
  readKycSidecarOwner,
  resolveSafeKycFile,
} from "@/lib/kyc-storage";
import {
  evaluateVendorPublishingReadiness,
  maskPayoutDestination,
  VENDOR_ONBOARDING_SELECT,
} from "@/lib/vendor-onboarding";

async function verifyVendorKycKeyOwnership(params: {
  key: string | null | undefined;
  vendorId: string;
  userId: string;
  existingKeys: ReadonlySet<string>;
}): Promise<boolean> {
  if (!params.key) return true;
  if (params.existingKeys.has(params.key)) return true;

  const resolved = resolveSafeKycFile(params.key);
  if (!resolved) return false;
  const sidecarOwner = await readKycSidecarOwner(resolved.key);
  if (!sidecarOwner) return false;
  return (
    sidecarOwner.vendorId === params.vendorId ||
    sidecarOwner.ownerUserId === params.userId
  );
}

export async function GET() {
  try {
    const auth = await requireVendorSession();
    if (!auth.user) return auth.errorResponse;

    const vendor = await prisma.vendor.findUnique({
      where: { id: auth.vendor.id },
      select: VENDOR_ONBOARDING_SELECT,
    });
    if (!vendor) {
      return NextResponse.json({ error: "البراند غير موجود" }, { status: 404 });
    }

    return NextResponse.json({
      onboarding: vendor,
      readiness: evaluateVendorPublishingReadiness(vendor),
    });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحميل بيانات التفعيل والتحصيل" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireVendorSession();
    if (!auth.user) return auth.errorResponse;

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;

    const parsed = vendorOnboardingSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات التفعيل غير صالحة" },
        { status: 400 }
      );
    }

    const existing = await prisma.vendor.findUnique({
      where: { id: auth.vendor.id },
      select: VENDOR_ONBOARDING_SELECT,
    });
    if (!existing) {
      return NextResponse.json({ error: "البراند غير موجود" }, { status: 404 });
    }
    if (existing.status === "SUSPENDED") {
      return NextResponse.json(
        { error: "هذا المتجر موقوف حالياً ولا يمكن تعديل بياناته" },
        { status: 403 }
      );
    }

    const data = parsed.data;
    const existingKeys = new Set(
      [
        existing.kycNationalIdFrontUrl,
        existing.kycNationalIdBackUrl,
        existing.kycCommercialRegUrl,
        existing.kycTaxCardUrl,
      ].filter((v): v is string => Boolean(v))
    );

    // Prevent attaching another user's/vendor's KYC document keys (IDOR defense)
    const keyChecks = await Promise.all([
      verifyVendorKycKeyOwnership({
        key: data.kycNationalIdFrontUrl,
        vendorId: existing.id,
        userId: auth.user.id,
        existingKeys,
      }),
      verifyVendorKycKeyOwnership({
        key: data.kycNationalIdBackUrl,
        vendorId: existing.id,
        userId: auth.user.id,
        existingKeys,
      }),
      verifyVendorKycKeyOwnership({
        key: data.kycCommercialRegUrl,
        vendorId: existing.id,
        userId: auth.user.id,
        existingKeys,
      }),
      verifyVendorKycKeyOwnership({
        key: data.kycTaxCardUrl,
        vendorId: existing.id,
        userId: auth.user.id,
        existingKeys,
      }),
    ]);

    if (keyChecks.some((ok) => !ok)) {
      return NextResponse.json(
        { error: "أحد مستندات التوثيق المرفقة لا يخص هذا المتجر" },
        { status: 403 }
      );
    }

    const nextFront =
      data.kycNationalIdFrontUrl !== undefined
        ? data.kycNationalIdFrontUrl
        : existing.kycNationalIdFrontUrl;
    const nextBack =
      data.kycNationalIdBackUrl !== undefined
        ? data.kycNationalIdBackUrl
        : existing.kycNationalIdBackUrl;
    const nextCommercial =
      data.kycCommercialRegUrl !== undefined
        ? data.kycCommercialRegUrl
        : existing.kycCommercialRegUrl;
    const nextTaxCard =
      data.kycTaxCardUrl !== undefined
        ? data.kycTaxCardUrl
        : existing.kycTaxCardUrl;

    if (data.submitForReview && !nextFront) {
      return NextResponse.json(
        {
          error:
            "صورة البطاقة الشخصية (الوجه الأمامي) مطلوبة لإرسال طلب التوثيق",
        },
        { status: 400 }
      );
    }

    const normalizedDestination = normalizePayoutDestination(
      data.payoutMethod,
      data.payoutDestination
    );
    if (!normalizedDestination) {
      return NextResponse.json(
        { error: "بيانات حساب التحصيل غير صالحة" },
        { status: 400 }
      );
    }

    const kycDocsChanged =
      nextFront !== existing.kycNationalIdFrontUrl ||
      nextBack !== existing.kycNationalIdBackUrl ||
      nextCommercial !== existing.kycCommercialRegUrl ||
      nextTaxCard !== existing.kycTaxCardUrl;

    const payoutChanged =
      data.payoutMethod !== existing.payoutMethod ||
      data.payoutAccountName !== existing.payoutAccountName ||
      normalizedDestination !== existing.payoutDestination ||
      (data.payoutBankName ?? null) !== (existing.payoutBankName ?? null);

    let nextKycStatus = existing.kycStatus;
    let nextSubmittedAt = existing.kycSubmittedAt;
    let nextReviewedAt = existing.kycReviewedAt;
    let nextRejectionReason = existing.kycRejectionReason;

    const now = new Date();
    if (kycDocsChanged) {
      nextKycStatus = "PENDING_REVIEW";
      nextSubmittedAt = now;
      nextReviewedAt = null;
      nextRejectionReason = null;
    } else if (data.submitForReview && existing.kycStatus !== "VERIFIED") {
      nextKycStatus = "PENDING_REVIEW";
      nextSubmittedAt = existing.kycSubmittedAt ?? now;
      nextReviewedAt = null;
      nextRejectionReason = null;
    }

    const updated = await prisma.vendor.update({
      where: { id: existing.id },
      data: {
        logoUrl: data.logoUrl,
        pickupGovernorate: data.pickupGovernorate,
        governorate: data.pickupGovernorate,
        pickupAddress: data.pickupAddress,
        warehousePhone: data.warehousePhone ?? null,
        payoutMethod: data.payoutMethod,
        payoutAccountName: data.payoutAccountName,
        payoutDestination: normalizedDestination,
        payoutBankName:
          data.payoutMethod === "BANK_TRANSFER"
            ? data.payoutBankName ?? null
            : null,
        kycNationalIdFrontUrl: nextFront,
        kycNationalIdBackUrl: nextBack,
        kycCommercialRegUrl: nextCommercial,
        kycTaxCardUrl: nextTaxCard,
        kycStatus: nextKycStatus,
        kycSubmittedAt: nextSubmittedAt,
        kycReviewedAt: nextReviewedAt,
        kycRejectionReason: nextRejectionReason,
      },
      select: VENDOR_ONBOARDING_SELECT,
    });

    if (payoutChanged) {
      await recordAuditLog({
        actorId: auth.user.id,
        actorRole: auth.user.role,
        action: "VENDOR_PAYOUT_UPDATED",
        targetType: "Vendor",
        targetId: existing.id,
        request,
        metadata: {
          previousMethod: existing.payoutMethod,
          payoutMethod: updated.payoutMethod,
          payoutDestinationMasked: maskPayoutDestination(updated.payoutDestination),
          kycStatus: updated.kycStatus,
        },
      });
    }

    if (kycDocsChanged || (data.submitForReview && existing.kycStatus !== "VERIFIED")) {
      await recordAuditLog({
        actorId: auth.user.id,
        actorRole: auth.user.role,
        action: "VENDOR_KYC_SUBMITTED",
        targetType: "Vendor",
        targetId: existing.id,
        request,
        metadata: {
          kycStatus: updated.kycStatus,
          hasNationalIdBack: Boolean(updated.kycNationalIdBackUrl),
          hasCommercialReg: Boolean(updated.kycCommercialRegUrl),
          hasTaxCard: Boolean(updated.kycTaxCardUrl),
        },
      });
    }

    return NextResponse.json({
      onboarding: updated,
      readiness: evaluateVendorPublishingReadiness(updated),
    });
  } catch {
    return NextResponse.json(
      { error: "تعذر حفظ بيانات التفعيل والتحصيل" },
      { status: 500 }
    );
  }
}
