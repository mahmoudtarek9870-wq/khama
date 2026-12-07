import { parseSocialHandle } from "@/lib/social";

export interface VendorVerificationChecklistInput {
  status: string;
  kycNationalIdFrontUrl: string | null | undefined;
  logoUrl: string | null | undefined;
  bio: string | null | undefined;
  socialHandle: string | null | undefined;
  activeProductsCount?: number;
}

export interface VendorVerificationReadiness {
  hasKycFront: boolean;
  hasLogo: boolean;
  hasBio: boolean;
  hasLogoAndBio: boolean;
  parsedSocial: ReturnType<typeof parseSocialHandle>;
  hasValidSocial: boolean;
  activeProductsCount: number;
  hasMinimumProducts: boolean;
  canVerify: boolean;
  blockReason: string | null;
}

export function canGrantVerifiedBadge(vendor: {
  status: string;
  kycNationalIdFrontUrl: string | null | undefined;
}): { ok: true } | { ok: false; reason: string } {
  if (vendor.status !== "APPROVED") {
    return {
      ok: false,
      reason: "يجب اعتماد وتفعيل المتجر أولاً قبل منحه شارة «متجر موثوق».",
    };
  }
  if (!vendor.kycNationalIdFrontUrl || !vendor.kycNationalIdFrontUrl.trim()) {
    return {
      ok: false,
      reason:
        "لا يمكن منح شارة «متجر موثوق» قبل رفع صورة وجه البطاقة الشخصية (KYC) للمتجر.",
    };
  }
  return { ok: true };
}

export function getVendorVerificationReadiness(
  input: VendorVerificationChecklistInput
): VendorVerificationReadiness {
  const hasKycFront = Boolean(
    input.kycNationalIdFrontUrl && input.kycNationalIdFrontUrl.trim()
  );
  const hasLogo = Boolean(input.logoUrl && input.logoUrl.trim());
  const hasBio = Boolean(input.bio && input.bio.trim());
  const hasLogoAndBio = hasLogo && hasBio;
  const parsedSocial = parseSocialHandle(input.socialHandle);
  const hasValidSocial = parsedSocial !== null;
  const activeProductsCount = Math.max(0, input.activeProductsCount ?? 0);
  const hasMinimumProducts = activeProductsCount >= 3;
  const eligibility = canGrantVerifiedBadge(input);

  return {
    hasKycFront,
    hasLogo,
    hasBio,
    hasLogoAndBio,
    parsedSocial,
    hasValidSocial,
    activeProductsCount,
    hasMinimumProducts,
    canVerify: eligibility.ok,
    blockReason: eligibility.ok ? null : eligibility.reason,
  };
}
