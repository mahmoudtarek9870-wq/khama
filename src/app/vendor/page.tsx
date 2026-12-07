"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BadgeCheck,
  Box,
  Check,
  Clock,
  DollarSign,
  ExternalLink,
  Package,
  Percent,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  Tag,
  Trash2,
  Truck,
  Upload,
  ChevronDown,
  ChevronUp,
  Languages,
  Layers,
  Pencil,
  Wallet,
  X,
} from "lucide-react";
import type {
  CourierName,
  DiscountType,
  PaymentMethod,
  PaymentScope,
  ProductSize,
  ReturnStatus,
  ReturnType,
  VendorOrderStatus,
  VendorStatus,
} from "@prisma/client";
import { useAuthCart } from "@/components/AuthCartProvider";
import {
  DashboardAuthSkeleton,
  VendorGateState,
} from "@/components/DashboardAccessStates";
import { useLocale } from "@/components/I18nProvider";
import {
  VendorOutfitsManager,
  type VendorOutfitSourceProduct,
} from "@/components/VendorOutfitsManager";
import {
  VendorActivationPanel,
  type VendorOnboardingData,
} from "@/components/VendorActivationPanel";
import type { OutfitDTO } from "@/lib/outfits";
import {
  COURIER_LABELS,
  COURIER_LABELS_EN,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHOD_LABELS_EN,
  PRODUCT_SIZES,
  RETURN_STATUS_LABELS,
  RETURN_STATUS_LABELS_EN,
  RETURN_TYPE_LABELS,
  RETURN_TYPE_LABELS_EN,
  VENDOR_ORDER_STATUS_LABELS,
  VENDOR_ORDER_STATUS_LABELS_EN,
  VENDOR_STATUS_LABELS,
  VENDOR_STATUS_LABELS_EN,
  formatEGP,
  getGovernorateLabel,
  localizeRecordLabel,
} from "@/lib/constants";
import type { GarmentType } from "@/lib/garment-svg";
import { encodeRouteSlug } from "@/lib/slugs";
import {
  extractCutTypeFromChart,
  getCutTypeLabel,
  type GarmentCutType,
} from "@/lib/fit-finder";
import {
  PRODUCT_GENDERS,
  getProductGenderLabel,
  type ProductGender,
} from "@/lib/gender";

interface VendorOrderRow {
  id: string;
  subtotal: number;
  shippingFee: number;
  commissionAmount: number;
  netPayout: number;
  status: VendorOrderStatus;
  courierName: CourierName | null;
  trackingNumber: string | null;
  order: {
    id: string;
    orderNumber: string;
    customerName: string;
    customerPhone: string;
    shippingAddress: string;
    governorate: string;
    paymentMethod: PaymentMethod;
    paymentScope?: PaymentScope;
    createdAt: string;
  };
  items: {
    id: string;
    quantity: number;
    unitPrice: number;
    variant: {
      size: ProductSize;
      colorName: string;
      colorHex: string;
      product: { title: string; titleEn?: string | null; slug: string };
    };
  }[];
}

interface VendorProductRow {
  id: string;
  title: string;
  titleEn?: string | null;
  description?: string;
  descriptionEn?: string | null;
  slug: string;
  gender?: ProductGender;
  basePrice: number;
  sizeChartJson: string;
  isActive: boolean;
  category: { id: string; name: string; nameEn?: string | null };
  images: { imageUrl: string }[];
  variants: {
    id: string;
    size: ProductSize;
    colorName: string;
    colorHex: string;
    sku: string;
    stockQuantity: number;
    priceOverride: number | null;
  }[];
}

interface VendorReturnRow {
  id: string;
  type: ReturnType;
  requestedSize: ProductSize | null;
  reason: string;
  status: ReturnStatus;
  createdAt: string;
  customer: { name: string; phone: string };
  vendorOrder: {
    id: string;
    order: { orderNumber: string };
  };
  orderItem: {
    variant: {
      size: ProductSize;
      colorName: string;
      product: { title: string; titleEn?: string | null };
    };
  };
}

interface VendorPromoRow {
  id: string;
  code: string;
  discountType: DiscountType;
  discountValue: number;
  minOrderValue: number;
  isActive: boolean;
}

interface DashboardPayload {
  vendor: VendorOnboardingData & {
    storeNameEn?: string | null;
    slug: string;
    socialHandle?: string | null;
    bio: string;
    bioEn?: string | null;
    returnPolicy: string;
    returnPolicyEn?: string | null;
    commissionRate: number;
    freeShippingThreshold: number | null;
    status: VendorStatus;
    isVerified: boolean;
    telegramChatId?: string | null;
    telegramNotificationsEnabled?: boolean;
    telegramLinkToken?: string;
  };
  readiness: {
    ready: boolean;
    reason: string | null;
    missingFields: string[];
  };
  kpis: {
    totalSales: number;
    totalCommission: number;
    netPayout: number;
    activeOrdersCount: number;
  };
  vendorOrders: VendorOrderRow[];
  products: VendorProductRow[];
  returns: VendorReturnRow[];
  promoCodes: VendorPromoRow[];
  categories: { id: string; name: string; nameEn?: string | null; slug: string }[];
  outfits: OutfitDTO[];
}

type VariantDraft = {
  size: ProductSize;
  colorName: string;
  colorHex: string;
  sku: string;
  stockQuantity: number;
};

