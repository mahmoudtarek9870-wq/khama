"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Banknote,
  CheckCircle2,
  Clock,
  DollarSign,
  FileText,
  Landmark,
  Percent,
  RefreshCw,
  ShieldCheck,
  Upload,
  Wallet,
  X,
} from "lucide-react";
import type {
  LedgerEntryType,
  LedgerStatus,
  PayoutMethod,
  VendorStatus,
  CourierName,
  PaymentMethod,
} from "@prisma/client";
import { useAuthCart } from "@/components/AuthCartProvider";
import {
  COURIER_LABELS,
  formatEGP,
  LEDGER_ENTRY_TYPE_LABELS,
  LEDGER_STATUS_LABELS,
  PAYOUT_METHOD_LABELS,
  roundMoney,
} from "@/lib/constants";

interface AdminFinanceData {
  kpis: {
    totalGrossSalesDelivered: number;
    totalPlatformCommission: number;
    totalUnsettledDues: number;
    totalSettledPayouts: number;
  };
  vendorBalances: Array<{
    vendorId: string;
    storeName: string;
    slug: string;
    commissionRate: number;
    status: VendorStatus;
    unsettledCount: number;
    unsettledOrdersCount: number;
    unsettledGross: number;
    unsettledCommission: number;
    unsettledDeductions: number;
    unsettledNet: number;
    settledNet: number;
    entriesCount: number;
  }>;
  ledgerEntries: Array<{
    id: string;
    vendorId: string;
    vendorOrderId: string;
    entryType: LedgerEntryType;
    grossAmount: number;
    commissionRate: number;
    commissionAmount: number;
    deductions: number;
    netPayable: number;
    status: LedgerStatus;
    payoutId: string | null;
    notes: string | null;
    createdAt: string;
    vendor: { id: string; storeName: string; slug: string };
    vendorOrder: {
      id: string;
      courierName: CourierName | null;
      trackingNumber: string | null;
      deliveredAt: string | null;
      actualShippingCost: number | null;
      codCollectedAmount: number | null;
      order: { orderNumber: string; paymentMethod: PaymentMethod };
    };
    payout: {
      id: string;
      payoutMethod: PayoutMethod;
      referenceNumber: string | null;
      paidAt: string;
    } | null;
  }>;
  payoutHistory: Array<{
    id: string;
    vendorId: string;
    totalAmount: number;
    payoutMethod: PayoutMethod;
    referenceNumber: string | null;
    receiptUrl: string | null;
    notes: string | null;
    paidAt: string;
    vendor: { id: string; storeName: string; slug: string };
    _count: { entries: number };
  }>;
}

