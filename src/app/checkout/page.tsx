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
} from "lucide-react";
import type { PaymentMethod } from "@prisma/client";
import { useAuthCart } from "@/components/AuthCartProvider";
import {
  GOVERNORATES,
  formatEGP,
  type GovernorateKey,
} from "@/lib/constants";
import type { CartQuoteResult } from "@/lib/checkout-engine";

export default function CheckoutPage() {
  const router = useRouter();
  const { user, cart, clearCart, showToast, switchDemoRole } = useAuthCart();

  const [customerNameInput, setCustomerNameInput] = useState<string | null>(null);
  const [customerPhoneInput, setCustomerPhoneInput] = useState<string | null>(
    null
  );
  const customerName = customerNameInput ?? user?.name ?? "";
  const customerPhone = customerPhoneInput ?? user?.phone ?? "";
  const [shippingAddress, setShippingAddress] = useState("");
  const [governorate, setGovernorate] = useState<GovernorateKey>("Cairo");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("COD");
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
          setQuote(await res.json());
        }
      } catch {
        // ignore abort
      } finally {
        setLoadingQuote(false);
      }
    };
    void loadQuote();
    return () => controller.abort();
  }, [cart, governorate, appliedPromo]);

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
                title: "الدفع عند الاستلام",
                desc: "كاش للمندوب عند استلام الشحنة",
                icon: Banknote,
              },
              {
                key: "INSTAPAY" as PaymentMethod,
                title: "تحويل إنستاباي",
                desc: "InstaPay فوري بدون رسوم",
                icon: Smartphone,
              },
              {
                key: "ONLINE" as PaymentMethod,
                title: "بطاقة بنكية",
                desc: "فيزا / ماستركارد / ميزة",
                icon: CreditCard,
              },
            ].map((pm) => {
              const Icon = pm.icon;
              const active = paymentMethod === pm.key;
              return (
                <button suppressHydrationWarning
                  key={pm.key}
                  type="button"
                  onClick={() => setPaymentMethod(pm.key)}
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

          {paymentMethod === "INSTAPAY" && (
            <div className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-4 text-xs text-stone-700 space-y-1">
              <p className="font-extrabold text-[#141414]">
                تفاصيل الدفع عبر InstaPay:
              </p>
              <p>
                عنوان الدفع: <strong className="font-mono">khama.eg@instapay</strong>{" "}
                — سيتم تأكيد طلبك فوراً ومتابعته في صفحة طلباتي.
              </p>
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
              </div>

              <div className="flex items-center gap-2 text-[11px] text-stone-500 pt-1">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  يتم التحقق من المخزون والأسعار وتخصيص الشحن ذرياً لحظة تأكيد
                  الطلب.
                </span>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
