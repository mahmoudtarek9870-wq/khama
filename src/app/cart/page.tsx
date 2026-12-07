"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Layers,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  Tag,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { useAuthCart } from "@/components/AuthCartProvider";
import { useLocale } from "@/components/I18nProvider";
import { encodeRouteSlug } from "@/lib/slugs";
import {
  GOVERNORATES,
  formatEGP,
  getGovernorateLabel,
  roundMoney,
  type GovernorateKey,
} from "@/lib/constants";
import type {
  CartQuoteResult,
  QuotedLineItem,
  QuotedOutfitBundle,
} from "@/lib/checkout-engine";

export default function CartPage() {
  const {
    cart,
    updateCartQuantity,
    removeFromCart,
    removeVariantsFromCart,
    updateOutfitBundleQuantity,
    removeOutfitBundle,
    breakOutfitBundlePiece,
    showToast,
  } = useAuthCart();
  const { locale, localize, t } = useLocale();
  const isEn = locale === "en";
  const ForwardArrow = isEn ? ArrowRight : ArrowLeft;

  const [governorate, setGovernorate] = useState<GovernorateKey>("Cairo");
  const [promoInput, setPromoInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState("");
  const [quote, setQuote] = useState<CartQuoteResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [breakModal, setBreakModal] = useState<{
    bundle: QuotedOutfitBundle;
    targetItem: QuotedLineItem;
  } | null>(null);

  useEffect(() => {
    if (!breakModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setBreakModal(null);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [breakModal]);

  const totalCartQtyByVariant = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart) {
      map.set(item.variantId, (map.get(item.variantId) ?? 0) + item.quantity);
    }
    return map;
  }, [cart]);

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

      {quote && quote.bundleWarnings && quote.bundleWarnings.length > 0 && (
        <div className="mb-6 rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3 text-sm text-amber-900">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-600" />
          <div className="space-y-1">
            <p className="font-bold">
              {isEn ? "Outfit Bundle Notice:" : "تنبيه بخصوص باقة الطقم:"}
            </p>
            {quote.bundleWarnings.map((warning, idx) => (
              <p key={idx} className="text-xs">
                • {warning}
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
                      href={`/brand/${encodeRouteSlug(group.vendor.slug)}`}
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
                    {/* Grouped Outfit Bundles */}
                    {group.outfitBundles.map((bundle) => {
                      const bundleTitle = localize(
                        bundle.title,
                        bundle.titleEn
                      );
                      const canIncrementBundle = bundle.items.every(
                        (piece) =>
                          (totalCartQtyByVariant.get(piece.variantId) ?? 0) +
                            1 <=
                          piece.stockQuantity
                      );

                      return (
                        <div
                          key={bundle.bundleGroupKey}
                          className="p-5 sm:p-6 bg-[#FAF8F5]/60 space-y-4"
                        >
                          {/* Bundle Header */}
                          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E6E0D6]">
                            <div className="flex items-center gap-3 min-w-0">
                              <Link
                                href={`/outfits/${encodeRouteSlug(bundle.outfitSlug)}`}
                                className="w-14 h-16 rounded-xl overflow-hidden bg-[#F2EEE8] border border-stone-200 shrink-0"
                              >
                                <img
                                  src={bundle.imageUrl}
                                  alt={bundleTitle}
                                  className="w-full h-full object-cover"
                                />
                              </Link>
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#A45A45]/10 text-[#A45A45] text-[10px] font-extrabold">
                                    <Sparkles className="w-3 h-3" />
                                    <span>{t("outfitBadgeLabel")}</span>
                                  </span>
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-[#E6E0D6] text-[10px] font-bold text-stone-600">
                                    <Layers className="w-3 h-3" />
                                    <span>
                                      {t("outfitPiecesCount", {
                                        count: bundle.items.length,
                                      })}
                                    </span>
                                  </span>
                                  {bundle.savingsAmount > 0 && (
                                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-[10px] font-extrabold">
                                      {t("outfitSaveAmount", {
                                        amount: formatEGP(
                                          bundle.savingsAmount,
                                          locale
                                        ),
                                      })}
                                    </span>
                                  )}
                                </div>
                                <Link
                                  href={`/outfits/${encodeRouteSlug(bundle.outfitSlug)}`}
                                  className="font-extrabold text-sm sm:text-base text-[#141414] hover:text-[#A45A45] block truncate"
                                >
                                  {bundleTitle}
                                </Link>
                              </div>
                            </div>

                            <div className="flex items-center gap-3 flex-wrap">
                              <div className="flex items-center border border-[#E6E0D6] rounded-full bg-white">
                                <button
                                  suppressHydrationWarning
                                  type="button"
                                  onClick={() =>
                                    updateOutfitBundleQuantity(
                                      bundle.bundleGroupKey,
                                      bundle.quantity - 1
                                    )
                                  }
                                  className="p-2 hover:text-[#A45A45] cursor-pointer"
                                  aria-label={
                                    isEn ? "Decrease outfit sets" : "إنقاص كمية الطقم"
                                  }
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="px-3 text-xs font-extrabold">
                                  {bundle.quantity}
                                </span>
                                <button
                                  suppressHydrationWarning
                                  type="button"
                                  disabled={!canIncrementBundle}
                                  onClick={() =>
                                    updateOutfitBundleQuantity(
                                      bundle.bundleGroupKey,
                                      bundle.quantity + 1
                                    )
                                  }
                                  className="p-2 hover:text-[#A45A45] disabled:opacity-30 cursor-pointer"
                                  aria-label={
                                    isEn ? "Increase outfit sets" : "زيادة كمية الطقم"
                                  }
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              <div className="text-end">
                                <span className="font-extrabold text-sm sm:text-base text-[#141414] block">
                                  {formatEGP(bundle.effectiveTotal, locale)}
                                </span>
                                {bundle.savingsAmount > 0 && (
                                  <span className="text-[11px] text-stone-400 line-through">
                                    {formatEGP(bundle.individualTotal, locale)}
                                  </span>
                                )}
                              </div>

                              <button
                                suppressHydrationWarning
                                type="button"
                                onClick={() =>
                                  removeOutfitBundle(bundle.bundleGroupKey)
                                }
                                title={isEn ? "Remove entire outfit" : "حذف الطقم بالكامل"}
                                className="p-2 rounded-full text-stone-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                                aria-label={
                                  isEn ? "Remove entire outfit" : "حذف الطقم بالكامل"
                                }
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          {/* Included Bundle Pieces */}
                          <div className="space-y-2.5 ps-3 sm:ps-4 border-s-2 border-[#A45A45]/45">
                            {bundle.items.map((piece) => {
                              const pieceTitle = localize(
                                piece.productTitle,
                                piece.productTitleEn
                              );
                              const discounted =
                                piece.unitPrice < piece.originalUnitPrice;

                              return (
                                <div
                                  key={`${bundle.bundleGroupKey}-${piece.variantId}`}
                                  className="rounded-2xl bg-white border border-[#E6E0D6] p-3 flex items-center gap-3"
                                >
                                  <Link
                                    href={`/product/${encodeRouteSlug(piece.productSlug)}`}
                                    className="w-14 h-16 rounded-lg overflow-hidden bg-[#F2EEE8] border border-stone-200 shrink-0"
                                  >
                                    <img
                                      src={piece.imageUrl}
                                      alt={pieceTitle}
                                      className="w-full h-full object-cover"
                                    />
                                  </Link>

                                  <div className="flex-1 min-w-0 space-y-0.5">
                                    <Link
                                      href={`/product/${encodeRouteSlug(piece.productSlug)}`}
                                      className="font-bold text-xs sm:text-sm text-[#141414] hover:text-[#A45A45] line-clamp-1"
                                    >
                                      {pieceTitle}
                                    </Link>
                                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-500">
                                      <span className="inline-flex items-center gap-1">
                                        <span
                                          className="w-2.5 h-2.5 rounded-full border border-stone-300"
                                          style={{
                                            backgroundColor: piece.colorHex,
                                          }}
                                        />
                                        {piece.colorName}
                                      </span>
                                      <span className="font-bold text-[#141414]">
                                        ·{" "}
                                        {isEn
                                          ? `Size ${piece.size}`
                                          : `مقاس ${piece.size}`}
                                      </span>
                                      <span>· ×{piece.quantity}</span>
                                      {!piece.inStock && (
                                        <span className="text-red-600 font-bold">
                                          {isEn
                                            ? `(Available: ${piece.stockQuantity})`
                                            : `(المتاح: ${piece.stockQuantity})`}
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-baseline gap-2 text-xs pt-0.5">
                                      <span className="font-extrabold text-[#141414]">
                                        {formatEGP(piece.unitPrice, locale)}
                                      </span>
                                      {discounted && (
                                        <span className="text-[11px] text-stone-400 line-through">
                                          {formatEGP(
                                            piece.originalUnitPrice,
                                            locale
                                          )}
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2.5 shrink-0">
                                    <span className="font-extrabold text-xs sm:text-sm text-[#141414]">
                                      {formatEGP(piece.lineTotal, locale)}
                                    </span>
                                    <button
                                      suppressHydrationWarning
                                      type="button"
                                      onClick={() =>
                                        setBreakModal({
                                          bundle,
                                          targetItem: piece,
                                        })
                                      }
                                      title={
                                        isEn
                                          ? "Remove piece (breaks outfit bundle)"
                                          : "حذف القطعة (يفك خصم الطقم)"
                                      }
                                      className="p-1.5 rounded-full text-stone-400 hover:text-amber-700 hover:bg-amber-50 transition cursor-pointer"
                                      aria-label={
                                        isEn
                                          ? "Remove piece from outfit"
                                          : "حذف القطعة من الطقم"
                                      }
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}

                    {/* Standalone Items */}
                    {group.items
                      .filter((item) => !item.bundleGroupKey)
                      .map((item) => {
                      const productTitle = localize(
                        item.productTitle,
                        item.productTitleEn
                      );
                      const maxStandaloneQty = Math.max(
                        item.quantity,
                        item.stockQuantity -
                          ((totalCartQtyByVariant.get(item.variantId) ?? 0) -
                            item.quantity)
                      );
                      return (
                        <div
                          key={item.variantId}
                          className="p-5 sm:p-6 flex items-center gap-4"
                        >
                          <Link
                            href={`/product/${encodeRouteSlug(item.productSlug)}`}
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
                              href={`/product/${encodeRouteSlug(item.productSlug)}`}
                              className="font-bold text-sm sm:text-base text-[#141414] hover:text-[#A45A45] line-clamp-1"
                            >
                              {productTitle}
                            </Link>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                              <span className="inline-flex items-center gap-1">
                                <span
                                  className="w-2.5 h-2.5 rounded-full border border-stone-300"
                                  style={{ backgroundColor: item.colorHex }}
                                />
                                {item.colorName}
                              </span>
                              <span className="font-bold text-[#141414]">
                                · {isEn ? `Size ${item.size}` : `مقاس ${item.size}`}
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
                                disabled={item.quantity >= maxStandaloneQty}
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
              {quote.bundleSavingsTotal > 0 && (
                <div className="flex items-center justify-between text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 text-xs font-extrabold">
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    {isEn
                      ? "Outfit Bundle Savings (included)"
                      : "توفير باقات الأطقم (مشمول)"}
                  </span>
                  <span>- {formatEGP(quote.bundleSavingsTotal, locale)}</span>
                </div>
              )}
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

      {/* Break-Bundle Warning Modal with Live Price Comparison */}
      {breakModal && (() => {
        const { bundle, targetItem } = breakModal;
        const totalPieces = bundle.items.length;
        const remainingPieces = bundle.items.filter(
          (i) => i.variantId !== targetItem.variantId
        );
        const remainingStandaloneTotal = roundMoney(
          remainingPieces.reduce(
            (sum, i) => sum + i.originalUnitPrice * i.quantity,
            0
          )
        );
        const targetTitle = localize(
          targetItem.productTitle,
          targetItem.productTitleEn
        );
        const bundleTitle = localize(bundle.title, bundle.titleEn);

        return (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div className="bg-white rounded-3xl border border-[#E6E0D6] max-w-lg w-full p-6 space-y-5 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-extrabold text-[#141414]">
                      {isEn
                        ? "Removing this piece breaks the outfit discount"
                        : "تنبيه: حذف هذه القطعة يُلغي خصم الطقم"}
                    </h3>
                    <p className="text-xs text-stone-500 mt-0.5">
                      {isEn
                        ? `Piece "${targetTitle}" is part of "${bundleTitle}". Compare prices before confirming:`
                        : `القطعة "${targetTitle}" جزء من طقم "${bundleTitle}". قارن التكلفة قبل المتابعة:`}
                    </p>
                  </div>
                </div>
                <button
                  suppressHydrationWarning
                  type="button"
                  onClick={() => setBreakModal(null)}
                  className="p-1.5 rounded-full hover:bg-stone-100 text-stone-500 cursor-pointer"
                  aria-label={isEn ? "Close dialog" : "إغلاق التنبيه"}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Live Comparison Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Keep Full Outfit */}
                <div className="rounded-2xl border-2 border-emerald-600 bg-emerald-50/70 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-emerald-950">
                      {isEn
                        ? `Keep Full Outfit (${totalPieces} pieces)`
                        : `الطقم كامل (${totalPieces} قطع)`}
                    </span>
                    <Sparkles className="w-4 h-4 text-emerald-700 shrink-0" />
                  </div>
                  <div className="text-xl font-extrabold text-emerald-950">
                    {formatEGP(bundle.effectiveTotal, locale)}
                  </div>
                  {bundle.savingsAmount > 0 && (
                    <div className="space-y-0.5 text-[11px]">
                      <span className="text-stone-500 line-through block">
                        {formatEGP(bundle.individualTotal, locale)}
                      </span>
                      <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-700 text-white font-extrabold">
                        {isEn
                          ? `You save ${formatEGP(bundle.savingsAmount, locale)}`
                          : `توفر ${formatEGP(bundle.savingsAmount, locale)}`}
                      </span>
                    </div>
                  )}
                </div>

                {/* Buy Remaining N-1 Pieces Individually */}
                <div className="rounded-2xl border border-[#E6E0D6] bg-[#FAF8F5] p-4 space-y-2">
                  <span className="text-xs font-extrabold text-[#141414] block">
                    {isEn
                      ? `Remaining (${remainingPieces.length} pieces) Individually`
                      : `باقي القطع (${remainingPieces.length}) منفردة بدون خصم`}
                  </span>
                  <div className="text-xl font-extrabold text-[#A45A45]">
                    {formatEGP(remainingStandaloneTotal, locale)}
                  </div>
                  <div className="space-y-1 pt-1 border-t border-stone-200/70">
                    {remainingPieces.map((rem) => (
                      <div
                        key={rem.variantId}
                        className="flex items-center justify-between gap-2 text-[11px] text-stone-600"
                      >
                        <span className="truncate">
                          {rem.quantity}×{" "}
                          {localize(rem.productTitle, rem.productTitleEn)}
                        </span>
                        <span className="font-bold text-[#141414] shrink-0">
                          {formatEGP(
                            roundMoney(rem.originalUnitPrice * rem.quantity),
                            locale
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {remainingStandaloneTotal >= bundle.effectiveTotal && (
                <p className="text-xs font-bold text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                  {isEn
                    ? `Notice: Buying only ${remainingPieces.length} pieces individually costs ${formatEGP(remainingStandaloneTotal, locale)} — keeping all ${totalPieces} pieces in the outfit costs ${formatEGP(bundle.effectiveTotal, locale)}!`
                    : `ملاحظة: شراء ${remainingPieces.length} قطع منفردة تكلفته ${formatEGP(remainingStandaloneTotal, locale)} بدون الخصم، بينما الطقم الكامل (${totalPieces} قطع) بـ ${formatEGP(bundle.effectiveTotal, locale)}!`}
                </p>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <button
                  suppressHydrationWarning
                  type="button"
                  onClick={() => setBreakModal(null)}
                  className="flex-1 py-3 px-4 rounded-full bg-[#141414] text-white text-xs sm:text-sm font-extrabold hover:bg-emerald-800 transition cursor-pointer"
                >
                  {isEn
                    ? "Keep Full Outfit & Discount"
                    : "الاحتفاظ بالطقم كامل والخصم"}
                </button>
                <button
                  suppressHydrationWarning
                  type="button"
                  onClick={() => {
                    breakOutfitBundlePiece(
                      bundle.bundleGroupKey,
                      targetItem.variantId
                    );
                    setBreakModal(null);
                  }}
                  className="flex-1 py-3 px-4 rounded-full border border-red-300 text-red-700 bg-red-50 hover:bg-red-100 text-xs sm:text-sm font-extrabold transition cursor-pointer"
                >
                  {isEn
                    ? "Continue Removing & Buy Individually"
                    : "متابعة الحذف والشراء فردياً"}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
