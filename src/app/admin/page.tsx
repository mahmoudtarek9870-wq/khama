"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BadgeCheck,
  Check,
  DollarSign,
  ExternalLink,
  FolderTree,
  History,
  Mail,
  Pencil,
  Percent,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Store,
  Tag,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import type { DiscountType, VendorStatus } from "@prisma/client";
import { AdminOrdersPanel } from "@/components/AdminOrdersPanel";
import { AdminTwoFactorPanel } from "@/components/AdminTwoFactorPanel";
import {
  AdminKycReviewPanel,
  type AdminKycVendorRow,
} from "@/components/AdminKycReviewPanel";
import { useAuthCart } from "@/components/AuthCartProvider";
import {
  AdminUnauthorizedState,
  DashboardAuthSkeleton,
} from "@/components/DashboardAccessStates";
import { useLocale } from "@/components/I18nProvider";
import {
  VENDOR_STATUS_LABELS,
  VENDOR_STATUS_LABELS_EN,
  formatEGP,
  getGovernorateLabel,
  localizeRecordLabel,
} from "@/lib/constants";
import { getProductGenderLabel, type ProductGender } from "@/lib/gender";
import { getVendorVerificationReadiness } from "@/lib/vendor-verification";

interface AdminVendorRow extends AdminKycVendorRow {
  bio: string;
  bioEn?: string | null;
  socialHandle: string | null;
  commissionRate: number;
  telegramChatId: string | null;
  telegramNotificationsEnabled: boolean;
  activeProductsCount?: number;
  user: { name: string; email: string; phone: string; mustSetPassword?: boolean };
  _count: { products: number; vendorOrders: number };
}

interface PayoutRow {
  vendorId: string;
  storeName: string;
  storeNameEn?: string | null;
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
  maxUses?: number | null;
  usedCount?: number;
  isActive: boolean;
  vendor: { id: string; storeName: string; storeNameEn?: string | null } | null;
}

interface AuditLogRow {
  id: string;
  actorId: string | null;
  actorRole: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  metadataJson: string | null;
  createdAt: string;
}

interface AdminCategoryRow {
  id: string;
  name: string;
  nameEn?: string | null;
  slug: string;
  parent: { id: string; name: string; nameEn?: string | null } | null;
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
  const { user, authLoading, showToast } = useAuthCart();
  const { locale, localize } = useLocale();
  const isEn = locale === "en";

