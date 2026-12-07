"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Copy,
  CreditCard,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tag,
  Truck,
  Upload,
  Wallet,
  X,
} from "lucide-react";
import type { PaymentMethod, PaymentScope } from "@prisma/client";
import { useAuthCart } from "@/components/AuthCartProvider";
import { useLocale } from "@/components/I18nProvider";
import {
  GOVERNORATES,
  formatEGP,
  getGovernorateLabel,
  type GovernorateKey,
} from "@/lib/constants";
import type { CartQuoteResult } from "@/lib/checkout-engine";

export default function CheckoutPage() {
  const router = useRouter();
  const {
    user,
    authLoading,
    demoSwitchEnabled,
    cart,
    removeVariantsFromCart,
    clearCart,
    refreshUser,
    showToast,
    switchDemoRole,
  } = useAuthCart();
  const { locale, localize } = useLocale();
  const isEn = locale === "en";

  const [customerNameInput, setCustomerNameInput] = useState<string | null>(null);
  const [customerPhoneInput, setCustomerPhoneInput] = useState<string | null>(
    null
  );
  const customerName = customerNameInput ?? user?.name ?? "";
  const customerPhone = customerPhoneInput ?? user?.phone ?? "";
  const [shippingAddress, setShippingAddress] = useState("");
  const [governorate, setGovernorate] = useState<GovernorateKey>("Cairo");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("COD");
  const [paymentScope, setPaymentScope] =
    useState<PaymentScope>("SHIPPING_DEPOSIT");
  const [paymentReceiptUrl, setPaymentReceiptUrl] = useState("");
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [senderReference, setSenderReference] = useState("");
  const [paymentConfig, setPaymentConfig] = useState<{
    enableOnlineGateways: boolean;
    instapayHandle: string;
    vodafoneCashNumber: string;
  }>({
    enableOnlineGateways: false,
    instapayHandle: "",
    vodafoneCashNumber: "",
  });
  const [promoInput, setPromoInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState("");
  const [quote, setQuote] = useState<CartQuoteResult | null>(null);
  const [loadingQuote, setLoadingQuote] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [phoneVerificationPrompt, setPhoneVerificationPrompt] = useState(false);
  const [otpRequestedPhone, setOtpRequestedPhone] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const t = setTimeout(() => setOtpCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => clearTimeout(t);
  }, [otpCooldown]);

  const handleRequestCheckoutOtp = async () => {
    const targetPhone = (customerPhone || "").trim();
    if (!targetPhone) {
      showToast(
        isEn
          ? "Please enter your Egyptian mobile number first"
          : "يرجى إدخال رقم الموبايل المصري أولاً",
        "error"
      );
      return;
    }
    setOtpBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/phone/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: targetPhone,
          purpose: "VERIFY_PHONE",
          locale,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg =
          data.error ||
          (isEn ? "Could not send verification code" : "تعذر إرسال كود التحقق");
        setError(msg);
        showToast(msg, "error");
        if (typeof data.retryAfterSeconds === "number") {
          setOtpCooldown(data.retryAfterSeconds);
        }
        return;
      }
      setOtpRequestedPhone(data.phone || targetPhone);
      setOtpCooldown(data.cooldownSeconds ?? 60);
      showToast(
        isEn
          ? "6-digit verification code sent"
          : "تم إرسال كود التحقق المكون من 6 أرقام"
      );
    } catch {
      showToast(isEn ? "Connection error" : "حدث خطأ في الاتصال", "error");
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyCheckoutOtp = async () => {
    const targetPhone = (otpRequestedPhone || customerPhone || "").trim();
    if (!otpCode.trim()) return;
    setOtpBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/phone/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: targetPhone,
          code: otpCode.trim(),
          purpose: "VERIFY_PHONE",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg =
          data.error ||
          (isEn ? "Invalid verification code" : "كود التحقق غير صحيح");
        setError(msg);
        showToast(msg, "error");
        return;
      }
      if (data.phone) {
        setCustomerPhoneInput(data.phone);
      }
      setPhoneVerificationPrompt(false);
      setOtpCode("");
      setOtpRequestedPhone("");
      await refreshUser();
      showToast(
        isEn
          ? "Mobile verified! You can place your COD order now."
          : "تم تأكيد رقم الموبايل بنجاح! يمكنك تأكيد طلبك الآن."
      );
    } catch {
      showToast(isEn ? "Connection error" : "حدث خطأ في الاتصال", "error");
    } finally {
      setOtpBusy(false);
    }
  };

  useEffect(() => {
    Promise.resolve().then(() => {
      try {
        const savedGov = localStorage.getItem("khama_governorate");
        const savedPromo = localStorage.getItem("khama_promo");
        if (savedGov && GOVERNORATES.some((g) => g.key === savedGov)) {
          setGovernorate(savedGov as GovernorateKey);
        }
        if (savedPromo) {
          setPromoInput(savedPromo);
          setAppliedPromo(savedPromo);
        }
      } catch {
        // ignore
      }
    });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const loadQuote = async () => {
      if (cart.length === 0) {
        await Promise.resolve();
        setQuote(null);
        setLoadingQuote(false);
        return;
      }
      await Promise.resolve();
      setLoadingQuote(true);
      try {
        const res = await fetch("/api/cart/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: cart,
            governorate,
            promoCode: appliedPromo || undefined,
            locale,
          }),
          signal: controller.signal,
        });
        if (res.ok) {
          const data = (await res.json()) as CartQuoteResult;
          if (data.missingVariantIds && data.missingVariantIds.length > 0) {
            removeVariantsFromCart(data.missingVariantIds);
            showToast(
              isEn
                ? "Removed an unavailable item from your cart"
                : "تمت إزالة منتج لم يعد متوفراً من حقيبة التسوق",
              "info"
            );
            return;
          }
          setQuote(data);
        }
      } catch {
        // ignore abort
      } finally {
        setLoadingQuote(false);
      }
    };
    void loadQuote();
    return () => controller.abort();
  }, [cart, governorate, appliedPromo, locale, isEn, removeVariantsFromCart, showToast]);

  useEffect(() => {
    let active = true;
    const loadConfig = async () => {
      try {
        const res = await fetch("/api/config/payment", { cache: "no-store" });
        if (res.ok && active) {
          const json = await res.json();
          setPaymentConfig({
            enableOnlineGateways: Boolean(json.enableOnlineGateways),
            instapayHandle: json.instapayHandle || "",
            vodafoneCashNumber: json.vodafoneCashNumber || "",
          });
        }
      } catch {
        // fallback defaults
      }
    };
    const timer = setTimeout(() => {
      void loadConfig();
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);

  const isTransferMethod =
    paymentMethod === "INSTAPAY" || paymentMethod === "VODAFONE_CASH";

  const handleReceiptUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowed = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) {
      const msg = isEn
        ? "Please upload a JPG, PNG, or WEBP receipt image"
        : "يرجى اختيار صورة إيصال بصيغة JPG أو PNG أو WEBP";
      setError(msg);
      showToast(msg, "error");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      const msg = isEn
        ? "Maximum receipt image size is 5MB"
        : "الحد الأقصى لحجم صورة الإيصال 5 ميجابايت";
      setError(msg);
      showToast(msg, "error");
      return;
    }

    setError(null);
    setUploadingReceipt(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("purpose", "receipt");
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        const errMsg =
          data.error ||
          (isEn ? "Could not upload receipt image" : "تعذر رفع صورة الإيصال");
        setError(errMsg);
        showToast(errMsg, "error");
        return;
      }
      setPaymentReceiptUrl(data.url);
      showToast(
        isEn
          ? "Transfer receipt uploaded successfully"
          : "تم رفع صورة إيصال التحويل بنجاح"
      );
    } catch {
      setError(
        isEn
          ? "Error uploading receipt image"
          : "حدث خطأ أثناء رفع صورة الإيصال"
      );
    } finally {
      setUploadingReceipt(false);
    }
  };

  const handleApplyPromo = (e: React.FormEvent) => {
    e.preventDefault();
    const code = promoInput.trim().toUpperCase();
    setAppliedPromo(code);
    if (code) {
      localStorage.setItem("khama_promo", code);
    } else {
      localStorage.removeItem("khama_promo");
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!user) {
      setError(
        isEn
          ? "Please sign in or switch to the demo customer account first"
          : "يرجى تسجيل الدخول أو تفعيل حساب المشتري التجريبي أولاً"
      );
      return;
    }

    if (isTransferMethod && !paymentReceiptUrl.trim()) {
      const msg = isEn
        ? "Please upload your transfer receipt image before placing the order"
        : "يرجى رفع صورة إيصال التحويل قبل تأكيد الطلب";
      setError(msg);
      showToast(msg, "error");
      return;
    }

    const effectiveScope: PaymentScope = isTransferMethod
      ? quote && quote.shippingTotal <= 0
        ? "FULL"
        : paymentScope
      : "NONE";

    setSubmitting(true);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cart,
          customerName,
          customerPhone,
          shippingAddress,
          governorate,
          paymentMethod,
          paymentScope: effectiveScope,
          paymentReceiptUrl: isTransferMethod ? paymentReceiptUrl : null,
          senderReference:
            isTransferMethod && senderReference.trim()
              ? senderReference.trim()
              : null,
          promoCode: appliedPromo || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 403 && data.code === "PHONE_VERIFICATION_REQUIRED") {
          setPhoneVerificationPrompt(true);
        }
        const errMsg =
          data.error ||
          (isEn ? "Could not place order" : "تعذر إتمام الطلب");
        setError(errMsg);
        showToast(errMsg, "error");
        return;
      }

      clearCart();
      localStorage.removeItem("khama_promo");
      showToast(
        isEn
          ? `Order confirmed! Order #${data.order.orderNumber}`
          : `تم تأكيد طلبك بنجاح! رقم الطلب ${data.order.orderNumber}`
      );
      router.push(`/orders?new=${encodeURIComponent(data.order.orderNumber)}`);
    } catch {
      setError(isEn ? "Server connection error" : "حدث خطأ في الاتصال بالسيرفر");
    } finally {
      setSubmitting(false);
    }
  };

  if (!loadingQuote && (!quote || quote.vendorGroups.length === 0)) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <div className="bg-white rounded-3xl border border-[#E6E0D6] p-10 space-y-4">
          <h1 className="text-2xl font-extrabold">
            {isEn ? "No items ready for checkout" : "لا توجد منتجات لإتمام الطلب"}
          </h1>
          <p className="text-sm text-stone-500">
            {isEn
              ? "Add products to your shopping bag first."
              : "أضف منتجات إلى حقيبة التسوق أولاً."}
          </p>
          <Link
            href="/shop"
            className="inline-block px-6 py-3 rounded-full bg-[#141414] text-white text-sm font-bold"
          >
            {isEn ? "Back to Catalog" : "العودة للكتالوج"}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <h1 className="text-2xl sm:text-3xl font-extrabold mb-2">
        {isEn ? "Checkout" : "إتمام الطلب"}
      </h1>
      <p className="text-sm text-stone-500 mb-8">
        {isEn
          ? "Real-time server inventory and pricing — each brand ships independently"
          : "تسعير ومخزون محدث لحظياً من السيرفر — كل متجر يشحن طلبه بشكل مستقل"}
      </p>

      {quote?.bundleWarnings && quote.bundleWarnings.length > 0 && (
        <div className="mb-6 bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-amber-900">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-extrabold">
                {isEn
                  ? "An outfit bundle in your bag is incomplete:"
                  : "يوجد طقم غير مكتمل في حقيبة التسوق:"}
              </p>
              {quote.bundleWarnings.map((w, idx) => (
                <p key={idx} className="text-xs">
                  • {w}
                </p>
              ))}
            </div>
          </div>
          <Link
            href="/cart"
            className="px-4 py-2 rounded-full bg-white border border-amber-300 font-extrabold text-xs hover:border-[#141414]"
          >
            {isEn ? "Review Bag" : "مراجعة الحقيبة"}
          </Link>
        </div>
      )}

      {!authLoading && !user && (
        <div className="mb-6 bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-bold text-amber-950">
            {demoSwitchEnabled
              ? isEn
                ? "You are browsing as a guest. Activate the demo buyer account or sign in to complete your order."
                : "أنت تتصفح كزائر. فعّل حساب المشتري التجريبي أو سجل دخولك لإتمام الطلب."
              : isEn
              ? "Please sign in or create an account to complete your order."
              : "يرجى تسجيل الدخول أو إنشاء حساب لإتمام الطلب."}
          </span>
          <div className="flex gap-2">
            {demoSwitchEnabled && (
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => switchDemoRole("CUSTOMER")}
                className="px-4 py-2 rounded-full bg-[#141414] text-white text-xs font-bold cursor-pointer"
              >
                {isEn ? "Use Demo Customer" : "تفعيل المشتري التجريبي"}
              </button>
            )}
            <Link
              href="/auth"
              className="px-4 py-2 rounded-full bg-white border border-stone-300 text-xs font-bold"
            >
              {isEn ? "Sign In" : "تسجيل الدخول"}
            </Link>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form
          onSubmit={handlePlaceOrder}
          className="lg:col-span-7 bg-white rounded-3xl border border-[#E6E0D6] p-6 sm:p-8 space-y-6"
        >
          <h2 className="text-lg font-extrabold border-b border-stone-100 pb-3">
            {isEn ? "1. Egypt Delivery Details" : "١. بيانات التوصيل في مصر"}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-600 block">
                {isEn ? "Full Name" : "الاسم بالكامل"}
              </label>
              <input
                suppressHydrationWarning
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerNameInput(e.target.value)}
                placeholder={isEn ? "e.g., Sara El-Mansour" : "مثال: سارة المنصور"}
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm focus:outline-none focus:border-[#141414]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-600 block">
                {isEn
                  ? "Mobile Number (for courier)"
                  : "رقم الموبايل (للتواصل مع المندوب)"}
              </label>
              <input
                suppressHydrationWarning
                type="tel"
                required
                dir="ltr"
                value={customerPhone}
                onChange={(e) => setCustomerPhoneInput(e.target.value)}
                placeholder="01012345678"
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm text-start focus:outline-none focus:border-[#141414]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-stone-600 block">
              {isEn ? "Governorate" : "المحافظة"}
            </label>
            <select
              suppressHydrationWarning
              value={governorate}
              onChange={(e) => {
                const g = e.target.value as GovernorateKey;
                setGovernorate(g);
                localStorage.setItem("khama_governorate", g);
              }}
              className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm font-semibold focus:outline-none focus:border-[#141414]"
            >
              {GOVERNORATES.map((g) => (
                <option key={g.key} value={g.key}>
                  {getGovernorateLabel(g.key, locale)} —{" "}
                  {isEn
                    ? `Shipping ${formatEGP(g.shippingFee, locale)} per store`
                    : `الشحن ${formatEGP(g.shippingFee, locale)} لكل متجر`}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-stone-600 block">
              {isEn
                ? "Detailed Address (Street, Building, Apartment, Landmark)"
                : "العنوان التفصيلي (الشارع، رقم العمارة، الشقة، علامة مميزة)"}
            </label>
            <textarea
              suppressHydrationWarning
              rows={3}
              required
              value={shippingAddress}
              onChange={(e) => setShippingAddress(e.target.value)}
              placeholder={
                isEn
                  ? "e.g., 14 Brazil St, Zamalek, 3rd Floor"
                  : "مثال: ١٤ شارع البرازيل، الزمالك، الدور الثالث"
              }
              className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] p-3.5 text-sm focus:outline-none focus:border-[#141414]"
            />
          </div>

          <h2 className="text-lg font-extrabold border-b border-stone-100 pb-3 pt-2">
            {isEn ? "2. Payment Method" : "٢. طريقة الدفع"}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              {
                key: "COD" as PaymentMethod,
                title: isEn ? "Cash on Delivery" : "الدفع عند الاستلام",
                desc: isEn
                  ? "Pay cash when your parcel arrives"
                  : "كاش للمندوب عند استلام الشحنة",
                icon: Banknote,
              },
              {
                key: "INSTAPAY" as PaymentMethod,
                title: isEn ? "InstaPay Transfer" : "تحويل إنستا باي",
                desc: isEn
                  ? "Instant transfer with receipt upload"
                  : "تحويل لحظي مع إرفاق الإيصال",
                icon: Smartphone,
              },
              {
                key: "VODAFONE_CASH" as PaymentMethod,
                title: isEn ? "Vodafone Cash" : "فودافون كاش",
                desc: isEn
                  ? "Mobile wallet with receipt upload"
                  : "محفظة إلكترونية مع إرفاق الإيصال",
                icon: Wallet,
              },
              ...(paymentConfig.enableOnlineGateways
                ? [
                    {
                      key: "ONLINE" as PaymentMethod,
                      title: isEn ? "Bank Card (Online)" : "بطاقة بنكية (أونلاين)",
                      desc: isEn
                        ? "Visa / Mastercard / Meeza"
                        : "فيزا / ماستركارد / ميزة",
                      icon: CreditCard,
                    },
                  ]
                : []),
            ].map((pm) => {
              const Icon = pm.icon;
              const active = paymentMethod === pm.key;
              return (
                <button
                  suppressHydrationWarning
                  key={pm.key}
                  type="button"
                  onClick={() => {
                    setPaymentMethod(pm.key);
                    if (
                      (pm.key === "INSTAPAY" || pm.key === "VODAFONE_CASH") &&
                      quote &&
                      quote.shippingTotal <= 0
                    ) {
                      setPaymentScope("FULL");
                    }
                  }}
                  className={`text-start p-4 rounded-2xl border transition cursor-pointer space-y-1.5 ${
                    active
                      ? "border-[#141414] bg-[#141414] text-white"
                      : "border-[#E6E0D6] bg-[#FAF8F5] hover:border-stone-400"
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <div className="font-extrabold text-sm">{pm.title}</div>
                  <div
                    className={`text-[11px] ${
                      active ? "text-stone-300" : "text-stone-500"
                    }`}
                  >
                    {pm.desc}
                  </div>
                </button>
              );
            })}
          </div>

          {paymentMethod === "COD" &&
            user &&
            (!user.phoneVerifiedAt || phoneVerificationPrompt) && (
              <div className="rounded-2xl bg-amber-50 border border-amber-300 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-extrabold text-amber-950 flex items-center gap-1.5">
                      <Smartphone className="w-4 h-4 text-[#A45A45]" />
                      <span>
                        {isEn
                          ? "Verify Mobile Number for Cash on Delivery"
                          : "تأكيد رقم الموبايل لإتمام الدفع عند الاستلام"}
                      </span>
                    </p>
                    <p className="text-xs text-amber-900 mt-0.5">
                      {isEn
                        ? "Confirm your Egyptian mobile (010/011/012/015) once via 6-digit OTP without losing your cart."
                        : "أكد رقم موبايلك المصري لمرة واحدة عبر كود OTP السداسي لإتمام طلبات الدفع عند الاستلام دون فقدان السلة."}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    suppressHydrationWarning
                    type="button"
                    disabled={otpBusy || otpCooldown > 0}
                    onClick={() => void handleRequestCheckoutOtp()}
                    className="px-4 py-2 rounded-full bg-[#141414] text-white text-xs font-extrabold hover:bg-[#A45A45] disabled:opacity-50 cursor-pointer"
                  >
                    {otpCooldown > 0
                      ? isEn
                        ? `Resend in ${otpCooldown}s`
                        : `إعادة الإرسال خلال ${otpCooldown} ث`
                      : otpBusy
                      ? isEn
                        ? "Sending..."
                        : "جاري الإرسال..."
                      : isEn
                      ? "Send OTP Code"
                      : "إرسال كود التحقق"}
                  </button>

                  {otpRequestedPhone && (
                    <>
                      <input
                        suppressHydrationWarning
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        dir="ltr"
                        value={otpCode}
                        onChange={(e) =>
                          setOtpCode(e.target.value.replace(/\D/g, ""))
                        }
                        placeholder="123456"
                        className="w-32 rounded-xl border border-amber-300 bg-white px-3 py-2 text-center text-sm font-mono font-extrabold tracking-widest"
                      />
                      <button
                        suppressHydrationWarning
                        type="button"
                        disabled={otpBusy || otpCode.trim().length !== 6}
                        onClick={() => void handleVerifyCheckoutOtp()}
                        className="px-4 py-2 rounded-full bg-emerald-700 text-white text-xs font-extrabold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                      >
                        {isEn ? "Verify Mobile" : "تأكيد الرقم"}
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}

          {paymentMethod === "COD" && user?.phoneVerifiedAt && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 flex items-center gap-2 text-xs font-bold text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
              <span>
                {isEn
                  ? "Your mobile number is verified for Cash on Delivery."
                  : "تم التحقق من رقم موبايلك لإتمام الدفع عند الاستلام."}
              </span>
            </div>
          )}

          {isTransferMethod && quote && (
            <div className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-200">
                <div>
                  <p className="text-sm font-extrabold text-[#141414]">
                    {paymentMethod === "INSTAPAY"
                      ? isEn
                        ? "InstaPay Transfer Details"
                        : "بيانات التحويل عبر إنستا باي"
                      : isEn
                        ? "Vodafone Cash Transfer Details"
                        : "بيانات التحويل عبر فودافون كاش"}
                  </p>
                  <p className="text-xs text-stone-500 mt-0.5">
                    {isEn
                      ? "Transfer the selected amount, then upload the receipt screenshot for verification."
                      : "حوّل المبلغ المطلوب ثم ارفع صورة الإيصال ليقوم فريقنا بمراجعتها وتأكيد الطلب"}
                  </p>
                </div>

                <div className="flex items-center gap-2 bg-white border border-[#E6E0D6] rounded-xl px-3.5 py-2">
                  <span
                    className="font-mono font-extrabold text-sm text-[#141414]"
                    dir="ltr"
                  >
                    {paymentMethod === "INSTAPAY"
                      ? paymentConfig.instapayHandle || "khama.store@instapay"
                      : paymentConfig.vodafoneCashNumber || "01001234567"}
                  </span>
                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={() => {
                      const val =
                        paymentMethod === "INSTAPAY"
                          ? paymentConfig.instapayHandle ||
                            "khama.store@instapay"
                          : paymentConfig.vodafoneCashNumber || "01001234567";
                      navigator.clipboard?.writeText(val);
                      showToast(
                        isEn ? "Transfer details copied" : "تم نسخ بيانات التحويل"
                      );
                    }}
                    className="text-stone-500 hover:text-[#141414] cursor-pointer"
                    title={isEn ? "Copy" : "نسخ"}
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-extrabold text-stone-700 block">
                  {isEn ? "Choose Transfer Amount:" : "اختر مبلغ التحويل:"}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    suppressHydrationWarning
                    type="button"
                    disabled={quote.shippingTotal <= 0}
                    onClick={() => setPaymentScope("SHIPPING_DEPOSIT")}
                    className={`p-3.5 rounded-xl border text-start transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      paymentScope === "SHIPPING_DEPOSIT" &&
                      quote.shippingTotal > 0
                        ? "border-[#141414] bg-white ring-2 ring-[#141414]/10"
                        : "border-[#E6E0D6] bg-white/60 hover:border-stone-400"
                    }`}
                  >
                    <div className="text-xs font-extrabold text-[#141414]">
                      {isEn
                        ? "Pay shipping deposit now, balance on delivery"
                        : "دفع عربون الشحن فقط والباقي عند الاستلام"}
                    </div>
                    <div className="text-[11px] text-stone-500 mt-1">
                      {quote.shippingTotal > 0 ? (
                        <>
                          {isEn ? "Transfer now: " : "تحويل الآن: "}
                          <strong className="text-[#A45A45]">
                            {formatEGP(quote.shippingTotal, locale)}
                          </strong>{" "}
                          · {isEn ? "Due on delivery: " : "المتبقي عند الاستلام: "}
                          <strong>
                            {formatEGP(
                              quote.totalAmount - quote.shippingTotal,
                              locale
                            )}
                          </strong>
                        </>
                      ) : isEn ? (
                        "Shipping is free for this order"
                      ) : (
                        "الشحن مجاني لهذا الطلب"
                      )}
                    </div>
                  </button>

                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={() => setPaymentScope("FULL")}
                    className={`p-3.5 rounded-xl border text-start transition cursor-pointer ${
                      paymentScope === "FULL" || quote.shippingTotal <= 0
                        ? "border-[#141414] bg-white ring-2 ring-[#141414]/10"
                        : "border-[#E6E0D6] bg-white/60 hover:border-stone-400"
                    }`}
                  >
                    <div className="text-xs font-extrabold text-[#141414]">
                      {isEn ? "Pay Full Order Amount" : "دفع كامل قيمة الطلب"}
                    </div>
                    <div className="text-[11px] text-stone-500 mt-1">
                      {isEn ? "Transfer now: " : "تحويل الآن: "}
                      <strong className="text-emerald-700">
                        {formatEGP(quote.totalAmount, locale)}
                      </strong>{" "}
                      · {isEn ? "Due on delivery: " : "المتبقي عند الاستلام: "}
                      <strong>{formatEGP(0, locale)}</strong>
                    </div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-stone-700 block">
                    {isEn
                      ? "Transfer Receipt Image (Required — JPG/PNG/WEBP, max 5MB)"
                      : "صورة إيصال التحويل (إجباري — JPG/PNG/WEBP، حتى 5MB)"}
                  </label>
                  <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-stone-400 bg-white px-4 py-3 text-xs font-bold hover:border-[#141414] cursor-pointer">
                    <Upload className="w-4 h-4 text-[#A45A45]" />
                    <span>
                      {uploadingReceipt
                        ? isEn
                          ? "Uploading receipt..."
                          : "جاري رفع الإيصال..."
                        : paymentReceiptUrl
                        ? isEn
                          ? "Change Receipt Image"
                          : "تغيير صورة الإيصال"
                        : isEn
                        ? "Choose Receipt Image"
                        : "اختر صورة إيصال التحويل"}
                    </span>
                    <input
                      suppressHydrationWarning
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleReceiptUpload}
                      className="hidden"
                    />
                  </label>
                  {paymentReceiptUrl && (
                    <div className="flex items-center justify-between gap-2 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 text-[11px] text-emerald-800 font-bold">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={paymentReceiptUrl}
                          alt={isEn ? "Uploaded receipt preview" : "معاينة إيصال التحويل"}
                          className="w-10 h-10 rounded-lg object-cover border border-emerald-300 bg-white shrink-0"
                        />
                        <span className="truncate">
                          {isEn
                            ? "✓ Receipt uploaded"
                            : "✓ تم رفع الإيصال بنجاح"}
                        </span>
                      </div>
                      <button
                        suppressHydrationWarning
                        type="button"
                        onClick={() => setPaymentReceiptUrl("")}
                        className="text-red-600 hover:underline inline-flex items-center gap-0.5 cursor-pointer shrink-0"
                      >
                        <X className="w-3 h-3" />
                        {isEn ? "Remove" : "حذف"}
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-stone-600 block">
                    {isEn
                      ? "Sender Phone / Reference Number (Optional)"
                      : "رقم الهاتف المحوّل منه / رقم المرجع (اختياري)"}
                  </label>
                  <input
                    suppressHydrationWarning
                    type="text"
                    dir="ltr"
                    value={senderReference}
                    onChange={(e) => setSenderReference(e.target.value)}
                    placeholder={
                      isEn
                        ? "e.g., 010xxxxxxxx or IPA-9921"
                        : "مثال: 010xxxxxxxx أو IPA-9921"
                    }
                    className="w-full rounded-xl border border-[#E6E0D6] bg-white px-3.5 py-3 text-xs font-mono text-start"
                  />
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-2xl bg-red-50 border border-red-200 p-4 text-sm font-bold text-red-700">
              {error}
            </div>
          )}

          <button
            suppressHydrationWarning
            type="submit"
            disabled={submitting || quote?.hasStockIssues}
            className="w-full py-4 rounded-full bg-[#141414] text-white font-extrabold text-sm hover:bg-[#A45A45] disabled:bg-stone-300 transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {submitting
                ? isEn
                  ? "Confirming & Splitting Order..."
                  : "جاري تأكيد وتقسيم الطلب..."
                : isEn
                ? `Place Order (${formatEGP(quote?.totalAmount ?? 0, locale)})`
                : `تأكيد الطلب (${formatEGP(quote?.totalAmount ?? 0, locale)})`}
            </span>
          </button>
        </form>

        {quote && (
          <aside className="lg:col-span-5 space-y-5 sticky top-28">
            <div className="bg-white rounded-3xl border border-[#E6E0D6] p-6 space-y-4">
              <h2 className="text-lg font-extrabold">
                {isEn
                  ? `Order Split by Store (${quote.vendorGroups.length})`
                  : `تقسيم الطلب على المتاجر (${quote.vendorGroups.length})`}
              </h2>

              <div className="space-y-3">
                {quote.vendorGroups.map((group) => {
                  const storeName = localize(
                    group.vendor.storeName,
                    group.vendor.storeNameEn
                  );
                  return (
                    <div
                      key={group.vendor.id}
                      className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between text-xs font-extrabold">
                        <span>{storeName}</span>
                        <span
                          className={
                            group.shippingFee === 0
                              ? "text-emerald-700"
                              : "text-stone-700"
                          }
                        >
                          <Truck className="w-3.5 h-3.5 inline me-1" />
                          {group.shippingFee === 0
                            ? isEn
                              ? "Free Shipping"
                              : "شحن مجاني"
                            : isEn
                            ? `Shipping ${formatEGP(group.shippingFee, locale)}`
                            : `شحن ${formatEGP(group.shippingFee, locale)}`}
                        </span>
                      </div>
                      <div className="space-y-2 text-xs text-stone-600">
                        {group.outfitBundles.map((bundle) => (
                          <div
                            key={bundle.bundleGroupKey}
                            className="rounded-xl bg-white border border-[#E6E0D6] p-2.5 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2 font-extrabold text-[#141414]">
                              <span className="inline-flex items-center gap-1 truncate">
                                <Sparkles className="w-3.5 h-3.5 text-[#A45A45] shrink-0" />
                                <span className="truncate">
                                  {bundle.quantity}×{" "}
                                  {localize(bundle.title, bundle.titleEn)}
                                </span>
                              </span>
                              <span className="shrink-0">
                                {formatEGP(bundle.effectiveTotal, locale)}
                              </span>
                            </div>
                            <div className="ps-3 border-s-2 border-[#A45A45]/40 space-y-0.5 text-[11px]">
                              {bundle.items.map((piece) => (
                                <div
                                  key={`${bundle.bundleGroupKey}-${piece.variantId}`}
                                  className="flex items-center justify-between gap-2"
                                >
                                  <span className="truncate">
                                    {piece.quantity}×{" "}
                                    {localize(
                                      piece.productTitle,
                                      piece.productTitleEn
                                    )}{" "}
                                    ({piece.colorName} · {piece.size})
                                  </span>
                                  <span className="font-semibold text-[#141414] shrink-0">
                                    {formatEGP(piece.lineTotal, locale)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}

                        {group.items
                          .filter((item) => !item.bundleGroupKey)
                          .map((item) => (
                          <div
                            key={item.variantId}
                            className="flex items-center justify-between gap-2"
                          >
                            <span className="truncate">
                              {item.quantity}×{" "}
                              {localize(item.productTitle, item.productTitleEn)}{" "}
                              ({item.colorName} · {item.size})
                            </span>
                            <span className="font-bold text-[#141414] shrink-0">
                              {formatEGP(item.lineTotal, locale)}
                            </span>
                          </div>
                        ))}
                      </div>
                      {group.discountAllocated > 0 && (
                        <div className="text-[11px] font-bold text-emerald-700 flex justify-between pt-1 border-t border-stone-200">
                          <span>
                            {isEn ? "Allocated Store Discount" : "خصم مخصص للمتجر"}
                          </span>
                          <span>
                            - {formatEGP(group.discountAllocated, locale)}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <form onSubmit={handleApplyPromo} className="pt-2">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="w-4 h-4 text-stone-400 absolute start-3 top-1/2 -translate-y-1/2" />
                    <input
                      suppressHydrationWarning
                      type="text"
                      value={promoInput}
                      onChange={(e) =>
                        setPromoInput(e.target.value.toUpperCase())
                      }
                      placeholder={
                        isEn
                          ? "Promo code (KHAMA10 / CAIRO15)"
                          : "كود الخصم (KHAMA10 / CAIRO15)"
                      }
                      className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] ps-9 pe-3 py-2 text-xs font-bold uppercase focus:outline-none"
                    />
                  </div>
                  <button
                    suppressHydrationWarning
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#141414] text-white text-xs font-bold cursor-pointer"
                  >
                    {isEn ? "Apply" : "تفعيل"}
                  </button>
                </div>
                {quote.promoError && (
                  <p className="text-xs text-red-600 mt-1.5 font-semibold">
                    {quote.promoError}
                  </p>
                )}
              </form>

              <div className="space-y-2 pt-3 border-t border-[#E6E0D6] text-sm">
                {quote.bundleSavingsTotal > 0 && (
                  <div className="flex justify-between items-center text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 text-xs font-extrabold">
                    <span className="inline-flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" />
                      {isEn
                        ? "Outfit Savings (included)"
                        : "توفير الأطقم (مشمول)"}
                    </span>
                    <span>- {formatEGP(quote.bundleSavingsTotal, locale)}</span>
                  </div>
                )}
                <div className="flex justify-between text-stone-600">
                  <span>{isEn ? "Items Subtotal" : "قيمة المنتجات"}</span>
                  <span className="font-bold text-[#141414]">
                    {formatEGP(quote.subtotalAmount, locale)}
                  </span>
                </div>
                <div className="flex justify-between text-stone-600">
                  <span>{isEn ? "Total Shipping" : "إجمالي مصاريف الشحن"}</span>
                  <span className="font-bold text-[#141414]">
                    {quote.shippingTotal === 0
                      ? isEn
                        ? "Free"
                        : "مجاني"
                      : formatEGP(quote.shippingTotal, locale)}
                  </span>
                </div>
                {quote.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-bold">
                    <span>
                      {isEn
                        ? `Discount (${quote.promoApplied?.code})`
                        : `الخصم (${quote.promoApplied?.code})`}
                    </span>
                    <span>- {formatEGP(quote.discountAmount, locale)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-3 border-t border-stone-200 text-base font-extrabold">
                  <span>{isEn ? "Total Due" : "الإجمالي المستحق"}</span>
                  <span>{formatEGP(quote.totalAmount, locale)}</span>
                </div>
                {isTransferMethod && (
                  <div className="space-y-1.5 pt-2 border-t border-stone-200 text-xs">
                    <div className="flex justify-between font-extrabold text-emerald-700">
                      <span>
                        {isEn ? "Transfer due now:" : "المطلوب تحويله الآن:"}
                      </span>
                      <span>
                        {formatEGP(
                          quote.shippingTotal <= 0 || paymentScope === "FULL"
                            ? quote.totalAmount
                            : quote.shippingTotal,
                          locale
                        )}
                      </span>
                    </div>
                    <div className="flex justify-between font-bold text-[#A45A45]">
                      <span>
                        {isEn
                          ? "Remaining due on delivery:"
                          : "المتبقي عند الاستلام:"}
                      </span>
                      <span>
                        {formatEGP(
                          quote.shippingTotal <= 0 || paymentScope === "FULL"
                            ? 0
                            : quote.totalAmount - quote.shippingTotal,
                          locale
                        )}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 text-[11px] text-stone-500 pt-1">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  {isEn
                    ? "Inventory is reserved immediately upon placing your order; fulfillment begins once payment/order is confirmed."
                    : "يتم حجز المخزون فور الطلب ويبدأ التجهيز والشحن بمجرد تأكيد الإدارة."}
                </span>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
