import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export interface VendorOnboardingSnapshot {
  status: string;
  logoUrl: string | null | undefined;
  pickupGovernorate: string | null | undefined;
  pickupAddress: string | null | undefined;
  payoutMethod: string | null | undefined;
  payoutAccountName: string | null | undefined;
  payoutDestination: string | null | undefined;
  kycStatus: string;
  kycNationalIdFrontUrl?: string | null | undefined;
}

export interface VendorPublishingReadiness {
  ready: boolean;
  reason: "NOT_APPROVED" | "MISSING_OPERATIONAL_DETAILS" | "KYC_NOT_VERIFIED" | null;
  missingFields: string[];
}

export const VENDOR_ONBOARDING_SELECT = {
  id: true,
  storeName: true,
  slug: true,
  logoUrl: true,
  status: true,
  founderName: true,
  pickupGovernorate: true,
  governorate: true,
  targetAudience: true,
  acceptedTermsAt: true,
  pickupAddress: true,
  warehousePhone: true,
  payoutMethod: true,
  payoutAccountName: true,
  payoutDestination: true,
  payoutBankName: true,
  kycStatus: true,
  kycNationalIdFrontUrl: true,
  kycNationalIdBackUrl: true,
  kycCommercialRegUrl: true,
  kycTaxCardUrl: true,
  kycSubmittedAt: true,
  kycReviewedAt: true,
  kycRejectionReason: true,
} as const;

export function evaluateVendorPublishingReadiness(
  vendor: VendorOnboardingSnapshot
): VendorPublishingReadiness {
  const missingFields: string[] = [];

  if (!vendor.logoUrl?.trim()) missingFields.push("logoUrl");
  if (!vendor.pickupGovernorate?.trim()) missingFields.push("pickupGovernorate");
  if (!vendor.pickupAddress?.trim()) missingFields.push("pickupAddress");
  if (!vendor.payoutMethod?.trim()) missingFields.push("payoutMethod");
  if (!vendor.payoutAccountName?.trim()) missingFields.push("payoutAccountName");
  if (!vendor.payoutDestination?.trim()) missingFields.push("payoutDestination");

  if (vendor.status !== "APPROVED") {
    return {
      ready: false,
      reason: "NOT_APPROVED",
      missingFields,
    };
  }

  if (missingFields.length > 0) {
    return {
      ready: false,
      reason: "MISSING_OPERATIONAL_DETAILS",
      missingFields,
    };
  }

  if (vendor.kycStatus !== "VERIFIED") {
    return {
      ready: false,
      reason: "KYC_NOT_VERIFIED",
      missingFields,
    };
  }

  return {
    ready: true,
    reason: null,
    missingFields: [],
  };
}

export function maskPayoutDestination(raw: string | null | undefined): string {
  const val = raw?.trim() ?? "";
  if (!val) return "";
  if (val.includes("@")) {
    const [local, domain] = val.split("@");
    const visible = local.slice(0, Math.min(2, local.length));
    return `${visible}***@${domain}`;
  }
  if (val.length <= 6) return "***";
  return `${val.slice(0, 3)}****${val.slice(-4)}`;
}

export async function assertVendorCanPublish(
  vendorId: string
): Promise<NextResponse | null> {
  const vendorDetails = await prisma.vendor.findUnique({
    where: { id: vendorId },
    select: VENDOR_ONBOARDING_SELECT,
  });
  if (!vendorDetails) {
    return NextResponse.json({ error: "المتجر غير موجود" }, { status: 404 });
  }

  const readiness = evaluateVendorPublishingReadiness(vendorDetails);
  if (!readiness.ready) {
    const message =
      readiness.reason === "KYC_NOT_VERIFIED" &&
      vendorDetails.kycStatus === "PENDING_REVIEW"
        ? "مستندات التوثيق قيد المراجعة من إدارة مرسال حالياً، ويمكنك نشر المنتجات فور اعتمادها."
        : readiness.reason === "KYC_NOT_VERIFIED" &&
          vendorDetails.kycStatus === "REJECTED"
        ? "تم رفض مستندات التوثيق السابقة. يرجى تحديث بيانات التوثيق والتحصيل من تبويب (التفعيل والتحصيل)."
        : "يرجى استكمال بيانات التفعيل والاستلام والتحصيل وتوثيق الهوية من تبويب (التفعيل والتحصيل) قبل نشر منتجات جديدة.";
    return NextResponse.json(
      {
        error: message,
        code: "VENDOR_ONBOARDING_INCOMPLETE",
        kycStatus: vendorDetails.kycStatus,
        missingFields: readiness.missingFields,
      },
      { status: 403 }
    );
  }

  return null;
}
