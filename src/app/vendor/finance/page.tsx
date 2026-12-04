"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  DollarSign,
  FileText,
  Landmark,
  Percent,
  RefreshCw,
  Store,
  Wallet,
} from "lucide-react";
import type {
  CourierName,
  LedgerEntryType,
  LedgerStatus,
  PayoutMethod,
} from "@prisma/client";
import { useAuthCart } from "@/components/AuthCartProvider";
import {
  COURIER_LABELS,
  formatEGP,
  LEDGER_ENTRY_TYPE_LABELS,
  LEDGER_STATUS_LABELS,
  PAYOUT_METHOD_LABELS,
} from "@/lib/constants";

interface VendorFinancePayload {
  vendor: {
    id: string;
    storeName: string;
    commissionRate: number;
  };
  summary: {
    unsettledBalance: number;
    totalPaidOut: number;
    totalGrossDelivered: number;
    totalCommissionPaid: number;
    unsettledCount: number;
    commissionRate: number;
  };
  ledgerEntries: Array<{
    id: string;
    entryType: LedgerEntryType;
    grossAmount: number;
    commissionRate: number;
    commissionAmount: number;
    deductions: number;
    netPayable: number;
    status: LedgerStatus;
    notes: string | null;
    createdAt: string;
    vendorOrder: {
      id: string;
      courierName: CourierName | null;
      trackingNumber: string | null;
      deliveredAt: string | null;
      order: {
        orderNumber: string;
        createdAt: string;
      };
    };
    payout: {
      id: string;
      payoutMethod: PayoutMethod;
      referenceNumber: string | null;
      paidAt: string;
    } | null;
  }>;
  payouts: Array<{
    id: string;
    totalAmount: number;
    payoutMethod: PayoutMethod;
    referenceNumber: string | null;
    receiptUrl: string | null;
    notes: string | null;
    paidAt: string;
    _count: { entries: number };
  }>;
}

