"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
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
import { useLocale } from "@/components/I18nProvider";
import {
  COURIER_LABELS,
  COURIER_LABELS_EN,
  formatEGP,
  LEDGER_ENTRY_TYPE_LABELS,
  LEDGER_ENTRY_TYPE_LABELS_EN,
  LEDGER_STATUS_LABELS,
  LEDGER_STATUS_LABELS_EN,
  localizeRecordLabel,
  PAYOUT_METHOD_LABELS,
  PAYOUT_METHOD_LABELS_EN,
} from "@/lib/constants";

interface VendorFinancePayload {
  vendor: {
    id: string;
    storeName: string;
    storeNameEn?: string | null;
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
  const { locale, localize } = useLocale();
  const isEn = locale === "en";
  const BackArrow = isEn ? ArrowLeft : ArrowRight;

  const [data, setData] = useState<VendorFinancePayload | null>(null);
  const [loading, setLoading] = useState(true);

  const loadFinance = useCallback(async () => {
    if (!user || (user.role !== "VENDOR" && !user.hasVendorAccess)) {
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
    const timer = setTimeout(() => {
      void loadFinance();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadFinance]);

  if (!user || (user.role !== "VENDOR" && !user.hasVendorAccess)) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-5">
        <Store className="w-12 h-12 text-[#A45A45] mx-auto" />
        <h1 className="text-2xl font-extrabold">
          {isEn ? "Vendor Financial Ledger" : "الحسابات المالية للتاجر"}
        </h1>
        <p className="text-sm text-stone-600">
          {isEn
            ? "Sign in with an approved merchant account to view your payouts and statements."
            : "يجب تسجيل الدخول بحساب متجر معتمد لعرض مستحقاتك وكشف التحويلات."}
        </p>
        <button
          suppressHydrationWarning
          type="button"
          onClick={() => switchDemoRole("VENDOR", "cairo-street")}
          className="px-6 py-3 rounded-full bg-[#141414] text-white font-bold text-sm hover:bg-[#A45A45] transition cursor-pointer"
        >
          {isEn ? "Switch to Demo Vendor" : "تبديل الحساب إلى تاجر (تجريبي)"}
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

  const vendorName = localize(data.vendor.storeName, data.vendor.storeNameEn);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-extrabold tracking-widest uppercase text-[#A45A45]">
            {isEn
              ? `TRANSPARENT STATEMENT — ${vendorName}`
              : `كشف حساب شفاف — ${vendorName}`}
          </span>
          <h1 className="text-3xl font-extrabold mt-1">
            {isEn
              ? "Payouts & Weekly Transfers"
              : "المستحقات المالية والتحويلات الأسبوعية"}
          </h1>
          <p className="text-xs text-stone-500 mt-1">
            {isEn
              ? `Track delivered order earnings, platform commission (${data.summary.commissionRate}%), and InstaPay / bank settlement logs`
              : `متابعة مستحقات الطلبات المُسلّمة وتفاصيل عمولة المنصة (${data.summary.commissionRate}%) وسجل الحوالات البنكية وإنستا باي`}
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
            <span>{isEn ? "Refresh" : "تحديث"}</span>
          </button>
          <Link
            href="/vendor"
            className="px-4 py-2 rounded-full bg-[#141414] text-white text-xs font-extrabold hover:bg-[#A45A45] transition inline-flex items-center gap-1.5"
          >
            <BackArrow className="w-3.5 h-3.5" />
            <span>{isEn ? "Back to Vendor Portal" : "العودة للوحة التاجر"}</span>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-amber-200 p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-amber-800">
            <span>
              {isEn
                ? "Payable Balance (Pending Transfer)"
                : "الرصيد المستحق (بانتظار التحويل)"}
            </span>
            <Clock className="w-4 h-4 text-amber-700" />
          </div>
          <div className="text-2xl font-extrabold text-amber-900">
            {formatEGP(data.summary.unsettledBalance, locale)}
          </div>
          <p className="text-[11px] text-stone-500">
            {isEn
              ? `${data.summary.unsettledCount} unsettled entries`
              : `${data.summary.unsettledCount} قيد غير مسوّى حتى الآن`}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-200 p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-700">
            <span>
              {isEn ? "Total Payouts Received" : "إجمالي التحويلات المستلمة"}
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-800">
            {formatEGP(data.summary.totalPaidOut, locale)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E6E0D6] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>
              {isEn ? "Total Delivered Sales" : "إجمالي المبيعات المُسلّمة"}
            </span>
            <DollarSign className="w-4 h-4 text-[#141414]" />
          </div>
          <div className="text-2xl font-extrabold">
            {formatEGP(data.summary.totalGrossDelivered, locale)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E6E0D6] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>
              {isEn
                ? `Platform Commission (${data.summary.commissionRate}%)`
                : `عمولة المنصة (${data.summary.commissionRate}%)`}
            </span>
            <Percent className="w-4 h-4 text-[#A45A45]" />
          </div>
          <div className="text-2xl font-extrabold text-[#A45A45]">
            {formatEGP(data.summary.totalCommissionPaid, locale)}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-[#E6E0D6] overflow-hidden">
        <div className="p-6 border-b border-[#E6E0D6]">
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#A45A45]" />
            <span>
              {isEn
                ? "Commission & Earnings Breakdown per Delivered Shipment"
                : "تفصيل العمولات والمستحقات لكل شحنة مُسلّمة"}
            </span>
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            {isEn
              ? "Read-only statement showing item gross, commission deducted, and net payable balance"
              : "عرض قراءة فقط يوضح قيمة المنتجات والعمولة المستقطعة وصافي المبلغ المستحق لك"}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs border-collapse">
            <thead>
              <tr className="bg-[#FAF8F5] border-b border-[#E6E0D6] text-stone-500">
                <th className="p-4 font-extrabold text-start">
                  {isEn ? "Order #" : "رقم الطلب"}
                </th>
                <th className="p-4 font-extrabold text-start">
                  {isEn ? "Type" : "النوع"}
                </th>
                <th className="p-4 font-extrabold text-start">
                  {isEn ? "Delivered Date" : "تاريخ التسليم"}
                </th>
                <th className="p-4 font-extrabold text-start">
                  {isEn ? "Courier / AWB" : "شركة الشحن / البوليصة"}
                </th>
                <th className="p-4 font-extrabold text-start">
                  {isEn ? "Gross Items" : "إجمالي المنتجات"}
                </th>
                <th className="p-4 font-extrabold text-start">
                  {isEn ? "Commission" : "العمولة"}
                </th>
                <th className="p-4 font-extrabold text-start">
                  {isEn ? "Deductions" : "الخصومات"}
                </th>
                <th className="p-4 font-extrabold text-start">
                  {isEn ? "Net Payable" : "صافي المستحق"}
                </th>
                <th className="p-4 font-extrabold text-start">
                  {isEn ? "Settlement Status" : "حالة التسوية"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {data.ledgerEntries.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="p-10 text-center text-stone-500 text-sm"
                  >
                    {isEn
                      ? "No delivered shipments recorded in your statement yet."
                      : "لا توجد شحنات مُسلّمة مسجلة في كشف الحساب حتى الآن."}
                  </td>
                </tr>
              ) : (
                data.ledgerEntries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#FAF8F5]/60">
                    <td className="p-4 font-mono font-extrabold">
                      #{entry.vendorOrder.order.orderNumber}
                    </td>
                    <td className="p-4">
                      {localizeRecordLabel(
                        LEDGER_ENTRY_TYPE_LABELS,
                        LEDGER_ENTRY_TYPE_LABELS_EN,
                        entry.entryType,
                        locale
                      )}
                    </td>
                    <td className="p-4">
                      {entry.vendorOrder.deliveredAt
                        ? new Date(
                            entry.vendorOrder.deliveredAt
                          ).toLocaleDateString(isEn ? "en-US" : "ar-EG", {
                            dateStyle: "medium",
                          })
                        : new Date(entry.createdAt).toLocaleDateString(
                            isEn ? "en-US" : "ar-EG",
                            { dateStyle: "medium" }
                          )}
                    </td>
                    <td className="p-4 text-stone-600">
                      {entry.vendorOrder.courierName
                        ? localizeRecordLabel(
                            COURIER_LABELS,
                            COURIER_LABELS_EN,
                            entry.vendorOrder.courierName,
                            locale
                          )
                        : "—"}
                      {entry.vendorOrder.trackingNumber && (
                        <span className="block font-mono text-[11px]">
                          {entry.vendorOrder.trackingNumber}
                        </span>
                      )}
                    </td>
                    <td className="p-4 font-bold">
                      {formatEGP(entry.grossAmount, locale)}
                    </td>
                    <td className="p-4 text-[#A45A45] font-bold">
                      {formatEGP(entry.commissionAmount, locale)} (
                      {entry.commissionRate}%)
                    </td>
                    <td className="p-4 font-bold">
                      {formatEGP(entry.deductions, locale)}
                    </td>
                    <td className="p-4 font-extrabold text-emerald-800 text-sm">
                      {formatEGP(entry.netPayable, locale)}
                    </td>
                    <td className="p-4">
                      <span
                        className={`px-2.5 py-1 rounded-full font-bold text-[11px] ${
                          entry.status === "SETTLED"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {localizeRecordLabel(
                          LEDGER_STATUS_LABELS,
                          LEDGER_STATUS_LABELS_EN,
                          entry.status,
                          locale
                        )}
                      </span>
                      {entry.payout?.referenceNumber && (
                        <span className="block font-mono text-[10px] text-stone-500 mt-1">
                          {isEn ? "Ref: " : "مرجع التحويل: "}
                          {entry.payout.referenceNumber}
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

      <div className="bg-white rounded-3xl border border-[#E6E0D6] overflow-hidden">
        <div className="p-6 border-b border-[#E6E0D6]">
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            <Landmark className="w-5 h-5 text-emerald-700" />
            <span>
              {isEn
                ? "Received Weekly Payouts Log"
                : "سجل التحويلات الأسبوعية المستلمة"}
            </span>
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs border-collapse">
            <thead>
              <tr className="bg-[#FAF8F5] border-b border-[#E6E0D6] text-stone-500">
                <th className="p-4 font-extrabold text-start">
                  {isEn ? "Transfer Date" : "تاريخ التحويل"}
                </th>
                <th className="p-4 font-extrabold text-start">
                  {isEn ? "Method" : "وسيلة الدفع"}
                </th>
                <th className="p-4 font-extrabold text-start">
                  {isEn ? "Reference #" : "رقم المرجع"}
                </th>
                <th className="p-4 font-extrabold text-start">
                  {isEn ? "Shipments" : "عدد الشحنات"}
                </th>
                <th className="p-4 font-extrabold text-start">
                  {isEn ? "Amount Transferred" : "المبلغ المحوّل"}
                </th>
                <th className="p-4 font-extrabold text-start">
                  {isEn ? "Receipt & Notes" : "الإيصال والملاحظات"}
                </th>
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
                    {isEn
                      ? "No settlement payouts received yet — delivered shipment balances settle weekly."
                      : "لم تصل دفعات تسوية بعد — تتجمع مستحقات الشحنات المُسلّمة وتُحوّل أسبوعياً."}
                  </td>
                </tr>
              ) : (
                data.payouts.map((p) => (
                  <tr key={p.id} className="hover:bg-[#FAF8F5]/60">
                    <td className="p-4">
                      {new Date(p.paidAt).toLocaleDateString(
                        isEn ? "en-US" : "ar-EG",
                        { dateStyle: "medium" }
                      )}
                    </td>
                    <td className="p-4 font-bold">
                      {localizeRecordLabel(
                        PAYOUT_METHOD_LABELS,
                        PAYOUT_METHOD_LABELS_EN,
                        p.payoutMethod,
                        locale
                      )}
                    </td>
                    <td className="p-4 font-mono">
                      {p.referenceNumber || "—"}
                    </td>
                    <td className="p-4 font-bold">
                      {isEn
                        ? `${p._count.entries} ${p._count.entries === 1 ? "shipment" : "shipments"}`
                        : `${p._count.entries} شحنة`}
                    </td>
                    <td className="p-4 font-extrabold text-emerald-800 text-sm">
                      {formatEGP(p.totalAmount, locale)}
                    </td>
                    <td className="p-4 space-y-1">
                      {p.receiptUrl && (
                        <a
                          href={p.receiptUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#A45A45] font-bold underline block"
                        >
                          {isEn
                            ? "View Transfer Receipt"
                            : "معاينة إيصال التحويل"}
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
