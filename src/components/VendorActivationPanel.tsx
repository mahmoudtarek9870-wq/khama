"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Lock,
  MapPin,
  ShieldCheck,
  Upload,
  Wallet,
} from "lucide-react";
import { GOVERNORATES, type GovernorateKey } from "@/lib/constants";
import type { Locale } from "@/lib/i18n";

export interface VendorOnboardingData {
  id: string;
  storeName: string;
  logoUrl: string;
  status: string;
  pickupGovernorate: string | null;
  pickupAddress: string | null;
  warehousePhone: string | null;
  payoutMethod: string | null;
  payoutAccountName: string | null;
  payoutDestination: string | null;
  payoutBankName: string | null;
  kycStatus: string;
  kycNationalIdFrontUrl: string | null;
  kycNationalIdBackUrl: string | null;
  kycCommercialRegUrl: string | null;
  kycTaxCardUrl: string | null;
  kycSubmittedAt: string | null;
  kycReviewedAt: string | null;
  kycRejectionReason: string | null;
}

interface Props {
  vendor: VendorOnboardingData;
  locale: Locale;
  showToast: (message: string, type?: "success" | "error" | "info") => void;
  onSaved: () => Promise<void>;
}

type PayoutMethodOption = "INSTAPAY" | "MOBILE_WALLET" | "BANK_TRANSFER";
type KycDocField =
  | "kycNationalIdFrontUrl"
  | "kycNationalIdBackUrl"
  | "kycCommercialRegUrl"
  | "kycTaxCardUrl";

function maskPayoutPreview(raw: string): string {
  const val = raw.trim();
  if (!val) return "";
  if (val.includes("@")) {
    const [local, domain] = val.split("@");
    return `${local.slice(0, Math.min(2, local.length))}***@${domain}`;
  }
  if (val.length <= 6) return "***";
  return `${val.slice(0, 3)}****${val.slice(-4)}`;
}

