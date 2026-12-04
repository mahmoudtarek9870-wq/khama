"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BadgeCheck,
  Check,
  DollarSign,
  FolderTree,
  Percent,
  ShieldCheck,
  ShoppingBag,
  Store,
  Tag,
  Trash2,
  Wallet,
} from "lucide-react";
import type { DiscountType, VendorStatus } from "@prisma/client";
import { AdminOrdersPanel } from "@/components/AdminOrdersPanel";
import { useAuthCart } from "@/components/AuthCartProvider";
import { VENDOR_STATUS_LABELS, formatEGP } from "@/lib/constants";

interface AdminVendorRow {
  id: string;
  storeName: string;
  slug: string;
  bio: string;
  socialHandle: string | null;
  commissionRate: number;
  telegramChatId: string | null;
  telegramNotificationsEnabled: boolean;
  status: VendorStatus;
  isVerified: boolean;
  logoUrl: string;
  user: { name: string; email: string; phone: string };
  _count: { products: number; vendorOrders: number };
}

interface PayoutRow {
  vendorId: string;
  storeName: string;
  slug: string;
  status: VendorStatus;
  commissionRate: number;
  telegramChatId: string | null;
  telegramNotificationsEnabled: boolean;
  ordersCount: number;
  grossSales: number;
  commissionDeducted: number;
  netPayoutDue: number;
}

interface AdminPromoRow {
  id: string;
  code: string;
  discountType: DiscountType;
  discountValue: number;
  minOrderValue: number;
  isActive: boolean;
  vendor: { id: string; storeName: string } | null;
}

interface AdminCategoryRow {
  id: string;
  name: string;
  slug: string;
  parent: { id: string; name: string } | null;
  _count: { products: number };
}

interface AdminDashboardPayload {
  kpis: {
    gmv: number;
    totalCommission: number;
    activeBrandsCount: number;
    totalOrdersCount: number;
  };
  vendors: AdminVendorRow[];
  payouts: PayoutRow[];
  promoCodes: AdminPromoRow[];
  categories: AdminCategoryRow[];
}