export default function VendorDashboardPage() {
  const { user, authLoading, showToast } = useAuthCart();
  const { locale, localize } = useLocale();
  const isEn = locale === "en";

  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<
    "orders" | "products" | "outfits" | "returns" | "activation" | "settings"
  >("orders");

  const [packingOrderId, setPackingOrderId] = useState<string | null>(null);
  const [stockDrafts, setStockDrafts] = useState<Record<string, number>>({});

  // Settings form
  const [storeNameEn, setStoreNameEn] = useState("");
  const [socialHandle, setSocialHandle] = useState("");
  const [bio, setBio] = useState("");
  const [bioEn, setBioEn] = useState("");
  const [returnPolicy, setReturnPolicy] = useState("");
  const [returnPolicyEn, setReturnPolicyEn] = useState("");
  const [showSettingsTranslation, setShowSettingsTranslation] = useState(false);
  const [freeThreshold, setFreeThreshold] = useState("");
  const [telegramChatId, setTelegramChatId] = useState("");
  const [telegramEnabled, setTelegramEnabled] = useState(true);

  // Promo form
  const [promoCode, setPromoCode] = useState("");
  const [promoType, setPromoType] = useState<DiscountType>("PERCENT");
  const [promoValue, setPromoValue] = useState("15");
  const [promoMin, setPromoMin] = useState("500");

  // Add Product Modal
  const [liveCategories, setLiveCategories] = useState<
    { id: string; name: string; nameEn?: string | null; slug: string }[]
  >([]);
  const [addProductOpen, setAddProductOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newTitleEn, setNewTitleEn] = useState("");
  const [newCategoryId, setNewCategoryId] = useState("");
  const [newPrice, setNewPrice] = useState("850");
  const [newDescription, setNewDescription] = useState("");
  const [newDescriptionEn, setNewDescriptionEn] = useState("");
  const [showAddProductEn, setShowAddProductEn] = useState(false);
  const [newGarmentType, setNewGarmentType] = useState<GarmentType>("tee");
  const [newCutType, setNewCutType] = useState<GarmentCutType>("REGULAR");
  const [newGender, setNewGender] = useState<ProductGender>("UNISEX");
  const [uploadedImageUrl, setUploadedImageUrl] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [variantsDraft, setVariantsDraft] = useState<VariantDraft[]>([
    {
      size: "M",
      colorName: "أسود فحمي",
      colorHex: "#18181B",
      sku: "KHM-NEW-M-101",
      stockQuantity: 10,
    },
    {
      size: "L",
      colorName: "أسود فحمي",
      colorHex: "#18181B",
      sku: "KHM-NEW-L-102",
      stockQuantity: 8,
    },
  ]);

  // Edit Product Details / Optional Translation Modal
  const [editingProduct, setEditingProduct] = useState<VendorProductRow | null>(
    null
  );
  const [editTitle, setEditTitle] = useState("");
  const [editTitleEn, setEditTitleEn] = useState("");
  const [editCategoryId, setEditCategoryId] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editDescriptionEn, setEditDescriptionEn] = useState("");
  const [editGender, setEditGender] = useState<ProductGender>("UNISEX");
  const [showEditProductEn, setShowEditProductEn] = useState(false);
  const [savingProductEdit, setSavingProductEdit] = useState(false);

  const loadDashboard = useCallback(async () => {
    await Promise.resolve();
    if (authLoading) return;
    if (!user || (user.role !== "VENDOR" && !user.hasVendorAccess)) {
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/vendor/dashboard", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as DashboardPayload;
        setData(json);
        setStoreNameEn(json.vendor.storeNameEn ?? "");
        setSocialHandle(json.vendor.socialHandle ?? "");
        setBio(json.vendor.bio);
        setBioEn(json.vendor.bioEn ?? "");
        setReturnPolicy(json.vendor.returnPolicy);
        setReturnPolicyEn(json.vendor.returnPolicyEn ?? "");
        setFreeThreshold(
          json.vendor.freeShippingThreshold?.toString() ?? ""
        );
        setTelegramChatId(json.vendor.telegramChatId ?? "");
        setTelegramEnabled(json.vendor.telegramNotificationsEnabled ?? true);
        setLiveCategories(json.categories);
        setNewCategoryId((prev) =>
          prev && json.categories.some((c) => c.id === prev)
            ? prev
            : (json.categories[0]?.id ?? "")
        );

        const sd: Record<string, number> = {};
        for (const p of json.products) {
          for (const v of p.variants) {
            sd[v.id] = v.stockQuantity;
          }
        }
        setStockDrafts(sd);
      }
    } finally {
      setLoading(false);
    }
  }, [authLoading, user]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadDashboard();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadDashboard]);

  const handleMarkReadyForPickup = async (orderId: string) => {
    setPackingOrderId(orderId);
    try {
      const res = await fetch(`/api/vendor/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "READY_FOR_PICKUP",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(
          json.error ||
            (isEn ? "Failed to update order status" : "تعذر تحديث حالة الطلب"),
          "error"
        );
        return;
      }
      showToast(
        isEn
          ? 'Shipment packed and marked "Ready for Pickup"'
          : "تم تجهيز الشحنة وتحديدها «جاهز للاستلام»"
      );
      await loadDashboard();
    } finally {
      setPackingOrderId(null);
    }
  };

  const handleSaveVariantStock = async (variantId: string) => {
    const qty = stockDrafts[variantId] ?? 0;
    const res = await fetch(`/api/vendor/variants/${variantId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stockQuantity: Number(qty) }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(
        json.error ||
          (isEn ? "Failed to update stock" : "تعذر تحديث المخزون"),
        "error"
      );
      return;
    }
    showToast(isEn ? "Inventory updated" : "تم تحديث المخزون بنجاح");
    await loadDashboard();
  };

  const handleToggleProductActive = async (
    productId: string,
    isActive: boolean
  ) => {
    const res = await fetch(`/api/vendor/products/${productId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !isActive }),
    });
    if (res.ok) {
      showToast(
        !isActive
          ? isEn
            ? "Product activated in store"
            : "تم تفعيل المنتج في المتجر"
          : isEn
          ? "Product hidden from store"
          : "تم إخفاء المنتج"
      );
      await loadDashboard();
    } else {
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      showToast(
        json.error ||
          (isEn ? "Failed to update product status" : "تعذر تحديث حالة المنتج"),
        "error"
      );
    }
  };

  const handleUpdateProductCut = async (
    productId: string,
    cutType: GarmentCutType
  ) => {
    const res = await fetch(`/api/vendor/products/${productId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cutType }),
    });
    if (res.ok) {
      showToast(
        isEn
          ? `Fit cut updated to ${getCutTypeLabel(cutType, "en")}`
          : `تم تحديث قصّة القطعة إلى ${getCutTypeLabel(cutType, "ar")}`
      );
      await loadDashboard();
    } else {
      showToast(
        isEn ? "Failed to update garment fit cut" : "تعذر تحديث قصّة القطعة",
        "error"
      );
    }
  };

  const handleUpdateProductGender = async (
    productId: string,
    gender: ProductGender
  ) => {
    const res = await fetch(`/api/vendor/products/${productId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ gender }),
    });
    if (res.ok) {
      showToast(
        isEn
          ? `Audience updated to ${getProductGenderLabel(gender, "en")}`
          : `تم تحديث الفئة المستهدفة إلى ${getProductGenderLabel(gender, "ar")}`
      );
      await loadDashboard();
    } else {
      showToast(
        isEn ? "Failed to update audience" : "تعذر تحديث الفئة المستهدفة",
        "error"
      );
    }
  };

  const refreshCategories = useCallback(async () => {
    try {
      const res = await fetch("/api/categories", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as {
        categories?: {
          id: string;
          name: string;
          nameEn?: string | null;
          slug: string;
        }[];
      };
      if (Array.isArray(json.categories)) {
        const fetched = json.categories;
        setLiveCategories(fetched);
        setNewCategoryId((prev) =>
          prev && fetched.some((c) => c.id === prev)
            ? prev
            : (fetched[0]?.id ?? "")
        );
      }
    } catch {
      // Keep dashboard-loaded categories as fallback
    }
  }, []);

  const openEditProductModal = (product: VendorProductRow) => {
    void refreshCategories();
    setEditingProduct(product);
    setEditTitle(product.title);
    setEditTitleEn(product.titleEn ?? "");
    setEditCategoryId(
      product.category?.id ??
        (liveCategories[0]?.id || data?.categories[0]?.id || "")
    );
    setEditDescription(product.description ?? "");
    setEditDescriptionEn(product.descriptionEn ?? "");
    setEditGender(product.gender ?? "UNISEX");
    setShowEditProductEn(Boolean(product.titleEn || product.descriptionEn));
  };

  const handleSaveProductEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setSavingProductEdit(true);
    try {
      const payload: Record<string, unknown> = {
        title: editTitle,
        titleEn: editTitleEn,
        descriptionEn: editDescriptionEn,
        gender: editGender,
        ...(editCategoryId ? { categoryId: editCategoryId } : {}),
      };
      if (editDescription.trim().length >= 10) {
        payload.description = editDescription;
      }
      const res = await fetch(`/api/vendor/products/${editingProduct.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(
          json.error ||
            (isEn ? "Failed to update product" : "تعذر تحديث المنتج"),
          "error"
        );
        return;
      }
      showToast(
        isEn ? "Product details saved" : "تم تحديث بيانات المنتج بنجاح"
      );
      setEditingProduct(null);
      await loadDashboard();
    } finally {
      setSavingProductEdit(false);
    }
  };

  const handleReturnDecision = async (
    returnId: string,
    status: "APPROVED" | "REJECTED" | "COMPLETED"
  ) => {
    const res = await fetch(`/api/returns/${returnId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      const statusLabel = localizeRecordLabel(
        RETURN_STATUS_LABELS,
        RETURN_STATUS_LABELS_EN,
        status,
        locale
      );
      showToast(
        isEn
          ? `Return request updated to: ${statusLabel}`
          : `تم تحديث طلب الاستبدال إلى: ${statusLabel}`
      );
      await loadDashboard();
    } else {
      const json = await res.json();
      showToast(
        json.error ||
          (isEn ? "Failed to update request" : "تعذر تحديث الطلب"),
        "error"
      );
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/vendor/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        storeNameEn: storeNameEn.trim() || null,
        socialHandle: socialHandle.trim() || null,
        bio,
        bioEn: bioEn.trim() || null,
        returnPolicy,
        returnPolicyEn: returnPolicyEn.trim() || null,
        freeShippingThreshold: freeThreshold ? Number(freeThreshold) : null,
        telegramChatId: telegramChatId.trim() || null,
        telegramNotificationsEnabled: telegramEnabled,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(
        json.error ||
          (isEn ? "Failed to save settings" : "تعذر حفظ الإعدادات"),
        "error"
      );
      return;
    }
    showToast(
      isEn ? "Store settings saved" : "تم حفظ إعدادات المتجر بنجاح"
    );
    await loadDashboard();
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/vendor/promos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: promoCode,
        discountType: promoType,
        discountValue: Number(promoValue),
        minOrderValue: Number(promoMin) || 0,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(
        json.error ||
          (isEn ? "Failed to create promo code" : "تعذر إنشاء الكود"),
        "error"
      );
      return;
    }
    setPromoCode("");
    showToast(
      isEn
        ? `Promo code ${json.promo.code} created`
        : `تم إنشاء كود الخصم ${json.promo.code}`
    );
    await loadDashboard();
  };

  const handleTogglePromo = async (id: string, isActive: boolean) => {
    const res = await fetch("/api/vendor/promos", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, isActive: !isActive }),
    });
    if (res.ok) {
      await loadDashboard();
    }
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
            (isEn ? "Failed to upload image" : "تعذر رفع الصورة"),
          "error"
        );
        return;
      }
      setUploadedImageUrl(json.url);
      showToast(isEn ? "Image uploaded" : "تم رفع الصورة بنجاح");
    } finally {
      setUploadingImage(false);
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const brandName = data?.vendor.storeName || "MERSAL";
    const imageUrls = uploadedImageUrl.trim()
      ? [uploadedImageUrl.trim()]
      : undefined;

    const payloadVariants = variantsDraft.map((v) => ({
      ...v,
      imageUrl:
        uploadedImageUrl.trim() ||
        `/api/garment-svg?type=${newGarmentType}&color=${encodeURIComponent(
          v.colorHex
        )}&brand=${encodeURIComponent(brandName)}&badge=NEW%20DROP`,
    }));

    const res = await fetch("/api/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newTitle,
        titleEn: newTitleEn.trim() || null,
        categoryId: newCategoryId,
        gender: newGender,
        description: newDescription,
        descriptionEn: newDescriptionEn.trim() || null,
        basePrice: Number(newPrice),
        cutType: newCutType,
        imageUrls,
        variants: payloadVariants,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(
        json.error || (isEn ? "Failed to add product" : "تعذر إضافة المنتج"),
        "error"
      );
      return;
    }

    showToast(
      isEn
        ? "Product and variants added to your store"
        : "تمت إضافة المنتج ومتغيراته للمتجر بنجاح"
    );
    setAddProductOpen(false);
    setNewTitle("");
    setNewTitleEn("");
    setNewDescription("");
    setNewDescriptionEn("");
    setNewGender("UNISEX");
    setShowAddProductEn(false);
    setUploadedImageUrl("");
    await loadDashboard();
  };

  if (authLoading) {
    return <DashboardAuthSkeleton isEn={isEn} />;
  }

  if (!user) {
    return <VendorGateState mode="unauthenticated" isEn={isEn} />;
  }

  if (user.role !== "VENDOR" && !user.hasVendorAccess) {
    return <VendorGateState mode="unauthorized" isEn={isEn} />;
  }

  if (loading || !data) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="h-24 rounded-3xl bg-stone-200 animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 rounded-2xl bg-stone-200 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const { vendor, kpis } = data;
  const vendorDisplayName = localize(vendor.storeName, vendor.storeNameEn);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="bg-white rounded-3xl border border-[#E6E0D6] p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <img
            src={vendor.logoUrl}
            alt={vendorDisplayName}
            className="w-16 h-16 rounded-2xl border border-stone-200"
          />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-extrabold">{vendorDisplayName}</h1>
              {vendor.isVerified && (
                <BadgeCheck className="w-5 h-5 text-[#A45A45]" />
              )}
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  vendor.status === "APPROVED"
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {localizeRecordLabel(
                  VENDOR_STATUS_LABELS,
                  VENDOR_STATUS_LABELS_EN,
                  vendor.status,
                  locale
                )}
              </span>
            </div>
            <p className="text-xs text-stone-500 mt-1">
              {isEn
                ? `Agreed platform commission: ${vendor.commissionRate}% · Free shipping threshold: `
                : `نسبة عمولة المنصة المتفق عليها: ${vendor.commissionRate}% · الشحن المجاني: `}
              {vendor.freeShippingThreshold
                ? formatEGP(vendor.freeShippingThreshold, locale)
                : isEn
                ? "Disabled"
                : "غير مفعل"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/vendor/finance"
            className="px-4 py-2.5 rounded-full bg-[#141414] text-white text-xs font-extrabold hover:bg-[#A45A45] transition inline-flex items-center gap-1.5"
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>
              {isEn ? "Payouts & Ledger" : "المستحقات والحسابات"}
            </span>
          </Link>
          <Link
            href={`/brand/${encodeRouteSlug(vendor.slug)}`}
            className="px-4 py-2.5 rounded-full bg-[#FAF8F5] border border-[#E6E0D6] text-xs font-extrabold hover:border-[#141414] inline-flex items-center gap-1.5"
          >
            <span>{isEn ? "View Storefront" : "معاينة صفحة المتجر"}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {!data.readiness?.ready && (
        <div
          className={`rounded-3xl border p-5 flex flex-wrap items-center justify-between gap-4 ${
            vendor.kycStatus === "REJECTED"
              ? "bg-red-50/70 border-red-200"
              : vendor.kycStatus === "PENDING_REVIEW"
              ? "bg-amber-50/70 border-amber-300"
              : "bg-amber-50 border-amber-300"
          }`}
        >
          <div className="flex items-start gap-3">
            {vendor.kycStatus === "PENDING_REVIEW" ? (
              <Clock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  vendor.kycStatus === "REJECTED"
                    ? "text-red-700"
                    : "text-amber-700"
                }`}
              />
            )}
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-extrabold text-[#141414]">
                  {vendor.kycStatus === "PENDING_REVIEW"
                    ? isEn
                      ? "Identity Verification Under Review"
                      : "بيانات التفعيل وتوثيق الهوية قيد المراجعة"
                    : vendor.kycStatus === "REJECTED"
                    ? isEn
                      ? "Verification Rejected — Action Required"
                      : "تم رفض التوثيق — يرجى التعديل وإعادة الإرسال"
                    : isEn
                    ? "Complete Activation, Payouts & Verification Checklist"
                    : "مطلوب استكمال التفعيل والتحصيل وتوثيق الهوية"}
                </p>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                    vendor.kycStatus === "PENDING_REVIEW"
                      ? "bg-amber-200 text-amber-900"
                      : vendor.kycStatus === "REJECTED"
                      ? "bg-red-200 text-red-800"
                      : "bg-white text-stone-800 border border-[#E6E0D6]"
                  }`}
                >
                  {vendor.kycStatus === "PENDING_REVIEW"
                    ? isEn
                      ? "Under Review"
                      : "قيد المراجعة"
                    : vendor.kycStatus === "REJECTED"
                    ? isEn
                      ? "Rejected"
                      : "مرفوض"
                    : isEn
                    ? "Action Required"
                    : "مطلوب استكمال البيانات"}
                </span>
              </div>
              <p className="text-xs text-stone-600">
                {vendor.kycStatus === "PENDING_REVIEW"
                  ? isEn
                    ? "Your documents are with MERSAL Admin review. Live product publishing will unlock immediately upon approval."
                    : "مستنداتك قيد المراجعة لدى إدارة مرسال الآن، وسيُفتح نشر المنتجات فور الاعتماد."
                  : vendor.kycStatus === "REJECTED" && vendor.kycRejectionReason
                  ? `${isEn ? "Admin note: " : "سبب الرفض: "}${
                      vendor.kycRejectionReason
                    }`
                  : isEn
                  ? "Add your store logo, pickup address, payout destination, and founder National ID in Activation & Payouts before publishing products."
                  : "استكمل شعار المتجر وعنوان الاستلام وطريقة التحصيل وصورة البطاقة الشخصية في تبويب «التفعيل والتحصيل» لفتح نشر المنتجات."}
              </p>
            </div>
          </div>

          <button
            suppressHydrationWarning
            type="button"
            onClick={() => setActiveTab("activation")}
            className="px-5 py-2.5 rounded-full bg-[#141414] text-white text-xs font-extrabold hover:bg-[#A45A45] transition cursor-pointer shrink-0"
          >
            {isEn ? "Go to Activation & Payouts" : "استكمال التفعيل والتحصيل"}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-[#E6E0D6] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>{isEn ? "Total Sales" : "إجمالي المبيعات"}</span>
            <DollarSign className="w-4 h-4 text-[#141414]" />
          </div>
          <div className="text-2xl font-extrabold">
            {formatEGP(kpis.totalSales, locale)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E6E0D6] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>
              {isEn
                ? `Platform Commission (${vendor.commissionRate}%)`
                : `عمولة المنصة (${vendor.commissionRate}%)`}
            </span>
            <Percent className="w-4 h-4 text-[#A45A45]" />
          </div>
          <div className="text-2xl font-extrabold text-[#A45A45]">
            {formatEGP(kpis.totalCommission, locale)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E6E0D6] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>{isEn ? "Net Earnings" : "صافي المستحقات"}</span>
            <Wallet className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-800">
            {formatEGP(kpis.netPayout, locale)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E6E0D6] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>{isEn ? "Active Orders" : "الطلبات قيد التنفيذ"}</span>
            <Package className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-extrabold">
            {kpis.activeOrdersCount}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[#E6E0D6] pb-3">
        {[
          {
            key: "orders" as const,
            label: isEn
              ? `Orders (${data.vendorOrders.length})`
              : `الطلبات (${data.vendorOrders.length})`,
            icon: Truck,
          },
          {
            key: "products" as const,
            label: isEn
              ? `Products & Stock (${data.products.length})`
              : `المنتجات والمخزون (${data.products.length})`,
            icon: Box,
          },
          {
            key: "outfits" as const,
            label: isEn
              ? `Outfits (${data.outfits?.length ?? 0})`
              : `الأطقم (${data.outfits?.length ?? 0})`,
            icon: Layers,
          },
          {
            key: "returns" as const,
            label: isEn
              ? `Returns & Exchanges (${data.returns.length})`
              : `المرتجعات والاستبدال (${data.returns.length})`,
            icon: RefreshCw,
          },
          {
            key: "activation" as const,
            label: isEn
              ? "Activation & Payouts"
              : "التفعيل والتحصيل",
            icon: ShieldCheck,
          },
          {
            key: "settings" as const,
            label: isEn
              ? "Promos & Store Settings"
              : "الأكواد وإعدادات المتجر",
            icon: Settings,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              suppressHydrationWarning
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`px-4 py-2.5 rounded-full text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 transition cursor-pointer ${
                activeTab === tab.key
                  ? "bg-[#141414] text-white"
                  : "bg-white border border-[#E6E0D6] text-stone-700 hover:border-[#141414]"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === "orders" && (
        <div className="space-y-4">
          {data.vendorOrders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E6E0D6] p-10 text-center text-sm text-stone-500">
              {isEn
                ? "No confirmed orders for this store yet (orders awaiting admin review appear here right after approval)."
                : "لا توجد طلبات مؤكدة لهذا المتجر حالياً (الطلبات قيد مراجعة الإدارة تظهر هنا فور تأكيدها)."}
            </div>
          ) : (
            data.vendorOrders.map((vo) => (
              <div
                key={vo.id}
                className="bg-white rounded-2xl border border-[#E6E0D6] p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 pb-3 border-b border-stone-100">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-base">
                        #{vo.order.orderNumber}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold ${
                          vo.status === "DELIVERED"
                            ? "bg-emerald-100 text-emerald-800"
                            : vo.status === "READY_FOR_PICKUP" ||
                              vo.status === "SHIPPED"
                            ? "bg-blue-100 text-blue-800"
                            : vo.status === "CANCELLED" ||
                              vo.status === "RETURNED"
                            ? "bg-red-100 text-red-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {localizeRecordLabel(
                          VENDOR_ORDER_STATUS_LABELS,
                          VENDOR_ORDER_STATUS_LABELS_EN,
                          vo.status,
                          locale
                        )}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FAF8F5] border border-stone-200 text-xs font-bold">
                        {localizeRecordLabel(
                          PAYMENT_METHOD_LABELS,
                          PAYMENT_METHOD_LABELS_EN,
                          vo.order.paymentMethod,
                          locale
                        )}
                      </span>
                    </div>
                    <p className="text-xs text-stone-600">
                      {isEn ? "Delivery Zone: " : "منطقة التوصيل: "}
                      <strong>
                        {getGovernorateLabel(vo.order.governorate, locale)}
                      </strong>{" "}
                      — {vo.order.shippingAddress}
                    </p>
                  </div>

                  <div className="text-end text-xs space-y-0.5">
                    <div className="font-extrabold text-sm">
                      {isEn ? "Store Subtotal: " : "مبيعات المتجر: "}
                      {formatEGP(vo.subtotal, locale)}
                    </div>
                    <div className="text-emerald-700 font-bold">
                      {isEn ? "Your Net: " : "صافي لك: "}
                      {formatEGP(vo.netPayout, locale)} (
                      {isEn ? "Fee: " : "عمولة "}
                      {formatEGP(vo.commissionAmount, locale)})
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {vo.items.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] px-3.5 py-2.5 text-xs flex items-center justify-between"
                    >
                      <div>
                        <span className="font-bold text-[#141414]">
                          {localize(
                            item.variant.product.title,
                            item.variant.product.titleEn
                          )}
                        </span>
                        <span className="block text-stone-500 mt-0.5">
                          {isEn
                            ? `Size ${item.variant.size} · Qty ${item.quantity}`
                            : `مقاس ${item.variant.size} · الكمية ${item.quantity}`}
                        </span>
                      </div>
                      <span className="font-extrabold">
                        {formatEGP(item.unitPrice * item.quantity, locale)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <div className="text-xs text-stone-600">
                    {vo.courierName || vo.trackingNumber ? (
                      <span>
                        {isEn ? "Courier: " : "الشحن عبر: "}
                        <strong>
                          {vo.courierName
                            ? localizeRecordLabel(
                                COURIER_LABELS,
                                COURIER_LABELS_EN,
                                vo.courierName,
                                locale
                              )
                            : isEn
                            ? "Carrier"
                            : "شركة الشحن"}
                        </strong>{" "}
                        {vo.trackingNumber && (
                          <span
                            dir="ltr"
                            className="font-mono font-bold bg-[#FAF8F5] border border-stone-200 px-2 py-0.5 rounded-lg ms-1"
                          >
                            AWB: {vo.trackingNumber}
                          </span>
                        )}
                      </span>
                    ) : (
                      <span>
                        {isEn
                          ? "Courier and air waybill (AWB) are assigned by MERSAL operations upon dispatch."
                          : "يتم ربط شركة الشحن وبوليصة التوصيل بواسطة إدارة مرسال عند الاستلام."}
                      </span>
                    )}
                  </div>

                  {vo.status === "CONFIRMED" && (
                    <button
                      suppressHydrationWarning
                      type="button"
                      disabled={packingOrderId === vo.id}
                      onClick={() => handleMarkReadyForPickup(vo.id)}
                      className="px-5 py-2.5 rounded-full bg-[#141414] text-white text-xs font-extrabold hover:bg-[#A45A45] disabled:opacity-50 transition cursor-pointer"
                    >
                      {packingOrderId === vo.id
                        ? isEn
                          ? "Updating..."
                          : "جاري التحديث..."
                        : isEn
                        ? 'Mark Packed — "Ready for Pickup"'
                        : "تجهيز الشحنة — «جاهز للاستلام»"}
                    </button>
                  )}

                  {vo.status === "READY_FOR_PICKUP" && (
                    <span className="px-4 py-2 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-xs font-extrabold">
                      {isEn
                        ? "✓ Packed — Awaiting Courier Pickup"
                        : "✓ تم التجهيز — بانتظار مندوب الشحن"}
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === "products" && (
        <div className="space-y-5">
          {!data.readiness?.ready && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs font-bold text-amber-900">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  {isEn
                    ? "Publishing new products is locked until your store Activation, Payout details & KYC verification are approved."
                    : "إضافة أو تفعيل المنتجات مغلق لحين استكمال بيانات التفعيل والتحصيل واعتماد توثيق الهوية."}
                </span>
              </div>
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => setActiveTab("activation")}
                className="px-4 py-2 rounded-full bg-[#141414] text-white text-xs font-extrabold hover:bg-[#A45A45] transition cursor-pointer shrink-0"
              >
                {isEn ? "Open Activation & Payouts" : "الانتقال إلى التفعيل والتحصيل"}
              </button>
            </div>
          )}

          <div className="flex justify-between items-center">
            <h2 className="text-lg font-extrabold">
              {isEn
                ? "Manage Products & Inventory by Size & Color"
                : "إدارة المنتجات والمخزون حسب المقاس واللون"}
            </h2>
            <button
              suppressHydrationWarning
              type="button"
              disabled={!data.readiness?.ready}
              onClick={() => {
                if (!data.readiness?.ready) {
                  setActiveTab("activation");
                  return;
                }
                const suffix = Date.now().toString().slice(-4);
                setVariantsDraft([
                  {
                    size: "M",
                    colorName: isEn ? "Charcoal Black" : "أسود فحمي",
                    colorHex: "#18181B",
                    sku: `KHM-${suffix}-M`,
                    stockQuantity: 10,
                  },
                  {
                    size: "L",
                    colorName: isEn ? "Charcoal Black" : "أسود فحمي",
                    colorHex: "#18181B",
                    sku: `KHM-${suffix}-L`,
                    stockQuantity: 8,
                  },
                ]);
                setNewTitleEn("");
                setNewDescriptionEn("");
                setShowAddProductEn(false);
                void refreshCategories();
                setAddProductOpen(true);
              }}
              className="px-5 py-2.5 rounded-full bg-[#141414] text-white text-xs font-extrabold hover:bg-[#A45A45] disabled:opacity-45 disabled:cursor-not-allowed transition inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isEn ? "Add New Product" : "إضافة منتج جديد"}</span>
            </button>
          </div>

          <div className="space-y-4">
            {data.products.map((product) => {
              const prodTitle = localize(product.title, product.titleEn);
              const catName = localize(
                product.category.name,
                product.category.nameEn
              );
              return (
                <div
                  key={product.id}
                  className="bg-white rounded-2xl border border-[#E6E0D6] p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <img
                        src={
                          product.images[0]?.imageUrl ??
                          "/api/garment-svg?type=tee&color=%2318181B"
                        }
                        alt={prodTitle}
                        className="w-14 h-16 rounded-xl object-cover border border-stone-200"
                      />
                      <div>
                        <h3 className="font-extrabold text-base">{prodTitle}</h3>
                        <p className="text-xs text-stone-500">
                          {catName} · {isEn ? "Base price: " : "السعر الأساسي: "}
                          <strong>{formatEGP(product.basePrice, locale)}</strong>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        suppressHydrationWarning
                        value={product.gender ?? "UNISEX"}
                        onChange={(e) =>
                          handleUpdateProductGender(
                            product.id,
                            e.target.value as ProductGender
                          )
                        }
                        aria-label={isEn ? "Audience" : "الفئة المستهدفة"}
                        className="rounded-full border border-[#E6E0D6] bg-[#FAF8F5] px-3 py-1.5 text-xs font-bold"
                      >
                        {PRODUCT_GENDERS.map((g) => (
                          <option key={g} value={g}>
                            {isEn
                              ? `Audience: ${getProductGenderLabel(g, "en")}`
                              : `الفئة: ${getProductGenderLabel(g, "ar")}`}
                          </option>
                        ))}
                      </select>
                      <select
                        suppressHydrationWarning
                        value={
                          extractCutTypeFromChart(product.sizeChartJson) ??
                          "REGULAR"
                        }
                        onChange={(e) =>
                          handleUpdateProductCut(
                            product.id,
                            e.target.value as GarmentCutType
                          )
                        }
                        aria-label={isEn ? "Fit Cut" : "قصّة القطعة"}
                        className="rounded-full border border-[#E6E0D6] bg-[#FAF8F5] px-3 py-1.5 text-xs font-bold"
                      >
                        <option value="REGULAR">
                          {isEn ? "Fit: Regular" : "قصّة: عادي"}
                        </option>
                        <option value="OVERSIZED">
                          {isEn ? "Fit: Oversized" : "قصّة: أوفرسايز"}
                        </option>
                        <option value="SLIM">
                          {isEn ? "Fit: Slim" : "قصّة: مظبوط"}
                        </option>
                      </select>
                      <button
                        suppressHydrationWarning
                        type="button"
                        onClick={() => openEditProductModal(product)}
                        className="px-3.5 py-1.5 rounded-full border border-[#E6E0D6] bg-[#FAF8F5] hover:border-[#141414] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>
                          {isEn ? "Edit / Translate" : "تعديل / ترجمة"}
                        </span>
                      </button>
                      <button
                        suppressHydrationWarning
                        type="button"
                        onClick={() =>
                          handleToggleProductActive(
                            product.id,
                            product.isActive
                          )
                        }
                        className={`px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                          product.isActive
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-stone-200 text-stone-600"
                        }`}
                      >
                        {product.isActive
                          ? isEn
                            ? "Active in Store"
                            : "نشط في المتجر"
                          : isEn
                          ? "Hidden"
                          : "معطل"}
                      </button>
                      <Link
                        href={`/product/${encodeRouteSlug(product.slug)}`}
                        className="px-3 py-1.5 rounded-full border border-[#E6E0D6] text-xs font-bold"
                      >
                        {isEn ? "View" : "عرض"}
                      </Link>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2 border-t border-stone-100">
                    {product.variants.map((v) => (
                      <div
                        key={v.id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="truncate">
                            <span className="font-extrabold">
                              {isEn ? `Size ${v.size}` : `مقاس ${v.size}`}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <input
                            suppressHydrationWarning
                            type="number"
                            min={0}
                            value={stockDrafts[v.id] ?? v.stockQuantity}
                            onChange={(e) =>
                              setStockDrafts((prev) => ({
                                ...prev,
                                [v.id]: Math.max(0, Number(e.target.value)),
                              }))
                            }
                            className="w-16 rounded-lg border border-stone-300 bg-white px-2 py-1 text-center font-bold"
                          />
                          <button
                            suppressHydrationWarning
                            type="button"
                            onClick={() => handleSaveVariantStock(v.id)}
                            className="p-1.5 rounded-lg bg-[#141414] text-white hover:bg-[#A45A45] cursor-pointer"
                            title={isEn ? "Save stock" : "حفظ المخزون"}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === "outfits" && (
        <VendorOutfitsManager
          vendorName={vendorDisplayName}
          products={data.products as VendorOutfitSourceProduct[]}
          outfits={data.outfits ?? []}
          onRefresh={loadDashboard}
          showToast={showToast}
        />
      )}

      {activeTab === "returns" && (
        <div className="space-y-4">
          {data.returns.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E6E0D6] p-10 text-center text-sm text-stone-500">
              {isEn
                ? "No incoming exchange or return requests yet."
                : "لا توجد طلبات استبدال أو استرجاع واردة حالياً."}
            </div>
          ) : (
            data.returns.map((ret) => (
              <div
                key={ret.id}
                className="bg-white rounded-2xl border border-[#E6E0D6] p-5 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-sm">
                      {localize(
                        ret.orderItem.variant.product.title,
                        ret.orderItem.variant.product.titleEn
                      )}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#FAF8F5] border border-stone-200 text-[11px] font-bold">
                      {localizeRecordLabel(
                        RETURN_TYPE_LABELS,
                        RETURN_TYPE_LABELS_EN,
                        ret.type,
                        locale
                      )}
                      {ret.requestedSize ? ` → ${ret.requestedSize}` : ""}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                        ret.status === "APPROVED" || ret.status === "COMPLETED"
                          ? "bg-emerald-100 text-emerald-800"
                          : ret.status === "REJECTED"
                          ? "bg-red-100 text-red-700"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {localizeRecordLabel(
                        RETURN_STATUS_LABELS,
                        RETURN_STATUS_LABELS_EN,
                        ret.status,
                        locale
                      )}
                    </span>
                  </div>
                  <p className="text-xs text-stone-600">
                    {isEn ? "Order" : "طلب"} #{ret.vendorOrder.order.orderNumber} ·{" "}
                    {isEn ? "Customer: " : "العميل: "}
                    {ret.customer.name} (<span dir="ltr">{ret.customer.phone}</span>) ·{" "}
                    {isEn ? "Original Size: " : "المقاس الأصلي: "}
                    {ret.orderItem.variant.size} ({ret.orderItem.variant.colorName})
                  </p>
                  <p className="text-xs text-stone-500">
                    {isEn ? "Reason: " : "السبب: "}
                    {ret.reason}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {ret.status === "PENDING" && (
                    <>
                      <button
                        suppressHydrationWarning
                        type="button"
                        onClick={() => handleReturnDecision(ret.id, "APPROVED")}
                        className="px-4 py-2 rounded-full bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 cursor-pointer"
                      >
                        {isEn ? "Approve" : "موافقة"}
                      </button>
                      <button
                        suppressHydrationWarning
                        type="button"
                        onClick={() => handleReturnDecision(ret.id, "REJECTED")}
                        className="px-4 py-2 rounded-full bg-red-600 text-white text-xs font-bold hover:bg-red-700 cursor-pointer"
                      >
                        {isEn ? "Reject" : "رفض"}
                      </button>
                    </>
                  )}
                  {ret.status === "APPROVED" && (
                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={() => handleReturnDecision(ret.id, "COMPLETED")}
                      className="px-4 py-2 rounded-full bg-[#141414] text-white text-xs font-bold cursor-pointer"
                    >
                      {isEn ? "Mark Completed" : "تأكيد الاكتمال"}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === "activation" && (
        <VendorActivationPanel
          key={`${vendor.id}:${vendor.kycStatus}:${vendor.logoUrl}:${vendor.pickupAddress ?? ""}:${vendor.payoutDestination ?? ""}`}
          vendor={vendor}
          locale={locale}
          showToast={showToast}
          onSaved={loadDashboard}
        />
      )}

      {activeTab === "settings" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveSettings}
            className="lg:col-span-6 bg-white rounded-3xl border border-[#E6E0D6] p-6 space-y-4"
          >
            <h2 className="text-lg font-extrabold">
              {isEn ? "Store & Shipping Settings" : "إعدادات المتجر والشحن"}
            </h2>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-600 block">
                {isEn
                  ? "Instagram / Social Handle (e.g. @brand or URL)"
                  : "حساب إنستجرام أو تيك توك (اسم الحساب أو الرابط)"}
              </label>
              <input
                suppressHydrationWarning
                type="text"
                dir="ltr"
                value={socialHandle}
                onChange={(e) => setSocialHandle(e.target.value)}
                placeholder="@yourbrand.eg"
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-2.5 text-sm text-start"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-600 block">
                {isEn ? "About Store (Arabic)" : "نبذة عن المتجر"}
              </label>
              <textarea
                suppressHydrationWarning
                rows={3}
                required
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] p-3 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-600 block">
                {isEn
                  ? "Exchange & Return Policy (Arabic)"
                  : "سياسة الاستبدال والاسترجاع"}
              </label>
              <textarea
                suppressHydrationWarning
                rows={3}
                required
                value={returnPolicy}
                onChange={(e) => setReturnPolicy(e.target.value)}
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] p-3 text-sm"
              />
            </div>

            {/* Collapsible Optional English Translation */}
            <div className="rounded-2xl border border-[#E6E0D6] bg-[#FAF8F5] overflow-hidden">
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => setShowSettingsTranslation((v) => !v)}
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
                {showSettingsTranslation ? (
                  <ChevronUp className="w-4 h-4 text-stone-500" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-stone-500" />
                )}
              </button>

              {showSettingsTranslation && (
                <div className="p-4 pt-1 border-t border-[#E6E0D6] space-y-3">
                  <p className="text-[11px] text-stone-600 leading-relaxed">
                    {isEn
                      ? "Completely optional — if left blank, the Arabic text is shown automatically as a fallback when browsing in English."
                      : "اختياري تماماً — إذا تركت هذه الحقول فارغة فسيظهر النص العربي تلقائياً لمتصفحي المتجر بالإنجليزية."}
                  </p>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-600 block">
                      {isEn
                        ? "Store Name in English (Optional)"
                        : "اسم المتجر بالإنجليزية (اختياري)"}
                    </label>
                    <input
                      suppressHydrationWarning
                      type="text"
                      dir="ltr"
                      value={storeNameEn}
                      onChange={(e) => setStoreNameEn(e.target.value)}
                      placeholder={vendor.storeName}
                      className="w-full rounded-xl border border-[#E6E0D6] bg-white px-3.5 py-2 text-sm text-start"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-600 block">
                      {isEn
                        ? "Store Bio in English (Optional)"
                        : "نبذة عن المتجر بالإنجليزية (اختياري)"}
                    </label>
                    <textarea
                      suppressHydrationWarning
                      rows={2}
                      dir="ltr"
                      value={bioEn}
                      onChange={(e) => setBioEn(e.target.value)}
                      placeholder="Short story & craft highlights in English..."
                      className="w-full rounded-xl border border-[#E6E0D6] bg-white p-3 text-sm text-start"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-600 block">
                      {isEn
                        ? "Return Policy in English (Optional)"
                        : "سياسة الاستبدال والاسترجاع بالإنجليزية (اختياري)"}
                    </label>
                    <textarea
                      suppressHydrationWarning
                      rows={2}
                      dir="ltr"
                      value={returnPolicyEn}
                      onChange={(e) => setReturnPolicyEn(e.target.value)}
                      placeholder="e.g., Free exchange or return within 14 days..."
                      className="w-full rounded-xl border border-[#E6E0D6] bg-white p-3 text-sm text-start"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-600 block">
                {isEn
                  ? "Free Shipping Threshold (EGP) — leave blank to disable"
                  : "حد الشحن المجاني للمتجر (ج.م) — اتركه فارغاً للإلغاء"}
              </label>
              <input
                suppressHydrationWarning
                type="number"
                min={0}
                value={freeThreshold}
                onChange={(e) => setFreeThreshold(e.target.value)}
                placeholder="1500"
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-2.5 text-sm"
              />
            </div>

            <div className="rounded-2xl border border-[#E6E0D6] bg-[#FAF8F5] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-[#141414]">
                    {isEn
                      ? "Instant Telegram Order Alerts"
                      : "إشعارات الطلبات الفورية عبر تليجرام"}
                  </h3>
                  <p className="text-[11px] text-stone-500 mt-0.5">
                    {isEn
                      ? "Receive confirmed orders for your store only as soon as Admin approves"
                      : "تصلك تفاصيل الطلبات المؤكدة لمتجرك فقط فور اعتماد الإدارة"}
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                  <input
                    suppressHydrationWarning
                    type="checkbox"
                    checked={telegramEnabled}
                    onChange={(e) => setTelegramEnabled(e.target.checked)}
                  />
                  <span>
                    {telegramEnabled
                      ? isEn
                        ? "Enabled"
                        : "مفعّل"
                      : isEn
                      ? "Disabled"
                      : "معطّل"}
                  </span>
                </label>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-600 block">
                  {isEn ? "Telegram Chat ID" : "معرف محادثة تليجرام"}
                </label>
                <input
                  suppressHydrationWarning
                  type="text"
                  value={telegramChatId}
                  onChange={(e) => setTelegramChatId(e.target.value)}
                  placeholder={isEn ? "e.g., 123456789" : "مثال: 123456789"}
                  dir="ltr"
                  className="w-full rounded-xl border border-[#E6E0D6] bg-white px-4 py-2 text-sm font-mono text-start"
                />
              </div>

              <div className="rounded-xl bg-white border border-stone-200 p-3 text-[11px] text-stone-600 space-y-1 leading-relaxed">
                <p className="font-extrabold text-[#141414]">
                  {isEn
                    ? "How to get your Telegram Chat ID in 30 seconds:"
                    : "كيف تحصل على معرف تليجرام الخاص بك في 30 ثانية؟"}
                </p>
                <p>
                  {isEn ? (
                    <>
                      1. Open Telegram, search for{" "}
                      <span className="font-mono font-bold">@userinfobot</span>{" "}
                      and tap Start to see your numeric Id.
                    </>
                  ) : (
                    <>
                      1. افتح تطبيق تليجرام وابحث عن البوت{" "}
                      <span className="font-mono font-bold">@userinfobot</span>{" "}
                      واضغط Start لتحصل على رقمك (<span className="font-mono">Id</span>).
                    </>
                  )}
                </p>
                {vendor.telegramLinkToken && (
                  <p>
                    {isEn ? (
                      <>
                        2. Or send this command to the MERSAL bot to auto-link:{" "}
                        <code
                          dir="ltr"
                          className="font-mono font-bold bg-[#FAF8F5] px-1.5 py-0.5 rounded border border-stone-200"
                        >
                          /start {vendor.telegramLinkToken}
                        </code>
                      </>
                    ) : (
                      <>
                        2. أو أرسل الأمر التالي إلى بوت مرسال لربطه تلقائياً:{" "}
                        <code
                          dir="ltr"
                          className="font-mono font-bold bg-[#FAF8F5] px-1.5 py-0.5 rounded border border-stone-200"
                        >
                          /start {vendor.telegramLinkToken}
                        </code>
                      </>
                    )}
                  </p>
                )}
              </div>
            </div>

            <button
              suppressHydrationWarning
              type="submit"
              className="px-6 py-3 rounded-full bg-[#141414] text-white text-xs font-extrabold hover:bg-[#A45A45] transition cursor-pointer"
            >
              {isEn ? "Save Settings" : "حفظ الإعدادات"}
            </button>
          </form>

          <div className="lg:col-span-6 bg-white rounded-3xl border border-[#E6E0D6] p-6 space-y-5">
            <h2 className="text-lg font-extrabold">
              {isEn ? "Store Promo Codes" : "أكواد خصم المتجر"}
            </h2>

            <form onSubmit={handleCreatePromo} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <input
                  suppressHydrationWarning
                  type="text"
                  required
                  dir="ltr"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                  placeholder={
                    isEn ? "Code (e.g., SUMMER20)" : "الكود (مثال: SUMMER20)"
                  }
                  className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-xs font-bold uppercase text-start"
                />
                <select
                  suppressHydrationWarning
                  value={promoType}
                  onChange={(e) => setPromoType(e.target.value as DiscountType)}
                  className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-xs font-bold"
                >
                  <option value="PERCENT">
                    {isEn ? "Percentage (%)" : "نسبة مئوية (%)"}
                  </option>
                  <option value="FIXED">
                    {isEn ? "Fixed Amount (EGP)" : "مبلغ ثابت (ج.م)"}
                  </option>
                </select>
                <input
                  suppressHydrationWarning
                  type="number"
                  min={1}
                  required
                  value={promoValue}
                  onChange={(e) => setPromoValue(e.target.value)}
                  placeholder={isEn ? "Discount Value" : "قيمة الخصم"}
                  className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-xs"
                />
                <input
                  suppressHydrationWarning
                  type="number"
                  min={0}
                  value={promoMin}
                  onChange={(e) => setPromoMin(e.target.value)}
                  placeholder={isEn ? "Minimum Order" : "الحد الأدنى للطلب"}
                  className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-xs"
                />
              </div>
              <button
                suppressHydrationWarning
                type="submit"
                className="px-5 py-2.5 rounded-full bg-[#141414] text-white text-xs font-bold hover:bg-[#A45A45] cursor-pointer"
              >
                {isEn ? "Create Store Promo Code" : "إنشاء كود خصم للمتجر"}
              </button>
            </form>

            <div className="space-y-2 pt-3 border-t border-stone-100">
              {data.promoCodes.length === 0 ? (
                <p className="text-xs text-stone-500">
                  {isEn ? "No promo codes yet." : "لا توجد أكواد خصم بعد."}
                </p>
              ) : (
                data.promoCodes.map((pc) => (
                  <div
                    key={pc.id}
                    className="flex items-center justify-between rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] px-4 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <Tag className="w-3.5 h-3.5 text-[#A45A45]" />
                      <span className="font-mono font-extrabold">{pc.code}</span>
                      <span className="text-stone-500">
                        (
                        {pc.discountType === "PERCENT"
                          ? `${pc.discountValue}%`
                          : formatEGP(pc.discountValue, locale)}{" "}
                        — {isEn ? "min" : "حد أدنى"}{" "}
                        {formatEGP(pc.minOrderValue, locale)})
                      </span>
                    </div>
                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={() => handleTogglePromo(pc.id, pc.isActive)}
                      className={`px-3 py-1 rounded-full font-bold cursor-pointer ${
                        pc.isActive
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-stone-200 text-stone-600"
                      }`}
                    >
                      {pc.isActive
                        ? isEn
                          ? "Active"
                          : "مفعل"
                        : isEn
                        ? "Disabled"
                        : "معطل"}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Product Modal */}
      {addProductOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">
                {isEn
                  ? `Add New Product to ${vendorDisplayName}`
                  : `إضافة منتج جديد لمتجر ${vendorDisplayName}`}
              </h3>
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => setAddProductOpen(false)}
                className="p-2 rounded-full hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateProduct} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-600 block">
                    {isEn ? "Product Title (Arabic) *" : "اسم المنتج *"}
                  </label>
                  <input
                    suppressHydrationWarning
                    type="text"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder={
                      isEn
                        ? "e.g., Maadi Oversized Hoodie"
                        : "مثال: هودي المعادي أوفرسايز"
                    }
                    className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-600 block">
                    {isEn ? "Category *" : "القسم *"}
                  </label>
                  <select
                    suppressHydrationWarning
                    required
                    value={newCategoryId}
                    onChange={(e) => setNewCategoryId(e.target.value)}
                    className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm"
                  >
                    {(liveCategories.length > 0
                      ? liveCategories
                      : data.categories
                    ).length === 0 ? (
                      <option value="" disabled>
                        {isEn
                          ? "No categories available yet"
                          : "لا توجد أقسام متاحة حالياً"}
                      </option>
                    ) : (
                      <>
                        <option value="" disabled>
                          {isEn ? "Select a category..." : "اختر القسم..."}
                        </option>
                        {(liveCategories.length > 0
                          ? liveCategories
                          : data.categories
                        ).map((c) => (
                          <option key={c.id} value={c.id}>
                            {localize(c.name, c.nameEn)}
                          </option>
                        ))}
                      </>
                    )}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-600 block">
                    {isEn ? "Base Price (EGP) *" : "السعر الأساسي (ج.م) *"}
                  </label>
                  <input
                    suppressHydrationWarning
                    type="number"
                    min={1}
                    required
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-600 block">
                    {isEn
                      ? "Auto Artwork Template (if no image uploaded)"
                      : "قالب الرسم التلقائي (إذا لم ترفع صورة)"}
                  </label>
                  <select
                    suppressHydrationWarning
                    value={newGarmentType}
                    onChange={(e) =>
                      setNewGarmentType(e.target.value as GarmentType)
                    }
                    className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm"
                  >
                    <option value="hoodie">{isEn ? "Hoodie" : "هودي"}</option>
                    <option value="tee">{isEn ? "T-Shirt" : "تيشيرت"}</option>
                    <option value="crewneck">
                      {isEn ? "Crewneck Sweatshirt" : "سويت شيرت"}
                    </option>
                    <option value="cargo">
                      {isEn ? "Cargo Pants" : "بنطلون كارجو"}
                    </option>
                    <option value="jeans">{isEn ? "Jeans" : "جينز"}</option>
                    <option value="jacket">{isEn ? "Jacket" : "جاكيت"}</option>
                    <option value="abaya">
                      {isEn ? "Abaya / Kimono" : "عباية / كيمونو"}
                    </option>
                    <option value="shirt">{isEn ? "Shirt" : "قميص"}</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-600 block">
                    {isEn ? "Target Audience *" : "الفئة المستهدفة *"}
                  </label>
                  <select
                    suppressHydrationWarning
                    value={newGender}
                    onChange={(e) =>
                      setNewGender(e.target.value as ProductGender)
                    }
                    className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm font-semibold"
                  >
                    {PRODUCT_GENDERS.map((g) => (
                      <option key={g} value={g}>
                        {getProductGenderLabel(g, locale)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-600 block">
                    {isEn
                      ? "Garment Fit Cut — powers Smart Fit Finder accuracy"
                      : "قصّة القطعة — لدقة حاسبة المقاس الذكية"}
                  </label>
                  <select
                    suppressHydrationWarning
                    value={newCutType}
                    onChange={(e) =>
                      setNewCutType(e.target.value as GarmentCutType)
                    }
                    className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm font-semibold"
                  >
                    <option value="REGULAR">
                      {getCutTypeLabel("REGULAR", locale)}
                    </option>
                    <option value="OVERSIZED">
                      {getCutTypeLabel("OVERSIZED", locale)}
                    </option>
                    <option value="SLIM">
                      {getCutTypeLabel("SLIM", locale)}
                    </option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-600 block">
                  {isEn
                    ? "Description & Fabric (Arabic) *"
                    : "الوصف والخامة *"}
                </label>
                <textarea
                  suppressHydrationWarning
                  rows={2}
                  required
                  minLength={10}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] p-3 text-sm"
                />
              </div>

              {/* Collapsible Optional English Translation for New Product */}
              <div className="rounded-2xl border border-[#E6E0D6] bg-[#FAF8F5] overflow-hidden">
                <button
                  suppressHydrationWarning
                  type="button"
                  onClick={() => setShowAddProductEn((v) => !v)}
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
                  {showAddProductEn ? (
                    <ChevronUp className="w-4 h-4 text-stone-500" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-stone-500" />
                  )}
                </button>

                {showAddProductEn && (
                  <div className="p-4 pt-1 border-t border-[#E6E0D6] space-y-3">
                    <p className="text-[11px] text-stone-600 leading-relaxed">
                      {isEn
                        ? "Completely optional — if left blank, the Arabic title and description appear automatically as a fallback."
                        : "اختياري تماماً — إذا تركت هذه الحقول فارغة فسيظهر النص العربي تلقائياً كـ Fallback لمتصفحي الإنجليزية."}
                    </p>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-stone-600 block">
                        {isEn
                          ? "Product Title in English (Optional)"
                          : "اسم المنتج بالإنجليزية (اختياري)"}
                      </label>
                      <input
                        suppressHydrationWarning
                        type="text"
                        dir="ltr"
                        value={newTitleEn}
                        onChange={(e) => setNewTitleEn(e.target.value)}
                        placeholder="e.g., Maadi Heavyweight Oversized Hoodie"
                        className="w-full rounded-xl border border-[#E6E0D6] bg-white px-3.5 py-2 text-sm text-start"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-stone-600 block">
                        {isEn
                          ? "Description in English (Optional)"
                          : "وصف المنتج بالإنجليزية (اختياري)"}
                      </label>
                      <textarea
                        suppressHydrationWarning
                        rows={2}
                        dir="ltr"
                        value={newDescriptionEn}
                        onChange={(e) => setNewDescriptionEn(e.target.value)}
                        placeholder="Fabric weight, fit notes, and care details..."
                        className="w-full rounded-xl border border-[#E6E0D6] bg-white p-3 text-sm text-start"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-4 space-y-2.5">
                <label className="text-xs font-bold text-stone-700 block">
                  {isEn
                    ? "Product Photo (Optional — upload or paste URL)"
                    : "صورة حقيقية للمنتج (اختياري — رفع من جهازك أو رابط)"}
                </label>
                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    suppressHydrationWarning
                    type="text"
                    dir="ltr"
                    value={uploadedImageUrl}
                    onChange={(e) => setUploadedImageUrl(e.target.value)}
                    placeholder="/uploads/... or https://..."
                    className="flex-1 min-w-[200px] rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-start"
                  />
                  <label className="px-4 py-2 rounded-full bg-[#141414] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {uploadingImage
                        ? isEn
                          ? "Uploading..."
                          : "جاري الرفع..."
                        : isEn
                        ? "Upload Photo"
                        : "رفع صورة"}
                    </span>
                    <input
                      suppressHydrationWarning
                      type="file"
                      accept="image/*"
                      onChange={handleUploadImage}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-stone-700">
                    {isEn ? "Sizes & Stock" : "المقاسات والمخزون"}
                  </label>
                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={() =>
                      setVariantsDraft((prev) => [
                        ...prev,
                        {
                          size: "XL",
                          colorName: isEn ? "Standard" : "قياسي",
                          colorHex: "#18181B",
                          sku: `MRS-VAR-${Date.now().toString().slice(-4)}`,
                          stockQuantity: 6,
                        },
                      ])
                    }
                    className="text-xs font-bold text-[#A45A45] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isEn ? "Add Size" : "إضافة مقاس"}</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {variantsDraft.map((vd, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-12 gap-2 items-center bg-[#FAF8F5] p-2.5 rounded-xl border border-[#E6E0D6]"
                    >
                      <select
                        suppressHydrationWarning
                        value={vd.size}
                        onChange={(e) => {
                          const next = [...variantsDraft];
                          next[idx] = {
                            ...vd,
                            size: e.target.value as ProductSize,
                          };
                          setVariantsDraft(next);
                        }}
                        className="col-span-3 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs font-bold"
                      >
                        {PRODUCT_SIZES.map((sz) => (
                          <option key={sz} value={sz}>
                            {sz}
                          </option>
                        ))}
                      </select>

                      <input
                        suppressHydrationWarning
                        type="text"
                        dir="ltr"
                        value={vd.sku}
                        onChange={(e) => {
                          const next = [...variantsDraft];
                          next[idx] = { ...vd, sku: e.target.value };
                          setVariantsDraft(next);
                        }}
                        placeholder="SKU"
                        className="col-span-5 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs font-mono text-start"
                      />

                      <input
                        suppressHydrationWarning
                        type="number"
                        min={0}
                        value={vd.stockQuantity}
                        onChange={(e) => {
                          const next = [...variantsDraft];
                          next[idx] = {
                            ...vd,
                            stockQuantity: Math.max(0, Number(e.target.value)),
                          };
                          setVariantsDraft(next);
                        }}
                        placeholder={isEn ? "Qty" : "الكمية"}
                        className="col-span-3 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs font-bold text-center"
                      />

                      <button
                        suppressHydrationWarning
                        type="button"
                        disabled={variantsDraft.length <= 1}
                        onClick={() =>
                          setVariantsDraft((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="col-span-1 text-stone-400 hover:text-red-600 disabled:opacity-30 flex justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <button
                suppressHydrationWarning
                type="submit"
                className="w-full py-3.5 rounded-full bg-[#141414] text-white font-extrabold text-sm hover:bg-[#A45A45] transition cursor-pointer"
              >
                {isEn ? "Publish Product on MERSAL" : "نشر المنتج في مرسال"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Edit Product / Optional Translation Modal */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">
                {isEn
                  ? "Edit Product Details & Translation"
                  : "تعديل بيانات المنتج والترجمة"}
              </h3>
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => setEditingProduct(null)}
                className="p-2 rounded-full hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProductEdit} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-600 block">
                  {isEn ? "Product Title (Arabic) *" : "اسم المنتج *"}
                </label>
                <input
                  suppressHydrationWarning
                  type="text"
                  required
                  minLength={3}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-600 block">
                  {isEn ? "Category *" : "القسم *"}
                </label>
                <select
                  suppressHydrationWarning
                  required
                  value={editCategoryId}
                  onChange={(e) => setEditCategoryId(e.target.value)}
                  className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm"
                >
                  {(liveCategories.length > 0
                    ? liveCategories
                    : data.categories
                  ).length === 0 ? (
                    <option value="" disabled>
                      {isEn
                        ? "No categories available yet"
                        : "لا توجد أقسام متاحة حالياً"}
                    </option>
                  ) : (
                    <>
                      <option value="" disabled>
                        {isEn ? "Select a category..." : "اختر القسم..."}
                      </option>
                      {(liveCategories.length > 0
                        ? liveCategories
                        : data.categories
                      ).map((c) => (
                        <option key={c.id} value={c.id}>
                          {localize(c.name, c.nameEn)}
                        </option>
                      ))}
                    </>
                  )}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-600 block">
                  {isEn ? "Target Audience" : "الفئة المستهدفة"}
                </label>
                <select
                  suppressHydrationWarning
                  value={editGender}
                  onChange={(e) =>
                    setEditGender(e.target.value as ProductGender)
                  }
                  className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm font-semibold"
                >
                  {PRODUCT_GENDERS.map((g) => (
                    <option key={g} value={g}>
                      {getProductGenderLabel(g, locale)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-600 block">
                  {isEn ? "Description (Arabic)" : "الوصف والخامة"}
                </label>
                <textarea
                  suppressHydrationWarning
                  rows={3}
                  required
                  minLength={10}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] p-3 text-sm"
                />
              </div>

              <div className="rounded-2xl border border-[#E6E0D6] bg-[#FAF8F5] overflow-hidden">
                <button
                  suppressHydrationWarning
                  type="button"
                  onClick={() => setShowEditProductEn((v) => !v)}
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
                  {showEditProductEn ? (
                    <ChevronUp className="w-4 h-4 text-stone-500" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-stone-500" />
                  )}
                </button>

                {showEditProductEn && (
                  <div className="p-4 pt-1 border-t border-[#E6E0D6] space-y-3">
                    <p className="text-[11px] text-stone-600 leading-relaxed">
                      {isEn
                        ? "Completely optional — if left blank, the Arabic text is shown automatically as a fallback."
                        : "اختياري تماماً — إذا تركت هذه الحقول فارغة فسيظهر النص العربي تلقائياً كـ Fallback."}
                    </p>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-stone-600 block">
                        {isEn
                          ? "Product Title in English (Optional)"
                          : "اسم المنتج بالإنجليزية (اختياري)"}
                      </label>
                      <input
                        suppressHydrationWarning
                        type="text"
                        dir="ltr"
                        value={editTitleEn}
                        onChange={(e) => setEditTitleEn(e.target.value)}
                        placeholder={editTitle}
                        className="w-full rounded-xl border border-[#E6E0D6] bg-white px-3.5 py-2 text-sm text-start"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-stone-600 block">
                        {isEn
                          ? "Description in English (Optional)"
                          : "وصف المنتج بالإنجليزية (اختياري)"}
                      </label>
                      <textarea
                        suppressHydrationWarning
                        rows={2}
                        dir="ltr"
                        value={editDescriptionEn}
                        onChange={(e) => setEditDescriptionEn(e.target.value)}
                        placeholder="Optional English description..."
                        className="w-full rounded-xl border border-[#E6E0D6] bg-white p-3 text-sm text-start"
                      />
                    </div>
                  </div>
                )}
              </div>

              <button
                suppressHydrationWarning
                type="submit"
                disabled={savingProductEdit}
                className="w-full py-3.5 rounded-full bg-[#141414] text-white font-extrabold text-sm hover:bg-[#A45A45] disabled:opacity-50 transition cursor-pointer"
              >
                {savingProductEdit
                  ? isEn
                    ? "Saving Changes..."
                    : "جاري حفظ التعديلات..."
                  : isEn
                  ? "Save Product Details"
                  : "حفظ التعديلات"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