export default function VendorFinancePage() {
  const { user, switchDemoRole } = useAuthCart();
  const [data, setData] = useState<VendorFinancePayload | null>(null);
  const [loading, setLoading] = useState(true);

  const loadFinance = useCallback(async () => {
    if (!user || user.role !== "VENDOR") {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const res = await fetch("/api/vendor/finance", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as VendorFinancePayload;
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

  if (!user || user.role !== "VENDOR") {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-5">
        <Store className="w-12 h-12 text-[#A45A45] mx-auto" />
        <h1 className="text-2xl font-extrabold">الحسابات المالية للتاجر</h1>
        <p className="text-sm text-stone-600">
          يجب تسجيل الدخول بحساب براند معتمد لعرض مستحقاتك وكشف التحويلات.
        </p>
        <button
          suppressHydrationWarning
          type="button"
          onClick={() => switchDemoRole("VENDOR", "cairo-street")}
          className="px-6 py-3 rounded-full bg-[#141414] text-white font-bold text-sm hover:bg-[#A45A45] transition cursor-pointer"
        >
          تبديل الحساب إلى تاجر (ديمو)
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
            كشف حساب شفاف — {data.vendor.storeName}
          </span>
          <h1 className="text-3xl font-extrabold mt-1">
            المستحقات المالية والتحويلات الأسبوعية
          </h1>
          <p className="text-xs text-stone-500 mt-1">
            متابعة مستحقات الطلبات المُسلّمة وتفاصيل عمولة المنصة ({data.summary.commissionRate}%) وسجل الحوالات البنكية وإنستا باي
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
            href="/vendor"
            className="px-4 py-2 rounded-full bg-[#141414] text-white text-xs font-extrabold hover:bg-[#A45A45] transition inline-flex items-center gap-1.5"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>العودة للوحة التاجر</span>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-amber-200 p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-amber-800">
            <span>الرصيد المستحق (بانتظار التحويل)</span>
            <Clock className="w-4 h-4 text-amber-700" />
          </div>
          <div className="text-2xl font-extrabold text-amber-900">
            {formatEGP(data.summary.unsettledBalance)}
          </div>
          <p className="text-[11px] text-stone-500">
            {data.summary.unsettledCount} قيد غير مسوّى حتى الآن
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-200 p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-700">
            <span>إجمالي التحويلات المستلمة</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-800">
            {formatEGP(data.summary.totalPaidOut)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E6E0D6] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>إجمالي المبيعات المُسلّمة</span>
            <DollarSign className="w-4 h-4 text-[#141414]" />
          </div>
          <div className="text-2xl font-extrabold">
            {formatEGP(data.summary.totalGrossDelivered)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E6E0D6] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>عمولة المنصة ({data.summary.commissionRate}%)</span>
            <Percent className="w-4 h-4 text-[#A45A45]" />
          </div>
          <div className="text-2xl font-extrabold text-[#A45A45]">
            {formatEGP(data.summary.totalCommissionPaid)}
          </div>
        </div>
      </div>

      {/* Commission Breakdown Per Delivered Sub-order */}
      <div className="bg-white rounded-3xl border border-[#E6E0D6] overflow-hidden">
        <div className="p-6 border-b border-[#E6E0D6]">
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#A45A45]" />
            <span>تفصيل العمولات والمستحقات لكل شحنة مُسلّمة</span>
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            عرض قراءة فقط يوضح قيمة المنتجات والعمولة المستقطعة وصافي المبلغ المستحق لك
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs border-collapse">
            <thead>
              <tr className="bg-[#FAF8F5] border-b border-[#E6E0D6] text-stone-500">
                <th className="p-4 font-extrabold">رقم الطلب</th>
                <th className="p-4 font-extrabold">النوع</th>
                <th className="p-4 font-extrabold">تاريخ التسليم</th>
                <th className="p-4 font-extrabold">شركة الشحن / البوليصة</th>
                <th className="p-4 font-extrabold">إجمالي المنتجات</th>
                <th className="p-4 font-extrabold">العمولة</th>
                <th className="p-4 font-extrabold">الخصومات</th>
                <th className="p-4 font-extrabold">صافي المستحق</th>
                <th className="p-4 font-extrabold">حالة التسوية</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {data.ledgerEntries.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="p-10 text-center text-stone-500 text-sm"
                  >
                    لا توجد شحنات مُسلّمة مسجلة في كشف الحساب حتى الآن.
                  </td>
                </tr>
              ) : (
                data.ledgerEntries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#FAF8F5]/60">
                    <td className="p-4 font-mono font-extrabold">
                      #{entry.vendorOrder.order.orderNumber}
                    </td>
                    <td className="p-4">
                      {LEDGER_ENTRY_TYPE_LABELS[entry.entryType]}
                    </td>
                    <td className="p-4">
                      {entry.vendorOrder.deliveredAt
                        ? new Date(
                            entry.vendorOrder.deliveredAt
                          ).toLocaleDateString("ar-EG", { dateStyle: "medium" })
                        : new Date(entry.createdAt).toLocaleDateString("ar-EG", {
                            dateStyle: "medium",
                          })}
                    </td>
                    <td className="p-4 text-stone-600">
                      {entry.vendorOrder.courierName
                        ? COURIER_LABELS[entry.vendorOrder.courierName]
                        : "—"}
                      {entry.vendorOrder.trackingNumber && (
                        <span className="block font-mono text-[11px]">
                          {entry.vendorOrder.trackingNumber}
                        </span>
                      )}
                    </td>
                    <td className="p-4 font-bold">
                      {formatEGP(entry.grossAmount)}
                    </td>
                    <td className="p-4 text-[#A45A45] font-bold">
                      {formatEGP(entry.commissionAmount)} ({entry.commissionRate}%)
                    </td>
                    <td className="p-4 font-bold">
                      {formatEGP(entry.deductions)}
                    </td>
                    <td className="p-4 font-extrabold text-emerald-800 text-sm">
                      {formatEGP(entry.netPayable)}
                    </td>
                    <td className="p-4">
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
                          مرجع التحويل: {entry.payout.referenceNumber}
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

      {/* Past Weekly Payouts History */}
      <div className="bg-white rounded-3xl border border-[#E6E0D6] overflow-hidden">
        <div className="p-6 border-b border-[#E6E0D6]">
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <Landmark className="w-5 h-5 text-emerald-700" />
            <span>سجل التحويلات الأسبوعية المستلمة</span>
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs border-collapse">
            <thead>
              <tr className="bg-[#FAF8F5] border-b border-[#E6E0D6] text-stone-500">
                <th className="p-4 font-extrabold">تاريخ التحويل</th>
                <th className="p-4 font-extrabold">وسيلة الدفع</th>
                <th className="p-4 font-extrabold">رقم المرجع</th>
                <th className="p-4 font-extrabold">عدد الشحنات</th>
                <th className="p-4 font-extrabold">المبلغ المحوّل</th>
                <th className="p-4 font-extrabold">الإيصال والملاحظات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {data.payouts.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="p-10 text-center text-stone-500 text-sm"
                  >
                    <Wallet className="w-8 h-8 text-stone-300 mx-auto mb-2" />
                    لم تصل دفعات تسوية بعد — تتجمع مستحقات الشحنات المُسلّمة وتُحوّل أسبوعياً.
                  </td>
                </tr>
              ) : (
                data.payouts.map((p) => (
                  <tr key={p.id} className="hover:bg-[#FAF8F5]/60">
                    <td className="p-4">
                      {new Date(p.paidAt).toLocaleDateString("ar-EG", {
                        dateStyle: "medium",
                      })}
                    </td>
                    <td className="p-4 font-bold">
                      {PAYOUT_METHOD_LABELS[p.payoutMethod]}
                    </td>
                    <td className="p-4 font-mono">
                      {p.referenceNumber || "—"}
                    </td>
                    <td className="p-4 font-bold">{p._count.entries} شحنة</td>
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
                          معاينة إيصال التحويل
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
    </div>
  );
}
