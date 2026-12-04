"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BadgeCheck,
  Box,
  Check,
  DollarSign,
  ExternalLink,
  Package,
  Percent,
  Plus,
  RefreshCw,
  Settings,
  Store,
  Tag,
  Trash2,
  Truck,
  Upload,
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
  COURIER_LABELS,
  PAYMENT_METHOD_LABELS,
  PRODUCT_SIZES,
  RETURN_STATUS_LABELS,
  RETURN_TYPE_LABELS,
  VENDOR_ORDER_STATUS_LABELS,
  VENDOR_STATUS_LABELS,
  formatEGP,
  getGovernorateLabel,
} from "@/lib/constants";
import type { GarmentType } from "@/lib/garment-svg";
import {
  CUT_TYPE_LABELS,
  extractCutTypeFromChart,
  type GarmentCutType,
} from "@/lib/fit-finder";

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
      product: { title: string; slug: string };
    };
  }[];
}

interface VendorProductRow {
  id: string;
  title: string;
  slug: string;
  basePrice: number;
  sizeChartJson: string;
  isActive: boolean;
  category: { id: string; name: string };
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
      product: { title: string };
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
  vendor: {
    id: string;
    storeName: string;
    slug: string;
    bio: string;
    returnPolicy: string;
    commissionRate: number;
    freeShippingThreshold: number | null;
    status: VendorStatus;
    isVerified: boolean;
    logoUrl: string;
    telegramChatId?: string | null;
    telegramNotificationsEnabled?: boolean;
    telegramLinkToken?: string;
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
  categories: { id: string; name: string; slug: string }[];
}

type VariantDraft = {
  size: ProductSize;
  colorName: string;
  colorHex: string;
  sku: string;
  stockQuantity: number;
};

export default function VendorDashboardPage() {
  const { user, switchDemoRole, showToast } = useAuthCart();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<
    "orders" | "products" | "returns" | "settings"
  >("orders");

  const [packingOrderId, setPackingOrderId] = useState<string | null>(null);

  // Variant inline stock edits
  const [stockDrafts, setStockDrafts] = useState<Record<string, number>>({});

  // Settings form
  const [bio, setBio] = useState("");
  const [returnPolicy, setReturnPolicy] = useState("");
  const [freeThreshold, setFreeThreshold] = useState("");
  const [telegramChatId, setTelegramChatId] = useState("");
  const [telegramEnabled, setTelegramEnabled] = useState(true);

  // Promo form
  const [promoCode, setPromoCode] = useState("");
  const [promoType, setPromoType] = useState<DiscountType>("PERCENT");
  const [promoValue, setPromoValue] = useState("15");
  const [promoMin, setPromoMin] = useState("500");

  // Add Product Modal
  const [addProductOpen, setAddProductOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newCategoryId, setNewCategoryId] = useState("");
  const [newPrice, setNewPrice] = useState("850");
  const [newDescription, setNewDescription] = useState("");
  const [newGarmentType, setNewGarmentType] = useState<GarmentType>("tee");
  const [newCutType, setNewCutType] = useState<GarmentCutType>("REGULAR");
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

  const loadDashboard = useCallback(async () => {
    await Promise.resolve();
    if (!user || user.role !== "VENDOR") {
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
        setBio(json.vendor.bio);
        setReturnPolicy(json.vendor.returnPolicy);
        setFreeThreshold(
          json.vendor.freeShippingThreshold?.toString() ?? ""
        );
        setTelegramChatId(json.vendor.telegramChatId ?? "");
        setTelegramEnabled(json.vendor.telegramNotificationsEnabled ?? true);
        setNewCategoryId((prev) => prev || (json.categories[0]?.id ?? ""));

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
  }, [user]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadDashboard();
    }, 0);
    return () => clearTimeout(t);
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
        showToast(json.error || "تعذر تحديث حالة الطلب", "error");
        return;
      }
      showToast("تم تجهيز الشحنة وتحديدها «جاهز للاستلام»");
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
      showToast(json.error || "تعذر تحديث المخزون", "error");
      return;
    }
    showToast("تم تحديث المخزون بنجاح");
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
      showToast(!isActive ? "تم تفعيل المنتج في المتجر" : "تم إخفاء المنتج");
      await loadDashboard();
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
      showToast(`تم تحديث قصّة القطعة إلى ${CUT_TYPE_LABELS[cutType]}`);
      await loadDashboard();
    } else {
      showToast("تعذر تحديث قصّة القطعة", "error");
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
      showToast(`تم تحديث طلب الاستبدال إلى: ${RETURN_STATUS_LABELS[status]}`);
      await loadDashboard();
    } else {
      const json = await res.json();
      showToast(json.error || "تعذر تحديث الطلب", "error");
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/vendor/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bio,
        returnPolicy,
        freeShippingThreshold: freeThreshold ? Number(freeThreshold) : null,
        telegramChatId: telegramChatId.trim() || null,
        telegramNotificationsEnabled: telegramEnabled,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error || "تعذر حفظ الإعدادات", "error");
      return;
    }
    showToast("تم حفظ إعدادات المتجر بنجاح");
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
      showToast(json.error || "تعذر إنشاء الكود", "error");
      return;
    }
    setPromoCode("");
    showToast(`تم إنشاء كود الخصم ${json.promo.code}`);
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
        showToast(json.error || "تعذر رفع الصورة", "error");
        return;
      }
      setUploadedImageUrl(json.url);
      showToast("تم رفع الصورة بنجاح");
    } finally {
      setUploadingImage(false);
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const brandName = data?.vendor.storeName || "KHAMA";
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
        categoryId: newCategoryId,
        description: newDescription,
        basePrice: Number(newPrice),
        cutType: newCutType,
        imageUrls,
        variants: payloadVariants,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error || "تعذر إضافة المنتج", "error");
      return;
    }

    showToast("تمت إضافة المنتج ومتغيراته للمتجر بنجاح");
    setAddProductOpen(false);
    setNewTitle("");
    setNewDescription("");
    setUploadedImageUrl("");
    await loadDashboard();
  };

  if (!user || user.role !== "VENDOR") {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white rounded-3xl border border-[#E6E0D6] p-10 text-center space-y-5">
          <Store className="w-12 h-12 text-[#A45A45] mx-auto" />
          <h1 className="text-2xl font-extrabold">لوحة تحكم التاجر</h1>
          <p className="text-sm text-stone-600">
            اختر أحد البراندات المصرية الـ 4 للمعاينة الفورية أو سجّل الدخول
            بحساب تاجر.
          </p>
          <div className="flex flex-wrap justify-center gap-2.5">
            {[
              { slug: "cairo-street", label: "كايرو ستريت" },
              { slug: "nile-basics", label: "نيل بيزكس" },
              { slug: "setti-style", label: "سِتّي ستايل" },
              { slug: "urban-denim", label: "أوربان دنيم" },
            ].map((b) => (
              <button suppressHydrationWarning
                key={b.slug}
                type="button"
                onClick={() => switchDemoRole("VENDOR", b.slug)}
                className="px-5 py-2.5 rounded-full bg-[#141414] text-white text-xs font-bold hover:bg-[#A45A45] transition cursor-pointer"
              >
                الدخول كتاجر: {b.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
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

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Brand Header */}
      <div className="bg-white rounded-3xl border border-[#E6E0D6] p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <img
            src={vendor.logoUrl}
            alt={vendor.storeName}
            className="w-16 h-16 rounded-2xl border border-stone-200"
          />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-extrabold">{vendor.storeName}</h1>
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
                {VENDOR_STATUS_LABELS[vendor.status]}
              </span>
            </div>
            <p className="text-xs text-stone-500 mt-1">
              نسبة عمولة المنصة المتفق عليها: {vendor.commissionRate}% · الشحن
              المجاني:{" "}
              {vendor.freeShippingThreshold
                ? formatEGP(vendor.freeShippingThreshold)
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
            <span>المستحقات والحسابات</span>
          </Link>
          <Link
            href={`/brand/${vendor.slug}`}
            className="px-4 py-2.5 rounded-full bg-[#FAF8F5] border border-[#E6E0D6] text-xs font-extrabold hover:border-[#141414] inline-flex items-center gap-1.5"
          >
            <span>معاينة صفحة البراند</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-[#E6E0D6] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>إجمالي المبيعات</span>
            <DollarSign className="w-4 h-4 text-[#141414]" />
          </div>
          <div className="text-2xl font-extrabold">{formatEGP(kpis.totalSales)}</div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E6E0D6] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>عمولة المنصة ({vendor.commissionRate}%)</span>
            <Percent className="w-4 h-4 text-[#A45A45]" />
          </div>
          <div className="text-2xl font-extrabold text-[#A45A45]">
            {formatEGP(kpis.totalCommission)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E6E0D6] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>صافي المستحقات</span>
            <Wallet className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-800">
            {formatEGP(kpis.netPayout)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E6E0D6] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>الطلبات قيد التنفيذ</span>
            <Package className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-extrabold">{kpis.activeOrdersCount}</div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E6E0D6] pb-3">
        {[
          {
            key: "orders" as const,
            label: `الطلبات (${data.vendorOrders.length})`,
            icon: Truck,
          },
          {
            key: "products" as const,
            label: `المنتجات والمخزون (${data.products.length})`,
            icon: Box,
          },
          {
            key: "returns" as const,
            label: `المرتجعات والاستبدال (${data.returns.length})`,
            icon: RefreshCw,
          },
          {
            key: "settings" as const,
            label: "الأكواد وإعدادات المتجر",
            icon: Settings,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button suppressHydrationWarning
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

      {/* TAB 1: ORDERS */}
      {activeTab === "orders" && (
        <div className="space-y-4">
          {data.vendorOrders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E6E0D6] p-10 text-center text-sm text-stone-500">
              لا توجد طلبات مؤكدة لهذا البراند حالياً (الطلبات قيد مراجعة الإدارة تظهر هنا فور تأكيدها).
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
                        {VENDOR_ORDER_STATUS_LABELS[vo.status]}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FAF8F5] border border-stone-200 text-xs font-bold">
                        {PAYMENT_METHOD_LABELS[vo.order.paymentMethod]}
                      </span>
                    </div>
                    <p className="text-xs text-stone-600">
                      منطقة التوصيل: <strong>{getGovernorateLabel(vo.order.governorate)}</strong>{" "}
                      — {vo.order.shippingAddress}
                    </p>
                  </div>

                  <div className="text-left text-xs space-y-0.5">
                    <div className="font-extrabold text-sm">
                      مبيعات البراند: {formatEGP(vo.subtotal)}
                    </div>
                    <div className="text-emerald-700 font-bold">
                      صافي لك: {formatEGP(vo.netPayout)} (عمولة{" "}
                      {formatEGP(vo.commissionAmount)})
                    </div>
                  </div>
                </div>

                {/* Items */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {vo.items.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] px-3.5 py-2.5 text-xs flex items-center justify-between"
                    >
                      <div>
                        <span className="font-bold text-[#141414]">
                          {item.variant.product.title}
                        </span>
                        <span className="block text-stone-500 mt-0.5">
                          {item.variant.colorName} · مقاس {item.variant.size} ·
                          الكمية {item.quantity}
                        </span>
                      </div>
                      <span className="font-extrabold">
                        {formatEGP(item.unitPrice * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Fulfillment Action */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <div className="text-xs text-stone-600">
                    {vo.courierName || vo.trackingNumber ? (
                      <span>
                        الشحن عبر:{" "}
                        <strong>
                          {vo.courierName
                            ? COURIER_LABELS[vo.courierName]
                            : "شركة الشحن"}
                        </strong>{" "}
                        {vo.trackingNumber && (
                          <span className="font-mono font-bold bg-[#FAF8F5] border border-stone-200 px-2 py-0.5 rounded-lg mr-1">
                            AWB: {vo.trackingNumber}
                          </span>
                        )}
                      </span>
                    ) : (
                      <span>
                        يتم ربط شركة الشحن وبوليصة التوصيل بواسطة إدارة خامة عند الاستلام.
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
                        ? "جاري التحديث..."
                        : "تجهيز الشحنة — «جاهز للاستلام»"}
                    </button>
                  )}

                  {vo.status === "READY_FOR_PICKUP" && (
                    <span className="px-4 py-2 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-xs font-extrabold">
                      ✓ تم التجهيز — بانتظار مندوب الشحن
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 2: PRODUCTS & INVENTORY */}
      {activeTab === "products" && (
        <div className="space-y-5">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-extrabold">
              إدارة المنتجات والمخزون حسب المقاس واللون
            </h2>
            <button suppressHydrationWarning
              type="button"
              onClick={() => {
                const suffix = Date.now().toString().slice(-4);
                setVariantsDraft([
                  {
                    size: "M",
                    colorName: "أسود فحمي",
                    colorHex: "#18181B",
                    sku: `KHM-${suffix}-M`,
                    stockQuantity: 10,
                  },
                  {
                    size: "L",
                    colorName: "أسود فحمي",
                    colorHex: "#18181B",
                    sku: `KHM-${suffix}-L`,
                    stockQuantity: 8,
                  },
                ]);
                setAddProductOpen(true);
              }}
              className="px-5 py-2.5 rounded-full bg-[#141414] text-white text-xs font-extrabold hover:bg-[#A45A45] transition inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة منتج جديد</span>
            </button>
          </div>

          <div className="space-y-4">
            {data.products.map((product) => (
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
                      alt={product.title}
                      className="w-14 h-16 rounded-xl object-cover border border-stone-200"
                    />
                    <div>
                      <h3 className="font-extrabold text-base">
                        {product.title}
                      </h3>
                      <p className="text-xs text-stone-500">
                        {product.category.name} · السعر الأساسي:{" "}
                        <strong>{formatEGP(product.basePrice)}</strong>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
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
                      aria-label="قصّة القطعة"
                      className="rounded-full border border-[#E6E0D6] bg-[#FAF8F5] px-3 py-1.5 text-xs font-bold"
                    >
                      <option value="REGULAR">قصّة: عادي (Regular)</option>
                      <option value="OVERSIZED">قصّة: أوفرسايز (Oversized)</option>
                      <option value="SLIM">قصّة: مظبوط (Slim)</option>
                    </select>
                    <button suppressHydrationWarning
                      type="button"
                      onClick={() =>
                        handleToggleProductActive(product.id, product.isActive)
                      }
                      className={`px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                        product.isActive
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-stone-200 text-stone-600"
                      }`}
                    >
                      {product.isActive ? "نشط في المتجر" : "معطل"}
                    </button>
                    <Link
                      href={`/product/${product.slug}`}
                      className="px-3 py-1.5 rounded-full border border-[#E6E0D6] text-xs font-bold"
                    >
                      عرض
                    </Link>
                  </div>
                </div>

                {/* Variants Inline Stock Table */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2 border-t border-stone-100">
                  {product.variants.map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-stone-300 shrink-0"
                          style={{ backgroundColor: v.colorHex }}
                        />
                        <div className="truncate">
                          <span className="font-extrabold">{v.size}</span> ·{" "}
                          <span className="text-stone-600">{v.colorName}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <input suppressHydrationWarning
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
                        <button suppressHydrationWarning
                          type="button"
                          onClick={() => handleSaveVariantStock(v.id)}
                          className="p-1.5 rounded-lg bg-[#141414] text-white hover:bg-[#A45A45] cursor-pointer"
                          title="حفظ المخزون"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: RETURNS & EXCHANGES */}
      {activeTab === "returns" && (
        <div className="space-y-4">
          {data.returns.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E6E0D6] p-10 text-center text-sm text-stone-500">
              لا توجد طلبات استبدال أو استرجاع واردة حالياً.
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
                      {ret.orderItem.variant.product.title}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#FAF8F5] border border-stone-200 text-[11px] font-bold">
                      {RETURN_TYPE_LABELS[ret.type]}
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
                      {RETURN_STATUS_LABELS[ret.status]}
                    </span>
                  </div>
                  <p className="text-xs text-stone-600">
                    طلب #{ret.vendorOrder.order.orderNumber} · العميل:{" "}
                    {ret.customer.name} ({ret.customer.phone}) · المقاس الأصلي:{" "}
                    {ret.orderItem.variant.size} ({ret.orderItem.variant.colorName})
                  </p>
                  <p className="text-xs text-stone-500">السبب: {ret.reason}</p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {ret.status === "PENDING" && (
                    <>
                      <button suppressHydrationWarning
                        type="button"
                        onClick={() => handleReturnDecision(ret.id, "APPROVED")}
                        className="px-4 py-2 rounded-full bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 cursor-pointer"
                      >
                        موافقة
                      </button>
                      <button suppressHydrationWarning
                        type="button"
                        onClick={() => handleReturnDecision(ret.id, "REJECTED")}
                        className="px-4 py-2 rounded-full bg-red-600 text-white text-xs font-bold hover:bg-red-700 cursor-pointer"
                      >
                        رفض
                      </button>
                    </>
                  )}
                  {ret.status === "APPROVED" && (
                    <button suppressHydrationWarning
                      type="button"
                      onClick={() => handleReturnDecision(ret.id, "COMPLETED")}
                      className="px-4 py-2 rounded-full bg-[#141414] text-white text-xs font-bold cursor-pointer"
                    >
                      تأكيد الاكتمال
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 4: PROMOS & SETTINGS */}
      {activeTab === "settings" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Store Settings */}
          <form
            onSubmit={handleSaveSettings}
            className="lg:col-span-6 bg-white rounded-3xl border border-[#E6E0D6] p-6 space-y-4"
          >
            <h2 className="text-lg font-extrabold">إعدادات المتجر والشحن</h2>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-600 block">
                نبذة عن البراند
              </label>
              <textarea suppressHydrationWarning
                rows={3}
                required
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] p-3 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-600 block">
                سياسة الاستبدال والاسترجاع
              </label>
              <textarea suppressHydrationWarning
                rows={3}
                required
                value={returnPolicy}
                onChange={(e) => setReturnPolicy(e.target.value)}
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] p-3 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-600 block">
                حد الشحن المجاني للبراند (ج.م) — اتركه فارغاً للإلغاء
              </label>
              <input suppressHydrationWarning
                type="number"
                min={0}
                value={freeThreshold}
                onChange={(e) => setFreeThreshold(e.target.value)}
                placeholder="1500"
                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-4 py-2.5 text-sm"
              />
            </div>

            {/* Telegram Notifications Integration */}
            <div className="rounded-2xl border border-[#E6E0D6] bg-[#FAF8F5] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-[#141414]">
                    إشعارات الطلبات الفورية عبر تليجرام (Telegram)
                  </h3>
                  <p className="text-[11px] text-stone-500 mt-0.5">
                    تصلك تفاصيل الطلبات المؤكدة لمتجرك فقط فور اعتماد الإدارة
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                  <input
                    suppressHydrationWarning
                    type="checkbox"
                    checked={telegramEnabled}
                    onChange={(e) => setTelegramEnabled(e.target.checked)}
                  />
                  <span>{telegramEnabled ? "مفعّل" : "معطّل"}</span>
                </label>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-600 block">
                  معرف محادثة تليجرام (Telegram Chat ID)
                </label>
                <input
                  suppressHydrationWarning
                  type="text"
                  value={telegramChatId}
                  onChange={(e) => setTelegramChatId(e.target.value)}
                  placeholder="مثال: 123456789"
                  dir="ltr"
                  className="w-full rounded-xl border border-[#E6E0D6] bg-white px-4 py-2 text-sm font-mono text-left"
                />
              </div>

              <div className="rounded-xl bg-white border border-stone-200 p-3 text-[11px] text-stone-600 space-y-1 leading-relaxed">
                <p className="font-extrabold text-[#141414]">
                  كيف تحصل على Telegram Chat ID الخاص بك في 30 ثانية؟
                </p>
                <p>
                  1. افتح تطبيق تليجرام وابحث عن البوت{" "}
                  <span className="font-mono font-bold">@userinfobot</span> واضغط Start لتحصل على رقمك (<span className="font-mono">Id</span>).
                </p>
                {vendor.telegramLinkToken && (
                  <p>
                    2. أو أرسل الأمر التالي إلى بوت متجر خامة لربطه تلقائياً:{" "}
                    <code className="font-mono font-bold bg-[#FAF8F5] px-1.5 py-0.5 rounded border border-stone-200">
                      /start {vendor.telegramLinkToken}
                    </code>
                  </p>
                )}
              </div>
            </div>

            <button suppressHydrationWarning
              type="submit"
              className="px-6 py-3 rounded-full bg-[#141414] text-white text-xs font-extrabold hover:bg-[#A45A45] transition cursor-pointer"
            >
              حفظ الإعدادات
            </button>
          </form>

          {/* Brand Promo Codes */}
          <div className="lg:col-span-6 bg-white rounded-3xl border border-[#E6E0D6] p-6 space-y-5">
            <h2 className="text-lg font-extrabold">أكواد خصم البراند</h2>

            <form onSubmit={handleCreatePromo} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <input suppressHydrationWarning
                  type="text"
                  required
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                  placeholder="الكود (مثال: SUMMER20)"
                  className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-xs font-bold uppercase"
                />
                <select suppressHydrationWarning
                  value={promoType}
                  onChange={(e) => setPromoType(e.target.value as DiscountType)}
                  className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-xs font-bold"
                >
                  <option value="PERCENT">نسبة مئوية (%)</option>
                  <option value="FIXED">مبلغ ثابت (ج.م)</option>
                </select>
                <input suppressHydrationWarning
                  type="number"
                  min={1}
                  required
                  value={promoValue}
                  onChange={(e) => setPromoValue(e.target.value)}
                  placeholder="قيمة الخصم"
                  className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-xs"
                />
                <input suppressHydrationWarning
                  type="number"
                  min={0}
                  value={promoMin}
                  onChange={(e) => setPromoMin(e.target.value)}
                  placeholder="الحد الأدنى للطلب"
                  className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-xs"
                />
              </div>
              <button suppressHydrationWarning
                type="submit"
                className="px-5 py-2.5 rounded-full bg-[#141414] text-white text-xs font-bold hover:bg-[#A45A45] cursor-pointer"
              >
                إنشاء كود خصم للبراند
              </button>
            </form>

            <div className="space-y-2 pt-3 border-t border-stone-100">
              {data.promoCodes.length === 0 ? (
                <p className="text-xs text-stone-500">لا توجد أكواد خصم بعد.</p>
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
                          : formatEGP(pc.discountValue)}{" "}
                        — حد أدنى {formatEGP(pc.minOrderValue)})
                      </span>
                    </div>
                    <button suppressHydrationWarning
                      type="button"
                      onClick={() => handleTogglePromo(pc.id, pc.isActive)}
                      className={`px-3 py-1 rounded-full font-bold cursor-pointer ${
                        pc.isActive
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-stone-200 text-stone-600"
                      }`}
                    >
                      {pc.isActive ? "مفعل" : "معطل"}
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
                إضافة منتج جديد لبراند {vendor.storeName}
              </h3>
              <button suppressHydrationWarning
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
                    اسم المنتج *
                  </label>
                  <input suppressHydrationWarning
                    type="text"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="مثال: هودي المعادي أوفرسايز"
                    className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-600 block">
                    القسم *
                  </label>
                  <select suppressHydrationWarning
                    value={newCategoryId}
                    onChange={(e) => setNewCategoryId(e.target.value)}
                    className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm"
                  >
                    {data.categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-600 block">
                    السعر الأساسي (ج.م) *
                  </label>
                  <input suppressHydrationWarning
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
                    قالب الرسم التلقائي (إذا لم ترفع صورة)
                  </label>
                  <select suppressHydrationWarning
                    value={newGarmentType}
                    onChange={(e) =>
                      setNewGarmentType(e.target.value as GarmentType)
                    }
                    className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm"
                  >
                    <option value="hoodie">هودي (Hoodie)</option>
                    <option value="tee">تيشيرت (Tee)</option>
                    <option value="crewneck">سويت شيرت (Crewneck)</option>
                    <option value="cargo">كارجو (Cargo)</option>
                    <option value="jeans">جينز (Jeans)</option>
                    <option value="jacket">جاكيت (Jacket)</option>
                    <option value="abaya">عباية / كيمونو (Abaya)</option>
                    <option value="shirt">قميص (Shirt)</option>
                  </select>
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label className="text-xs font-bold text-stone-600 block">
                    قصّة القطعة (Cut Type) — لدقة حاسبة المقاس الذكية
                  </label>
                  <select
                    suppressHydrationWarning
                    value={newCutType}
                    onChange={(e) =>
                      setNewCutType(e.target.value as GarmentCutType)
                    }
                    className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm font-semibold"
                  >
                    <option value="REGULAR">عادي (Regular)</option>
                    <option value="OVERSIZED">أوفرسايز (Oversized)</option>
                    <option value="SLIM">مظبوط (Slim)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-600 block">
                  الوصف والخامة *
                </label>
                <textarea suppressHydrationWarning
                  rows={2}
                  required
                  minLength={10}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] p-3 text-sm"
                />
              </div>

              {/* Image Upload or External URL */}
              <div className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-4 space-y-2.5">
                <label className="text-xs font-bold text-stone-700 block">
                  صورة حقيقية للمنتج (اختياري — رفع من جهازك أو رابط URL)
                </label>
                <div className="flex flex-wrap items-center gap-2.5">
                  <input suppressHydrationWarning
                    type="text"
                    value={uploadedImageUrl}
                    onChange={(e) => setUploadedImageUrl(e.target.value)}
                    placeholder="/uploads/... أو https://..."
                    className="flex-1 min-w-[200px] rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
                  />
                  <label className="px-4 py-2 rounded-full bg-[#141414] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingImage ? "جاري الرفع..." : "رفع صورة"}</span>
                    <input suppressHydrationWarning
                      type="file"
                      accept="image/*"
                      onChange={handleUploadImage}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {/* Dynamic Variants Builder */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-stone-700">
                    المقاسات والألوان والمخزون
                  </label>
                  <button suppressHydrationWarning
                    type="button"
                    onClick={() =>
                      setVariantsDraft((prev) => [
                        ...prev,
                        {
                          size: "XL",
                          colorName: "رملي",
                          colorHex: "#D6CBB8",
                          sku: `KHM-VAR-${Date.now().toString().slice(-4)}`,
                          stockQuantity: 6,
                        },
                      ])
                    }
                    className="text-xs font-bold text-[#A45A45] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة مقاس/لون</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {variantsDraft.map((vd, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-12 gap-2 items-center bg-[#FAF8F5] p-2.5 rounded-xl border border-[#E6E0D6]"
                    >
                      <select suppressHydrationWarning
                        value={vd.size}
                        onChange={(e) => {
                          const next = [...variantsDraft];
                          next[idx] = {
                            ...vd,
                            size: e.target.value as ProductSize,
                          };
                          setVariantsDraft(next);
                        }}
                        className="col-span-2 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs font-bold"
                      >
                        {PRODUCT_SIZES.map((sz) => (
                          <option key={sz} value={sz}>
                            {sz}
                          </option>
                        ))}
                      </select>

                      <input suppressHydrationWarning
                        type="text"
                        value={vd.colorName}
                        onChange={(e) => {
                          const next = [...variantsDraft];
                          next[idx] = { ...vd, colorName: e.target.value };
                          setVariantsDraft(next);
                        }}
                        placeholder="اللون"
                        className="col-span-3 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs"
                      />

                      <input suppressHydrationWarning
                        type="color"
                        value={vd.colorHex}
                        onChange={(e) => {
                          const next = [...variantsDraft];
                          next[idx] = { ...vd, colorHex: e.target.value };
                          setVariantsDraft(next);
                        }}
                        className="col-span-1 h-8 w-full rounded cursor-pointer"
                      />

                      <input suppressHydrationWarning
                        type="text"
                        value={vd.sku}
                        onChange={(e) => {
                          const next = [...variantsDraft];
                          next[idx] = { ...vd, sku: e.target.value };
                          setVariantsDraft(next);
                        }}
                        placeholder="SKU"
                        className="col-span-3 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs font-mono"
                      />

                      <input suppressHydrationWarning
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
                        placeholder="الكمية"
                        className="col-span-2 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs font-bold text-center"
                      />

                      <button suppressHydrationWarning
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

              <button suppressHydrationWarning
                type="submit"
                className="w-full py-3.5 rounded-full bg-[#141414] text-white font-extrabold text-sm hover:bg-[#A45A45] transition cursor-pointer"
              >
                نشر المنتج في خامة
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
