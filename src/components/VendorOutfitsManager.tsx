"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Layers,
  Languages,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useLocale } from "@/components/I18nProvider";
import { formatEGP, roundMoney } from "@/lib/constants";
import {
  PRODUCT_GENDERS,
  getProductGenderLabel,
  suggestOutfitGender,
  type ProductGender,
} from "@/lib/gender";
import type { OutfitDTO } from "@/lib/outfits";

export interface VendorOutfitSourceProduct {
  id: string;
  title: string;
  titleEn?: string | null;
  slug: string;
  gender?: ProductGender;
  basePrice: number;
  isActive: boolean;
  category: { id: string; name: string; nameEn?: string | null };
  images: { imageUrl: string }[];
  variants: { id: string; stockQuantity: number }[];
}

interface VendorOutfitsManagerProps {
  vendorName: string;
  products: VendorOutfitSourceProduct[];
  outfits: OutfitDTO[];
  onRefresh: () => Promise<void>;
  showToast: (message: string, tone?: "success" | "error" | "info") => void;
}

export function VendorOutfitsManager({
  vendorName,
  products,
  outfits,
  onRefresh,
  showToast,
}: VendorOutfitsManagerProps) {
  const { locale, localize } = useLocale();
  const isEn = locale === "en";
  const NextArrow = isEn ? ArrowRight : ArrowLeft;
  const BackArrow = isEn ? ArrowLeft : ArrowRight;

  // Builder / Editor Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingOutfit, setEditingOutfit] = useState<OutfitDTO | null>(null);
  const [step, setStep] = useState<1 | 2>(1);
  const [pieceSearch, setPieceSearch] = useState("");
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);

  // Step 2 Form State
  const [title, setTitle] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [description, setDescription] = useState("");
  const [descriptionEn, setDescriptionEn] = useState("");
  const [audienceGender, setAudienceGender] = useState<ProductGender>("UNISEX");
  const [genderManuallyEdited, setGenderManuallyEdited] = useState(false);
  const [showEnSection, setShowEnSection] = useState(false);
  const [imageUrl, setImageUrl] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [bundlePriceInput, setBundlePriceInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [busyOutfitId, setBusyOutfitId] = useState<string | null>(null);

  const activeProducts = useMemo(
    () => products.filter((p) => p.isActive),
    [products]
  );

  const filteredActiveProducts = useMemo(() => {
    const q = pieceSearch.trim().toLowerCase();
    if (!q) return activeProducts;
    return activeProducts.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        (p.titleEn ?? "").toLowerCase().includes(q) ||
        p.category.name.toLowerCase().includes(q) ||
        (p.category.nameEn ?? "").toLowerCase().includes(q)
    );
  }, [activeProducts, pieceSearch]);

  const productById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const selectedProducts = useMemo(
    () =>
      selectedProductIds
        .map((id) => productById.get(id))
        .filter((p): p is VendorOutfitSourceProduct => Boolean(p)),
    [selectedProductIds, productById]
  );

  const selectedIndividualSum = useMemo(
    () => roundMoney(selectedProducts.reduce((sum, p) => sum + p.basePrice, 0)),
    [selectedProducts]
  );

  const parsedBundlePrice = Number(bundlePriceInput);
  const isPriceValid =
    Number.isFinite(parsedBundlePrice) &&
    parsedBundlePrice > 0 &&
    parsedBundlePrice <= selectedIndividualSum;

  const liveSavingsAmount =
    isPriceValid && selectedIndividualSum > parsedBundlePrice
      ? roundMoney(selectedIndividualSum - parsedBundlePrice)
      : 0;
  const liveSavingsPercent =
    selectedIndividualSum > 0 && liveSavingsAmount > 0
      ? Math.round((liveSavingsAmount / selectedIndividualSum) * 100)
      : 0;

  const openCreateBuilder = () => {
    setEditingOutfit(null);
    setStep(1);
    setPieceSearch("");
    setSelectedProductIds([]);
    setTitle("");
    setTitleEn("");
    setDescription("");
    setDescriptionEn("");
    setAudienceGender("UNISEX");
    setGenderManuallyEdited(false);
    setShowEnSection(false);
    setImageUrl("");
    setBundlePriceInput("");
    setModalOpen(true);
  };

  const openEditBuilder = (outfit: OutfitDTO) => {
    setEditingOutfit(outfit);
    setStep(2);
    setPieceSearch("");
    setSelectedProductIds(outfit.items.map((i) => i.productId));
    setTitle(outfit.title);
    setTitleEn(outfit.titleEn ?? "");
    setDescription(outfit.description ?? "");
    setDescriptionEn(outfit.descriptionEn ?? "");
    setAudienceGender(outfit.gender);
    setGenderManuallyEdited(true);
    setShowEnSection(Boolean(outfit.titleEn || outfit.descriptionEn));
    setImageUrl(outfit.imageUrl);
    setBundlePriceInput(String(outfit.bundlePrice));
    setModalOpen(true);
  };

  const togglePiece = (productId: string) => {
    setSelectedProductIds((prev) => {
      if (prev.includes(productId)) {
        return prev.filter((id) => id !== productId);
      }
      if (prev.length >= 6) {
        showToast(
          isEn
            ? "Maximum 6 pieces allowed per outfit"
            : "الحد الأقصى للقطع في الطقم هو 6 قطع",
          "error"
        );
        return prev;
      }
      return [...prev, productId];
    });
  };

  const proceedToStep2 = () => {
    if (selectedProductIds.length < 2) {
      showToast(
        isEn
          ? "Select at least 2 pieces for your outfit"
          : "اختر قطعتين على الأقل للمتابعة",
        "error"
      );
      return;
    }
    if (!editingOutfit && !genderManuallyEdited) {
      setAudienceGender(
        suggestOutfitGender(selectedProducts.map((p) => p.gender))
      );
    }
    if (!bundlePriceInput || Number(bundlePriceInput) > selectedIndividualSum) {
      const suggested = Math.max(1, Math.round(selectedIndividualSum * 0.85));
      setBundlePriceInput(String(suggested));
    }
    setStep(2);
  };

  const handleUploadLookImage = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        showToast(
          json.error ||
            (isEn ? "Failed to upload photo" : "تعذر رفع صورة الإطلالة"),
          "error"
        );
        return;
      }
      setImageUrl(json.url);
      showToast(
        isEn ? "Outfit photo uploaded" : "تم رفع صورة الإطلالة بنجاح"
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const handleApplyDefaultLookbookGraphic = () => {
    const cleanBrand = vendorName.trim() || "MERSAL";
    const sub = `${selectedProductIds.length} PIECES`;
    setImageUrl(
      `/api/brand-svg?kind=lookbook&name=${encodeURIComponent(
        cleanBrand
      )}&subtitle=${encodeURIComponent(sub)}&bg=%23232328&fg=%23FAF8F5`
    );
  };

  const handleSaveOutfit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedProductIds.length < 2 || selectedProductIds.length > 6) {
      showToast(
        isEn
          ? "An outfit must include between 2 and 6 pieces"
          : "يجب أن يحتوي الطقم على 2 إلى 6 قطع",
        "error"
      );
      return;
    }
    if (!imageUrl.trim()) {
      showToast(
        isEn
          ? "Please upload or set a full-outfit model photo"
          : "يرجى رفع أو إضافة صورة الموديل بالطقم الكامل",
        "error"
      );
      return;
    }
    if (!isPriceValid) {
      showToast(
        isEn
          ? `Bundle price must be positive and not exceed ${formatEGP(selectedIndividualSum, locale)}`
          : `سعر الطقم يجب أن يكون أكبر من صفر وألا يتجاوز ${formatEGP(selectedIndividualSum, locale)}`,
        "error"
      );
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = editingOutfit
        ? `/api/vendor/outfits/${editingOutfit.id}`
        : "/api/vendor/outfits";
      const method = editingOutfit ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          titleEn: titleEn.trim() || null,
          description: description.trim() || null,
          descriptionEn: descriptionEn.trim() || null,
          gender: audienceGender,
          imageUrl: imageUrl.trim(),
          bundlePrice: roundMoney(parsedBundlePrice),
          productIds: selectedProductIds,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(
          json.error ||
            (isEn ? "Failed to save outfit" : "تعذر حفظ الطقم"),
          "error"
        );
        return;
      }

      showToast(
        editingOutfit
          ? isEn
            ? "Outfit updated successfully"
            : "تم تحديث الطقم بنجاح"
          : isEn
          ? "Outfit published to your storefront!"
          : "تم نشر الطقم في متجرك بنجاح!"
      );
      setModalOpen(false);
      await onRefresh();
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (outfit: OutfitDTO) => {
    setBusyOutfitId(outfit.id);
    try {
      const res = await fetch(`/api/vendor/outfits/${outfit.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !outfit.isActive }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(
          json.error ||
            (isEn ? "Failed to toggle outfit status" : "تعذر تحديث حالة الطقم"),
          "error"
        );
        return;
      }
      showToast(
        !outfit.isActive
          ? isEn
            ? "Outfit activated"
            : "تم تفعيل الطقم"
          : isEn
          ? "Outfit paused"
          : "تم تعطيل الطقم"
      );
      await onRefresh();
    } finally {
      setBusyOutfitId(null);
    }
  };

  const handleDeleteOutfit = async (outfit: OutfitDTO) => {
    setBusyOutfitId(outfit.id);
    try {
      const res = await fetch(`/api/vendor/outfits/${outfit.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(
          json.error ||
            (isEn ? "Failed to delete outfit" : "تعذر حذف الطقم"),
          "error"
        );
        return;
      }
      showToast(
        isEn
          ? "Outfit deleted (individual products untouched)"
          : "تم حذف الطقم مع الإبقاء على جميع المنتجات الفردية كما هي"
      );
      await onRefresh();
    } finally {
      setBusyOutfitId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#A45A45]" />
            <span>
              {isEn
                ? "Shop the Look — Curated Outfits"
                : "أطقم المتجر (تسوق الإطلالة الكاملة)"}
            </span>
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            {isEn
              ? "Bundle 2–6 active pieces with a lookbook photo and special price — inventory stays shared automatically."
              : "اجمع من 2 إلى 6 قطع نشطة بصورة إطلالة كاملة وسعر باقة مخفّض — مع بقاء المخزون مشتركاً مع المنتجات الأصلية."}
          </p>
        </div>

        <button
          suppressHydrationWarning
          type="button"
          onClick={openCreateBuilder}
          className="px-5 py-2.5 rounded-full bg-[#141414] text-white text-xs font-extrabold hover:bg-[#A45A45] transition inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{isEn ? "Create Outfit" : "إنشاء طقم"}</span>
        </button>
      </div>

      {outfits.length === 0 ? (
        <div className="bg-white rounded-3xl border border-[#E6E0D6] p-12 text-center space-y-4">
          <Sparkles className="w-10 h-10 text-[#A45A45] mx-auto" />
          <h3 className="text-lg font-extrabold">
            {isEn ? "No outfits created yet" : "لا توجد أطقم منشأة بعد"}
          </h3>
          <p className="text-xs text-stone-500 max-w-md mx-auto">
            {isEn
              ? "Increase average order value by styling 2–6 pieces together into one lookbook bundle."
              : "ضاعف مبيعات متجرك عبر تنسيق 2 إلى 6 قطع معاً في طقم متكامل بخصم تشجيعي."}
          </p>
          <button
            suppressHydrationWarning
            type="button"
            onClick={openCreateBuilder}
            className="px-6 py-3 rounded-full bg-[#141414] text-white text-xs font-extrabold hover:bg-[#A45A45] transition inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{isEn ? "Create First Outfit" : "إنشاء أول طقم"}</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {outfits.map((outfit) => {
            const displayTitle = localize(outfit.title, outfit.titleEn);
            const busy = busyOutfitId === outfit.id;

            return (
              <div
                key={outfit.id}
                className="bg-white rounded-3xl border border-[#E6E0D6] overflow-hidden flex flex-col sm:flex-row"
              >
                <div className="sm:w-44 h-56 sm:h-auto bg-[#F2EEE8] shrink-0 overflow-hidden">
                  <img
                    src={outfit.imageUrl}
                    alt={displayTitle}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="flex-1 p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          outfit.isActive
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-stone-200 text-stone-600"
                        }`}
                      >
                        {outfit.isActive
                          ? isEn
                            ? "Active"
                            : "مفعّل"
                          : isEn
                          ? "Paused"
                          : "معطّل"}
                      </span>

                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          outfit.isAvailable
                            ? "bg-sky-100 text-sky-900"
                            : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        {outfit.isAvailable
                          ? isEn
                            ? "In Stock"
                            : "متاح للشراء"
                          : isEn
                          ? "Unavailable (Stock/Piece)"
                          : "غير متاح (نفاد/تعطيل قطعة)"}
                      </span>

                      {outfit.savingsPercent > 0 && (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#A45A45]/10 text-[#A45A45] text-[11px] font-extrabold">
                          {isEn
                            ? `Save ${outfit.savingsPercent}%`
                            : `وفر ${outfit.savingsPercent}%`}
                        </span>
                      )}

                      <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#E6E0D6] text-stone-700 text-[11px] font-bold">
                        {getProductGenderLabel(outfit.gender, locale)}
                      </span>
                    </div>

                    <h3 className="font-extrabold text-base text-[#141414]">
                      {displayTitle}
                    </h3>

                    <div className="flex items-baseline gap-2.5">
                      <span className="text-base font-extrabold text-[#141414]">
                        {formatEGP(outfit.bundlePrice, locale)}
                      </span>
                      {outfit.individualTotal > outfit.bundlePrice && (
                        <span className="text-xs text-stone-400 line-through">
                          {formatEGP(outfit.individualTotal, locale)}
                        </span>
                      )}
                      <span className="text-xs text-stone-500 font-bold">
                        ·{" "}
                        {isEn
                          ? `${outfit.totalPiecesCount} pieces`
                          : `${outfit.totalPiecesCount} قطع`}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {outfit.items.map((item) => {
                        const pTitle = localize(
                          item.product.title,
                          item.product.titleEn
                        );
                        return (
                          <span
                            key={item.id}
                            className={`px-2 py-0.5 rounded-lg border text-[11px] ${
                              item.product.isActive && item.product.totalStock > 0
                                ? "bg-[#FAF8F5] border-[#E6E0D6] text-stone-700"
                                : "bg-red-50 border-red-200 text-red-700"
                            }`}
                          >
                            {pTitle}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-100">
                    <button
                      suppressHydrationWarning
                      type="button"
                      disabled={busy}
                      onClick={() => openEditBuilder(outfit)}
                      className="px-3.5 py-1.5 rounded-full border border-[#E6E0D6] bg-[#FAF8F5] hover:border-[#141414] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>{isEn ? "Edit" : "تعديل"}</span>
                    </button>

                    <button
                      suppressHydrationWarning
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggleActive(outfit)}
                      className="px-3.5 py-1.5 rounded-full border border-[#E6E0D6] text-xs font-bold hover:border-[#141414] cursor-pointer"
                    >
                      {outfit.isActive
                        ? isEn
                          ? "Pause"
                          : "تعطيل"
                        : isEn
                        ? "Activate"
                        : "تفعيل"}
                    </button>

                    <button
                      suppressHydrationWarning
                      type="button"
                      disabled={busy}
                      onClick={() => handleDeleteOutfit(outfit)}
                      className="px-3 py-1.5 rounded-full border border-red-200 text-red-700 hover:bg-red-50 text-xs font-bold inline-flex items-center gap-1 cursor-pointer ms-auto"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>{isEn ? "Delete" : "حذف"}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 2-Step Outfit Builder / Editor Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl border border-[#E6E0D6]">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-[#E6E0D6] flex items-center justify-between gap-3 bg-[#FAF8F5]">
              <div>
                <div className="flex items-center gap-2 text-[11px] font-extrabold text-[#A45A45]">
                  <span>
                    {step === 1
                      ? isEn
                        ? "STEP 1 OF 2 · SELECT PIECES"
                        : "الخطوة 1 من 2 · اختيار قطع الطقم"
                      : isEn
                      ? "STEP 2 OF 2 · PHOTO & PRICING"
                      : "الخطوة 2 من 2 · صورة الإطلالة والتسعير"}
                  </span>
                </div>
                <h3 className="text-lg font-extrabold text-[#141414]">
                  {editingOutfit
                    ? isEn
                      ? "Edit Outfit Bundle"
                      : "تعديل بيانات الطقم"
                    : isEn
                    ? "Create New Shop-the-Look Outfit"
                    : "إنشاء طقم جديد (تسوق الإطلالة)"}
                </h3>
              </div>

              <button
                suppressHydrationWarning
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-full hover:bg-stone-200/70 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {step === 1 ? (
              <>
                <div className="p-6 space-y-4 overflow-y-auto flex-1">
                  <div className="relative">
                    <Search className="w-4 h-4 text-stone-400 absolute start-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      suppressHydrationWarning
                      type="text"
                      value={pieceSearch}
                      onChange={(e) => setPieceSearch(e.target.value)}
                      placeholder={
                        isEn
                          ? "Search your active products..."
                          : "ابحث في منتجات متجرك النشطة..."
                      }
                      className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] ps-10 pe-4 py-2.5 text-sm focus:outline-none focus:border-[#141414]"
                    />
                  </div>

                  {filteredActiveProducts.length === 0 ? (
                    <div className="rounded-2xl border border-[#E6E0D6] p-8 text-center text-sm text-stone-500">
                      {isEn
                        ? "No matching active products found in your store."
                        : "لا توجد منتجات نشطة مطابقة للبحث في متجرك."}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {filteredActiveProducts.map((product) => {
                        const selected = selectedProductIds.includes(product.id);
                        const prodTitle = localize(
                          product.title,
                          product.titleEn
                        );
                        const catName = localize(
                          product.category.name,
                          product.category.nameEn
                        );
                        const totalStock = product.variants.reduce(
                          (s, v) => s + v.stockQuantity,
                          0
                        );

                        return (
                          <div
                            key={product.id}
                            className={`rounded-2xl border p-3.5 flex items-center justify-between gap-3 transition ${
                              selected
                                ? "border-[#141414] bg-[#FAF8F5] ring-2 ring-[#141414]/10"
                                : "border-[#E6E0D6] bg-white"
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <img
                                src={
                                  product.images[0]?.imageUrl ??
                                  "/api/garment-svg?type=tee&color=%2318181B"
                                }
                                alt={prodTitle}
                                className="w-14 h-16 rounded-xl object-cover border border-stone-200 shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="font-extrabold text-xs sm:text-sm line-clamp-1">
                                  {prodTitle}
                                </p>
                                <p className="text-[11px] text-stone-500">
                                  {catName} · {formatEGP(product.basePrice, locale)}
                                </p>
                                <span
                                  className={`text-[10px] font-bold ${
                                    totalStock > 0
                                      ? "text-emerald-700"
                                      : "text-amber-700"
                                  }`}
                                >
                                  {totalStock > 0
                                    ? isEn
                                      ? `${totalStock} in stock`
                                      : `متاح ${totalStock} قطعة`
                                    : isEn
                                    ? "Out of stock"
                                    : "نفدت الكمية"}
                                </span>
                              </div>
                            </div>

                            <button
                              suppressHydrationWarning
                              type="button"
                              onClick={() => togglePiece(product.id)}
                              className={`px-3 py-2 rounded-full text-xs font-extrabold shrink-0 transition inline-flex items-center gap-1 cursor-pointer ${
                                selected
                                  ? "bg-emerald-700 text-white hover:bg-emerald-800"
                                  : "bg-[#141414] text-white hover:bg-[#A45A45]"
                              }`}
                            >
                              {selected ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>
                                    {isEn ? "Added" : "مضاف للطقم"}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>
                                    {isEn ? "Add to Outfit" : "إضافة إلى الطقم"}
                                  </span>
                                </>
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Sticky Step 1 Bar */}
                <div className="px-6 py-4 border-t border-[#E6E0D6] bg-[#FAF8F5] flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs space-y-0.5">
                    <div className="font-extrabold text-[#141414]">
                      {isEn
                        ? `Selected: ${selectedProductIds.length} / 6 pieces (min 2)`
                        : `المختار: ${selectedProductIds.length} / 6 قطع (الحد الأدنى 2)`}
                    </div>
                    <div className="text-stone-600">
                      {isEn ? "Individual prices total: " : "مجموع الأسعار الفردية: "}
                      <strong className="text-[#141414]">
                        {formatEGP(selectedIndividualSum, locale)}
                      </strong>
                    </div>
                  </div>

                  <button
                    suppressHydrationWarning
                    type="button"
                    disabled={
                      selectedProductIds.length < 2 ||
                      selectedProductIds.length > 6
                    }
                    onClick={proceedToStep2}
                    className="px-6 py-3 rounded-full bg-[#141414] text-white text-xs sm:text-sm font-extrabold hover:bg-[#A45A45] disabled:bg-stone-300 disabled:text-stone-500 transition inline-flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <span>
                      {isEn ? "Done — Continue" : "انتهيت — متابعة"}
                    </span>
                    <NextArrow className="w-4 h-4" />
                  </button>
                </div>
              </>
            ) : (
              <form
                onSubmit={handleSaveOutfit}
                className="p-6 space-y-5 overflow-y-auto flex-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-100">
                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={() => setStep(1)}
                    className="text-xs font-extrabold text-[#A45A45] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <BackArrow className="w-3.5 h-3.5" />
                    <span>
                      {isEn
                        ? `Edit Selected Pieces (${selectedProductIds.length})`
                        : `تعديل القطع المختارة (${selectedProductIds.length})`}
                    </span>
                  </button>

                  <div className="flex flex-wrap gap-1.5">
                    {selectedProducts.map((p) => (
                      <span
                        key={p.id}
                        className="px-2.5 py-0.5 rounded-full bg-[#FAF8F5] border border-[#E6E0D6] text-[11px] font-bold"
                      >
                        {localize(p.title, p.titleEn)}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Full Outfit Model Photo Upload + Live Preview */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-4">
                  <div className="sm:col-span-4 aspect-[4/5] rounded-2xl bg-white border border-stone-200 overflow-hidden flex items-center justify-center">
                    {imageUrl ? (
                      <img
                        src={imageUrl}
                        alt={title || "Outfit Preview"}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-[11px] text-stone-400 text-center px-3">
                        {isEn
                          ? "Model outfit preview appears here"
                          : "معاينة صورة الموديل بالطقم تظهر هنا"}
                      </span>
                    )}
                  </div>

                  <div className="sm:col-span-8 space-y-3">
                    <label className="text-xs font-extrabold text-[#141414] block">
                      {isEn
                        ? "Full Outfit Model Photo *"
                        : "صورة الموديل بالطقم الكامل *"}
                    </label>
                    <input
                      suppressHydrationWarning
                      type="text"
                      required
                      dir="ltr"
                      value={imageUrl}
                      onChange={(e) => setImageUrl(e.target.value)}
                      placeholder="/uploads/... or https://..."
                      className="w-full rounded-xl border border-[#E6E0D6] bg-white px-3.5 py-2.5 text-xs text-start"
                    />
                    <div className="flex flex-wrap gap-2">
                      <label className="px-4 py-2 rounded-full bg-[#141414] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#A45A45] transition">
                        <Upload className="w-3.5 h-3.5" />
                        <span>
                          {uploadingImage
                            ? isEn
                              ? "Uploading..."
                              : "جاري الرفع..."
                            : isEn
                            ? "Upload Model Photo"
                            : "رفع صورة الموديل"}
                        </span>
                        <input
                          suppressHydrationWarning
                          type="file"
                          accept="image/*"
                          onChange={handleUploadLookImage}
                          className="hidden"
                        />
                      </label>

                      <button
                        suppressHydrationWarning
                        type="button"
                        onClick={handleApplyDefaultLookbookGraphic}
                        className="px-4 py-2 rounded-full border border-[#E6E0D6] bg-white text-xs font-bold hover:border-[#141414] cursor-pointer"
                      >
                        {isEn
                          ? "Use Lookbook Placeholder"
                          : "استخدام قالب صورة إطلالة"}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Title & Description (Arabic) */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-stone-600 block">
                    {isEn ? "Outfit Title (Arabic) *" : "عنوان الطقم *"}
                  </label>
                  <input
                    suppressHydrationWarning
                    type="text"
                    required
                    minLength={3}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={
                      isEn
                        ? "e.g., Downtown Winter Streetwear Look"
                        : "مثال: طقم ستريت وسط البلد الشتوي"
                    }
                    className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-stone-600 block">
                    {isEn
                      ? "Outfit Description (Arabic, Optional)"
                      : "وصف الطقم وتنسيق القطع (اختياري)"}
                  </label>
                  <textarea
                    suppressHydrationWarning
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={
                      isEn
                        ? "Styling notes & fabric highlights..."
                        : "اكتب ملاحظات التنسيق والخامات..."
                    }
                    className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] p-3 text-sm"
                  />
                </div>

                {/* Target Audience / Gender */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-extrabold text-[#141414]">
                      {isEn ? "Target Audience *" : "الفئة المستهدفة *"}
                    </label>
                    {!editingOutfit && (
                      <span className="text-[11px] text-stone-500">
                        {isEn
                          ? "Auto-suggested from chosen pieces"
                          : "مقترح تلقائياً حسب القطع المختارة"}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-full bg-[#FAF8F5] border border-[#E6E0D6]">
                    {PRODUCT_GENDERS.map((g) => (
                      <button
                        suppressHydrationWarning
                        key={g}
                        type="button"
                        onClick={() => {
                          setAudienceGender(g);
                          setGenderManuallyEdited(true);
                        }}
                        className={`py-2 rounded-full text-xs font-extrabold transition cursor-pointer ${
                          audienceGender === g
                            ? "bg-[#141414] text-white"
                            : "text-stone-600 hover:text-[#141414]"
                        }`}
                      >
                        {getProductGenderLabel(g, locale)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Collapsible Optional English Translation */}
                <div className="rounded-2xl border border-[#E6E0D6] bg-[#FAF8F5] overflow-hidden">
                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={() => setShowEnSection((v) => !v)}
                    className="w-full px-4 py-3 flex items-center justify-between gap-2 text-xs font-extrabold text-[#141414] hover:bg-stone-100 transition cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Languages className="w-4 h-4 text-[#A45A45]" />
                      <span>
                        {isEn
                          ? "English Translation (Optional)"
                          : "الترجمة الإنجليزية (اختياري)"}
                      </span>
                    </span>
                    {showEnSection ? (
                      <ChevronUp className="w-4 h-4 text-stone-500" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-stone-500" />
                    )}
                  </button>

                  {showEnSection && (
                    <div className="p-4 pt-1 border-t border-[#E6E0D6] space-y-3">
                      <p className="text-[11px] text-stone-600 leading-relaxed">
                        {isEn
                          ? "Completely optional — if left blank, the Arabic title and description appear automatically as a fallback."
                          : "اختياري تماماً — إذا تركت هذه الحقول فارغة فسيظهر النص العربي تلقائياً كـ Fallback لمتصفحي الإنجليزية."}
                      </p>

                      <div className="space-y-1">
                        <label className="text-xs font-bold text-stone-600 block">
                          {isEn
                            ? "Outfit Title in English (Optional)"
                            : "عنوان الطقم بالإنجليزية (اختياري)"}
                        </label>
                        <input
                          suppressHydrationWarning
                          type="text"
                          dir="ltr"
                          value={titleEn}
                          onChange={(e) => setTitleEn(e.target.value)}
                          placeholder="e.g., Downtown Winter Streetwear Look"
                          className="w-full rounded-xl border border-[#E6E0D6] bg-white px-3.5 py-2 text-sm text-start"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-bold text-stone-600 block">
                          {isEn
                            ? "Outfit Description in English (Optional)"
                            : "وصف الطقم بالإنجليزية (اختياري)"}
                        </label>
                        <textarea
                          suppressHydrationWarning
                          rows={2}
                          dir="ltr"
                          value={descriptionEn}
                          onChange={(e) => setDescriptionEn(e.target.value)}
                          placeholder="Optional English description..."
                          className="w-full rounded-xl border border-[#E6E0D6] bg-white p-3 text-sm text-start"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Bundle Pricing & Live Customer Savings Box */}
                <div className="rounded-2xl border border-[#E6E0D6] bg-[#FAF8F5] p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                    <div className="rounded-xl bg-white border border-[#E6E0D6] p-3">
                      <span className="text-[11px] font-bold text-stone-500 block">
                        {isEn ? "Individual Pieces Sum" : "مجموع القطع منفردة"}
                      </span>
                      <span className="text-base font-extrabold text-[#141414]">
                        {formatEGP(selectedIndividualSum, locale)}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-extrabold text-[#141414] block">
                        {isEn ? "Outfit Bundle Price *" : "سعر الطقم الترويجي *"}
                      </label>
                      <input
                        suppressHydrationWarning
                        type="number"
                        required
                        min={1}
                        max={selectedIndividualSum}
                        step="1"
                        value={bundlePriceInput}
                        onChange={(e) => setBundlePriceInput(e.target.value)}
                        className="w-full rounded-xl border border-[#E6E0D6] bg-white px-3.5 py-2.5 text-sm font-extrabold"
                      />
                    </div>

                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
                      <span className="text-[11px] font-bold text-emerald-800 block">
                        {isEn ? "Customer Savings" : "توفير العميل"}
                      </span>
                      {isPriceValid ? (
                        <span className="text-base font-extrabold text-emerald-900">
                          {formatEGP(liveSavingsAmount, locale)} (
                          {liveSavingsPercent}%)
                        </span>
                      ) : (
                        <span className="text-xs font-bold text-red-700">
                          {isEn
                            ? "Must be <= individual sum"
                            : "يجب أن لا يتجاوز مجموع القطع"}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  suppressHydrationWarning
                  type="submit"
                  disabled={submitting || !isPriceValid}
                  className="w-full py-3.5 rounded-full bg-[#141414] text-white font-extrabold text-sm hover:bg-[#A45A45] disabled:bg-stone-300 transition cursor-pointer"
                >
                  {submitting
                    ? isEn
                      ? "Saving Outfit..."
                      : "جاري حفظ الطقم..."
                    : editingOutfit
                    ? isEn
                      ? "Save Outfit Changes"
                      : "حفظ تعديلات الطقم"
                    : isEn
                    ? "Publish Outfit"
                    : "نشر الطقم في مرسال"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