export default function AdminDashboardPage() {
  const { user, switchDemoRole, showToast } = useAuthCart();
  const [data, setData] = useState<AdminDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<
    "orders" | "brands" | "payouts" | "platform"
  >("orders");

  const [commissionDrafts, setCommissionDrafts] = useState<
    Record<string, number>
  >({});
  const [telegramDrafts, setTelegramDrafts] = useState<
    Record<string, { chatId: string; enabled: boolean }>
  >({});

  // Platform promo form
  const [promoCode, setPromoCode] = useState("");
  const [promoType, setPromoType] = useState<DiscountType>("PERCENT");
  const [promoValue, setPromoValue] = useState("10");
  const [promoMin, setPromoMin] = useState("500");
  const [promoVendorId, setPromoVendorId] = useState("");

  // Category form
  const [catName, setCatName] = useState("");
  const [catSlug, setCatSlug] = useState("");
  const [catParentId, setCatParentId] = useState("");

  const loadDashboard = useCallback(async () => {
    await Promise.resolve();
    if (!user || user.role !== "ADMIN") {
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/admin/dashboard", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as AdminDashboardPayload;
        setData(json);
        const cd: Record<string, number> = {};
        const td: Record<string, { chatId: string; enabled: boolean }> = {};
        for (const v of json.vendors) {
          cd[v.id] = v.commissionRate;
          td[v.id] = {
            chatId: v.telegramChatId ?? "",
            enabled: v.telegramNotificationsEnabled ?? true,
          };
        }
        setCommissionDrafts(cd);
        setTelegramDrafts(td);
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

  const handleUpdateVendor = async (
    vendorId: string,
    payload: {
      status?: VendorStatus;
      commissionRate?: number;
      telegramChatId?: string | null;
      telegramNotificationsEnabled?: boolean;
    }
  ) => {
    const res = await fetch(`/api/admin/vendors/${vendorId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error || "تعذر تحديث البراند", "error");
      return;
    }
    showToast("تم تحديث بيانات البراند بنجاح");
    await loadDashboard();
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/promos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: promoCode,
        discountType: promoType,
        discountValue: Number(promoValue),
        minOrderValue: Number(promoMin) || 0,
        vendorId: promoVendorId || null,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error || "تعذر إنشاء الكود", "error");
      return;
    }
    setPromoCode("");
    showToast(`تم إنشاء كود ${json.promo.code}`);
    await loadDashboard();
  };

  const handleTogglePromo = async (id: string, isActive: boolean) => {
    const res = await fetch("/api/admin/promos", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, isActive: !isActive }),
    });
    if (res.ok) await loadDashboard();
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: catName,
        slug: catSlug,
        parentId: catParentId || null,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error || "تعذر إضافة القسم", "error");
      return;
    }
    setCatName("");
    setCatSlug("");
    showToast("تمت إضافة القسم بنجاح");
    await loadDashboard();
  };

  const handleDeleteCategory = async (id: string) => {
    const res = await fetch(`/api/admin/categories?id=${id}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error || "تعذر حذف القسم", "error");
      return;
    }
    showToast("تم حذف القسم");
    await loadDashboard();
  };

  if (!user || user.role !== "ADMIN") {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white rounded-3xl border border-[#E6E0D6] p-10 text-center space-y-5">
          <ShieldCheck className="w-12 h-12 text-emerald-700 mx-auto" />
          <h1 className="text-2xl font-extrabold">لوحة الإدارة العليا (Super Admin)</h1>
          <p className="text-sm text-stone-600">
            هذا القسم مخصص لإدارة المنصة لاعتماد البراندات ومتابعة العمولات
            والتسويات المالية.
          </p>
          <button suppressHydrationWarning
            type="button"
            onClick={() => switchDemoRole("ADMIN")}
            className="px-6 py-3 rounded-full bg-[#141414] text-white text-sm font-extrabold hover:bg-[#A45A45] transition cursor-pointer"
          >
            التبديل إلى حساب الإدارة العليا
          </button>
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

  const pendingVendors = data.vendors.filter((v) => v.status === "PENDING");

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold">
            لوحة الإدارة العليا — خامة | KHAMA
          </h1>
          <p className="text-sm text-stone-500 mt-1">
            متابعة إجمالي المبيعات (GMV)، اعتماد البراندات، العمولات، والتسويات
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/admin/finance"
            className="px-4 py-2.5 rounded-full bg-[#141414] text-white text-xs font-extrabold hover:bg-[#A45A45] transition inline-flex items-center gap-1.5"
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>الحسابات والتسويات المالية</span>
          </Link>
          {pendingVendors.length > 0 && (
            <span className="px-4 py-2 rounded-full bg-amber-100 text-amber-900 text-xs font-extrabold">
              يوجد {pendingVendors.length} طلب انضمام براند بانتظار المراجعة
            </span>
          )}
        </div>
      </div>

      {/* Platform KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-[#E6E0D6] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>إجمالي المبيعات (GMV)</span>
            <DollarSign className="w-4 h-4 text-[#141414]" />
          </div>
          <div className="text-2xl font-extrabold">
            {formatEGP(data.kpis.gmv)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E6E0D6] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>إجمالي عمولات المنصة</span>
            <Percent className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-800">
            {formatEGP(data.kpis.totalCommission)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E6E0D6] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>عدد البراندات النشطة</span>
            <Store className="w-4 h-4 text-[#A45A45]" />
          </div>
          <div className="text-2xl font-extrabold">
            {data.kpis.activeBrandsCount}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E6E0D6] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>إجمالي الطلبات</span>
            <ShoppingBag className="w-4 h-4 text-sky-700" />
          </div>
          <div className="text-2xl font-extrabold">
            {data.kpis.totalOrdersCount}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E6E0D6] pb-3">
        {[
          {
            key: "orders" as const,
            label: "الطلبات وبوابة التأكيد والشحن",
            icon: ShoppingBag,
          },
          {
            key: "brands" as const,
            label: `إدارة البراندات (${data.vendors.length})`,
            icon: Store,
          },
          {
            key: "payouts" as const,
            label: "ملخص المبيعات حسب البراند",
            icon: Wallet,
          },
          {
            key: "platform" as const,
            label: "أكواد الخصم والأقسام",
            icon: FolderTree,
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

      {/* TAB 0: ORDERS CONFIRMATION GATE, RECEIPTS & COURIER TRACKING */}
      {activeTab === "orders" && <AdminOrdersPanel />}

      {/* TAB 1: BRANDS MANAGEMENT */}
      {activeTab === "brands" && (
        <div className="space-y-4">
          {data.vendors.map((v) => (
            <div
              key={v.id}
              className={`bg-white rounded-2xl border p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5 ${
                v.status === "PENDING"
                  ? "border-amber-400 bg-amber-50/30"
                  : "border-[#E6E0D6]"
              }`}
            >
              <div className="flex items-start gap-4">
                <img
                  src={v.logoUrl}
                  alt={v.storeName}
                  className="w-14 h-14 rounded-2xl border border-stone-200 shrink-0"
                />
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-extrabold text-base">{v.storeName}</h3>
                    {v.isVerified && (
                      <BadgeCheck className="w-4 h-4 text-[#A45A45]" />
                    )}
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                        v.status === "APPROVED"
                          ? "bg-emerald-100 text-emerald-800"
                          : v.status === "PENDING"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-red-100 text-red-700"
                      }`}
                    >
                      {VENDOR_STATUS_LABELS[v.status]}
                    </span>
                  </div>
                  <p className="text-xs text-stone-600 max-w-2xl">{v.bio}</p>
                  <p className="text-[11px] text-stone-500">
                    المالك: {v.user.name} · {v.user.phone} ·{" "}
                    {v.socialHandle || v.slug} · {v._count.products} منتج ·{" "}
                    {v._count.vendorOrders} طلب
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                {/* Inline Commission Editor */}
                <div className="flex items-center gap-1.5 bg-[#FAF8F5] border border-[#E6E0D6] rounded-full px-3 py-1.5 text-xs">
                  <span className="font-bold text-stone-600">العمولة %:</span>
                  <input suppressHydrationWarning
                    type="number"
                    min={0}
                    max={50}
                    step={0.5}
                    value={commissionDrafts[v.id] ?? v.commissionRate}
                    onChange={(e) =>
                      setCommissionDrafts((prev) => ({
                        ...prev,
                        [v.id]: Number(e.target.value),
                      }))
                    }
                    className="w-14 bg-white border border-stone-300 rounded-lg px-2 py-0.5 text-center font-extrabold"
                  />
                  <button suppressHydrationWarning
                    type="button"
                    onClick={() =>
                      handleUpdateVendor(v.id, {
                        commissionRate:
                          commissionDrafts[v.id] ?? v.commissionRate,
                      })
                    }
                    className="p-1 rounded-full bg-[#141414] text-white hover:bg-[#A45A45] cursor-pointer"
                    title="حفظ نسبة العمولة"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Inline Telegram Chat ID Config */}
                <div className="flex items-center gap-1.5 bg-[#FAF8F5] border border-[#E6E0D6] rounded-full px-3 py-1.5 text-xs">
                  <span className="font-bold text-stone-600">Telegram ID:</span>
                  <input
                    suppressHydrationWarning
                    type="text"
                    dir="ltr"
                    value={telegramDrafts[v.id]?.chatId ?? v.telegramChatId ?? ""}
                    onChange={(e) =>
                      setTelegramDrafts((prev) => ({
                        ...prev,
                        [v.id]: {
                          chatId: e.target.value,
                          enabled:
                            prev[v.id]?.enabled ??
                            v.telegramNotificationsEnabled,
                        },
                      }))
                    }
                    placeholder="Chat ID"
                    className="w-24 bg-white border border-stone-300 rounded-lg px-2 py-0.5 text-[11px] font-mono text-left"
                  />
                  <label className="inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer">
                    <input
                      suppressHydrationWarning
                      type="checkbox"
                      checked={
                        telegramDrafts[v.id]?.enabled ??
                        v.telegramNotificationsEnabled
                      }
                      onChange={(e) =>
                        setTelegramDrafts((prev) => ({
                          ...prev,
                          [v.id]: {
                            chatId:
                              prev[v.id]?.chatId ?? v.telegramChatId ?? "",
                            enabled: e.target.checked,
                          },
                        }))
                      }
                    />
                    <span>تليجرام</span>
                  </label>
                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={() =>
                      handleUpdateVendor(v.id, {
                        telegramChatId:
                          (telegramDrafts[v.id]?.chatId ?? "").trim() || null,
                        telegramNotificationsEnabled:
                          telegramDrafts[v.id]?.enabled ??
                          v.telegramNotificationsEnabled,
                      })
                    }
                    className="p-1 rounded-full bg-[#141414] text-white hover:bg-[#A45A45] cursor-pointer"
                    title="حفظ إعدادات تليجرام"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </div>

                {v.status !== "APPROVED" && (
                  <button suppressHydrationWarning
                    type="button"
                    onClick={() =>
                      handleUpdateVendor(v.id, { status: "APPROVED" })
                    }
                    className="px-4 py-2 rounded-full bg-emerald-700 text-white text-xs font-extrabold hover:bg-emerald-800 cursor-pointer"
                  >
                    اعتماد وتفعيل
                  </button>
                )}

                {v.status !== "SUSPENDED" && (
                  <button suppressHydrationWarning
                    type="button"
                    onClick={() =>
                      handleUpdateVendor(v.id, { status: "SUSPENDED" })
                    }
                    className="px-4 py-2 rounded-full border border-red-200 text-red-700 hover:bg-red-50 text-xs font-bold cursor-pointer"
                  >
                    {v.status === "PENDING" ? "رفض" : "إيقاف مؤقت"}
                  </button>
                )}

                {v.status === "APPROVED" && (
                  <Link
                    href={`/brand/${v.slug}`}
                    className="px-3.5 py-2 rounded-full border border-[#E6E0D6] text-xs font-bold hover:border-[#141414]"
                  >
                    المتجر
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: PAYOUTS & SETTLEMENTS TABLE */}
      {activeTab === "payouts" && (
        <div className="bg-white rounded-3xl border border-[#E6E0D6] overflow-hidden">
          <div className="p-6 border-b border-[#E6E0D6]">
            <h2 className="text-lg font-extrabold">
              كشف التسويات والمستحقات حسب البراند
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              يتم احتساب العمولة وصافي المستحقات على مبيعات المنتجات فقط (بدون
              رسوم الشحن)
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm border-collapse">
              <thead>
                <tr className="bg-[#FAF8F5] border-b border-[#E6E0D6] text-xs text-stone-500">
                  <th className="p-4 font-extrabold">البراند</th>
                  <th className="p-4 font-extrabold">الحالة</th>
                  <th className="p-4 font-extrabold">الطلبات</th>
                  <th className="p-4 font-extrabold">إجمالي المبيعات</th>
                  <th className="p-4 font-extrabold">نسبة العمولة</th>
                  <th className="p-4 font-extrabold">العمولة المستقطعة</th>
                  <th className="p-4 font-extrabold">صافي المستحق للتاجر</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {data.payouts.map((row) => (
                  <tr key={row.vendorId} className="hover:bg-[#FAF8F5]/60">
                    <td className="p-4 font-extrabold">{row.storeName}</td>
                    <td className="p-4 text-xs">
                      {VENDOR_STATUS_LABELS[row.status]}
                    </td>
                    <td className="p-4 font-bold">{row.ordersCount}</td>
                    <td className="p-4 font-bold">
                      {formatEGP(row.grossSales)}
                    </td>
                    <td className="p-4 font-bold">{row.commissionRate}%</td>
                    <td className="p-4 font-bold text-[#A45A45]">
                      {formatEGP(row.commissionDeducted)}
                    </td>
                    <td className="p-4 font-extrabold text-emerald-800">
                      {formatEGP(row.netPayoutDue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: PLATFORM PROMO CODES & CATEGORIES */}
      {activeTab === "platform" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Promo Codes */}
          <div className="lg:col-span-6 bg-white rounded-3xl border border-[#E6E0D6] p-6 space-y-5">
            <h2 className="text-lg font-extrabold">أكواد خصم المنصة والبراندات</h2>

            <form onSubmit={handleCreatePromo} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <input suppressHydrationWarning
                  type="text"
                  required
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                  placeholder="الكود (مثال: EID20)"
                  className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-xs font-bold uppercase"
                />
                <select suppressHydrationWarning
                  value={promoVendorId}
                  onChange={(e) => setPromoVendorId(e.target.value)}
                  className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-xs font-bold"
                >
                  <option value="">شامل لكل المنصة</option>
                  {data.vendors
                    .filter((v) => v.status === "APPROVED")
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        خاص بـ {v.storeName}
                      </option>
                    ))}
                </select>
                <select suppressHydrationWarning
                  value={promoType}
                  onChange={(e) => setPromoType(e.target.value as DiscountType)}
                  className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-xs font-bold"
                >
                  <option value="PERCENT">نسبة (%)</option>
                  <option value="FIXED">مبلغ ثابت (ج.م)</option>
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input suppressHydrationWarning
                    type="number"
                    min={1}
                    required
                    value={promoValue}
                    onChange={(e) => setPromoValue(e.target.value)}
                    placeholder="القيمة"
                    className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-2.5 py-2.5 text-xs"
                  />
                  <input suppressHydrationWarning
                    type="number"
                    min={0}
                    value={promoMin}
                    onChange={(e) => setPromoMin(e.target.value)}
                    placeholder="حد أدنى"
                    className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-2.5 py-2.5 text-xs"
                  />
                </div>
              </div>
              <button suppressHydrationWarning
                type="submit"
                className="px-5 py-2.5 rounded-full bg-[#141414] text-white text-xs font-bold hover:bg-[#A45A45] cursor-pointer"
              >
                إضافة كود خصم
              </button>
            </form>

            <div className="space-y-2 pt-3 border-t border-stone-100">
              {data.promoCodes.map((pc) => (
                <div
                  key={pc.id}
                  className="flex items-center justify-between rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] px-4 py-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Tag className="w-3.5 h-3.5 text-[#A45A45]" />
                    <span className="font-mono font-extrabold">{pc.code}</span>
                    <span className="text-stone-600">
                      {pc.discountType === "PERCENT"
                        ? `${pc.discountValue}%`
                        : formatEGP(pc.discountValue)}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white border border-stone-200 text-[10px] font-bold">
                      {pc.vendor ? pc.vendor.storeName : "كل المنصة"}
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
              ))}
            </div>
          </div>

          {/* Categories Management */}
          <div className="lg:col-span-6 bg-white rounded-3xl border border-[#E6E0D6] p-6 space-y-5">
            <h2 className="text-lg font-extrabold">إدارة أقسام المتجر</h2>

            <form onSubmit={handleCreateCategory} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input suppressHydrationWarning
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="اسم القسم (مثال: أحذية)"
                  className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3 py-2.5 text-xs"
                />
                <input suppressHydrationWarning
                  type="text"
                  required
                  value={catSlug}
                  onChange={(e) => setCatSlug(e.target.value)}
                  placeholder="slug (مثال: footwear)"
                  className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3 py-2.5 text-xs font-mono"
                />
                <select suppressHydrationWarning
                  value={catParentId}
                  onChange={(e) => setCatParentId(e.target.value)}
                  className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3 py-2.5 text-xs"
                >
                  <option value="">قسم رئيسي</option>
                  {data.categories
                    .filter((c) => !c.parent)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        فرعي من: {c.name}
                      </option>
                    ))}
                </select>
              </div>
              <button suppressHydrationWarning
                type="submit"
                className="px-5 py-2.5 rounded-full bg-[#141414] text-white text-xs font-bold hover:bg-[#A45A45] cursor-pointer"
              >
                إضافة قسم
              </button>
            </form>

            <div className="space-y-2 pt-3 border-t border-stone-100 max-h-80 overflow-y-auto">
              {data.categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] px-4 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-extrabold">{cat.name}</span>
                    {cat.parent && (
                      <span className="text-stone-500">
                        {" "}
                        (تحت {cat.parent.name})
                      </span>
                    )}
                    <span className="text-stone-400 font-mono mr-2">
                      /{cat.slug}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-stone-500 font-bold">
                      {cat._count.products} منتج
                    </span>
                    {cat._count.products === 0 && (
                      <button suppressHydrationWarning
                        type="button"
                        onClick={() => handleDeleteCategory(cat.id)}
                        className="text-stone-400 hover:text-red-600 cursor-pointer"
                        title="حذف القسم"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
