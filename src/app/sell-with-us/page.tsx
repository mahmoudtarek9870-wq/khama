"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckCircle2, ExternalLink, Lock, ShieldCheck, Sparkles, Store, Upload } from "lucide-react";
import { useAuthCart } from "@/components/AuthCartProvider";
import { useLocale } from "@/components/I18nProvider";
import { GOVERNORATES, type GovernorateKey } from "@/lib/constants";

const DEFAULT_POLICY_AR =
  "استبدال أو استرجاع مجاني خلال 14 يوم من الاستلام مع وجود التاج الأصلي.";
const DEFAULT_POLICY_EN =
  "Free exchange or return within 14 days of delivery with original tags attached.";

type TargetAudience = "MEN" | "WOMEN" | "UNISEX";

export default function SellWithUsPage() {
  const { user, showToast, refreshUser } = useAuthCart();
  const { locale } = useLocale();
  const isEn = locale === "en";

  const [storeName, setStoreName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [pickupGovernorate, setPickupGovernorate] =
    useState<GovernorateKey | "">("Cairo");
  const [targetAudience, setTargetAudience] =
    useState<TargetAudience>("UNISEX");
  const [socialHandle, setSocialHandle] = useState("");
  const [bio, setBio] = useState("");
  const [returnPolicy, setReturnPolicy] = useState("");
  const [kycFrontKey, setKycFrontKey] = useState<string | null>(null);
  const [kycBackKey, setKycBackKey] = useState<string | null>(null);
  const [uploadingKycField, setUploadingKycField] = useState<"front" | "back" | null>(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [policyTouched, setPolicyTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submittedVendor, setSubmittedVendor] = useState<{
    storeName: string;
    slug: string;
  } | null>(null);

  const displayedReturnPolicy = policyTouched
    ? returnPolicy
    : isEn
      ? DEFAULT_POLICY_EN
      : DEFAULT_POLICY_AR;

  const handleUploadNationalId = async (
    side: "front" | "back",
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploadingKycField(side);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("docType", side === "front" ? "national_id_front" : "national_id_back");
      const res = await fetch("/api/vendor/kyc/upload", {
        method: "POST",
        body: fd,
      });
      const data = (await res.json()) as { key?: string; error?: string };
      if (!res.ok || !data.key) {
        showToast(
          data.error ||
            (isEn ? "Failed to upload National ID" : "تعذر رفع صورة البطاقة"),
          "error"
        );
        return;
      }
      if (side === "front") setKycFrontKey(data.key);
      else setKycBackKey(data.key);
      showToast(
        isEn
          ? "National ID uploaded privately & encrypted"
          : "تم رفع صورة البطاقة في الخزنة الخاصة بأمان"
      );
    } catch {
      showToast(
        isEn ? "Error uploading document" : "حدث خطأ أثناء رفع المستند",
        "error"
      );
    } finally {
      setUploadingKycField(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pickupGovernorate) {
      showToast(
        isEn ? "Please select pickup governorate" : "يرجى اختيار المحافظة",
        "error"
      );
      return;
    }
    if (!acceptedTerms) {
      showToast(
        isEn
          ? "Please accept MERSAL Merchant Terms & 10% commission"
          : "يجب الموافقة على شروط تجار مرسال ونسبة العمولة (10%)",
        "error"
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/vendors/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeName,
          ownerName,
          email,
          phone,
          pickupGovernorate,
          targetAudience,
          socialHandle,
          bio,
          returnPolicy: displayedReturnPolicy,
          kycNationalIdFrontUrl: kycFrontKey,
          kycNationalIdBackUrl: kycBackKey,
          acceptedTerms,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(
          data.error || (isEn ? "Unable to submit application" : "تعذر إرسال الطلب"),
          "error"
        );
        return;
      }

      setSubmittedVendor(data.vendor);
      await refreshUser();
      showToast(
        isEn
          ? "Your store application has been submitted!"
          : "تم إرسال طلب فتح متجرك بنجاح!"
      );
    } catch {
      showToast(
        isEn ? "An error occurred while submitting" : "حدث خطأ أثناء إرسال الطلب",
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-10">
      <div className="rounded-3xl bg-[#141414] text-[#FAF8F5] p-8 sm:p-12 space-y-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-xs font-bold text-[#D99B52]">
          <Sparkles className="w-3.5 h-3.5" />
          <span>{isEn ? "MERSAL PARTNERS" : "شراكة المتاجر المصرية"}</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold">
          {isEn ? "Sell Your Brand on MERSAL" : "انضم كمتجر على منصة مرسال"}
        </h1>
        <p className="text-sm sm:text-base text-stone-300 max-w-2xl leading-relaxed">
          {isEn
            ? "Submit your local apparel brand for review by the MERSAL team. Once approved, you immediately get your own storefront page and dashboard to manage inventory, orders, and promo codes."
            : "قدّم طلب تسجيل متجرك المحلي ليتم مراجعته من فريق مرسال. بعد الموافقة تحصل فوراً على صفحة متجر مستقلة ولوحة تحكم لإدارة المخزون، الطلبات، وأكواد الخصم."}
        </p>
      </div>

      {submittedVendor ? (
        <div className="bg-white rounded-3xl border border-[#E6E0D6] p-8 sm:p-12 text-center space-y-5">
          <CheckCircle2 className="w-12 h-12 text-emerald-700 mx-auto" />
          <h2 className="text-2xl font-extrabold">
            {isEn
              ? `Application received for "${submittedVendor.storeName}"`
              : `تم استلام طلب متجر "${submittedVendor.storeName}"`}
          </h2>
          <p className="text-sm text-stone-600 max-w-lg mx-auto leading-relaxed">
            {isEn ? (
              <>
                Your store application is now saved with status{" "}
                <strong>PENDING</strong>. The MERSAL team will review it and
                email you an activation link upon approval so you can complete
                payout setup and identity verification in the Vendor Dashboard.
              </>
            ) : (
              <>
                تم تسجيل طلبك بنجاح بحالة <strong>قيد المراجعة</strong>. سيقوم
                فريق مرسال بمراجعة الطلب وإرسال رسالة تأكيد ورابط التفعيل على
                بريدك الإلكتروني فور الموافقة لاستكمال بيانات التحصيل والتوثيق
                عبر لوحة التاجر.
              </>
            )}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            {user?.role === "ADMIN" ? (
              <Link
                href="/admin"
                className="px-6 py-3 rounded-full bg-[#141414] text-white text-sm font-bold hover:bg-[#A45A45] transition"
              >
                {isEn
                  ? "Review Application in Admin"
                  : "مراجعة الطلب في لوحة الإدارة"}
              </Link>
            ) : user && (user.role === "VENDOR" || user.hasVendorAccess) ? (
              <Link
                href="/vendor"
                className="px-6 py-3 rounded-full bg-[#141414] text-white text-sm font-bold hover:bg-[#A45A45] transition"
              >
                {isEn ? "Open Vendor Dashboard" : "فتح لوحة التاجر"}
              </Link>
            ) : (
              <Link
                href="/shop"
                className="px-6 py-3 rounded-full bg-[#141414] text-white text-sm font-bold hover:bg-[#A45A45] transition"
              >
                {isEn ? "Explore Store Catalog" : "تصفح المنتجات"}
              </Link>
            )}
            <Link
              href="/"
              className="px-6 py-3 rounded-full border border-[#E6E0D6] text-sm font-bold hover:border-[#141414] transition"
            >
              {isEn ? "Back to Home" : "العودة للرئيسية"}
            </Link>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-3xl border border-[#E6E0D6] p-6 sm:p-10 space-y-6"
        >
          <div className="flex items-center gap-2.5 pb-4 border-b border-stone-100">
            <Store className="w-5 h-5 text-[#A45A45]" />
            <h2 className="text-xl font-extrabold">
              {isEn ? "Store & Contact Details" : "بيانات المتجر والتواصل"}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-600 block">
                {isEn ? "Store Name *" : "اسم المتجر *"}
              </label>
              <input
                suppressHydrationWarning
                type="text"
                required
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder={isEn ? "e.g., Zamalek Studio" : "مثال: زمالك ستوديو"}
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm focus:outline-none focus:border-[#141414]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-600 block">
                {isEn
                  ? "Instagram or TikTok Handle *"
                  : "حساب إنستجرام أو تيك توك *"}
              </label>
              <input
                suppressHydrationWarning
                type="text"
                required
                dir="ltr"
                value={socialHandle}
                onChange={(e) => setSocialHandle(e.target.value)}
                placeholder="@zamalek.studio"
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm text-start focus:outline-none focus:border-[#141414]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-600 block">
                {isEn ? "Mobile / WhatsApp Number *" : "رقم الموبايل / واتساب *"}
              </label>
              <input
                suppressHydrationWarning
                type="tel"
                required
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01001234567"
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm text-start focus:outline-none focus:border-[#141414]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-600 block">
                {isEn ? "Email Address *" : "البريد الإلكتروني *"}
              </label>
              <input
                suppressHydrationWarning
                type="email"
                required
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="hello@yourbrand.eg"
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm text-start focus:outline-none focus:border-[#141414]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-600 block">
                {isEn
                  ? "Founder / Responsible Person Name *"
                  : "اسم المؤسس / المسؤول *"}
              </label>
              <input
                suppressHydrationWarning
                type="text"
                required
                minLength={3}
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder={isEn ? "e.g., Ali Mahmoud" : "مثال: علي محمود"}
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm focus:outline-none focus:border-[#141414]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-600 block">
                {isEn ? "Governorate / Pickup Area *" : "المحافظة / المنطقة *"}
              </label>
              <select
                suppressHydrationWarning
                required
                value={pickupGovernorate}
                onChange={(e) =>
                  setPickupGovernorate(e.target.value as GovernorateKey | "")
                }
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm focus:outline-none focus:border-[#141414]"
              >
                <option value="" disabled>
                  {isEn ? "Select governorate" : "اختر المحافظة"}
                </option>
                {GOVERNORATES.map((g) => (
                  <option key={g.key} value={g.key}>
                    {isEn ? g.labelEn : g.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold text-stone-600 block">
              {isEn
                ? "Target Products Audience *"
                : "نوع المنتجات المستهدفة *"}
            </label>
            <div
              role="radiogroup"
              aria-label={
                isEn
                  ? "Target Products Audience"
                  : "نوع المنتجات المستهدفة"
              }
              className="inline-flex flex-wrap gap-2"
            >
              {(
                [
                  {
                    value: "MEN",
                    label: isEn ? "Men" : "رجالي",
                  },
                  {
                    value: "WOMEN",
                    label: isEn ? "Women" : "حريمي",
                  },
                  {
                    value: "UNISEX",
                    label: isEn ? "Unisex" : "للجنسين",
                  },
                ] as const
              ).map((opt) => {
                const active = targetAudience === opt.value;
                return (
                  <button
                    key={opt.value}
                    suppressHydrationWarning
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setTargetAudience(opt.value)}
                    className={`px-4 py-2 rounded-full text-xs font-extrabold border transition cursor-pointer ${
                      active
                        ? "bg-[#141414] text-white border-[#141414]"
                        : "bg-[#FAF8F5] text-stone-700 border-[#E6E0D6] hover:border-[#141414]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-stone-600 block">
              {isEn
                ? "About Your Store & Egyptian Fabrics *"
                : "نبذة عن المتجر والخامات التي تقدمها *"}
            </label>
            <textarea
              suppressHydrationWarning
              rows={3}
              required
              minLength={10}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder={
                isEn
                  ? "Tell us your brand story, apparel style, and the Egyptian fabrics & weights you craft with..."
                  : "احكِ قصة متجرك، نوع القطع، وأوزان الأقمشة المصرية التي تستخدمونها..."
              }
              className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] p-3.5 text-sm focus:outline-none focus:border-[#141414]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-stone-600 block">
              {isEn
                ? "Store Exchange & Return Policy *"
                : "سياسة الاستبدال والاسترجاع الخاصة بالمتجر *"}
            </label>
            <textarea
              suppressHydrationWarning
              rows={2}
              required
              minLength={8}
              value={displayedReturnPolicy}
              onChange={(e) => {
                setPolicyTouched(true);
                setReturnPolicy(e.target.value);
              }}
              className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] p-3.5 text-sm focus:outline-none focus:border-[#141414]"
            />
          </div>

          <div className="rounded-2xl border border-[#E6E0D6] bg-[#FAF8F5] p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#A45A45]" aria-hidden="true" />
                <h3 className="text-xs sm:text-sm font-extrabold text-[#141414]">
                  {isEn
                    ? "Founder National ID Upload (Private & Encrypted)"
                    : "صورة البطاقة الشخصية للمؤسس (تُحفظ بسرية تامة)"}
                </h3>
              </div>
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-white border border-[#E6E0D6] text-stone-600">
                {isEn ? "Private Vault · Admin Only" : "خزنة خاصة · للإدارة فقط"}
              </span>
            </div>

            {user ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  [
                    {
                      side: "front" as const,
                      keyVal: kycFrontKey,
                      label: isEn
                        ? "National ID — Front"
                        : "البطاقة الشخصية (الوجه الأمامي)",
                    },
                    {
                      side: "back" as const,
                      keyVal: kycBackKey,
                      label: isEn
                        ? "National ID — Back (Optional)"
                        : "البطاقة الشخصية (الوجه الخلفي - اختياري)",
                    },
                  ] as const
                ).map((item) => (
                  <div
                    key={item.side}
                    className="rounded-xl border border-[#E6E0D6] bg-white p-3 space-y-2"
                  >
                    <p className="text-xs font-extrabold text-[#141414]">
                      {item.label}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#141414] text-white text-[11px] font-bold hover:bg-[#A45A45] transition cursor-pointer">
                        <Upload className="w-3 h-3" aria-hidden="true" />
                        <span>
                          {uploadingKycField === item.side
                            ? isEn
                              ? "Uploading..."
                              : "جاري الرفع..."
                            : item.keyVal
                            ? isEn
                              ? "Replace File"
                              : "استبدال الملف"
                            : isEn
                            ? "Upload Image / PDF"
                            : "رفع صورة أو PDF"}
                        </span>
                        <input
                          suppressHydrationWarning
                          type="file"
                          accept="image/jpeg,image/png,image/webp,application/pdf"
                          disabled={uploadingKycField !== null}
                          onChange={(e) => void handleUploadNationalId(item.side, e)}
                          className="hidden"
                        />
                      </label>
                      {item.keyVal && (
                        <a
                          href={`/api/vendor/kyc/file/${item.keyVal}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:underline"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{isEn ? "View uploaded ID" : "معاينة المرفق"}</span>
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-stone-600 leading-relaxed">
                {isEn ? (
                  <>
                    To attach your National ID right now,{" "}
                    <Link href="/auth" className="font-extrabold text-[#A45A45] underline">
                      sign in first
                    </Link>
                    — or submit your store application now and upload your ID inside your Vendor Dashboard later.
                  </>
                ) : (
                  <>
                    لإرفاق صورة البطاقة مع الطلب الآن يرجى{" "}
                    <Link href="/auth" className="font-extrabold text-[#A45A45] underline">
                      تسجيل الدخول أولاً
                    </Link>{" "}
                    — أو يمكنك إرسال الطلب الآن ورفع البطاقة لاحقاً من لوحة التاجر.
                  </>
                )}
              </p>
            )}
          </div>

          <div className="flex items-start gap-3 rounded-2xl border border-[#E6E0D6] bg-[#FAF8F5] p-4">
            <input
              suppressHydrationWarning
              id="vendor-accept-terms"
              type="checkbox"
              required
              checked={acceptedTerms}
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[#141414] cursor-pointer shrink-0"
            />
            <label
              htmlFor="vendor-accept-terms"
              className="text-xs font-bold text-[#141414] leading-relaxed cursor-pointer"
            >
              {isEn ? (
                <>
                  I agree to the{" "}
                  <Link
                    href="/terms"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#A45A45] underline hover:opacity-80"
                  >
                    Terms of Service
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#A45A45] underline hover:opacity-80"
                  >
                    Privacy Policy
                  </Link>{" "}
                  (including MERSAL merchant commission terms of 10% on sales).
                </>
              ) : (
                <>
                  أوافق على{" "}
                  <Link
                    href="/terms"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#A45A45] underline hover:opacity-80"
                  >
                    الشروط والأحكام
                  </Link>{" "}
                  و{" "}
                  <Link
                    href="/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#A45A45] underline hover:opacity-80"
                  >
                    سياسة الخصوصية
                  </Link>{" "}
                  (بما في ذلك شروط تجار مرسال ونسبة العمولة 10% من قيمة المبيعات).
                </>
              )}
            </label>
          </div>

          <div className="space-y-2.5">
            <button
              suppressHydrationWarning
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto px-8 py-4 rounded-full bg-[#141414] text-white font-extrabold text-sm hover:bg-[#A45A45] disabled:opacity-50 transition cursor-pointer"
            >
              {submitting
                ? isEn
                  ? "Submitting Application..."
                  : "جاري إرسال الطلب..."
                : isEn
                  ? "Submit Store Application"
                  : "إرسال طلب فتح المتجر"}
            </button>
            <p className="text-xs text-stone-500 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#A45A45] shrink-0" />
              <span>
                {isEn
                  ? "Once approved, you will securely complete pickup, payout, and ID verification inside your Vendor Dashboard."
                  : "بعد الموافقة على متجرك، هتكمّل بيانات الاستلام والتحصيل وتوثيق الهوية بأمان من جوه لوحة التاجر."}
              </span>
            </p>
          </div>
        </form>
      )}
    </div>
  );
}