export function VendorActivationPanel({
  vendor,
  locale,
  showToast,
  onSaved,
}: Props) {
  const isEn = locale === "en";

  const [logoUrl, setLogoUrl] = useState(vendor.logoUrl);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const [pickupGovernorate, setPickupGovernorate] = useState<GovernorateKey>(
    (vendor.pickupGovernorate as GovernorateKey) || "Cairo"
  );
  const [pickupAddress, setPickupAddress] = useState(vendor.pickupAddress ?? "");
  const [warehousePhone, setWarehousePhone] = useState(
    vendor.warehousePhone ?? ""
  );

  const [payoutMethod, setPayoutMethod] = useState<PayoutMethodOption>(
    (vendor.payoutMethod as PayoutMethodOption) || "INSTAPAY"
  );
  const [payoutAccountName, setPayoutAccountName] = useState(
    vendor.payoutAccountName ?? ""
  );
  const [payoutDestination, setPayoutDestination] = useState(
    vendor.payoutDestination ?? ""
  );
  const [payoutBankName, setPayoutBankName] = useState(
    vendor.payoutBankName ?? ""
  );
  const [editingDestination, setEditingDestination] = useState(
    !vendor.payoutDestination
  );

  const [kycFront, setKycFront] = useState<string | null>(
    vendor.kycNationalIdFrontUrl
  );
  const [kycBack, setKycBack] = useState<string | null>(
    vendor.kycNationalIdBackUrl
  );
  const [kycCommercial, setKycCommercial] = useState<string | null>(
    vendor.kycCommercialRegUrl
  );
  const [kycTaxCard, setKycTaxCard] = useState<string | null>(
    vendor.kycTaxCardUrl
  );
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploadingLogo(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("purpose", "asset");
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const json = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !json.url) {
        showToast(
          json.error || (isEn ? "Failed to upload logo" : "تعذر رفع شعار المتجر"),
          "error"
        );
        return;
      }
      setLogoUrl(json.url);
      showToast(
        isEn
          ? "Logo uploaded — click Save & Submit to apply"
          : "تم رفع الشعار بنجاح — اضغط حفظ وإرسال لتثبيته"
      );
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleUploadKycDoc = async (
    docType: "national_id_front" | "national_id_back" | "commercial_reg" | "tax_card",
    field: KycDocField,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploadingField(field);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("docType", docType);
      const res = await fetch("/api/vendor/kyc/upload", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as { key?: string; error?: string };
      if (!res.ok || !json.key) {
        showToast(
          json.error ||
            (isEn ? "Failed to upload document" : "تعذر رفع مستند التوثيق"),
          "error"
        );
        return;
      }
      if (field === "kycNationalIdFrontUrl") setKycFront(json.key);
      if (field === "kycNationalIdBackUrl") setKycBack(json.key);
      if (field === "kycCommercialRegUrl") setKycCommercial(json.key);
      if (field === "kycTaxCardUrl") setKycTaxCard(json.key);
      showToast(
        isEn
          ? "Document uploaded privately — save & submit below when ready"
          : "تم رفع المستند في الخزنة الخاصة — اضغط حفظ وإرسال بالأسفل عند الانتهاء"
      );
    } finally {
      setUploadingField(null);
    }
  };

  const handleSubmitOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kycFront) {
      showToast(
        isEn
          ? "National ID (Front) is required before submitting"
          : "صورة البطاقة الشخصية (الوجه الأمامي) مطلوبة قبل الإرسال",
        "error"
      );
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/vendor/onboarding", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          logoUrl,
          pickupGovernorate,
          pickupAddress,
          warehousePhone: warehousePhone.trim() || null,
          payoutMethod,
          payoutAccountName,
          payoutDestination,
          payoutBankName:
            payoutMethod === "BANK_TRANSFER"
              ? payoutBankName.trim() || null
              : null,
          kycNationalIdFrontUrl: kycFront,
          kycNationalIdBackUrl: kycBack,
          kycCommercialRegUrl: kycCommercial,
          kycTaxCardUrl: kycTaxCard,
          submitForReview: true,
        }),
      });
      const json = (await res.json()) as {
        onboarding?: { kycStatus: string };
        error?: string;
      };
      if (!res.ok) {
        showToast(
          json.error ||
            (isEn ? "Unable to save activation details" : "تعذر حفظ بيانات التفعيل"),
          "error"
        );
        return;
      }

      setEditingDestination(false);
      await onSaved();
      showToast(
        json.onboarding?.kycStatus === "VERIFIED"
          ? isEn
            ? "Activation & payout details updated"
            : "تم تحديث بيانات الاستلام والتحصيل بنجاح"
          : isEn
          ? "Activation details submitted for Admin review"
          : "تم إرسال بيانات التفعيل والتوثيق للمراجعة بنجاح"
      );
    } finally {
      setSaving(false);
    }
  };

  const kycRows: Array<{
    docType: "national_id_front" | "national_id_back" | "commercial_reg" | "tax_card";
    field: KycDocField;
    title: string;
    hint: string;
    required?: boolean;
    value: string | null;
  }> = [
    {
      docType: "national_id_front",
      field: "kycNationalIdFrontUrl",
      title: isEn
        ? "National ID — Front *"
        : "البطاقة الشخصية — الوجه الأمامي *",
      hint: isEn ? "Required for store founder" : "مطلوبة لصاحب/مسؤول المتجر",
      required: true,
      value: kycFront,
    },
    {
      docType: "national_id_back",
      field: "kycNationalIdBackUrl",
      title: isEn
        ? "National ID — Back (Optional)"
        : "البطاقة الشخصية — الوجه الخلفي (اختياري)",
      hint: isEn ? "JPG, PNG, WEBP, PDF" : "JPG, PNG, WEBP أو PDF",
      value: kycBack,
    },
    {
      docType: "commercial_reg",
      field: "kycCommercialRegUrl",
      title: isEn
        ? "Commercial Register (Optional)"
        : "السجل التجاري (اختياري للشركات)",
      hint: isEn ? "Optional for registered companies" : "اختياري للكيانات المسجلة",
      value: kycCommercial,
    },
    {
      docType: "tax_card",
      field: "kycTaxCardUrl",
      title: isEn
        ? "Tax Card (Optional)"
        : "البطاقة الضريبية (اختياري للشركات)",
      hint: isEn ? "Optional for registered companies" : "اختياري للكيانات المسجلة",
      value: kycTaxCard,
    },
  ];

  return (
    <form onSubmit={handleSubmitOnboarding} className="space-y-6">
      {/* Status Summary Header */}
      <div className="bg-white rounded-3xl border border-[#E6E0D6] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-extrabold">
              {isEn
                ? "Store Activation, Payouts & Verification (KYC)"
                : "استكمال تفعيل المتجر والتحصيل وتوثيق الهوية"}
            </h2>
            <span
              className={`px-3 py-1 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 ${
                vendor.kycStatus === "VERIFIED"
                  ? "bg-emerald-100 text-emerald-800"
                  : vendor.kycStatus === "PENDING_REVIEW"
                  ? "bg-amber-100 text-amber-900"
                  : vendor.kycStatus === "REJECTED"
                  ? "bg-red-100 text-red-700"
                  : "bg-stone-100 text-stone-700"
              }`}
            >
              {vendor.kycStatus === "VERIFIED" ? (
                <>
                  <BadgeCheck className="w-3.5 h-3.5" />
                  <span>{isEn ? "Verified & Ready" : "موثّق وجاهز للنشر"}</span>
                </>
              ) : vendor.kycStatus === "PENDING_REVIEW" ? (
                <>
                  <Clock className="w-3.5 h-3.5" />
                  <span>{isEn ? "Under Review" : "قيد مراجعة الإدارة"}</span>
                </>
              ) : vendor.kycStatus === "REJECTED" ? (
                <>
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>{isEn ? "Action Required (Rejected)" : "مرفوض — يلزم التعديل"}</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{isEn ? "Action Required" : "مطلوب استكمال البيانات"}</span>
                </>
              )}
            </span>
          </div>
          <p className="text-xs text-stone-500">
            {isEn
              ? "Complete store logo, courier pickup address, payout destination, and founder ID verification to unlock live product publishing."
              : "استكمل شعار المتجر، عنوان استلام الشحنات، بيانات استلام الأرباح، وصورة البطاقة الشخصية لفتح إمكانية نشر المنتجات مباشرة."}
          </p>
          {vendor.kycStatus === "REJECTED" && vendor.kycRejectionReason && (
            <div className="mt-2 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2 text-xs font-bold text-red-700">
              {isEn ? "Admin Note: " : "سبب الملاحظة من الإدارة: "}
              {vendor.kycRejectionReason}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card 1: Store Logo */}
        <div className="bg-white rounded-3xl border border-[#E6E0D6] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-[#A45A45]" />
            <h3 className="text-base font-extrabold">
              {isEn ? "1. Store Identity & Logo" : "١. هوية المتجر والشعار"}
            </h3>
          </div>
          <div className="flex items-center gap-4">
            <img
              src={logoUrl}
              alt={vendor.storeName}
              className="w-20 h-20 rounded-2xl object-cover border border-[#E6E0D6] shrink-0"
            />
            <div className="space-y-2 flex-1">
              <p className="text-xs text-stone-500">
                {isEn
                  ? "Displayed on your public store header, product cards, and brand directory (JPG, PNG, or WEBP)."
                  : "يظهر شعار المتجر للعملاء في صفحة المتجر والبطاقات (JPG أو PNG أو WEBP، بحد أقصى 5 ميجا)."}
              </p>
              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#E6E0D6] bg-[#FAF8F5] hover:border-[#141414] text-xs font-extrabold cursor-pointer transition">
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {uploadingLogo
                    ? isEn
                      ? "Uploading Logo..."
                      : "جاري رفع الشعار..."
                    : isEn
                    ? "Upload New Logo"
                    : "رفع شعار المتجر"}
                </span>
                <input
                  suppressHydrationWarning
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleUploadLogo}
                  disabled={uploadingLogo}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Card 2: Courier Pickup Details */}
        <div className="bg-white rounded-3xl border border-[#E6E0D6] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <MapPin className="w-5 h-5 text-[#A45A45]" />
            <h3 className="text-base font-extrabold">
              {isEn ? "2. Courier Pickup Details" : "٢. عنوان الاستلام لشحن الطلبات"}
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-600 block">
                {isEn ? "Pickup Governorate *" : "محافظة الاستلام *"}
              </label>
              <select
                suppressHydrationWarning
                required
                value={pickupGovernorate}
                onChange={(e) =>
                  setPickupGovernorate(e.target.value as GovernorateKey)
                }
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3 py-2.5 text-sm"
              >
                {GOVERNORATES.map((g) => (
                  <option key={g.key} value={g.key}>
                    {isEn ? g.labelEn : g.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-600 block">
                {isEn
                  ? "Warehouse / Pickup Phone (Optional)"
                  : "رقم موبايل المخزن للاستلام (اختياري)"}
              </label>
              <input
                suppressHydrationWarning
                type="tel"
                dir="ltr"
                value={warehousePhone}
                onChange={(e) => setWarehousePhone(e.target.value)}
                placeholder="01001234567"
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3 py-2.5 text-sm text-start"
              />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold text-stone-600 block">
              {isEn
                ? "Detailed Pickup Address (Street, Building, Floor) *"
                : "العنوان التفصيلي للمخزن / نقطة تسليم المندوب *"}
            </label>
            <textarea
              suppressHydrationWarning
              rows={2}
              required
              minLength={8}
              value={pickupAddress}
              onChange={(e) => setPickupAddress(e.target.value)}
              placeholder={
                isEn
                  ? "e.g., 14 Kasr El Nil St, 2nd Floor, Apt 4, Downtown Cairo"
                  : "مثال: 14 شارع قصر النيل، الدور الثاني، شقة 4، وسط البلد"
              }
              className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] p-3 text-sm"
            />
          </div>
        </div>

        {/* Card 3: Payout Destination Details */}
        <div className="bg-white rounded-3xl border border-[#E6E0D6] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Wallet className="w-5 h-5 text-[#A45A45]" />
            <h3 className="text-base font-extrabold">
              {isEn ? "3. Payout & Settlement Details" : "٣. بيانات استلام المستحقات"}
            </h3>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-stone-600 block">
              {isEn ? "Preferred Payout Method *" : "وسيلة استلام الأرباح *"}
            </label>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  {
                    value: "INSTAPAY",
                    label: isEn ? "InstaPay" : "إنستاباي (InstaPay)",
                  },
                  {
                    value: "MOBILE_WALLET",
                    label: isEn
                      ? "Mobile Wallet (Vodafone Cash / etc.)"
                      : "محفظة إلكترونية (فودافون كاش وغيرها)",
                  },
                  {
                    value: "BANK_TRANSFER",
                    label: isEn ? "Bank Transfer (IBAN)" : "تحويل بنكي (IBAN)",
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  suppressHydrationWarning
                  type="button"
                  onClick={() => {
                    setPayoutMethod(opt.value);
                    setEditingDestination(true);
                  }}
                  className={`px-3.5 py-2 rounded-full text-xs font-extrabold border transition cursor-pointer ${
                    payoutMethod === opt.value
                      ? "bg-[#141414] text-white border-[#141414]"
                      : "bg-[#FAF8F5] text-stone-700 border-[#E6E0D6] hover:border-[#141414]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold text-stone-600 block">
              {isEn ? "Beneficiary Full Name *" : "اسم المستفيد الثلاثي *"}
            </label>
            <input
              suppressHydrationWarning
              type="text"
              required
              minLength={3}
              value={payoutAccountName}
              onChange={(e) => setPayoutAccountName(e.target.value)}
              placeholder={
                isEn ? "e.g., Ali Mahmoud Hassan" : "مثال: علي محمود حسن"
              }
              className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3 py-2.5 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-stone-600 block">
                {payoutMethod === "INSTAPAY"
                  ? isEn
                    ? "InstaPay Address or Linked Mobile *"
                    : "عنوان InstaPay أو رقم الموبايل المرتبط *"
                  : payoutMethod === "MOBILE_WALLET"
                  ? isEn
                    ? "Egyptian Mobile Wallet Number *"
                    : "رقم المحفظة الإلكترونية المصرية *"
                  : isEn
                  ? "Egyptian IBAN (EG + 27 digits) *"
                  : "رقم الحساب البنكي الدولي IBAN (يبدأ بـ EG) *"}
              </label>
              {vendor.payoutDestination && !editingDestination && (
                <button
                  suppressHydrationWarning
                  type="button"
                  onClick={() => setEditingDestination(true)}
                  className="text-[11px] font-extrabold text-[#A45A45] hover:underline cursor-pointer"
                >
                  {isEn ? "Edit Destination" : "تعديل البيانات"}
                </button>
              )}
            </div>

            {!editingDestination && vendor.payoutDestination ? (
              <div className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm font-mono flex items-center justify-between">
                <span dir="ltr">{maskPayoutPreview(payoutDestination)}</span>
                <span className="text-[11px] font-sans font-bold text-emerald-700">
                  {isEn ? "Saved securely" : "محفوظ بأمان"}
                </span>
              </div>
            ) : (
              <input
                suppressHydrationWarning
                type="text"
                required
                dir="ltr"
                value={payoutDestination}
                onChange={(e) => setPayoutDestination(e.target.value)}
                placeholder={
                  payoutMethod === "INSTAPAY"
                    ? "yourbrand@instapay or 01012345678"
                    : payoutMethod === "MOBILE_WALLET"
                    ? "01012345678"
                    : "EG380019000500000000263180002"
                }
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3 py-2.5 text-sm font-mono text-start"
              />
            )}
          </div>

          {payoutMethod === "BANK_TRANSFER" && (
            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-600 block">
                {isEn ? "Bank Name (Optional)" : "اسم البنك (اختياري)"}
              </label>
              <input
                suppressHydrationWarning
                type="text"
                value={payoutBankName}
                onChange={(e) => setPayoutBankName(e.target.value)}
                placeholder={isEn ? "e.g., CIB / NBE / Banque Misr" : "مثال: البنك التجاري الدولي CIB / الأهلي"}
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3 py-2.5 text-sm"
              />
            </div>
          )}
        </div>

        {/* Card 4: Private KYC Identity Documents */}
        <div className="bg-white rounded-3xl border border-[#E6E0D6] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#A45A45]" />
            <h3 className="text-base font-extrabold">
              {isEn ? "4. Private Identity Verification (KYC)" : "٤. توثيق الهوية (سري وخاص)"}
            </h3>
          </div>

          <div className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-3 flex items-start gap-2.5 text-xs text-stone-600">
            <Lock className="w-4 h-4 text-[#A45A45] shrink-0 mt-0.5" />
            <span>
              {isEn
                ? "Your ID & tax documents are stored in encrypted/private storage outside public URLs and can only be viewed by your account and authorized MERSAL review admins."
                : "تُحفظ مستندات البطاقة والسجل التجاري في مجلد خاص معزول تماماً عن الروابط العامة ولا يطلع عليها سوى حسابك وفريق المراجعة المختص فقط."}
            </span>
          </div>

          <div className="space-y-3">
            {kycRows.map((row) => (
              <div
                key={row.field}
                className="rounded-2xl border border-[#E6E0D6] bg-[#FAF8F5] p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold">
                    <FileText className="w-3.5 h-3.5 text-[#A45A45]" />
                    <span>{row.title}</span>
                  </div>
                  <p className="text-[11px] text-stone-500">{row.hint}</p>
                </div>

                <div className="flex items-center gap-2">
                  {row.value && (
                    <a
                      href={`/api/vendor/kyc/file/${encodeURIComponent(row.value)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-full border border-emerald-300 bg-emerald-50 text-emerald-800 text-[11px] font-extrabold inline-flex items-center gap-1 hover:bg-emerald-100 transition"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      <span>{isEn ? "Preview File" : "معاينة المستند"}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#141414] text-white text-[11px] font-extrabold hover:bg-[#A45A45] transition cursor-pointer">
                    <Upload className="w-3 h-3" />
                    <span>
                      {uploadingField === row.field
                        ? isEn
                          ? "Uploading..."
                          : "جاري الرفع..."
                        : row.value
                        ? isEn
                          ? "Replace"
                          : "استبدال"
                        : isEn
                        ? "Upload"
                        : "رفع"}
                    </span>
                    <input
                      suppressHydrationWarning
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      disabled={uploadingField === row.field}
                      onChange={(e) => handleUploadKycDoc(row.docType, row.field, e)}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 bg-white rounded-2xl border border-[#E6E0D6] p-5">
        <p className="text-xs text-stone-600">
          {vendor.kycStatus === "VERIFIED"
            ? isEn
              ? "Updating payout details records a security audit event while keeping your store verified."
              : "أي تعديل في بيانات التحصيل يتم تسجيله في سجل التدقيق الأمني مع بقاء حالة توثيق متجرك سارية."
            : isEn
            ? "Once submitted, the MERSAL team reviews your verification documents and notifies you by email."
            : "فور الإرسال ستراجع إدارة مرسال بياناتك ومستندات التوثيق وإبلاغك عبر البريد الإلكتروني."}
        </p>
        <button
          suppressHydrationWarning
          type="submit"
          disabled={saving || Boolean(uploadingField) || uploadingLogo}
          className="px-7 py-3 rounded-full bg-[#141414] text-white text-sm font-extrabold hover:bg-[#A45A45] disabled:opacity-50 transition cursor-pointer"
        >
          {saving
            ? isEn
              ? "Saving & Submitting..."
              : "جاري الحفظ والإرسال..."
            : vendor.kycStatus === "VERIFIED"
            ? isEn
              ? "Save Operational & Payout Settings"
              : "حفظ بيانات الاستلام والتحصيل"
            : isEn
            ? "Save & Submit for Verification"
            : "حفظ وإرسال للمراجعة والتفعيل"}
        </button>
      </div>
    </form>
  );
}