export default function AdminFinancePage() {
  const { user, switchDemoRole, showToast } = useAuthCart();
  const [data, setData] = useState<AdminFinanceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [ledgerFilter, setLedgerFilter] = useState<
    "ALL" | "UNSETTLED" | "SETTLED"
  >("ALL");

  // Settlement modal state
  const [settleVendorId, setSettleVendorId] = useState<string | null>(null);
  const [selectedEntryIds, setSelectedEntryIds] = useState<string[]>([]);
  const [payoutMethod, setPayoutMethod] = useState<PayoutMethod>("INSTAPAY");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [receiptUrl, setReceiptUrl] = useState("");
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [notes, setNotes] = useState("");
  const [settling, setSettling] = useState(false);

  const loadFinance = useCallback(async () => {
    if (!user || user.role !== "ADMIN") {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const res = await fetch("/api/admin/finance", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as AdminFinanceData;
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadFinance();
    }, 0);
    return () => clearTimeout(t);
  }, [loadFinance]);

  const settleVendor = useMemo(
    () =>
      data?.vendorBalances.find((v) => v.vendorId === settleVendorId) ?? null,
    [data, settleVendorId]
  );

  const vendorUnsettledEntries = useMemo(() => {
    if (!data || !settleVendorId) return [];
    return data.ledgerEntries.filter(
      (e) => e.vendorId === settleVendorId && e.status === "UNSETTLED"
    );
  }, [data, settleVendorId]);

  const selectedTotal = useMemo(() => {
    const set = new Set(selectedEntryIds);
    return roundMoney(
      vendorUnsettledEntries
        .filter((e) => set.has(e.id))
        .reduce((s, e) => s + e.netPayable, 0)
    );
  }, [vendorUnsettledEntries, selectedEntryIds]);

  const filteredEntries = useMemo(() => {
    if (!data) return [];
    if (ledgerFilter === "ALL") return data.ledgerEntries;
    return data.ledgerEntries.filter((e) => e.status === ledgerFilter);
  }, [data, ledgerFilter]);

  const openSettleModal = (vendorId: string) => {
    if (!data) return;
    const ids = data.ledgerEntries
      .filter((e) => e.vendorId === vendorId && e.status === "UNSETTLED")
      .map((e) => e.id);
    setSettleVendorId(vendorId);
    setSelectedEntryIds(ids);
    setPayoutMethod("INSTAPAY");
    setReferenceNumber("");
    setReceiptUrl("");
    setNotes("");
  };

  const handleReceiptUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingReceipt(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("purpose", "receipt");
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error || "تعذر رفع إيصال التحويل", "error");
        return;
      }
      setReceiptUrl(json.url);
      showToast("تم رفع إيصال التحويل للتاجر");
    } finally {
      setUploadingReceipt(false);
    }
  };

  const handleConfirmSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settleVendorId) return;
    if (selectedEntryIds.length === 0) {
      showToast("اختر قيداً واحداً على الأقل للتسوية", "error");
      return;
    }

    setSettling(true);
    try {
      const res = await fetch("/api/admin/finance/settle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vendorId: settleVendorId,
          entryIds: selectedEntryIds,
          payoutMethod,
          referenceNumber: referenceNumber.trim() || undefined,
          receiptUrl: receiptUrl.trim() || null,
          notes: notes.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error || "تعذر إتمام التسوية", "error");
        return;
      }
      showToast(
        `تم تسجيل التحويل بمبلغ ${formatEGP(json.payout.totalAmount)} بنجاح`
      );
      setSettleVendorId(null);
      await loadFinance();
    } finally {
      setSettling(false);
    }
  };

  if (!user || user.role !== "ADMIN") {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-5">
        <ShieldCheck className="w-12 h-12 text-[#A45A45] mx-auto" />
        <h1 className="text-2xl font-extrabold">
          لوحة الحسابات والتسويات المالية — إدارة خامة
        </h1>
        <p className="text-sm text-stone-600">
          تتطلب هذه الصفحة صلاحية مدير المنصة للاطلاع على العمولات وتسوية مستحقات التجار.
        </p>
        <button
          suppressHydrationWarning
          type="button"
          onClick={() => switchDemoRole("ADMIN")}
          className="px-6 py-3 rounded-full bg-[#141414] text-white font-bold text-sm hover:bg-[#A45A45] transition cursor-pointer"
        >
          تبديل الحساب إلى مدير المنصة (ديمو)
        </button>
      </div>
    );
  }

  if (loading || !data) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="h-12 w-72 rounded-xl bg-stone-200 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 rounded-2xl bg-stone-200 animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-extrabold tracking-widest uppercase text-[#A45A45]">
            KHAMA INTERNAL LEDGER
          </span>
          <h1 className="text-3xl font-extrabold mt-1">
            الحسابات وتسويات التجار الأسبوعية
          </h1>
          <p className="text-xs text-stone-500 mt-1">
            متابعة المبيعات المُسلّمة، عمولة المنصة، والأرصدة المستحقة للتحويل لكل براند
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            suppressHydrationWarning
            type="button"
            onClick={() => loadFinance()}
            className="px-4 py-2 rounded-full bg-white border border-[#E6E0D6] text-xs font-bold hover:border-[#141414] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>تحديث</span>
          </button>
          <Link
            href="/admin"
            className="px-4 py-2 rounded-full bg-[#141414] text-white text-xs font-extrabold hover:bg-[#A45A45] transition inline-flex items-center gap-1.5"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>العودة للوحة الإدارة</span>
          </Link>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-[#E6E0D6] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>إجمالي المبيعات المُسلّمة</span>
            <DollarSign className="w-4 h-4 text-[#141414]" />
          </div>
          <div className="text-2xl font-extrabold">
            {formatEGP(data.kpis.totalGrossSalesDelivered)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E6E0D6] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>عمولة المنصة المكتسبة</span>
            <Percent className="w-4 h-4 text-[#A45A45]" />
          </div>
          <div className="text-2xl font-extrabold text-[#A45A45]">
            {formatEGP(data.kpis.totalPlatformCommission)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-amber-200 p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-amber-800">
            <span>مستحقات التجار (غير مسوّاة)</span>
            <Clock className="w-4 h-4 text-amber-700" />
          </div>
          <div className="text-2xl font-extrabold text-amber-900">
            {formatEGP(data.kpis.totalUnsettledDues)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-200 p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-700">
            <span>إجمالي التحويلات المنفذة</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-800">
            {formatEGP(data.kpis.totalSettledPayouts)}
          </div>
        </div>
      </div>

      {/* Vendor Balances Table */}
      <div className="bg-white rounded-3xl border border-[#E6E0D6] overflow-hidden">
        <div className="p-6 border-b border-[#E6E0D6] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold flex items-center gap-2">
              <Wallet className="w-5 h-5 text-[#A45A45]" />
              <span>أرصدة التجار القابلة للتسوية</span>
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              كل شحنة تصل لحالة «تم التوصيل» تُرحّل تلقائياً هنا لحين التحويل الأسبوعي للتاجر
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-sm border-collapse">
            <thead>
              <tr className="bg-[#FAF8F5] border-b border-[#E6E0D6] text-xs text-stone-500">
                <th className="p-4 font-extrabold">البراند</th>
                <th className="p-4 font-extrabold">العمولة</th>
                <th className="p-4 font-extrabold">قيود غير مسوّاة</th>
                <th className="p-4 font-extrabold">إجمالي المبيعات</th>
                <th className="p-4 font-extrabold">العمولة المستقطعة</th>
                <th className="p-4 font-extrabold">صافي المستحق حالياً</th>
                <th className="p-4 font-extrabold">تم تحويله سابقاً</th>
                <th className="p-4 font-extrabold">الإجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {data.vendorBalances.map((row) => (
                <tr key={row.vendorId} className="hover:bg-[#FAF8F5]/60">
                  <td className="p-4 font-extrabold">{row.storeName}</td>
                  <td className="p-4 text-xs font-bold">
                    {row.commissionRate}%
                  </td>
                  <td className="p-4 text-xs font-bold">
                    {row.unsettledOrdersCount} طلب ({row.unsettledCount} قيد)
                  </td>
                  <td className="p-4 font-bold">
                    {formatEGP(row.unsettledGross)}
                  </td>
                  <td className="p-4 font-bold text-[#A45A45]">
                    {formatEGP(row.unsettledCommission)}
                  </td>
                  <td className="p-4 font-extrabold text-amber-800">
                    {formatEGP(row.unsettledNet)}
                  </td>
                  <td className="p-4 font-bold text-emerald-700">
                    {formatEGP(row.settledNet)}
                  </td>
                  <td className="p-4">
                    <button
                      suppressHydrationWarning
                      type="button"
                      disabled={row.unsettledNet <= 0}
                      onClick={() => openSettleModal(row.vendorId)}
                      className="px-4 py-2 rounded-full bg-[#141414] text-white text-xs font-extrabold hover:bg-[#A45A45] disabled:bg-stone-200 disabled:text-stone-400 transition cursor-pointer disabled:cursor-not-allowed"
                    >
                      تسوية وتحويل الرصيد
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Ledger Entries */}
      <div className="bg-white rounded-3xl border border-[#E6E0D6] overflow-hidden">
        <div className="p-6 border-b border-[#E6E0D6] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold flex items-center gap-2">
              <FileText className="w-5 h-5 text-[#141414]" />
              <span>سجل القيود المالية للشحنات المُسلّمة</span>
            </h2>
          </div>

          <div className="flex gap-2">
            {(
              [
                { k: "ALL", label: "الكل" },
                { k: "UNSETTLED", label: "مستحق للتاجر" },
                { k: "SETTLED", label: "تمت التسوية" },
              ] as const
            ).map((f) => (
              <button
                suppressHydrationWarning
                key={f.k}
                type="button"
                onClick={() => setLedgerFilter(f.k)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                  ledgerFilter === f.k
                    ? "bg-[#141414] text-white"
                    : "bg-[#FAF8F5] border border-[#E6E0D6] text-stone-700"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs border-collapse">
            <thead>
              <tr className="bg-[#FAF8F5] border-b border-[#E6E0D6] text-stone-500">
                <th className="p-3.5 font-extrabold">الطلب</th>
                <th className="p-3.5 font-extrabold">البراند</th>
                <th className="p-3.5 font-extrabold">النوع</th>
                <th className="p-3.5 font-extrabold">الشحن والبوليصة</th>
                <th className="p-3.5 font-extrabold">الإجمالي</th>
                <th className="p-3.5 font-extrabold">العمولة</th>
                <th className="p-3.5 font-extrabold">الصافي</th>
                <th className="p-3.5 font-extrabold">الحالة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filteredEntries.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="p-8 text-center text-stone-500 text-sm"
                  >
                    لا توجد قيود مطابقة للفلتر المحدد.
                  </td>
                </tr>
              ) : (
                filteredEntries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#FAF8F5]/60">
                    <td className="p-3.5 font-mono font-extrabold">
                      #{entry.vendorOrder.order.orderNumber}
                    </td>
                    <td className="p-3.5 font-bold">{entry.vendor.storeName}</td>
                    <td className="p-3.5">
                      {LEDGER_ENTRY_TYPE_LABELS[entry.entryType]}
                    </td>
                    <td className="p-3.5 text-stone-600">
                      {entry.vendorOrder.courierName
                        ? COURIER_LABELS[entry.vendorOrder.courierName]
                        : "—"}{" "}
                      {entry.vendorOrder.trackingNumber ? (
                        <span className="font-mono text-[11px] block">
                          {entry.vendorOrder.trackingNumber}
                        </span>
                      ) : null}
                    </td>
                    <td className="p-3.5 font-bold">
                      {formatEGP(entry.grossAmount)}
                    </td>
                    <td className="p-3.5 text-[#A45A45] font-bold">
                      {formatEGP(entry.commissionAmount)} ({entry.commissionRate}%)
                    </td>
                    <td className="p-3.5 font-extrabold text-[#141414]">
                      {formatEGP(entry.netPayable)}
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`px-2.5 py-1 rounded-full font-bold text-[11px] ${
                          entry.status === "SETTLED"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {LEDGER_STATUS_LABELS[entry.status]}
                      </span>
                      {entry.payout?.referenceNumber && (
                        <span className="block font-mono text-[10px] text-stone-500 mt-1">
                          مرجع: {entry.payout.referenceNumber}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payouts History */}
      <div className="bg-white rounded-3xl border border-[#E6E0D6] overflow-hidden">
        <div className="p-6 border-b border-[#E6E0D6]">
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <Landmark className="w-5 h-5 text-emerald-700" />
            <span>سجل دفعات التسوية المحوّلة للتجار</span>
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs border-collapse">
            <thead>
              <tr className="bg-[#FAF8F5] border-b border-[#E6E0D6] text-stone-500">
                <th className="p-4 font-extrabold">التاريخ</th>
                <th className="p-4 font-extrabold">البراند</th>
                <th className="p-4 font-extrabold">الوسيلة</th>
                <th className="p-4 font-extrabold">رقم المرجع</th>
                <th className="p-4 font-extrabold">القيود المشمولة</th>
                <th className="p-4 font-extrabold">المبلغ المحوّل</th>
                <th className="p-4 font-extrabold">الإيصال والملاحظات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {data.payoutHistory.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="p-8 text-center text-stone-500 text-sm"
                  >
                    لم يتم تنفيذ أي تحويلات تسوية بعد.
                  </td>
                </tr>
              ) : (
                data.payoutHistory.map((p) => (
                  <tr key={p.id} className="hover:bg-[#FAF8F5]/60">
                    <td className="p-4">
                      {new Date(p.paidAt).toLocaleDateString("ar-EG", {
                        dateStyle: "medium",
                      })}
                    </td>
                    <td className="p-4 font-extrabold">{p.vendor.storeName}</td>
                    <td className="p-4 font-bold">
                      {PAYOUT_METHOD_LABELS[p.payoutMethod]}
                    </td>
                    <td className="p-4 font-mono">
                      {p.referenceNumber || "—"}
                    </td>
                    <td className="p-4 font-bold">{p._count.entries} قيد</td>
                    <td className="p-4 font-extrabold text-emerald-800 text-sm">
                      {formatEGP(p.totalAmount)}
                    </td>
                    <td className="p-4 space-y-1">
                      {p.receiptUrl && (
                        <a
                          href={p.receiptUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#A45A45] font-bold underline block"
                        >
                          عرض إيصال التحويل
                        </a>
                      )}
                      {p.notes && (
                        <span className="text-stone-500 block">{p.notes}</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Settlement Modal */}
      {settleVendor && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 space-y-5 shadow-2xl border border-[#E6E0D6] max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold flex items-center gap-2">
                  <Banknote className="w-5 h-5 text-emerald-700" />
                  <span>تسوية وتحويل مستحقات: {settleVendor.storeName}</span>
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  اختر القيود المراد تسويتها وأدخل تفاصيل التحويل الفعلي للتاجر
                </p>
              </div>
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => setSettleVendorId(null)}
                className="p-2 rounded-full hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmSettle} className="space-y-4">
              {/* Unsettled entries selector */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-stone-600">
                  <span>القيود غير المسوّاة ({vendorUnsettledEntries.length})</span>
                  <span className="text-emerald-800 font-extrabold">
                    إجمالي المحدد: {formatEGP(selectedTotal)}
                  </span>
                </div>
                <div className="max-h-44 overflow-y-auto space-y-1.5 rounded-2xl border border-[#E6E0D6] bg-[#FAF8F5] p-3">
                  {vendorUnsettledEntries.map((entry) => {
                    const checked = selectedEntryIds.includes(entry.id);
                    return (
                      <label
                        key={entry.id}
                        className="flex items-center justify-between gap-2 bg-white rounded-xl px-3 py-2 border border-stone-200 text-xs cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            suppressHydrationWarning
                            type="checkbox"
                            checked={checked}
                            onChange={(ev) =>
                              setSelectedEntryIds((prev) =>
                                ev.target.checked
                                  ? [...prev, entry.id]
                                  : prev.filter((id) => id !== entry.id)
                              )
                            }
                          />
                          <span className="font-mono font-bold">
                            #{entry.vendorOrder.order.orderNumber}
                          </span>
                          <span className="text-stone-500">
                            (عمولة {formatEGP(entry.commissionAmount)})
                          </span>
                        </span>
                        <span className="font-extrabold text-emerald-800">
                          {formatEGP(entry.netPayable)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-600 block">
                    وسيلة التحويل للتاجر
                  </label>
                  <select
                    suppressHydrationWarning
                    value={payoutMethod}
                    onChange={(e) =>
                      setPayoutMethod(e.target.value as PayoutMethod)
                    }
                    className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3 py-2.5 text-xs font-bold"
                  >
                    {(Object.keys(PAYOUT_METHOD_LABELS) as PayoutMethod[]).map(
                      (m) => (
                        <option key={m} value={m}>
                          {PAYOUT_METHOD_LABELS[m]}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-600 block">
                    رقم مرجع التحويل (اختياري)
                  </label>
                  <input
                    suppressHydrationWarning
                    type="text"
                    value={referenceNumber}
                    onChange={(e) => setReferenceNumber(e.target.value)}
                    placeholder="مثال: IPA-442910"
                    className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3 py-2.5 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-stone-600 block">
                  إيصال التحويل للتاجر (اختياري)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="px-4 py-2 rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] text-xs font-bold hover:border-[#141414] inline-flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {uploadingReceipt ? "جاري الرفع..." : "رفع صورة الإيصال"}
                    </span>
                    <input
                      suppressHydrationWarning
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleReceiptUpload}
                      className="hidden"
                    />
                  </label>
                  {receiptUrl && (
                    <span className="text-xs text-emerald-700 font-bold">
                      ✓ تم إرفاق الإيصال ({receiptUrl})
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-600 block">
                  ملاحظات (اختياري)
                </label>
                <textarea
                  suppressHydrationWarning
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="تسوية أسبوعية لشحنات الأسبوع الأول..."
                  className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] p-3 text-xs"
                />
              </div>

              <button
                suppressHydrationWarning
                type="submit"
                disabled={settling || selectedTotal <= 0}
                className="w-full py-3.5 rounded-full bg-emerald-700 text-white font-extrabold text-sm hover:bg-emerald-800 disabled:opacity-50 transition cursor-pointer"
              >
                {settling
                  ? "جاري تسجيل التسوية..."
                  : `تأكيد التحويل وتسوية ${formatEGP(selectedTotal)}`}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