  const [data, setData] = useState<AdminDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [requires2faSetup, setRequires2faSetup] = useState(false);
  const [activeTab, setActiveTab] = useState<
    "orders" | "brands" | "kyc" | "payouts" | "platform" | "audit"
  >("orders");

  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditPage, setAuditPage] = useState(1);
  const [auditActionFilter, setAuditActionFilter] = useState("");
  const [auditLoading, setAuditLoading] = useState(false);
  const [verifyingVendorId, setVerifyingVendorId] = useState<string | null>(
    null
  );

  const [commissionDrafts, setCommissionDrafts] = useState<
    Record<string, number>
  >({});
  const [telegramDrafts, setTelegramDrafts] = useState<
    Record<string, { chatId: string; enabled: boolean }>
  >({});

  const [promoCode, setPromoCode] = useState("");
  const [promoType, setPromoType] = useState<DiscountType>("PERCENT");
  const [promoValue, setPromoValue] = useState("10");
  const [promoMin, setPromoMin] = useState("500");
  const [promoMaxUses, setPromoMaxUses] = useState("");
  const [promoVendorId, setPromoVendorId] = useState("");

  const [catName, setCatName] = useState("");
  const [catNameEn, setCatNameEn] = useState("");
  const [catSlug, setCatSlug] = useState("");
  const [catParentId, setCatParentId] = useState("");
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(
    null
  );
  const [catEditName, setCatEditName] = useState("");
  const [catEditNameEn, setCatEditNameEn] = useState("");
  const [catEditSlug, setCatEditSlug] = useState("");
  const [savingCategoryEdit, setSavingCategoryEdit] = useState(false);

  const loadDashboard = useCallback(async () => {
    await Promise.resolve();
    if (authLoading) return;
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
        setRequires2faSetup(false);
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
      } else if (res.status === 403) {
        const errJson = (await res.json().catch(() => ({}))) as {
          code?: string;
        };
        if (errJson.code === "ADMIN_2FA_SETUP_REQUIRED") {
          setRequires2faSetup(true);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [authLoading, user]);

  const loadAuditLogs = useCallback(
    async (pageNum = auditPage, actionFilter = auditActionFilter) => {
      await Promise.resolve();
      if (!user || user.role !== "ADMIN") return;
      setAuditLoading(true);
      try {
        const params = new URLSearchParams({
          page: String(pageNum),
          limit: "25",
        });
        if (actionFilter) params.set("action", actionFilter);
        const res = await fetch(`/api/admin/audit-logs?${params.toString()}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const json = (await res.json()) as {
            logs: AuditLogRow[];
            total: number;
          };
          setAuditLogs(json.logs ?? []);
          setAuditTotal(json.total ?? 0);
        }
      } finally {
        setAuditLoading(false);
      }
    },
    [user, auditPage, auditActionFilter]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadDashboard();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadDashboard]);

  useEffect(() => {
    if (activeTab !== "audit") return;
    const timer = setTimeout(() => {
      void loadAuditLogs(auditPage, auditActionFilter);
    }, 0);
    return () => clearTimeout(timer);
  }, [activeTab, auditPage, auditActionFilter, loadAuditLogs]);

  const handleResendActivation = async (vendorId: string) => {
    const res = await fetch(`/api/admin/vendors/${vendorId}/resend-activation`, {
      method: "POST",
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(
        json.error ||
          (isEn
            ? "Could not resend activation link"
            : "تعذر إرسال رابط التفعيل"),
        "error"
      );
      return;
    }
    showToast(
      isEn
        ? "Activation link sent to vendor email"
        : "تم إرسال رابط التفعيل لبريد التاجر بنجاح"
    );
    await loadDashboard();
  };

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
      showToast(
        json.error ||
          (isEn ? "Failed to update store" : "تعذر تحديث المتجر"),
        "error"
      );
      return;
    }
    showToast(
      isEn ? "Store updated successfully" : "تم تحديث بيانات المتجر بنجاح"
    );
    await loadDashboard();
  };

  const handleToggleVerifyVendor = async (
    vendorId: string,
    isVerified: boolean
  ) => {
    setVerifyingVendorId(vendorId);
    try {
      const res = await fetch(`/api/admin/vendors/${vendorId}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isVerified }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(
          json.error ||
            (isEn
              ? "Failed to update verified badge"
              : "تعذر تحديث شارة التوثيق"),
          "error"
        );
        return;
      }
      showToast(
        isVerified
          ? isEn
            ? "Store verified badge granted (Verified Store)"
            : "تم منح المتجر شارة «متجر موثوق» بنجاح"
          : isEn
          ? "Store verified badge revoked"
          : "تم إلغاء توثيق المتجر وسحب الشارة"
      );
      await loadDashboard();
    } finally {
      setVerifyingVendorId(null);
    }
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
        maxUses: promoMaxUses.trim() ? Number(promoMaxUses) : null,
        vendorId: promoVendorId || null,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(
        json.error || (isEn ? "Failed to create promo code" : "تعذر إنشاء الكود"),
        "error"
      );
      return;
    }
    setPromoCode("");
    setPromoMaxUses("");
    showToast(
      isEn
        ? `Promo code ${json.promo.code} created`
        : `تم إنشاء كود ${json.promo.code}`
    );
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
        nameEn: catNameEn.trim() || null,
        slug: catSlug,
        parentId: catParentId || null,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(
        json.error ||
          (isEn ? "Failed to add category" : "تعذر إضافة القسم"),
        "error"
      );
      return;
    }
    setCatName("");
    setCatNameEn("");
    setCatSlug("");
    setCatParentId("");
    showToast(
      isEn ? "Category added successfully" : "تمت إضافة القسم بنجاح"
    );
    await loadDashboard();
  };

  const startEditCategory = (cat: AdminCategoryRow) => {
    setEditingCategoryId(cat.id);
    setCatEditName(cat.name);
    setCatEditNameEn(cat.nameEn ?? "");
    setCatEditSlug(cat.slug);
  };

  const handleUpdateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategoryId) return;
    setSavingCategoryEdit(true);
    try {
      const res = await fetch("/api/admin/categories", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingCategoryId,
          name: catEditName,
          nameEn: catEditNameEn,
          slug: catEditSlug,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(
          json.error ||
            (isEn ? "Failed to update category" : "تعذر تحديث القسم"),
          "error"
        );
        return;
      }
      setEditingCategoryId(null);
      showToast(isEn ? "Category updated" : "تم تحديث القسم بنجاح");
      await loadDashboard();
    } finally {
      setSavingCategoryEdit(false);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    const res = await fetch(`/api/admin/categories?id=${id}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(
        json.error ||
          (isEn ? "Failed to delete category" : "تعذر حذف القسم"),
        "error"
      );
      return;
    }
    showToast(isEn ? "Category deleted" : "تم حذف القسم");
    await loadDashboard();
  };

  if (authLoading) {
    return <DashboardAuthSkeleton isEn={isEn} />;
  }

  if (!user || user.role !== "ADMIN") {
    return <AdminUnauthorizedState isEn={isEn} />;
  }

  if (requires2faSetup) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-6">
        <AdminTwoFactorPanel onChanged={loadDashboard} />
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
  const pendingKycVendors = data.vendors.filter(
    (v) => v.kycStatus === "PENDING_REVIEW"
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold">
            {isEn
              ? "Super Admin Dashboard — MERSAL"
              : "لوحة الإدارة العليا — مرسال"}
          </h1>
          <p className="text-sm text-stone-500 mt-1">
            {isEn
              ? "Monitor GMV, approve new stores, manage commissions, and track settlements"
              : "متابعة إجمالي المبيعات، اعتماد المتاجر، العمولات، والتسويات"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/admin/finance"
            className="px-4 py-2.5 rounded-full bg-[#141414] text-white text-xs font-extrabold hover:bg-[#A45A45] transition inline-flex items-center gap-1.5"
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>
              {isEn
                ? "Finance & Settlements"
                : "الحسابات والتسويات المالية"}
            </span>
          </Link>
          {pendingVendors.length > 0 && (
            <button
              suppressHydrationWarning
              type="button"
              onClick={() => setActiveTab("brands")}
              className="px-4 py-2 rounded-full bg-amber-100 text-amber-900 text-xs font-extrabold cursor-pointer hover:bg-amber-200 transition"
            >
              {isEn
                ? `${pendingVendors.length} brand ${pendingVendors.length === 1 ? "application" : "applications"} pending review`
                : `يوجد ${pendingVendors.length} طلب انضمام متجر بانتظار المراجعة`}
            </button>
          )}
          {pendingKycVendors.length > 0 && (
            <button
              suppressHydrationWarning
              type="button"
              onClick={() => setActiveTab("kyc")}
              className="px-4 py-2 rounded-full bg-sky-100 text-sky-900 text-xs font-extrabold cursor-pointer hover:bg-sky-200 transition"
            >
              {isEn
                ? `${pendingKycVendors.length} KYC ${pendingKycVendors.length === 1 ? "submission" : "submissions"} to review`
                : `يوجد ${pendingKycVendors.length} طلب توثيق هوية بانتظار المراجعة`}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-[#E6E0D6] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>{isEn ? "Gross Merchandise Value (GMV)" : "إجمالي المبيعات"}</span>
            <DollarSign className="w-4 h-4 text-[#141414]" />
          </div>
          <div className="text-2xl font-extrabold">
            {formatEGP(data.kpis.gmv, locale)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E6E0D6] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>
              {isEn ? "Total Platform Commission" : "إجمالي عمولات المنصة"}
            </span>
            <Percent className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-800">
            {formatEGP(data.kpis.totalCommission, locale)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E6E0D6] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>{isEn ? "Active Stores" : "عدد المتاجر النشطة"}</span>
            <Store className="w-4 h-4 text-[#A45A45]" />
          </div>
          <div className="text-2xl font-extrabold">
            {data.kpis.activeBrandsCount}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E6E0D6] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>{isEn ? "Total Orders" : "إجمالي الطلبات"}</span>
            <ShoppingBag className="w-4 h-4 text-sky-700" />
          </div>
          <div className="text-2xl font-extrabold">
            {data.kpis.totalOrdersCount}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[#E6E0D6] pb-3">
        {[
          {
            key: "orders" as const,
            label: isEn
              ? "Orders, Receipts & Shipping"
              : "الطلبات وبوابة التأكيد والشحن",
            icon: ShoppingBag,
          },
          {
            key: "brands" as const,
            label: isEn
              ? `Stores Management (${data.vendors.length})`
              : `إدارة المتاجر (${data.vendors.length})`,
            icon: Store,
          },
          {
            key: "kyc" as const,
            label: isEn
              ? `KYC Review (${pendingKycVendors.length})`
              : `مراجعة التوثيق (${pendingKycVendors.length})`,
            icon: ShieldCheck,
          },
          {
            key: "payouts" as const,
            label: isEn
              ? "Sales & Payouts by Store"
              : "ملخص المبيعات حسب المتجر",
            icon: Wallet,
          },
          {
            key: "platform" as const,
            label: isEn
              ? "Promo Codes & Categories"
              : "أكواد الخصم والأقسام",
            icon: FolderTree,
          },
          {
            key: "audit" as const,
            label: isEn ? "Security Audit Log" : "سجل التدقيق الأمني",
            icon: History,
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

      {activeTab === "orders" && <AdminOrdersPanel />}

      {activeTab === "brands" && (
        <div className="space-y-4">
          {data.vendors.map((v) => {
            const storeName = localize(v.storeName, v.storeNameEn);
            const storeBio = localize(v.bio, v.bioEn);
            const readiness = getVendorVerificationReadiness({
              status: v.status,
              kycNationalIdFrontUrl: v.kycNationalIdFrontUrl,
              logoUrl: v.logoUrl,
              bio: v.bio,
              socialHandle: v.socialHandle,
              activeProductsCount: v.activeProductsCount ?? 0,
            });
            return (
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
                    alt={storeName}
                    className="w-14 h-14 rounded-2xl border border-stone-200 shrink-0"
                  />
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-extrabold text-base">{storeName}</h3>
                      {v.isVerified && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-[#A45A45]/10 text-[#A45A45] border border-[#A45A45]/30 inline-flex items-center gap-1">
                          <BadgeCheck className="w-3.5 h-3.5" />
                          <span>{isEn ? "Verified Store" : "متجر موثوق"}</span>
                        </span>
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
                        {localizeRecordLabel(
                          VENDOR_STATUS_LABELS,
                          VENDOR_STATUS_LABELS_EN,
                          v.status,
                          locale
                        )}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                          v.kycStatus === "VERIFIED"
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : v.kycStatus === "PENDING_REVIEW"
                            ? "bg-sky-100 text-sky-900"
                            : v.kycStatus === "REJECTED"
                            ? "bg-red-100 text-red-700"
                            : "bg-stone-100 text-stone-600"
                        }`}
                      >
                        KYC: {v.kycStatus}
                      </span>
                    </div>
                    <p className="text-xs text-stone-600 max-w-2xl">
                      {storeBio}
                    </p>
                    <p className="text-[11px] text-stone-500">
                      {isEn ? "Founder: " : "المؤسس/المسؤول: "}
                      <strong>{v.founderName || v.user.name}</strong> ·{" "}
                      <span dir="ltr">{v.user.email}</span> ·{" "}
                      <span dir="ltr">{v.user.phone}</span> ·{" "}
                      {readiness.parsedSocial ? (
                        <a
                          href={readiness.parsedSocial.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          dir="ltr"
                          className="underline hover:text-[#A45A45]"
                        >
                          {readiness.parsedSocial.display}
                        </a>
                      ) : (
                        <span dir="ltr">{v.slug}</span>
                      )}
                    </p>
                    <p className="text-[11px] text-stone-500">
                      {v.pickupGovernorate && (
                        <>
                          {isEn ? "Governorate: " : "المحافظة: "}
                          <strong>
                            {getGovernorateLabel(v.pickupGovernorate, locale)}
                          </strong>{" "}
                          ·{" "}
                        </>
                      )}
                      {v.targetAudience && (
                        <>
                          {isEn ? "Audience: " : "الفئة: "}
                          <strong>
                            {getProductGenderLabel(
                              v.targetAudience as ProductGender,
                              locale
                            )}
                          </strong>{" "}
                          ·{" "}
                        </>
                      )}
                      {v.acceptedTermsAt && (
                        <>
                          {isEn ? "Terms Accepted: " : "قبول الشروط (10%): "}
                          <span>
                            {new Date(v.acceptedTermsAt).toLocaleDateString(
                              isEn ? "en-EG" : "ar-EG"
                            )}
                          </span>{" "}
                          ·{" "}
                        </>
                      )}
                      {isEn
                        ? `${v._count.products} products · ${v._count.vendorOrders} orders`
                        : `${v._count.products} منتج · ${v._count.vendorOrders} طلب`}
                    </p>

                    <div className="pt-2 flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-extrabold text-stone-500">
                        {isEn ? "Verification Checklist:" : "جاهزية التوثيق:"}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold ${
                          readiness.hasKycFront
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : "bg-red-50 text-red-700 border border-red-200"
                        }`}
                      >
                        {readiness.hasKycFront ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <X className="w-3 h-3" />
                        )}
                        <span>
                          {isEn ? "National ID" : "صورة البطاقة"}
                        </span>
                        {v.kycNationalIdFrontUrl && (
                          <a
                            href={`/api/vendor/kyc/file/${encodeURIComponent(
                              v.kycNationalIdFrontUrl
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 underline font-extrabold ms-1"
                          >
                            <span>{isEn ? "View" : "عرض"}</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold ${
                          readiness.hasLogoAndBio
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : "bg-stone-100 text-stone-600"
                        }`}
                      >
                        {readiness.hasLogoAndBio ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <X className="w-3 h-3" />
                        )}
                        <span>
                          {isEn ? "Logo & Bio" : "الشعار والوصف"}
                        </span>
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold ${
                          readiness.hasValidSocial
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : "bg-stone-100 text-stone-600"
                        }`}
                      >
                        {readiness.hasValidSocial ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <X className="w-3 h-3" />
                        )}
                        <span>
                          {isEn ? "Social Link" : "رابط انستجرام"}
                        </span>
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold ${
                          readiness.hasMinimumProducts
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : "bg-amber-50 text-amber-800 border border-amber-200"
                        }`}
                      >
                        {readiness.hasMinimumProducts ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <ShoppingBag className="w-3 h-3" />
                        )}
                        <span>
                          {isEn
                            ? `Active In-Stock: ${readiness.activeProductsCount} (3+ recommended)`
                            : `المنتجات المتاحة: ${readiness.activeProductsCount} (يفضل 3+)`}
                        </span>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <div className="flex items-center gap-1.5 bg-[#FAF8F5] border border-[#E6E0D6] rounded-full px-3 py-1.5 text-xs">
                    <span className="font-bold text-stone-600">
                      {isEn ? "Commission %:" : "العمولة %:"}
                    </span>
                    <input
                      suppressHydrationWarning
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
                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={() =>
                        handleUpdateVendor(v.id, {
                          commissionRate:
                            commissionDrafts[v.id] ?? v.commissionRate,
                        })
                      }
                      className="p-1 rounded-full bg-[#141414] text-white hover:bg-[#A45A45] cursor-pointer"
                      title={
                        isEn ? "Save commission rate" : "حفظ نسبة العمولة"
                      }
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 bg-[#FAF8F5] border border-[#E6E0D6] rounded-full px-3 py-1.5 text-xs">
                    <span className="font-bold text-stone-600">
                      {isEn ? "Telegram ID:" : "معرف تليجرام:"}
                    </span>
                    <input
                      suppressHydrationWarning
                      type="text"
                      dir="ltr"
                      value={
                        telegramDrafts[v.id]?.chatId ?? v.telegramChatId ?? ""
                      }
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
                      className="w-24 bg-white border border-stone-300 rounded-lg px-2 py-0.5 text-[11px] font-mono text-start"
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
                      <span>{isEn ? "Telegram" : "تليجرام"}</span>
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
                      title={
                        isEn
                          ? "Save Telegram settings"
                          : "حفظ إعدادات تليجرام"
                      }
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {v.status !== "APPROVED" && (
                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={() =>
                        handleUpdateVendor(v.id, { status: "APPROVED" })
                      }
                      className="px-4 py-2 rounded-full bg-emerald-700 text-white text-xs font-extrabold hover:bg-emerald-800 cursor-pointer"
                    >
                      {isEn ? "Approve & Activate" : "اعتماد وتفعيل"}
                    </button>
                  )}

                  {v.status !== "SUSPENDED" && (
                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={() =>
                        handleUpdateVendor(v.id, { status: "SUSPENDED" })
                      }
                      className="px-4 py-2 rounded-full border border-red-200 text-red-700 hover:bg-red-50 text-xs font-bold cursor-pointer"
                    >
                      {v.status === "PENDING"
                        ? isEn
                          ? "Reject"
                          : "رفض"
                        : isEn
                        ? "Suspend"
                        : "إيقاف مؤقت"}
                    </button>
                  )}

                  {v.status === "APPROVED" && v.user.mustSetPassword && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900">
                      {isEn ? "Pending Activation" : "بانتظار تعيين كلمة المرور"}
                    </span>
                  )}

                  {v.status === "APPROVED" && v.user.mustSetPassword && (
                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={() => void handleResendActivation(v.id)}
                      className="px-4 py-2 rounded-full border border-amber-300 bg-amber-50 text-amber-900 text-xs font-extrabold hover:bg-amber-100 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>
                        {isEn ? "Resend Activation" : "إرسال رابط التفعيل"}
                      </span>
                    </button>
                  )}

                  {v.isVerified ? (
                    <button
                      suppressHydrationWarning
                      type="button"
                      disabled={verifyingVendorId === v.id}
                      onClick={() => void handleToggleVerifyVendor(v.id, false)}
                      className="px-4 py-2 rounded-full border border-stone-300 bg-white text-stone-700 text-xs font-extrabold hover:bg-stone-50 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>{isEn ? "Revoke Verified" : "إلغاء التوثيق"}</span>
                    </button>
                  ) : (
                    <button
                      suppressHydrationWarning
                      type="button"
                      disabled={
                        !readiness.canVerify || verifyingVendorId === v.id
                      }
                      title={readiness.blockReason ?? undefined}
                      onClick={() => void handleToggleVerifyVendor(v.id, true)}
                      className="px-4 py-2 rounded-full bg-[#A45A45] text-white text-xs font-extrabold hover:bg-[#8E4B38] disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <BadgeCheck className="w-3.5 h-3.5" />
                      <span>
                        {isEn
                          ? "Verify Store (Grant Badge)"
                          : "توثيق المتجر (منح شارة متجر موثوق)"}
                      </span>
                    </button>
                  )}

                  {v.status === "APPROVED" && (
                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={() => setActiveTab("kyc")}
                      className="px-3.5 py-2 rounded-full border border-sky-200 bg-sky-50 text-sky-900 text-xs font-extrabold hover:bg-sky-100 cursor-pointer"
                    >
                      {isEn ? "Review KYC" : "مراجعة التوثيق"}
                    </button>
                  )}

                  {v.status === "APPROVED" && (
                    <Link
                      href={`/brand/${v.slug}`}
                      className="px-3.5 py-2 rounded-full border border-[#E6E0D6] text-xs font-bold hover:border-[#141414]"
                    >
                      {isEn ? "View Store" : "المتجر"}
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {activeTab === "kyc" && (
        <AdminKycReviewPanel
          vendors={data.vendors}
          locale={locale}
          localize={localize}
          showToast={showToast}
          onUpdated={loadDashboard}
        />
      )}

      {activeTab === "payouts" && (
        <div className="bg-white rounded-3xl border border-[#E6E0D6] overflow-hidden">
          <div className="p-6 border-b border-[#E6E0D6]">
            <h2 className="text-lg font-extrabold">
              {isEn
                ? "Sales & Payout Summary by Store"
                : "كشف التسويات والمستحقات حسب المتجر"}
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              {isEn
                ? "Commission and net vendor payout are calculated strictly on product subtotals (excluding shipping)"
                : "يتم احتساب العمولة وصافي المستحقات على مبيعات المنتجات فقط (بدون رسوم الشحن)"}
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm border-collapse">
              <thead>
                <tr className="bg-[#FAF8F5] border-b border-[#E6E0D6] text-xs text-stone-500">
                  <th className="p-4 font-extrabold text-start">
                    {isEn ? "Store" : "المتجر"}
                  </th>
                  <th className="p-4 font-extrabold text-start">
                    {isEn ? "Status" : "الحالة"}
                  </th>
                  <th className="p-4 font-extrabold text-start">
                    {isEn ? "Orders" : "الطلبات"}
                  </th>
                  <th className="p-4 font-extrabold text-start">
                    {isEn ? "Gross Sales" : "إجمالي المبيعات"}
                  </th>
                  <th className="p-4 font-extrabold text-start">
                    {isEn ? "Commission %" : "نسبة العمولة"}
                  </th>
                  <th className="p-4 font-extrabold text-start">
                    {isEn ? "Commission Deducted" : "العمولة المستقطعة"}
                  </th>
                  <th className="p-4 font-extrabold text-start">
                    {isEn ? "Net Due to Vendor" : "صافي المستحق للتاجر"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {data.payouts.map((row) => (
                  <tr key={row.vendorId} className="hover:bg-[#FAF8F5]/60">
                    <td className="p-4 font-extrabold">
                      {localize(row.storeName, row.storeNameEn)}
                    </td>
                    <td className="p-4 text-xs">
                      {localizeRecordLabel(
                        VENDOR_STATUS_LABELS,
                        VENDOR_STATUS_LABELS_EN,
                        row.status,
                        locale
                      )}
                    </td>
                    <td className="p-4 font-bold">{row.ordersCount}</td>
                    <td className="p-4 font-bold">
                      {formatEGP(row.grossSales, locale)}
                    </td>
                    <td className="p-4 font-bold">{row.commissionRate}%</td>
                    <td className="p-4 font-bold text-[#A45A45]">
                      {formatEGP(row.commissionDeducted, locale)}
                    </td>
                    <td className="p-4 font-extrabold text-emerald-800">
                      {formatEGP(row.netPayoutDue, locale)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "platform" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 bg-white rounded-3xl border border-[#E6E0D6] p-6 space-y-5">
            <h2 className="text-lg font-extrabold">
              {isEn
                ? "Platform & Store Promo Codes"
                : "أكواد خصم المنصة والمتاجر"}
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
                  placeholder={isEn ? "Code (e.g., EID20)" : "الكود (مثال: EID20)"}
                  className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-xs font-bold uppercase text-start"
                />
                <select
                  suppressHydrationWarning
                  value={promoVendorId}
                  onChange={(e) => setPromoVendorId(e.target.value)}
                  className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-xs font-bold"
                >
                  <option value="">
                    {isEn ? "All Platform Stores" : "شامل لكل المنصة"}
                  </option>
                  {data.vendors
                    .filter((v) => v.status === "APPROVED")
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        {isEn
                          ? `Store only: ${localize(v.storeName, v.storeNameEn)}`
                          : `خاص بـ ${localize(v.storeName, v.storeNameEn)}`}
                      </option>
                    ))}
                </select>
                <select
                  suppressHydrationWarning
                  value={promoType}
                  onChange={(e) => setPromoType(e.target.value as DiscountType)}
                  className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-xs font-bold"
                >
                  <option value="PERCENT">
                    {isEn ? "Percentage (%)" : "نسبة (%)"}
                  </option>
                  <option value="FIXED">
                    {isEn ? "Fixed Amount (EGP)" : "مبلغ ثابت (ج.م)"}
                  </option>
                </select>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    suppressHydrationWarning
                    type="number"
                    min={1}
                    required
                    value={promoValue}
                    onChange={(e) => setPromoValue(e.target.value)}
                    placeholder={isEn ? "Value" : "القيمة"}
                    className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-2.5 py-2.5 text-xs"
                  />
                  <input
                    suppressHydrationWarning
                    type="number"
                    min={0}
                    value={promoMin}
                    onChange={(e) => setPromoMin(e.target.value)}
                    placeholder={isEn ? "Min Order" : "حد أدنى"}
                    className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-2.5 py-2.5 text-xs"
                  />
                  <input
                    suppressHydrationWarning
                    type="number"
                    min={1}
                    value={promoMaxUses}
                    onChange={(e) => setPromoMaxUses(e.target.value)}
                    placeholder={isEn ? "Max Uses" : "حد الاستخدام"}
                    className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-2.5 py-2.5 text-xs"
                  />
                </div>
              </div>
              <button
                suppressHydrationWarning
                type="submit"
                className="px-5 py-2.5 rounded-full bg-[#141414] text-white text-xs font-bold hover:bg-[#A45A45] cursor-pointer"
              >
                {isEn ? "Add Promo Code" : "إضافة كود خصم"}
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
                        : formatEGP(pc.discountValue, locale)}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white border border-stone-200 text-[10px] font-bold">
                      {pc.vendor
                        ? localize(pc.vendor.storeName, pc.vendor.storeNameEn)
                        : isEn
                        ? "All Platform"
                        : "كل المنصة"}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white border border-stone-200 text-[10px] font-mono text-stone-600">
                      {isEn ? "Uses:" : "الاستخدام:"} {pc.usedCount ?? 0} /{" "}
                      {pc.maxUses ?? "∞"}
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
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 bg-white rounded-3xl border border-[#E6E0D6] p-6 space-y-5">
            <h2 className="text-lg font-extrabold">
              {isEn ? "Categories Management" : "إدارة أقسام المتجر"}
            </h2>

            <form onSubmit={handleCreateCategory} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  suppressHydrationWarning
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder={
                    isEn ? "Arabic name (e.g., أحذية)" : "الاسم بالعربية (مثال: أحذية)"
                  }
                  className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3 py-2.5 text-xs"
                />
                <input
                  suppressHydrationWarning
                  type="text"
                  dir="ltr"
                  value={catNameEn}
                  onChange={(e) => setCatNameEn(e.target.value)}
                  placeholder={
                    isEn ? "English name (e.g., Footwear)" : "الاسم بالإنجليزية (مثال: Footwear)"
                  }
                  className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3 py-2.5 text-xs text-start"
                />
                <input
                  suppressHydrationWarning
                  type="text"
                  required
                  dir="ltr"
                  value={catSlug}
                  onChange={(e) => setCatSlug(e.target.value)}
                  placeholder={
                    isEn ? "slug (e.g., footwear)" : "الرابط (مثال: footwear)"
                  }
                  className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3 py-2.5 text-xs font-mono text-start"
                />
                <select
                  suppressHydrationWarning
                  value={catParentId}
                  onChange={(e) => setCatParentId(e.target.value)}
                  className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3 py-2.5 text-xs"
                >
                  <option value="">
                    {isEn ? "Top-Level Category" : "قسم رئيسي"}
                  </option>
                  {data.categories
                    .filter((c) => !c.parent)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {isEn
                          ? `Subcategory of: ${localize(c.name, c.nameEn)}`
                          : `فرعي من: ${localize(c.name, c.nameEn)}`}
                      </option>
                    ))}
                </select>
              </div>
              <button
                suppressHydrationWarning
                type="submit"
                className="px-5 py-2.5 rounded-full bg-[#141414] text-white text-xs font-bold hover:bg-[#A45A45] cursor-pointer"
              >
                {isEn ? "Add Category" : "إضافة قسم"}
              </button>
            </form>

            <div className="space-y-2 pt-3 border-t border-stone-100 max-h-96 overflow-y-auto">
              {data.categories.map((cat) =>
                editingCategoryId === cat.id ? (
                  <form
                    key={cat.id}
                    onSubmit={handleUpdateCategory}
                    className="rounded-xl bg-[#FAF8F5] border border-[#A45A45]/45 p-3 space-y-2 text-xs"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        suppressHydrationWarning
                        type="text"
                        required
                        minLength={2}
                        value={catEditName}
                        onChange={(e) => setCatEditName(e.target.value)}
                        placeholder={isEn ? "Arabic name" : "الاسم بالعربية"}
                        className="rounded-lg border border-[#E6E0D6] bg-white px-2.5 py-1.5 text-xs"
                      />
                      <input
                        suppressHydrationWarning
                        type="text"
                        dir="ltr"
                        value={catEditNameEn}
                        onChange={(e) => setCatEditNameEn(e.target.value)}
                        placeholder={isEn ? "English name" : "الاسم بالإنجليزية"}
                        className="rounded-lg border border-[#E6E0D6] bg-white px-2.5 py-1.5 text-xs text-start"
                      />
                      <input
                        suppressHydrationWarning
                        type="text"
                        required
                        minLength={2}
                        dir="ltr"
                        value={catEditSlug}
                        onChange={(e) => setCatEditSlug(e.target.value)}
                        placeholder="slug"
                        className="rounded-lg border border-[#E6E0D6] bg-white px-2.5 py-1.5 text-xs font-mono text-start"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        suppressHydrationWarning
                        type="button"
                        onClick={() => setEditingCategoryId(null)}
                        className="px-3 py-1 rounded-full border border-stone-300 text-stone-600 font-bold hover:bg-stone-100 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                        <span>{isEn ? "Cancel" : "إلغاء"}</span>
                      </button>
                      <button
                        suppressHydrationWarning
                        type="submit"
                        disabled={savingCategoryEdit}
                        className="px-3 py-1 rounded-full bg-[#141414] text-white font-bold hover:bg-[#A45A45] disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        <span>
                          {savingCategoryEdit
                            ? isEn
                              ? "Saving..."
                              : "جاري الحفظ..."
                            : isEn
                              ? "Save"
                              : "حفظ"}
                        </span>
                      </button>
                    </div>
                  </form>
                ) : (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] px-4 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-extrabold">
                        {localize(cat.name, cat.nameEn)}
                      </span>
                      {cat.nameEn && (
                        <span className="text-stone-500 ms-1.5" dir="ltr">
                          · {isEn ? cat.name : cat.nameEn}
                        </span>
                      )}
                      {cat.parent && (
                        <span className="text-stone-500">
                          {" "}
                          (
                          {isEn
                            ? `under ${localize(cat.parent.name, cat.parent.nameEn)}`
                            : `تحت ${localize(cat.parent.name, cat.parent.nameEn)}`}
                          )
                        </span>
                      )}
                      <span className="text-stone-400 font-mono ms-2" dir="ltr">
                        /{cat.slug}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="text-stone-500 font-bold">
                        {isEn
                          ? `${cat._count.products} products`
                          : `${cat._count.products} منتج`}
                      </span>
                      <button
                        suppressHydrationWarning
                        type="button"
                        onClick={() => startEditCategory(cat)}
                        className="text-stone-500 hover:text-[#A45A45] cursor-pointer"
                        title={isEn ? "Edit category" : "تعديل القسم"}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        suppressHydrationWarning
                        type="button"
                        disabled={cat._count.products > 0}
                        onClick={() => handleDeleteCategory(cat.id)}
                        className="text-stone-400 hover:text-red-600 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                        title={
                          cat._count.products > 0
                            ? isEn
                              ? "Cannot delete category with products"
                              : "لا يمكن حذف قسم يحتوي على منتجات"
                            : isEn
                              ? "Delete category"
                              : "حذف القسم"
                        }
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === "audit" && (
        <div className="space-y-6">
          <AdminTwoFactorPanel onChanged={loadDashboard} />
          <div className="bg-white rounded-3xl border border-[#E6E0D6] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-extrabold text-base flex items-center gap-2">
                <History className="w-4 h-4 text-[#A45A45]" />
                <span>
                  {isEn ? "Security Audit Log" : "سجل التدقيق الأمني"}
                </span>
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                {isEn
                  ? `Immutable append-only administrative and security event log (${auditTotal} records)`
                  : `سجل ثابت غير قابل للتعديل للأحداث الإدارية والأمنية الحساسة (${auditTotal} سجل)`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                suppressHydrationWarning
                value={auditActionFilter}
                onChange={(e) => {
                  setAuditPage(1);
                  setAuditActionFilter(e.target.value);
                }}
                className="rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3 py-2 text-xs font-bold"
              >
                <option value="">
                  {isEn ? "All Security Actions" : "كل العمليات"}
                </option>
                <option value="AUTH_ADMIN_LOGIN_FAILED">
                  AUTH_ADMIN_LOGIN_FAILED
                </option>
                <option value="AUTH_CHANGE_PASSWORD">
                  AUTH_CHANGE_PASSWORD
                </option>
                <option value="AUTH_LOGOUT_ALL">AUTH_LOGOUT_ALL</option>
                <option value="ADMIN_VENDOR_UPDATE">ADMIN_VENDOR_UPDATE</option>
                <option value="ADMIN_VENDOR_ACTIVATION_SENT">
                  ADMIN_VENDOR_ACTIVATION_SENT
                </option>
                <option value="ADMIN_VENDOR_ACTIVATION_RESENT">
                  ADMIN_VENDOR_ACTIVATION_RESENT
                </option>
                <option value="AUTH_VENDOR_ACTIVATED">
                  AUTH_VENDOR_ACTIVATED
                </option>
                <option value="AUTH_PASSWORD_RESET_COMPLETED">
                  AUTH_PASSWORD_RESET_COMPLETED
                </option>
                <option value="ADMIN_2FA_ENABLED">ADMIN_2FA_ENABLED</option>
                <option value="ADMIN_2FA_DISABLED">ADMIN_2FA_DISABLED</option>
                <option value="AUTH_ADMIN_2FA_FAILED">
                  AUTH_ADMIN_2FA_FAILED
                </option>
                <option value="ADMIN_FINANCE_SETTLE">
                  ADMIN_FINANCE_SETTLE
                </option>
                <option value="ADMIN_ORDER_CONFIRM">ADMIN_ORDER_CONFIRM</option>
                <option value="ADMIN_PAYMENT_VERIFY">
                  ADMIN_PAYMENT_VERIFY
                </option>
                <option value="ADMIN_SUBORDER_UPDATE">
                  ADMIN_SUBORDER_UPDATE
                </option>
                <option value="ADMIN_PROMO_CREATE">ADMIN_PROMO_CREATE</option>
                <option value="ADMIN_PROMO_TOGGLE">ADMIN_PROMO_TOGGLE</option>
              </select>
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => void loadAuditLogs(auditPage, auditActionFilter)}
                className="px-3.5 py-2 rounded-full border border-[#E6E0D6] text-xs font-bold hover:border-[#141414] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${auditLoading ? "animate-spin" : ""}`}
                />
                <span>{isEn ? "Refresh" : "تحديث"}</span>
              </button>
            </div>
          </div>

          {auditLogs.length === 0 ? (
            <div className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-8 text-center text-xs text-stone-500">
              {auditLoading
                ? isEn
                  ? "Loading audit records..."
                  : "جاري تحميل السجلات..."
                : isEn
                ? "No security audit records recorded yet."
                : "لا توجد أحداث مسجلة في سجل التدقيق حتى الآن."}
            </div>
          ) : (
            <div className="overflow-x-auto border border-[#E6E0D6] rounded-2xl">
              <table className="w-full text-xs text-start border-collapse">
                <thead className="bg-[#FAF8F5] text-stone-600 border-b border-[#E6E0D6]">
                  <tr>
                    <th className="py-3 px-3 font-extrabold text-start">
                      {isEn ? "Time" : "التوقيت"}
                    </th>
                    <th className="py-3 px-3 font-extrabold text-start">
                      {isEn ? "Action" : "الحدث"}
                    </th>
                    <th className="py-3 px-3 font-extrabold text-start">
                      {isEn ? "Actor" : "المنفّذ"}
                    </th>
                    <th className="py-3 px-3 font-extrabold text-start">
                      {isEn ? "Target" : "الهدف"}
                    </th>
                    <th className="py-3 px-3 font-extrabold text-start">
                      {isEn ? "IP & Details" : "العنوان والتفاصيل"}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#FAF8F5]/60">
                      <td className="py-2.5 px-3 whitespace-nowrap text-stone-500 font-mono" dir="ltr">
                        {new Date(log.createdAt).toLocaleString(
                          isEn ? "en-GB" : "ar-EG"
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded-full bg-stone-100 text-[#141414] font-mono text-[10px] font-bold">
                          {log.action}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-stone-700">
                        <div>{log.actorRole ?? "SYSTEM"}</div>
                        {log.actorId && (
                          <div className="text-[10px] text-stone-400">
                            {log.actorId.slice(0, 12)}...
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-stone-700">
                        <div>{log.targetType}</div>
                        {log.targetId && (
                          <div className="text-[10px] text-stone-400">
                            {log.targetId.slice(0, 14)}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 max-w-xs break-all text-[10px] font-mono text-stone-600" dir="ltr">
                        {log.ipAddress && (
                          <div className="text-stone-400">{log.ipAddress}</div>
                        )}
                        {log.metadataJson && <div>{log.metadataJson}</div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {auditTotal > 25 && (
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                suppressHydrationWarning
                type="button"
                disabled={auditPage <= 1}
                onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-full border border-[#E6E0D6] text-xs font-bold disabled:opacity-40 cursor-pointer"
              >
                {isEn ? "Previous" : "السابق"}
              </button>
              <span className="text-xs font-mono text-stone-600">
                {auditPage} / {Math.ceil(auditTotal / 25)}
              </span>
              <button
                suppressHydrationWarning
                type="button"
                disabled={auditPage >= Math.ceil(auditTotal / 25)}
                onClick={() => setAuditPage((p) => p + 1)}
                className="px-3 py-1.5 rounded-full border border-[#E6E0D6] text-xs font-bold disabled:opacity-40 cursor-pointer"
              >
                {isEn ? "Next" : "التالي"}
              </button>
            </div>
          )}
          </div>
        </div>
      )}
    </div>
  );
}
