"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BadgeCheck,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
  AlertTriangle,
} from "lucide-react";
import { useAuthCart } from "@/components/AuthCartProvider";
import { GOVERNORATES, formatEGP, type GovernorateKey } from "@/lib/constants";
import type { CartQuoteResult } from "@/lib/checkout-engine";

export default function CartPage() {
  const {
    cart,
    updateCartQuantity,
    removeFromCart,
    removeVariantsFromCart,
    showToast,
  } = useAuthCart();

  const [governorate, setGovernorate] = useState<GovernorateKey>("Cairo");
  const [promoInput, setPromoInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState("");
  const [quote, setQuote] = useState<CartQuoteResult | null>(null);
  const [loading, setLoading] = useState(true);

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
    const fetchQuote = async () => {
      if (cart.length === 0) {
        await Promise.resolve();
        setQuote(null);
        setLoading(false);
        return;
      }
      await Promise.resolve();
      setLoading(true);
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
        setLoading(false);
      }
    };
    void fetchQuote();
    return () => controller.abort();
  }, [cart, governorate, appliedPromo, removeVariantsFromCart, showToast]);

  const handleGovernorateChange = (gov: GovernorateKey) => {
    setGovernorate(gov);
    localStorage.setItem("khama_governorate", gov);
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

  const handleRemovePromo = () => {
    setPromoInput("");
    setAppliedPromo("");
    localStorage.removeItem("khama_promo");
    showToast("تمت إزالة كود الخصم", "info");
  };

  if (!loading && (!quote || quote.vendorGroups.length === 0)) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white rounded-3xl border border-[#E6E0D6] p-12 text-center space-y-5">
          <div className="w-16 h-16 rounded-full bg-[#FAF8F5] border border-[#E6E0D6] mx-auto flex items-center justify-center">
            <ShoppingBag className="w-7 h-7 text-stone-400" />
          </div>
          <h1 className="text-2xl font-extrabold">حقيبة التسوق فارغة</h1>
          <p className="text-sm text-stone-500 max-w-md mx-auto">
            تصفح أحدث إصدارات البراندات المصرية وأضف قطعك المفضلة لتستفيد من
            الشحن المجاني لكل براند.
          </p>
          <Link
            href="/shop"
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#141414] text-white text-sm font-extrabold hover:bg-[#A45A45] transition"
          >
            <span>اكتشف الكتالوج</span>
            <ArrowLeft className="w-4 h-4" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <div className="mb-8">
        <h1 className="text-2xl sm:text-3xl font-extrabold">
          حقيبة التسوق متعددة البراندات
        </h1>
        <p className="text-sm text-stone-500 mt-1">
          يتم تقسيم شحناتك وحساب الشحن المجاني تلقائياً لكل براند على حدة
        </p>
      </div>

      {quote?.hasStockIssues && (
        <div className="mb-6 rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3 text-sm text-amber-900">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-600" />
          <div className="space-y-1">
            <p className="font-bold">تنبيه بخصوص المخزون:</p>
            {quote.stockIssues.map((issue, idx) => (
              <p key={idx} className="text-xs">
                • {issue}
              </p>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Grouped Cart Items by Brand */}
        <div className="lg:col-span-8 space-y-6">
          {loading && !quote ? (
            <div className="h-72 rounded-3xl bg-stone-200 animate-pulse" />
          ) : (
            quote?.vendorGroups.map((group) => {
              const threshold = group.vendor.freeShippingThreshold;
              const progressPct = threshold
                ? Math.min(100, Math.round((group.subtotal / threshold) * 100))
                : 0;

              return (
                <section
                  key={group.vendor.id}
                  className="bg-white rounded-3xl border border-[#E6E0D6] overflow-hidden"
                >
                  {/* Brand Header */}
                  <div className="px-6 py-4 bg-[#FAF8F5] border-b border-[#E6E0D6] flex flex-wrap items-center justify-between gap-3">
                    <Link
                      href={`/brand/${group.vendor.slug}`}
                      className="flex items-center gap-3 group"
                    >
                      <img
                        src={group.vendor.logoUrl}
                        alt={group.vendor.storeName}
                        className="w-10 h-10 rounded-xl border border-stone-200"
                      />
                      <div>
                        <div className="flex items-center gap-1.5">
                          <h2 className="font-extrabold text-base group-hover:text-[#A45A45] transition">
                            {group.vendor.storeName}
                          </h2>
                          {group.vendor.isVerified && (
                            <BadgeCheck className="w-4 h-4 text-[#A45A45]" />
                          )}
                        </div>
                        <span className="text-xs text-stone-500">
                          شحنة مستقلة من مستودع البراند
                        </span>
                      </div>
                    </Link>

                    <div className="text-left">
                      <span className="text-xs text-stone-500 block">
                        تكلفة شحن البراند
                      </span>
                      <span
                        className={`text-sm font-extrabold ${
                          group.shippingFee === 0
                            ? "text-emerald-700"
                            : "text-[#141414]"
                        }`}
                      >
                        {group.shippingFee === 0
                          ? "شحن مجاني!"
                          : formatEGP(group.shippingFee)}
                      </span>
                    </div>
                  </div>

                  {/* Live Free Shipping Progress Bar per Brand */}
                  {threshold !== null && (
                    <div className="px-6 py-3.5 bg-white border-b border-stone-100 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 font-bold">
                          <Truck
                            className={`w-4 h-4 ${
                              group.freeShippingQualified
                                ? "text-emerald-700"
                                : "text-[#A45A45]"
                            }`}
                          />
                          {group.freeShippingQualified ? (
                            <span className="text-emerald-800">
                              مبروك! حصلت على شحن مجاني من{" "}
                              {group.vendor.storeName}
                            </span>
                          ) : (
                            <span className="text-stone-700">
                              أضف{" "}
                              <strong className="text-[#A45A45]">
                                {formatEGP(group.amountToFreeShipping)}
                              </strong>{" "}
                              من {group.vendor.storeName} للحصول على شحن مجاني
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-bold text-stone-400">
                          {progressPct}%
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-stone-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            group.freeShippingQualified
                              ? "bg-emerald-600"
                              : "bg-[#A45A45]"
                          }`}
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Line Items */}
                  <div className="divide-y divide-stone-100">
                    {group.items.map((item) => (
                      <div
                        key={item.variantId}
                        className="p-5 sm:p-6 flex items-center gap-4"
                      >
                        <Link
                          href={`/product/${item.productSlug}`}
                          className="w-20 h-24 rounded-xl overflow-hidden bg-[#F2EEE8] border border-stone-200 shrink-0"
                        >
                          <img
                            src={item.imageUrl}
                            alt={item.productTitle}
                            className="w-full h-full object-cover"
                          />
                        </Link>

                        <div className="flex-1 min-w-0 space-y-1">
                          <Link
                            href={`/product/${item.productSlug}`}
                            className="font-bold text-sm sm:text-base text-[#141414] hover:text-[#A45A45] line-clamp-1"
                          >
                            {item.productTitle}
                          </Link>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                            <span className="inline-flex items-center gap-1">
                              <span
                                className="w-3 h-3 rounded-full border border-stone-300"
                                style={{ backgroundColor: item.colorHex }}
                              />
                              {item.colorName}
                            </span>
                            <span>·</span>
                            <span className="font-bold text-[#141414]">
                              مقاس {item.size}
                            </span>
                            {!item.inStock && (
                              <span className="text-red-600 font-bold">
                                (المتاح: {item.stockQuantity})
                              </span>
                            )}
                          </div>
                          <div className="text-sm font-extrabold text-[#141414] pt-1">
                            {formatEGP(item.unitPrice)}
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row items-end sm:items-center gap-3">
                          <div className="flex items-center border border-[#E6E0D6] rounded-full bg-[#FAF8F5]">
                            <button suppressHydrationWarning
                              type="button"
                              onClick={() =>
                                updateCartQuantity(
                                  item.variantId,
                                  item.quantity - 1
                                )
                              }
                              className="p-2 hover:text-[#A45A45] cursor-pointer"
                              aria-label="إنقاص الكمية"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="px-3 text-xs font-extrabold">
                              {item.quantity}
                            </span>
                            <button suppressHydrationWarning
                              type="button"
                              disabled={item.quantity >= item.stockQuantity}
                              onClick={() =>
                                updateCartQuantity(
                                  item.variantId,
                                  item.quantity + 1
                                )
                              }
                              className="p-2 hover:text-[#A45A45] disabled:opacity-30 cursor-pointer"
                              aria-label="زيادة الكمية"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="flex items-center gap-3">
                            <span className="font-extrabold text-sm min-w-[78px] text-left">
                              {formatEGP(item.lineTotal)}
                            </span>
                            <button suppressHydrationWarning
                              type="button"
                              onClick={() => removeFromCart(item.variantId)}
                              className="p-2 text-stone-400 hover:text-red-600 cursor-pointer"
                              aria-label="حذف المنتج"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })
          )}
        </div>

        {/* Right: Order Summary, Governorate Shipping & Promo Code */}
        {quote && quote.vendorGroups.length > 0 && (
          <aside className="lg:col-span-4 bg-white rounded-3xl border border-[#E6E0D6] p-6 space-y-6 sticky top-28">
            <h2 className="text-lg font-extrabold">ملخص الحقيبة</h2>

            {/* Governorate Selector */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-stone-600 block">
                محافظة التوصيل (تُحدث الشحن لكل براند)
              </label>
              <select suppressHydrationWarning
                value={governorate}
                onChange={(e) =>
                  handleGovernorateChange(e.target.value as GovernorateKey)
                }
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm font-semibold focus:outline-none focus:border-[#141414]"
              >
                {GOVERNORATES.map((g) => (
                  <option key={g.key} value={g.key}>
                    {g.label} ({formatEGP(g.shippingFee)} لكل براند)
                  </option>
                ))}
              </select>
            </div>

            {/* Promo Code */}
            <form onSubmit={handleApplyPromo} className="space-y-2">
              <label className="text-xs font-bold text-stone-600 block">
                كود الخصم (جرّب KHAMA10 أو CAIRO15)
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Tag className="w-4 h-4 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  <input suppressHydrationWarning
                    type="text"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                    placeholder="أدخل الكود..."
                    className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] pr-9 pl-3 py-2.5 text-xs font-bold uppercase focus:outline-none focus:border-[#141414]"
                  />
                </div>
                <button suppressHydrationWarning
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-[#141414] text-white text-xs font-bold hover:bg-[#A45A45] transition cursor-pointer"
                >
                  تطبيق
                </button>
              </div>

              {quote.promoApplied && (
                <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-3 py-2 text-xs">
                  <span className="font-bold">
                    تم تفعيل {quote.promoApplied.code} (خصم{" "}
                    {formatEGP(quote.discountAmount)})
                  </span>
                  <button suppressHydrationWarning
                    type="button"
                    onClick={handleRemovePromo}
                    className="underline font-bold cursor-pointer"
                  >
                    إزالة
                  </button>
                </div>
              )}

              {quote.promoError && (
                <p className="text-xs text-red-600 font-semibold">
                  {quote.promoError}
                </p>
              )}
            </form>

            {/* Totals Breakdown */}
            <div className="space-y-2.5 pt-4 border-t border-[#E6E0D6] text-sm">
              <div className="flex items-center justify-between text-stone-600">
                <span>المجموع الفرعي للمنتجات</span>
                <span className="font-bold text-[#141414]">
                  {formatEGP(quote.subtotalAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between text-stone-600">
                <span>
                  إجمالي الشحن ({quote.vendorGroups.length} براند)
                </span>
                <span className="font-bold text-[#141414]">
                  {quote.shippingTotal === 0
                    ? "مجاني"
                    : formatEGP(quote.shippingTotal)}
                </span>
              </div>
              {quote.discountAmount > 0 && (
                <div className="flex items-center justify-between text-emerald-700">
                  <span>الخصم</span>
                  <span className="font-bold">
                    - {formatEGP(quote.discountAmount)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between pt-3 border-t border-stone-200 text-base font-extrabold">
                <span>الإجمالي النهائي</span>
                <span>{formatEGP(quote.totalAmount)}</span>
              </div>
            </div>

            <Link
              href="/checkout"
              className={`w-full py-3.5 px-6 rounded-full font-extrabold text-sm text-center flex items-center justify-center gap-2 transition ${
                quote.hasStockIssues
                  ? "bg-stone-300 text-stone-600 pointer-events-none"
                  : "bg-[#141414] text-white hover:bg-[#A45A45]"
              }`}
            >
              <span>متابعة لإتمام الطلب</span>
              <ArrowLeft className="w-4 h-4" />
            </Link>
          </aside>
        )}
      </div>
    </div>
  );
}
