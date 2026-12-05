"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
} from "lucide-react";
import { useAuthCart } from "@/components/AuthCartProvider";
import { useLocale } from "@/components/I18nProvider";
import {
  GOVERNORATES,
  formatEGP,
  getGovernorateLabel,
  type GovernorateKey,
} from "@/lib/constants";
import type { CartQuoteResult } from "@/lib/checkout-engine";

export default function CartPage() {
  const {
    cart,
    updateCartQuantity,
    removeFromCart,
    removeVariantsFromCart,
    showToast,
  } = useAuthCart();
  const { locale, localize } = useLocale();
  const isEn = locale === "en";
  const ForwardArrow = isEn ? ArrowRight : ArrowLeft;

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
        setLoading(false);
      }
    };
    void fetchQuote();
    return () => controller.abort();
  }, [cart, governorate, appliedPromo, locale, isEn, removeVariantsFromCart, showToast]);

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
    showToast(isEn ? "Promo code removed" : "تمت إزالة كود الخصم", "info");
  };

  if (!loading && (!quote || quote.vendorGroups.length === 0)) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white rounded-3xl border border-[#E6E0D6] p-12 text-center space-y-5">
          <div className="w-16 h-16 rounded-full bg-[#FAF8F5] border border-[#E6E0D6] mx-auto flex items-center justify-center">
            <ShoppingBag className="w-7 h-7 text-stone-400" />
          </div>
          <h1 className="text-2xl font-extrabold">
            {isEn ? "Your shopping bag is empty" : "حقيبة التسوق فارغة"}
          </h1>
          <p className="text-sm text-stone-500 max-w-md mx-auto">
            {isEn
              ? "Browse the latest drops from local Egyptian brands and add your favorite pieces to unlock free brand shipping."
              : "تصفح أحدث إصدارات البراندات المصرية وأضف قطعك المفضلة لتستفيد من الشحن المجاني لكل براند."}
          </p>
          <Link
            href="/shop"
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#141414] text-white text-sm font-extrabold hover:bg-[#A45A45] transition"
          >
            <span>{isEn ? "Explore Catalog" : "اكتشف الكتالوج"}</span>
            <ForwardArrow className="w-4 h-4" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <div className="mb-8">
        <h1 className="text-2xl sm:text-3xl font-extrabold">
          {isEn
            ? "Multi-Store Shopping Bag"
            : "حقيبة التسوق متعددة المتاجر"}
        </h1>
        <p className="text-sm text-stone-500 mt-1">
          {isEn
            ? "Shipments and free-shipping thresholds are automatically calculated per brand"
            : "يتم تقسيم شحناتك وحساب الشحن المجاني تلقائياً لكل متجر على حدة"}
        </p>
      </div>

      {quote?.hasStockIssues && (
        <div className="mb-6 rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3 text-sm text-amber-900">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-600" />
          <div className="space-y-1">
            <p className="font-bold">
              {isEn ? "Inventory Alert:" : "تنبيه بخصوص المخزون:"}
            </p>
            {quote.stockIssues.map((issue, idx) => (
              <p key={idx} className="text-xs">
                • {issue}
              </p>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-6">
          {loading && !quote ? (
            <div className="h-72 rounded-3xl bg-stone-200 animate-pulse" />
          ) : (
            quote?.vendorGroups.map((group) => {
              const storeName = localize(
                group.vendor.storeName,
                group.vendor.storeNameEn
              );
              const threshold = group.vendor.freeShippingThreshold;
              const progressPct = threshold
                ? Math.min(100, Math.round((group.subtotal / threshold) * 100))
                : 0;

              return (
                <section
                  key={group.vendor.id}
                  className="bg-white rounded-3xl border border-[#E6E0D6] overflow-hidden"
                >
                  <div className="px-6 py-4 bg-[#FAF8F5] border-b border-[#E6E0D6] flex flex-wrap items-center justify-between gap-3">
                    <Link
                      href={`/brand/${group.vendor.slug}`}
                      className="flex items-center gap-3 group"
                    >
                      <img
                        src={group.vendor.logoUrl}
                        alt={storeName}
                        className="w-10 h-10 rounded-xl border border-stone-200"
                      />
                      <div>
                        <div className="flex items-center gap-1.5">
                          <h2 className="font-extrabold text-base group-hover:text-[#A45A45] transition">
                            {storeName}
                          </h2>
                          {group.vendor.isVerified && (
                            <BadgeCheck className="w-4 h-4 text-[#A45A45]" />
                          )}
                        </div>
                        <span className="text-xs text-stone-500">
                          {isEn
                            ? "Ships directly from this store's warehouse"
                            : "شحنة مستقلة من مستودع البراند"}
                        </span>
                      </div>
                    </Link>

                    <div className="text-end">
                      <span className="text-xs text-stone-500 block">
                        {isEn ? "Store Shipping" : "تكلفة شحن البراند"}
                      </span>
                      <span
                        className={`text-sm font-extrabold ${
                          group.shippingFee === 0
                            ? "text-emerald-700"
                            : "text-[#141414]"
                        }`}
                      >
                        {group.shippingFee === 0
                          ? isEn
                            ? "Free Shipping!"
                            : "شحن مجاني!"
                          : formatEGP(group.shippingFee, locale)}
                      </span>
                    </div>
                  </div>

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
                              {isEn
                                ? `Congrats! You unlocked free shipping from ${storeName}`
                                : `مبروك! حصلت على شحن مجاني من ${storeName}`}
                            </span>
                          ) : (
                            <span className="text-stone-700">
                              {isEn ? (
                                <>
                                  Add{" "}
                                  <strong className="text-[#A45A45]">
                                    {formatEGP(
                                      group.amountToFreeShipping,
                                      locale
                                    )}
                                  </strong>{" "}
                                  more from {storeName} for free shipping
                                </>
                              ) : (
                                <>
                                  أضف{" "}
                                  <strong className="text-[#A45A45]">
                                    {formatEGP(
                                      group.amountToFreeShipping,
                                      locale
                                    )}
                                  </strong>{" "}
                                  من {storeName} للحصول على شحن مجاني
                                </>
                              )}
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

                  <div className="divide-y divide-stone-100">
                    {group.items.map((item) => {
                      const productTitle = localize(
                        item.productTitle,
                        item.productTitleEn
                      );
                      return (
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
                              alt={productTitle}
                              className="w-full h-full object-cover"
                            />
                          </Link>

                          <div className="flex-1 min-w-0 space-y-1">
                            <Link
                              href={`/product/${item.productSlug}`}
                              className="font-bold text-sm sm:text-base text-[#141414] hover:text-[#A45A45] line-clamp-1"
                            >
                              {productTitle}
                            </Link>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                              <span className="font-bold text-[#141414]">
                                {isEn ? `Size ${item.size}` : `مقاس ${item.size}`}
                              </span>
                              {!item.inStock && (
                                <span className="text-red-600 font-bold">
                                  {isEn
                                    ? `(Available: ${item.stockQuantity})`
                                    : `(المتاح: ${item.stockQuantity})`}
                                </span>
                              )}
                            </div>
                            <div className="text-sm font-extrabold text-[#141414] pt-1">
                              {formatEGP(item.unitPrice, locale)}
                            </div>
                          </div>

                          <div className="flex flex-col sm:flex-row items-end sm:items-center gap-3">
                            <div className="flex items-center border border-[#E6E0D6] rounded-full bg-[#FAF8F5]">
                              <button
                                suppressHydrationWarning
                                type="button"
                                onClick={() =>
                                  updateCartQuantity(
                                    item.variantId,
                                    item.quantity - 1
                                  )
                                }
                                className="p-2 hover:text-[#A45A45] cursor-pointer"
                                aria-label={
                                  isEn ? "Decrease quantity" : "إنقاص الكمية"
                                }
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="px-3 text-xs font-extrabold">
                                {item.quantity}
                              </span>
                              <button
                                suppressHydrationWarning
                                type="button"
                                disabled={item.quantity >= item.stockQuantity}
                                onClick={() =>
                                  updateCartQuantity(
                                    item.variantId,
                                    item.quantity + 1
                                  )
                                }
                                className="p-2 hover:text-[#A45A45] disabled:opacity-30 cursor-pointer"
                                aria-label={
                                  isEn ? "Increase quantity" : "زيادة الكمية"
                                }
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <div className="flex items-center gap-3">
                              <span className="font-extrabold text-sm min-w-[78px] text-end">
                                {formatEGP(item.lineTotal, locale)}
                              </span>
                              <button
                                suppressHydrationWarning
                                type="button"
                                onClick={() => removeFromCart(item.variantId)}
                                className="p-2 text-stone-400 hover:text-red-600 cursor-pointer"
                                aria-label={isEn ? "Remove item" : "حذف المنتج"}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })
          )}
        </div>

        {quote && quote.vendorGroups.length > 0 && (
          <aside className="lg:col-span-4 bg-white rounded-3xl border border-[#E6E0D6] p-6 space-y-6 sticky top-28">
            <h2 className="text-lg font-extrabold">
              {isEn ? "Bag Summary" : "ملخص الحقيبة"}
            </h2>

            <div className="space-y-2">
              <label className="text-xs font-bold text-stone-600 block">
                {isEn
                  ? "Delivery Governorate (updates per-store shipping)"
                  : "محافظة التوصيل (تُحدث الشحن لكل براند)"}
              </label>
              <select
                suppressHydrationWarning
                value={governorate}
                onChange={(e) =>
                  handleGovernorateChange(e.target.value as GovernorateKey)
                }
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm font-semibold focus:outline-none focus:border-[#141414]"
              >
                {GOVERNORATES.map((g) => (
                  <option key={g.key} value={g.key}>
                    {getGovernorateLabel(g.key, locale)} (
                    {formatEGP(g.shippingFee, locale)}{" "}
                    {isEn ? "per store" : "لكل براند"})
                  </option>
                ))}
              </select>
            </div>

            <form onSubmit={handleApplyPromo} className="space-y-2">
              <label className="text-xs font-bold text-stone-600 block">
                {isEn
                  ? "Promo Code (try KHAMA10 or CAIRO15)"
                  : "كود الخصم (جرّب KHAMA10 أو CAIRO15)"}
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Tag className="w-4 h-4 text-stone-400 absolute start-3 top-1/2 -translate-y-1/2" />
                  <input
                    suppressHydrationWarning
                    type="text"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                    placeholder={isEn ? "Enter code..." : "أدخل الكود..."}
                    className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] ps-9 pe-3 py-2.5 text-xs font-bold uppercase focus:outline-none focus:border-[#141414]"
                  />
                </div>
                <button
                  suppressHydrationWarning
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-[#141414] text-white text-xs font-bold hover:bg-[#A45A45] transition cursor-pointer"
                >
                  {isEn ? "Apply" : "تطبيق"}
                </button>
              </div>

              {quote.promoApplied && (
                <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-3 py-2 text-xs">
                  <span className="font-bold">
                    {isEn
                      ? `${quote.promoApplied.code} applied (-${formatEGP(quote.discountAmount, locale)})`
                      : `تم تفعيل ${quote.promoApplied.code} (خصم ${formatEGP(quote.discountAmount, locale)})`}
                  </span>
                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={handleRemovePromo}
                    className="underline font-bold cursor-pointer"
                  >
                    {isEn ? "Remove" : "إزالة"}
                  </button>
                </div>
              )}

              {quote.promoError && (
                <p className="text-xs text-red-600 font-semibold">
                  {quote.promoError}
                </p>
              )}
            </form>

            <div className="space-y-2.5 pt-4 border-t border-[#E6E0D6] text-sm">
              <div className="flex items-center justify-between text-stone-600">
                <span>{isEn ? "Items Subtotal" : "المجموع الفرعي للمنتجات"}</span>
                <span className="font-bold text-[#141414]">
                  {formatEGP(quote.subtotalAmount, locale)}
                </span>
              </div>
              <div className="flex items-center justify-between text-stone-600">
                <span>
                  {isEn
                    ? `Total Shipping (${quote.vendorGroups.length} ${quote.vendorGroups.length === 1 ? "store" : "stores"})`
                    : `إجمالي الشحن (${quote.vendorGroups.length} براند)`}
                </span>
                <span className="font-bold text-[#141414]">
                  {quote.shippingTotal === 0
                    ? isEn
                      ? "Free"
                      : "مجاني"
                    : formatEGP(quote.shippingTotal, locale)}
                </span>
              </div>
              {quote.discountAmount > 0 && (
                <div className="flex items-center justify-between text-emerald-700">
                  <span>{isEn ? "Discount" : "الخصم"}</span>
                  <span className="font-bold">
                    - {formatEGP(quote.discountAmount, locale)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between pt-3 border-t border-stone-200 text-base font-extrabold">
                <span>{isEn ? "Grand Total" : "الإجمالي النهائي"}</span>
                <span>{formatEGP(quote.totalAmount, locale)}</span>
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
              <span>{isEn ? "Proceed to Checkout" : "متابعة لإتمام الطلب"}</span>
              <ForwardArrow className="w-4 h-4" />
            </Link>
          </aside>
        )}
      </div>
    </div>
  );
}
