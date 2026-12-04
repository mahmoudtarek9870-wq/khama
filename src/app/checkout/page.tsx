"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  ShieldCheck,
  Smartphone,
  Tag,
  Truck,
  Upload,
  Wallet,
  Copy,
  X,
} from "lucide-react";
import type { PaymentMethod, PaymentScope } from "@prisma/client";
import { useAuthCart } from "@/components/AuthCartProvider";
import {
  GOVERNORATES,
  formatEGP,
  type GovernorateKey,
} from "@/lib/constants";
import type { CartQuoteResult } from "@/lib/checkout-engine";

export default function CheckoutPage() {
  const router = useRouter();
  const { user, cart, removeVariantsFromCart, clearCart, showToast, switchDemoRole } =
    useAuthCart();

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
          }),
          signal: controller.signal,
        });
        if (res.ok) {
          const data = (await res.json()) as CartQuoteResult;
          if (data.missingVariantIds && data.missingVariantIds.length > 0) {
            removeVariantsFromCart(data.missingVariantIds);
            showToast(
              "تمت إزالة منتج لم يعد متوفراً من حقيبة التسوق",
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
  }, [cart, governorate, appliedPromo, removeVariantsFromCart, showToast]);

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
    const t = setTimeout(() => {
      void loadConfig();
    }, 0);
    return () => {
      active = false;
      clearTimeout(t);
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
      const msg = "يرجى اختيار صورة إيصال بصيغة JPG أو PNG أو WEBP";
      setError(msg);
      showToast(msg, "error");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      const msg = "الحد الأقصى لحجم صورة الإيصال 5 ميجابايت";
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
        setError(data.error || "تعذر رفع صورة الإيصال");
        showToast(data.error || "تعذر رفع صورة الإيصال", "error");
        return;
      }
      setPaymentReceiptUrl(data.url);
      showToast("تم رفع صورة إيصال التحويل بنجاح");
    } catch {
      setError("حدث خطأ أثناء رفع صورة الإيصال");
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
      setError("يرجى تسجيل الدخول أو تفعيل حساب المشتري التجريبي أولاً");
      return;
    }

    if (isTransferMethod && !paymentReceiptUrl.trim()) {
      const msg = "يرجى رفع صورة إيصال التحويل قبل تأكيد الطلب";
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
        setError(data.error || "تعذر إتمام الطلب");
        showToast(data.error || "تعذر إتمام الطلب", "error");
        return;
      }

      clearCart();
      localStorage.removeItem("khama_promo");
      showToast(`تم تأكيد طلبك بنجاح! رقم الطلب ${data.order.orderNumber}`);
      router.push(`/orders?new=${encodeURIComponent(data.order.orderNumber)}`);
    } catch {
      setError("حدث خطأ في الاتصال بالسيرفر");
    } finally {
      setSubmitting(false);
    }
  };

  if (!loadingQuote && (!quote || quote.vendorGroups.length === 0)) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <div className="bg-white rounded-3xl border border-[#E6E0D6] p-10 space-y-4">
          <h1 className="text-2xl font-extrabold">لا توجد منتجات لإتمام الطلب</h1>
          <p className="text-sm text-stone-500">
            أضف منتجات إلى حقيبة التسوق أولاً.
          </p>
          <Link
            href="/shop"
            className="inline-block px-6 py-3 rounded-full bg-[#141414] text-white text-sm font-bold"
          >
            العودة للكتالوج
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <h1 className="text-2xl sm:text-3xl font-extrabold mb-2">إتمام الطلب</h1>
      <p className="text-sm text-stone-500 mb-8">
        تسعير ومخزون محدث لحظياً من السيرفر — كل براند يشحن طلبه بشكل مستقل
      </p>

      {!user && (
        <div className="mb-6 bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-bold text-amber-950">
            أنت تتصفح كزائر. فعّل حساب المشتري التجريبي أو سجل دخولك لإتمام الطلب.
          </span>
          <div className="flex gap-2">
            <button suppressHydrationWarning
              type="button"
              onClick={() => switchDemoRole("CUSTOMER")}
              className="px-4 py-2 rounded-full bg-[#141414] text-white text-xs font-bold cursor-pointer"
            >
              تفعيل المشتري التجريبي
            </button>
            <Link
              href="/auth"
              className="px-4 py-2 rounded-full bg-white border border-stone-300 text-xs font-bold"
            >
              تسجيل الدخول
            </Link>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Form */}
        <form
          onSubmit={handlePlaceOrder}
          className="lg:col-span-7 bg-white rounded-3xl border border-[#E6E0D6] p-6 sm:p-8 space-y-6"
        >
          <h2 className="text-lg font-extrabold border-b border-stone-100 pb-3">
            ١. بيانات التوصيل في مصر
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-600 block">
                الاسم بالكامل
              </label>
              <input suppressHydrationWarning
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerNameInput(e.target.value)}
                placeholder="مثال: سارة المنصور"
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm focus:outline-none focus:border-[#141414]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-600 block">
                رقم الموبايل (للتواصل مع المندوب)
              </label>
              <input suppressHydrationWarning
                type="tel"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhoneInput(e.target.value)}
                placeholder="01012345678"
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-3 text-sm focus:outline-none focus:border-[#141414]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-stone-600 block">
              المحافظة
            </label>
            <select suppressHydrationWarning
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
                  {g.label} — الشحن {formatEGP(g.shippingFee)} لكل براند
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-stone-600 block">
              العنوان التفصيلي (الشارع، رقم العمارة، الشقة، علامة مميزة)
            </label>
            <textarea suppressHydrationWarning
              rows={3}
              required
              value={shippingAddress}
              onChange={(e) => setShippingAddress(e.target.value)}
              placeholder="مثال: ١٤ شارع البرازيل، الزمالك، الدور الثالث"
              className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] p-3.5 text-sm focus:outline-none focus:border-[#141414]"
            />
          </div>

          <h2 className="text-lg font-extrabold border-b border-stone-100 pb-3 pt-2">
            ٢. طريقة الدفع
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              {
                key: "COD" as PaymentMethod,
                title: "الدفع عند الاستلام (COD)",
                desc: "كاش للمندوب عند استلام الشحنة",
                icon: Banknote,
              },
              {
                key: "INSTAPAY" as PaymentMethod,
                title: "تحويل إنستا باي (InstaPay)",
                desc: "تحويل لحظي مع إرفاق الإيصال",
                icon: Smartphone,
              },
              {
                key: "VODAFONE_CASH" as PaymentMethod,
                title: "فودافون كاش",
                desc: "محفظة إلكترونية مع إرفاق الإيصال",
                icon: Wallet,
              },
              ...(paymentConfig.enableOnlineGateways
                ? [
                    {
                      key: "ONLINE" as PaymentMethod,
                      title: "بطاقة بنكية (أونلاين)",
                      desc: "فيزا / ماستركارد / ميزة",
                      icon: CreditCard,
                    },
                  ]
                : []),
            ].map((pm) => {
              const Icon = pm.icon;
              const active = paymentMethod === pm.key;
              return (
                <button suppressHydrationWarning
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
                  className={`text-right p-4 rounded-2xl border transition cursor-pointer space-y-1.5 ${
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

          {isTransferMethod && quote && (
            <div className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-200">
                <div>
                  <p className="text-sm font-extrabold text-[#141414]">
                    {paymentMethod === "INSTAPAY"
                      ? "بيانات التحويل عبر إنستا باي (InstaPay)"
                      : "بيانات التحويل عبر فودافون كاش"}
                  </p>
                  <p className="text-xs text-stone-500 mt-0.5">
                    حوّل المبلغ المطلوب ثم ارفع صورة الإيصال ليقوم فريقنا بمراجعتها وتأكيد الطلب
                  </p>
                </div>

                <div className="flex items-center gap-2 bg-white border border-[#E6E0D6] rounded-xl px-3.5 py-2">
                  <span className="font-mono font-extrabold text-sm text-[#141414]" dir="ltr">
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
                      showToast("تم نسخ بيانات التحويل");
                    }}
                    className="text-stone-500 hover:text-[#141414] cursor-pointer"
                    title="نسخ"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Payment Scope */}
              <div className="space-y-2">
                <label className="text-xs font-extrabold text-stone-700 block">
                  اختر مبلغ التحويل:
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    suppressHydrationWarning
                    type="button"
                    disabled={quote.shippingTotal <= 0}
                    onClick={() => setPaymentScope("SHIPPING_DEPOSIT")}
                    className={`p-3.5 rounded-xl border text-right transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      paymentScope === "SHIPPING_DEPOSIT" &&
                      quote.shippingTotal > 0
                        ? "border-[#141414] bg-white ring-2 ring-[#141414]/10"
                        : "border-[#E6E0D6] bg-white/60 hover:border-stone-400"
                    }`}
                  >
                    <div className="text-xs font-extrabold text-[#141414]">
                      دفع عربون الشحن فقط والباقي عند الاستلام
                    </div>
                    <div className="text-[11px] text-stone-500 mt-1">
                      {quote.shippingTotal > 0 ? (
                        <>
                          تحويل الآن:{" "}
                          <strong className="text-[#A45A45]">
                            {formatEGP(quote.shippingTotal)}
                          </strong>{" "}
                          · المتبقي عند الاستلام:{" "}
                          <strong>
                            {formatEGP(quote.totalAmount - quote.shippingTotal)}
                          </strong>
                        </>
                      ) : (
                        "الشحن مجاني لهذا الطلب"
                      )}
                    </div>
                  </button>

                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={() => setPaymentScope("FULL")}
                    className={`p-3.5 rounded-xl border text-right transition cursor-pointer ${
                      paymentScope === "FULL" || quote.shippingTotal <= 0
                        ? "border-[#141414] bg-white ring-2 ring-[#141414]/10"
                        : "border-[#E6E0D6] bg-white/60 hover:border-stone-400"
                    }`}
                  >
                    <div className="text-xs font-extrabold text-[#141414]">
                      دفع كامل قيمة الطلب
                    </div>
                    <div className="text-[11px] text-stone-500 mt-1">
                      تحويل الآن:{" "}
                      <strong className="text-emerald-700">
                        {formatEGP(quote.totalAmount)}
                      </strong>{" "}
                      · المتبقي عند الاستلام: <strong>0 ج.م</strong>
                    </div>
                  </button>
                </div>
              </div>

              {/* Receipt Upload + Sender Reference */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-stone-700 block">
                    صورة إيصال التحويل (إجباري — JPG/PNG/WEBP، حتى 5MB)
                  </label>
                  <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-stone-400 bg-white px-4 py-3 text-xs font-bold hover:border-[#141414] cursor-pointer">
                    <Upload className="w-4 h-4 text-[#A45A45]" />
                    <span>
                      {uploadingReceipt
                        ? "جاري رفع الإيصال..."
                        : paymentReceiptUrl
                        ? "تغيير صورة الإيصال"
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
                      <span>✓ تم رفع الإيصال بنجاح</span>
                      <button
                        suppressHydrationWarning
                        type="button"
                        onClick={() => setPaymentReceiptUrl("")}
                        className="text-red-600 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                        حذف
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-stone-600 block">
                    رقم الهاتف المحوّل منه / رقم المرجع (اختياري)
                  </label>
                  <input
                    suppressHydrationWarning
                    type="text"
                    value={senderReference}
                    onChange={(e) => setSenderReference(e.target.value)}
                    placeholder="مثال: 010xxxxxxxx أو IPA-9921"
                    className="w-full rounded-xl border border-[#E6E0D6] bg-white px-3.5 py-3 text-xs font-mono"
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

          <button suppressHydrationWarning
            type="submit"
            disabled={submitting || quote?.hasStockIssues}
            className="w-full py-4 rounded-full bg-[#141414] text-white font-extrabold text-sm hover:bg-[#A45A45] disabled:bg-stone-300 transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {submitting
                ? "جاري تأكيد وتقسيم الطلب..."
                : `تأكيد الطلب (${formatEGP(quote?.totalAmount ?? 0)})`}
            </span>
          </button>
        </form>

        {/* Order Split Preview Sidebar */}
        {quote && (
          <aside className="lg:col-span-5 space-y-5 sticky top-28">
            <div className="bg-white rounded-3xl border border-[#E6E0D6] p-6 space-y-4">
              <h2 className="text-lg font-extrabold">
                تقسيم الطلب على البراندات ({quote.vendorGroups.length})
              </h2>

              <div className="space-y-3">
                {quote.vendorGroups.map((group) => (
                  <div
                    key={group.vendor.id}
                    className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between text-xs font-extrabold">
                      <span>{group.vendor.storeName}</span>
                      <span
                        className={
                          group.shippingFee === 0
                            ? "text-emerald-700"
                            : "text-stone-700"
                        }
                      >
                        <Truck className="w-3.5 h-3.5 inline ml-1" />
                        {group.shippingFee === 0
                          ? "شحن مجاني"
                          : `شحن ${formatEGP(group.shippingFee)}`}
                      </span>
                    </div>
                    <div className="space-y-1.5 text-xs text-stone-600">
                      {group.items.map((item) => (
                        <div
                          key={item.variantId}
                          className="flex items-center justify-between gap-2"
                        >
                          <span className="truncate">
                            {item.quantity}× {item.productTitle} ({item.size})
                          </span>
                          <span className="font-bold text-[#141414] shrink-0">
                            {formatEGP(item.lineTotal)}
                          </span>
                        </div>
                      ))}
                    </div>
                    {group.discountAllocated > 0 && (
                      <div className="text-[11px] font-bold text-emerald-700 flex justify-between pt-1 border-t border-stone-200">
                        <span>خصم مخصص للبراند</span>
                        <span>- {formatEGP(group.discountAllocated)}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Promo Code inside Checkout */}
              <form onSubmit={handleApplyPromo} className="pt-2">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="w-4 h-4 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2" />
                    <input suppressHydrationWarning
                      type="text"
                      value={promoInput}
                      onChange={(e) =>
                        setPromoInput(e.target.value.toUpperCase())
                      }
                      placeholder="كود الخصم (KHAMA10 / CAIRO15)"
                      className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] pr-9 pl-3 py-2 text-xs font-bold uppercase focus:outline-none"
                    />
                  </div>
                  <button suppressHydrationWarning
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#141414] text-white text-xs font-bold cursor-pointer"
                  >
                    تفعيل
                  </button>
                </div>
                {quote.promoError && (
                  <p className="text-xs text-red-600 mt-1.5 font-semibold">
                    {quote.promoError}
                  </p>
                )}
              </form>

              <div className="space-y-2 pt-3 border-t border-[#E6E0D6] text-sm">
                <div className="flex justify-between text-stone-600">
                  <span>قيمة المنتجات</span>
                  <span className="font-bold text-[#141414]">
                    {formatEGP(quote.subtotalAmount)}
                  </span>
                </div>
                <div className="flex justify-between text-stone-600">
                  <span>إجمالي مصاريف الشحن</span>
                  <span className="font-bold text-[#141414]">
                    {quote.shippingTotal === 0
                      ? "مجاني"
                      : formatEGP(quote.shippingTotal)}
                  </span>
                </div>
                {quote.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-bold">
                    <span>الخصم ({quote.promoApplied?.code})</span>
                    <span>- {formatEGP(quote.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-3 border-t border-stone-200 text-base font-extrabold">
                  <span>الإجمالي المستحق</span>
                  <span>{formatEGP(quote.totalAmount)}</span>
                </div>
                {isTransferMethod && (
                  <div className="space-y-1.5 pt-2 border-t border-stone-200 text-xs">
                    <div className="flex justify-between font-extrabold text-emerald-700">
                      <span>المطلوب تحويله الآن:</span>
                      <span>
                        {formatEGP(
                          quote.shippingTotal <= 0 || paymentScope === "FULL"
                            ? quote.totalAmount
                            : quote.shippingTotal
                        )}
                      </span>
                    </div>
                    <div className="flex justify-between font-bold text-[#A45A45]">
                      <span>المتبقي عند الاستلام (COD):</span>
                      <span>
                        {formatEGP(
                          quote.shippingTotal <= 0 || paymentScope === "FULL"
                            ? 0
                            : quote.totalAmount - quote.shippingTotal
                        )}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 text-[11px] text-stone-500 pt-1">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  يتم حجز المخزون فور الطلب ويبدأ التجهيز والشحن بمجرد تأكيد الإدارة.
                </span>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
