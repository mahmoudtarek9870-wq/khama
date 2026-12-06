"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  Check,
  Clock,
  ExternalLink,
  FileText,
  MapPin,
  ShieldCheck,
  UserCheck,
  Wallet,
  X,
} from "lucide-react";
import type { VendorStatus } from "@prisma/client";
import { getGovernorateLabel } from "@/lib/constants";
import { getProductGenderLabel, type ProductGender } from "@/lib/gender";
import type { Locale } from "@/lib/i18n";

export interface AdminKycVendorRow {
  id: string;
  storeName: string;
  storeNameEn?: string | null;
  slug: string;
  logoUrl: string;
  status: VendorStatus;
  isVerified: boolean;
  founderName?: string | null;
  pickupGovernorate?: string | null;
  targetAudience?: string | null;
  acceptedTermsAt?: string | null;
  pickupAddress?: string | null;
  warehousePhone?: string | null;
  payoutMethod?: string | null;
  payoutAccountName?: string | null;
  payoutDestination?: string | null;
  payoutBankName?: string | null;
  kycStatus: string;
  kycNationalIdFrontUrl?: string | null;
  kycNationalIdBackUrl?: string | null;
  kycCommercialRegUrl?: string | null;
  kycTaxCardUrl?: string | null;
  kycSubmittedAt?: string | null;
  kycReviewedAt?: string | null;
  kycRejectionReason?: string | null;
  user: {
    name: string;
    email: string;
    phone: string;
  };
}

interface Props {
  vendors: AdminKycVendorRow[];
  locale: Locale;
  localize: (ar: string, en?: string | null) => string;
  showToast: (message: string, type?: "success" | "error" | "info") => void;
  onUpdated: () => Promise<void>;
}

type KycFilter =
  | "PENDING_REVIEW"
  | "REJECTED"
  | "VERIFIED"
  | "NOT_SUBMITTED"
  | "ALL";

function isRasterKey(key: string): boolean {
  return /\.(jpg|jpeg|png|webp)$/i.test(key);
}

export function AdminKycReviewPanel({
  vendors,
  locale,
  localize,
  showToast,
  onUpdated,
}: Props) {
  const isEn = locale === "en";
  const [filter, setFilter] = useState<KycFilter>("PENDING_REVIEW");
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [rejectingVendorId, setRejectingVendorId] = useState<string | null>(
    null
  );
  const [rejectionReasons, setRejectionReasons] = useState<
    Record<string, string>
  >({});

  const counts = {
    PENDING_REVIEW: vendors.filter((v) => v.kycStatus === "PENDING_REVIEW")
      .length,
    REJECTED: vendors.filter((v) => v.kycStatus === "REJECTED").length,
    VERIFIED: vendors.filter((v) => v.kycStatus === "VERIFIED").length,
    NOT_SUBMITTED: vendors.filter((v) => v.kycStatus === "NOT_SUBMITTED")
      .length,
    ALL: vendors.length,
  };

  const filtered =
    filter === "ALL"
      ? vendors
      : vendors.filter((v) => v.kycStatus === filter);

  const handleDecision = async (
    vendorId: string,
    action: "APPROVE" | "REJECT",
    reason?: string
  ) => {
    setSubmittingId(vendorId);
    try {
      const res = await fetch(`/api/admin/vendors/${vendorId}/kyc`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          ...(action === "REJECT" ? { reason } : {}),
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(
          json.error ||
            (isEn ? "Failed to update KYC decision" : "تعذر حفظ قرار التوثيق"),
          "error"
        );
        return;
      }

      setRejectingVendorId(null);
      showToast(
        action === "APPROVE"
          ? isEn
            ? "Vendor KYC approved & store activated for publishing"
            : "تم اعتماد توثيق التاجر وتفعيل نشر المنتجات بنجاح"
          : isEn
          ? "Vendor KYC rejected with note & merchant notified"
          : "تم رفض التوثيق مع السبب وإخطار التاجر بالبريد"
      );
      await onUpdated();
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold">
            {isEn
              ? "Vendor KYC & Payout Verification"
              : "مراجعة توثيق الهوية وبيانات التحصيل"}
          </h2>
          <p className="text-xs text-stone-500">
            {isEn
              ? "Inspect founder ID documents, pickup addresses, and payout methods before enabling product publishing."
              : "راجع صور البطاقة والسجل التجاري وعناوين الاستلام وطرق التحصيل قبل إتاحة نشر المنتجات للمتجر."}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              {
                key: "PENDING_REVIEW",
                label: isEn
                  ? `Pending Review (${counts.PENDING_REVIEW})`
                  : `قيد المراجعة (${counts.PENDING_REVIEW})`,
              },
              {
                key: "REJECTED",
                label: isEn
                  ? `Rejected (${counts.REJECTED})`
                  : `مرفوض (${counts.REJECTED})`,
              },
              {
                key: "VERIFIED",
                label: isEn
                  ? `Verified (${counts.VERIFIED})`
                  : `موثّق (${counts.VERIFIED})`,
              },
              {
                key: "NOT_SUBMITTED",
                label: isEn
                  ? `Not Submitted (${counts.NOT_SUBMITTED})`
                  : `غير مكتمل (${counts.NOT_SUBMITTED})`,
              },
              {
                key: "ALL",
                label: isEn ? `All (${counts.ALL})` : `الكل (${counts.ALL})`,
              },
            ] as const
          ).map((f) => (
            <button
              key={f.key}
              suppressHydrationWarning
              type="button"
              onClick={() => setFilter(f.key)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold transition cursor-pointer ${
                filter === f.key
                  ? "bg-[#141414] text-white"
                  : "bg-white border border-[#E6E0D6] text-stone-700 hover:border-[#141414]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E6E0D6] p-10 text-center text-sm text-stone-500">
          {isEn
            ? "No vendors currently match this KYC status filter."
            : "لا توجد متاجر تطابق هذا التصنيف حالياً."}
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((v) => {
            const storeName = localize(v.storeName, v.storeNameEn);
            const docs = [
              {
                label: isEn ? "National ID (Front)" : "البطاقة (أمامي)",
                key: v.kycNationalIdFrontUrl,
              },
              {
                label: isEn ? "National ID (Back)" : "البطاقة (خلفي)",
                key: v.kycNationalIdBackUrl,
              },
              {
                label: isEn ? "Commercial Register" : "السجل التجاري",
                key: v.kycCommercialRegUrl,
              },
              {
                label: isEn ? "Tax Card" : "البطاقة الضريبية",
                key: v.kycTaxCardUrl,
              },
            ].filter((d): d is { label: string; key: string } => Boolean(d.key));

            const isRejectOpen = rejectingVendorId === v.id;
            const reasonDraft = rejectionReasons[v.id] ?? "";

            return (
              <div
                key={v.id}
                className={`bg-white rounded-2xl border p-5 sm:p-6 space-y-5 ${
                  v.kycStatus === "PENDING_REVIEW"
                    ? "border-amber-400 bg-amber-50/20"
                    : "border-[#E6E0D6]"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <img
                      src={v.logoUrl}
                      alt={storeName}
                      className="w-14 h-14 rounded-2xl object-cover border border-stone-200 shrink-0"
                    />
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-extrabold text-base">{storeName}</h3>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1 ${
                            v.kycStatus === "VERIFIED"
                              ? "bg-emerald-100 text-emerald-800"
                              : v.kycStatus === "PENDING_REVIEW"
                              ? "bg-amber-100 text-amber-900"
                              : v.kycStatus === "REJECTED"
                              ? "bg-red-100 text-red-700"
                              : "bg-stone-100 text-stone-700"
                          }`}
                        >
                          {v.kycStatus === "VERIFIED" ? (
                            <BadgeCheck className="w-3 h-3" />
                          ) : v.kycStatus === "PENDING_REVIEW" ? (
                            <Clock className="w-3 h-3" />
                          ) : v.kycStatus === "REJECTED" ? (
                            <AlertTriangle className="w-3 h-3" />
                          ) : (
                            <ShieldCheck className="w-3 h-3" />
                          )}
                          <span>{v.kycStatus}</span>
                        </span>
                      </div>
                      <p className="text-xs text-stone-500">
                        <span className="font-bold text-stone-700">
                          {isEn ? "Founder:" : "المؤسس:"}{" "}
                          {v.founderName || v.user.name}
                        </span>{" "}
                        · <span dir="ltr">{v.user.email}</span> ·{" "}
                        <span dir="ltr">{v.user.phone}</span>
                        {v.targetAudience && (
                          <>
                            {" "}
                            ·{" "}
                            {getProductGenderLabel(
                              v.targetAudience as ProductGender,
                              locale
                            )}
                          </>
                        )}
                      </p>
                      {v.kycRejectionReason && (
                        <p className="text-xs font-bold text-red-700">
                          {isEn ? "Rejection Reason: " : "سبب الرفض السابق: "}
                          {v.kycRejectionReason}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Admin Approve / Reject Buttons */}
                  <div className="flex flex-wrap items-center gap-2">
                    {v.kycStatus !== "VERIFIED" && (
                      <button
                        suppressHydrationWarning
                        type="button"
                        disabled={submittingId === v.id || !v.kycNationalIdFrontUrl}
                        onClick={() => void handleDecision(v.id, "APPROVE")}
                        className="px-4 py-2 rounded-full bg-emerald-700 text-white text-xs font-extrabold hover:bg-emerald-800 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{isEn ? "Approve KYC" : "اعتماد التفعيل"}</span>
                      </button>
                    )}

                    <button
                      suppressHydrationWarning
                      type="button"
                      disabled={submittingId === v.id}
                      onClick={() =>
                        setRejectingVendorId((prev) =>
                          prev === v.id ? null : v.id
                        )
                      }
                      className="px-4 py-2 rounded-full border border-red-200 text-red-700 hover:bg-red-50 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>
                        {isEn ? "Reject with Reason" : "رفض مع سبب"}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Operational Details Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] p-3.5 space-y-1.5">
                    <div className="flex items-center gap-1.5 font-extrabold text-stone-700">
                      <MapPin className="w-3.5 h-3.5 text-[#A45A45]" />
                      <span>
                        {isEn ? "Pickup Location" : "عنوان الاستلام للشحن"}
                      </span>
                    </div>
                    <p className="font-bold text-[#141414]">
                      {v.pickupGovernorate
                        ? getGovernorateLabel(v.pickupGovernorate, locale)
                        : isEn
                        ? "Not specified"
                        : "غير محدد"}
                    </p>
                    <p className="text-stone-600">
                      {v.pickupAddress || (isEn ? "No street address submitted" : "لم يُدخل عنوان تفصيلي")}
                    </p>
                    {v.warehousePhone && (
                      <p dir="ltr" className="text-stone-500 text-start">
                        {v.warehousePhone}
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] p-3.5 space-y-1.5">
                    <div className="flex items-center gap-1.5 font-extrabold text-stone-700">
                      <Wallet className="w-3.5 h-3.5 text-[#A45A45]" />
                      <span>
                        {isEn ? "Payout Account" : "بيانات استلام المستحقات"}
                      </span>
                    </div>
                    <p className="font-bold text-[#141414]">
                      {v.payoutMethod || (isEn ? "Not configured" : "غير محدد")}
                      {v.payoutBankName ? ` (${v.payoutBankName})` : ""}
                    </p>
                    <p className="text-stone-600">
                      <UserCheck className="w-3 h-3 inline me-1 text-stone-400" />
                      {v.payoutAccountName || "—"}
                    </p>
                    <p dir="ltr" className="font-mono text-[#141414] text-start break-all">
                      {v.payoutDestination || "—"}
                    </p>
                  </div>
                </div>

                {/* Private Uploaded Documents */}
                <div className="space-y-2">
                  <p className="text-xs font-extrabold text-stone-600">
                    {isEn
                      ? "Private Uploaded KYC Documents (Admin Authorized Only):"
                      : "المستندات الخاصة المرفوعة (عرض مصرح للإدارة فقط):"}
                  </p>
                  {docs.length === 0 ? (
                    <p className="text-xs text-stone-400">
                      {isEn
                        ? "No KYC documents uploaded yet."
                        : "لم يرفع التاجر أي مستندات توثيق بعد."}
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-3">
                      {docs.map((doc) => {
                        const fileUrl = `/api/vendor/kyc/file/${encodeURIComponent(
                          doc.key
                        )}`;
                        return (
                          <div
                            key={doc.key}
                            className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] p-2.5 flex items-center gap-2.5"
                          >
                            {isRasterKey(doc.key) ? (
                              <a
                                href={fileUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="shrink-0"
                              >
                                <img
                                  src={fileUrl}
                                  alt={doc.label}
                                  className="w-12 h-12 rounded-lg object-cover border border-stone-300"
                                />
                              </a>
                            ) : (
                              <FileText className="w-8 h-8 text-[#A45A45] shrink-0" />
                            )}
                            <div className="space-y-1">
                              <p className="text-xs font-extrabold">{doc.label}</p>
                              <a
                                href={fileUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#A45A45] hover:underline"
                              >
                                <span>
                                  {isEn ? "Open Document" : "عرض المستند"}
                                </span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {isRejectOpen && (
                  <div className="rounded-2xl bg-red-50/70 border border-red-200 p-4 space-y-2.5">
                    <label className="text-xs font-extrabold text-red-800 block">
                      {isEn
                        ? "Rejection Reason (Sent to Vendor via Email & Displayed in /vendor):"
                        : "سبب الرفض (يُرسل للتاجر بالبريد ويظهر في لوحة التاجر):"}
                    </label>
                    <textarea
                      suppressHydrationWarning
                      rows={2}
                      value={reasonDraft}
                      onChange={(e) =>
                        setRejectionReasons((prev) => ({
                          ...prev,
                          [v.id]: e.target.value,
                        }))
                      }
                      placeholder={
                        isEn
                          ? "e.g., National ID front image is blurry or name does not match founder name"
                          : "مثال: صورة البطاقة غير واضحة أو اسم المستفيد غير مطابق"
                      }
                      className="w-full rounded-xl border border-red-200 bg-white p-2.5 text-xs"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        suppressHydrationWarning
                        type="button"
                        disabled={submittingId === v.id}
                        onClick={() =>
                          void handleDecision(v.id, "REJECT", reasonDraft)
                        }
                        className="px-4 py-2 rounded-full bg-red-700 text-white text-xs font-extrabold hover:bg-red-800 disabled:opacity-50 cursor-pointer"
                      >
                        {isEn ? "Confirm Rejection" : "تأكيد الرفض"}
                      </button>
                      <button
                        suppressHydrationWarning
                        type="button"
                        onClick={() => setRejectingVendorId(null)}
                        className="px-4 py-2 rounded-full border border-[#E6E0D6] bg-white text-xs font-bold cursor-pointer"
                      >
                        {isEn ? "Cancel" : "إلغاء"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
