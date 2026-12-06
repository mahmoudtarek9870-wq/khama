"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  Phone,
  RefreshCw,
  Send,
  Truck,
  X,
  XCircle,
} from "lucide-react";
import type {
  CourierName,
  OrderStatus,
  PaymentMethod,
  PaymentScope,
  PaymentStatus,
  PaymentVerificationStatus,
  ProductSize,
  VendorOrderStatus,
} from "@prisma/client";
import { useAuthCart } from "@/components/AuthCartProvider";
import { useLocale } from "@/components/I18nProvider";
import {
  COURIER_LABELS,
  COURIER_LABELS_EN,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_LABELS_EN,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHOD_LABELS_EN,
  PAYMENT_SCOPE_LABELS,
  PAYMENT_SCOPE_LABELS_EN,
  PAYMENT_VERIFICATION_LABELS,
  PAYMENT_VERIFICATION_LABELS_EN,
  VENDOR_ORDER_STATUS_LABELS,
  VENDOR_ORDER_STATUS_LABELS_EN,
  formatEGP,
  getGovernorateLabel,
  localizeRecordLabel,
} from "@/lib/constants";

interface AdminSubOrder {
  id: string;
  vendorId: string;
  subtotal: number;
  shippingFee: number;
  discountAllocated: number;
  commissionAmount: number;
  netPayout: number;
  status: VendorOrderStatus;
  courierName: CourierName | null;
  trackingNumber: string | null;
  actualShippingCost: number | null;
  codCollectedAmount: number | null;
  stockRestored: boolean;
  telegramNotifiedAt: string | null;
  telegramLastError: string | null;
  vendor: {
    id: string;
    storeName: string;
    storeNameEn?: string | null;
    slug: string;
    telegramChatId: string | null;
    telegramNotificationsEnabled: boolean;
    commissionRate: number;
  };
  items: Array<{
    id: string;
    quantity: number;
    unitPrice: number;
    variant: {
      size: ProductSize;
      colorName: string;
      product: {
        id: string;
        title: string;
        titleEn?: string | null;
        slug: string;
      };
    };
  }>;
}

interface AdminOrderRow {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  governorate: string;
  subtotalAmount: number;
  shippingTotal: number;
  discountAmount: number;
  totalAmount: number;
  promoCodeUsed: string | null;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentScope: PaymentScope;
  paidAmount: number;
  remainingCodAmount: number;
  paymentReceiptUrl: string | null;
  senderReference: string | null;
  paymentVerificationStatus: PaymentVerificationStatus;
  paymentRejectionReason: string | null;
  paymentStatus: PaymentStatus;
  confirmedAt: string | null;
  createdAt: string;
  vendorOrders: AdminSubOrder[];
}

interface AdminOrdersResponse {
  orders: AdminOrderRow[];
  counts: {
    pendingConfirmationCount: number;
    pendingReviewCount: number;
    confirmedCount: number;
    completedCount: number;
  };
}

export function AdminOrdersPanel() {
  const { showToast } = useAuthCart();
  const { locale, localize } = useLocale();
  const isEn = locale === "en";

  const [data, setData] = useState<AdminOrdersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<
    "PENDING_CONFIRMATION" | "CONFIRMED" | "COMPLETED" | "ALL"
  >("PENDING_CONFIRMATION");

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rejectOrderId, setRejectOrderId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const [subDrafts, setSubDrafts] = useState<
    Record<
      string,
      {
        status: VendorOrderStatus;
        courierName: CourierName | "";
        trackingNumber: string;
        actualShippingCost: string;
        codCollectedAmount: string;
      }
    >
  >({});

  const loadOrders = useCallback(async () => {
    try {
      setLoading(true);
      const qs = filter === "ALL" ? "" : `?status=${filter}`;
      const res = await fetch(`/api/admin/orders${qs}`, { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as AdminOrdersResponse;
        setData(json);
        const drafts: typeof subDrafts = {};
        for (const o of json.orders) {
          for (const vo of o.vendorOrders) {
            drafts[vo.id] = {
              status: vo.status,
              courierName: vo.courierName ?? "",
              trackingNumber: vo.trackingNumber ?? "",
              actualShippingCost:
                vo.actualShippingCost !== null
                  ? String(vo.actualShippingCost)
                  : "",
              codCollectedAmount:
                vo.codCollectedAmount !== null
                  ? String(vo.codCollectedAmount)
                  : "",
            };
          }
        }
        setSubDrafts(drafts);
      }
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadOrders();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadOrders]);

  useEffect(() => {
    if (!previewUrl && !rejectOrderId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (previewUrl) setPreviewUrl(null);
        if (rejectOrderId) setRejectOrderId(null);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [previewUrl, rejectOrderId]);

  const handleVerifyPayment = async (
    orderId: string,
    decision: "APPROVE" | "REJECT",
    reason?: string
  ) => {
    setBusyKey(`verify-${orderId}`);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/verify-payment`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          ...(reason ? { rejectionReason: reason } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(
          json.error ||
            (isEn
              ? "Failed to update receipt verification"
              : "تعذر تحديث التحقق من الإيصال"),
          "error"
        );
        return;
      }
      showToast(
        decision === "APPROVE"
          ? isEn
            ? "Transfer receipt approved"
            : "تم تأكيد إيصال التحويل بنجاح"
          : isEn
          ? "Transfer receipt rejected"
          : "تم رفض إيصال التحويل"
      );
      setRejectOrderId(null);
      setRejectReason("");
      await loadOrders();
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmOrder = async (orderId: string) => {
    setBusyKey(`confirm-${orderId}`);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/confirm`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(
          json.error ||
            (isEn ? "Failed to confirm order" : "تعذر تأكيد الطلب"),
          "error"
        );
        return;
      }
      const results = (json.telegramResults ?? []) as Array<{
        storeName: string;
        ok: boolean;
        error?: string;
      }>;
      const sentCount = results.filter((r) => r.ok).length;
      const failCount = results.length - sentCount;
      showToast(
        failCount > 0
          ? isEn
            ? `Order confirmed & routed to vendors (Telegram: ${sentCount} sent, ${failCount} failed/unlinked)`
            : `تم تأكيد الطلب وإرساله للتجار (تليجرام: ${sentCount} نجح، ${failCount} تعذر/غير مربوط)`
          : isEn
          ? `Order confirmed & notified (${sentCount}) vendors on Telegram`
          : `تم تأكيد الطلب وإشعار التجار (${sentCount}) عبر تليجرام`
      );
      await loadOrders();
    } finally {
      setBusyKey(null);
    }
  };

  const handleResendTelegram = async (
    orderId: string,
    vendorOrderId?: string
  ) => {
    const key = `tg-${vendorOrderId || orderId}`;
    setBusyKey(key);
    try {
      const res = await fetch(
        `/api/admin/orders/${orderId}/resend-telegram`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(vendorOrderId ? { vendorOrderId } : {}),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        showToast(
          json.error ||
            (isEn
              ? "Failed to resend Telegram notification"
              : "تعذر إعادة إرسال إشعار تليجرام"),
          "error"
        );
        return;
      }
      const results = (json.results ?? []) as Array<{
        storeName: string;
        ok: boolean;
        error?: string;
      }>;
      const firstFail = results.find((r) => !r.ok);
      if (firstFail) {
        showToast(
          `${firstFail.storeName}: ${firstFail.error || (isEn ? "Send failed" : "تعذر الإرسال")}`,
          "error"
        );
      } else {
        showToast(
          isEn
            ? "Telegram notification sent"
            : "تم إرسال إشعار تليجرام بنجاح"
        );
      }
      await loadOrders();
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveSubOrder = async (voId: string) => {
    const draft = subDrafts[voId];
    if (!draft) return;

    if (draft.status === "PENDING_CONFIRMATION") {
      showToast(
        isEn
          ? "Please confirm the master order first or choose the next status"
          : "يرجى تأكيد الطلب الأم أولاً أو اختيار الحالة التالية",
        "error"
      );
      return;
    }

    setBusyKey(`vo-${voId}`);
    try {
      const res = await fetch(`/api/admin/sub-orders/${voId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: draft.status,
          courierName: draft.courierName || null,
          trackingNumber: draft.trackingNumber.trim() || null,
          actualShippingCost: draft.actualShippingCost
            ? Number(draft.actualShippingCost)
            : null,
          codCollectedAmount: draft.codCollectedAmount
            ? Number(draft.codCollectedAmount)
            : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(
          json.error ||
            (isEn ? "Failed to update shipment" : "تعذر تحديث الشحنة"),
          "error"
        );
        return;
      }
      showToast(
        draft.status === "DELIVERED"
          ? isEn
            ? "Delivery confirmed & ledger entry posted to vendor"
            : "تم تأكيد التوصيل وترحيل القيد المالي للتاجر"
          : draft.status === "RETURNED" || draft.status === "CANCELLED"
          ? isEn
            ? "Status updated & inventory restored automatically"
            : "تم تحديث الحالة وإرجاع المخزون تلقائياً"
          : isEn
          ? "Shipment details saved"
          : "تم تحديث بيانات الشحنة بنجاح"
      );
      await loadOrders();
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            {
              k: "PENDING_CONFIRMATION" as const,
              label: isEn
                ? `Awaiting Confirmation (${data?.counts.pendingConfirmationCount ?? 0})`
                : `طلبات بانتظار التأكيد (${data?.counts.pendingConfirmationCount ?? 0})`,
            },
            {
              k: "CONFIRMED" as const,
              label: isEn
                ? `Confirmed / In Transit (${data?.counts.confirmedCount ?? 0})`
                : `طلبات مؤكدة / شحن (${data?.counts.confirmedCount ?? 0})`,
            },
            {
              k: "COMPLETED" as const,
              label: isEn
                ? `Completed (${data?.counts.completedCount ?? 0})`
                : `مكتملة (${data?.counts.completedCount ?? 0})`,
            },
            { k: "ALL" as const, label: isEn ? "All Orders" : "كل الطلبات" },
          ].map((f) => (
            <button
              suppressHydrationWarning
              key={f.k}
              type="button"
              onClick={() => setFilter(f.k)}
              className={`px-4 py-2 rounded-full text-xs font-extrabold transition cursor-pointer ${
                filter === f.k
                  ? "bg-[#141414] text-white"
                  : "bg-white border border-[#E6E0D6] text-stone-700 hover:border-[#141414]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <button
          suppressHydrationWarning
          type="button"
          onClick={() => loadOrders()}
          className="px-3.5 py-2 rounded-full bg-white border border-[#E6E0D6] text-xs font-bold hover:border-[#141414] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{isEn ? "Refresh Orders" : "تحديث الطلبات"}</span>
        </button>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-44 rounded-3xl bg-stone-200 animate-pulse"
            />
          ))}
        </div>
      ) : !data || data.orders.length === 0 ? (
        <div className="bg-white rounded-3xl border border-[#E6E0D6] p-12 text-center text-sm text-stone-500">
          {isEn
            ? "No orders match this filter right now."
            : "لا توجد طلبات ضمن هذه القائمة حالياً."}
        </div>
      ) : (
        <div className="space-y-6">
          {data.orders.map((order) => {
            const isTransfer =
              order.paymentMethod === "INSTAPAY" ||
              order.paymentMethod === "VODAFONE_CASH";
            const canConfirmOrder =
              order.status === "PENDING_CONFIRMATION" &&
              (!isTransfer || order.paymentVerificationStatus === "APPROVED");

            return (
              <div
                key={order.id}
                className="bg-white rounded-3xl border border-[#E6E0D6] overflow-hidden"
              >
                <div className="p-5 sm:p-6 bg-[#FAF8F5] border-b border-[#E6E0D6] space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-extrabold text-lg">
                          #{order.orderNumber}
                        </span>
                        <span
                          className={`px-3 py-0.5 rounded-full text-xs font-extrabold ${
                            order.status === "PENDING_CONFIRMATION"
                              ? "bg-amber-100 text-amber-900"
                              : order.status === "COMPLETED"
                              ? "bg-emerald-100 text-emerald-800"
                              : order.status === "CANCELLED"
                              ? "bg-red-100 text-red-700"
                              : "bg-blue-100 text-blue-800"
                          }`}
                        >
                          {localizeRecordLabel(
                            ORDER_STATUS_LABELS,
                            ORDER_STATUS_LABELS_EN,
                            order.status,
                            locale
                          )}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-white border border-stone-200 text-xs font-bold">
                          {localizeRecordLabel(
                            PAYMENT_METHOD_LABELS,
                            PAYMENT_METHOD_LABELS_EN,
                            order.paymentMethod,
                            locale
                          )}
                        </span>
                        {isTransfer && (
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold ${
                              order.paymentVerificationStatus === "APPROVED"
                                ? "bg-emerald-100 text-emerald-800"
                                : order.paymentVerificationStatus === "REJECTED"
                                ? "bg-red-100 text-red-700"
                                : "bg-amber-200 text-amber-900"
                            }`}
                          >
                            {localizeRecordLabel(
                              PAYMENT_VERIFICATION_LABELS,
                              PAYMENT_VERIFICATION_LABELS_EN,
                              order.paymentVerificationStatus,
                              locale
                            )}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-stone-700">
                        <span>
                          {isEn ? "Customer: " : "العميل: "}
                          <strong>{order.customerName}</strong>
                        </span>
                        <a
                          href={`tel:${order.customerPhone.replace(/[^\d+]/g, "")}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#E6E0D6] font-mono font-bold hover:border-[#141414]"
                        >
                          <Phone className="w-3 h-3 text-[#A45A45]" />
                          <span dir="ltr">{order.customerPhone}</span>
                        </a>
                        <button
                          suppressHydrationWarning
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(order.customerPhone);
                            showToast(
                              isEn
                                ? "Customer phone copied"
                                : "تم نسخ رقم هاتف العميل"
                            );
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white border border-[#E6E0D6] text-[11px] font-bold hover:border-[#141414] cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>{isEn ? "Copy" : "نسخ"}</span>
                        </button>
                      </div>

                      <p className="text-xs text-stone-500">
                        {isEn ? "Address: " : "العنوان: "}
                        {getGovernorateLabel(order.governorate, locale)} —{" "}
                        {order.shippingAddress} ·{" "}
                        {new Date(order.createdAt).toLocaleString(
                          isEn ? "en-US" : "ar-EG",
                          {
                            dateStyle: "medium",
                            timeStyle: "short",
                          }
                        )}
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-2">
                      <div className="text-end text-xs space-y-0.5">
                        <div className="text-base font-extrabold text-[#141414]">
                          {isEn ? "Total: " : "الإجمالي: "}
                          {formatEGP(order.totalAmount, locale)}
                        </div>
                        <div className="text-stone-600">
                          {isEn ? "Paid by transfer: " : "المدفوع بالتحويل: "}
                          <strong className="text-emerald-700">
                            {formatEGP(order.paidAmount, locale)}
                          </strong>{" "}
                          · {isEn ? "Remaining COD: " : "المتبقي COD: "}
                          <strong className="text-[#A45A45]">
                            {formatEGP(order.remainingCodAmount, locale)}
                          </strong>
                        </div>
                      </div>

                      {order.status === "PENDING_CONFIRMATION" && (
                        <div className="flex flex-col items-end gap-1">
                          <button
                            suppressHydrationWarning
                            type="button"
                            disabled={
                              !canConfirmOrder ||
                              busyKey === `confirm-${order.id}`
                            }
                            onClick={() => handleConfirmOrder(order.id)}
                            className="px-5 py-2.5 rounded-full bg-emerald-700 text-white text-xs font-extrabold hover:bg-emerald-800 disabled:bg-stone-300 disabled:text-stone-500 transition inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>
                              {busyKey === `confirm-${order.id}`
                                ? isEn
                                  ? "Confirming & Dispatching..."
                                  : "جاري التأكيد والإرسال..."
                                : isEn
                                ? "Confirm & Route to Stores"
                                : "تأكيد الطلب وإرساله للتجار"}
                            </span>
                          </button>
                          {!canConfirmOrder && isTransfer && (
                            <span className="text-[11px] font-bold text-amber-800">
                              {isEn
                                ? "Verify transfer receipt first to unlock order routing"
                                : "يجب تأكيد إيصال التحويل أولاً لتفعيل زر الإرسال للتجار"}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {isTransfer && (
                    <div className="rounded-2xl bg-white border border-[#E6E0D6] p-4 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        {order.paymentReceiptUrl && (
                          <button
                            suppressHydrationWarning
                            type="button"
                            onClick={() => setPreviewUrl(order.paymentReceiptUrl)}
                            className="w-16 h-16 rounded-xl overflow-hidden border border-stone-200 shrink-0 cursor-pointer hover:opacity-85"
                          >
                            <img
                              src={order.paymentReceiptUrl}
                              alt={isEn ? "Transfer receipt" : "إيصال التحويل"}
                              className="w-full h-full object-cover"
                            />
                          </button>
                        )}
                        <div className="text-xs space-y-1">
                          <p className="font-extrabold text-[#141414]">
                            {localizeRecordLabel(
                              PAYMENT_SCOPE_LABELS,
                              PAYMENT_SCOPE_LABELS_EN,
                              order.paymentScope,
                              locale
                            )}{" "}
                            — {isEn ? "Transfer Amount: " : "مبلغ التحويل: "}
                            {formatEGP(order.paidAmount, locale)}
                          </p>
                          {order.senderReference && (
                            <p className="text-stone-500 font-mono">
                              {isEn
                                ? `Sender Ref/Phone: ${order.senderReference}`
                                : `مرجع/هاتف المرسل: ${order.senderReference}`}
                            </p>
                          )}
                          {order.paymentRejectionReason && (
                            <p className="text-red-600 font-bold">
                              {isEn
                                ? `Rejection Reason: ${order.paymentRejectionReason}`
                                : `سبب الرفض: ${order.paymentRejectionReason}`}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {order.paymentReceiptUrl && (
                          <button
                            suppressHydrationWarning
                            type="button"
                            onClick={() => setPreviewUrl(order.paymentReceiptUrl)}
                            className="px-3.5 py-2 rounded-full bg-[#FAF8F5] border border-[#E6E0D6] text-xs font-bold hover:border-[#141414] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>
                              {isEn ? "Inspect Receipt" : "عرض وتكبير الإيصال"}
                            </span>
                          </button>
                        )}

                        {order.paymentVerificationStatus !== "APPROVED" && (
                          <button
                            suppressHydrationWarning
                            type="button"
                            disabled={busyKey === `verify-${order.id}`}
                            onClick={() =>
                              handleVerifyPayment(order.id, "APPROVE")
                            }
                            className="px-4 py-2 rounded-full bg-[#141414] text-white text-xs font-extrabold hover:bg-emerald-700 transition inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>
                              {isEn ? "Approve Transfer" : "تأكيد التحويل"}
                            </span>
                          </button>
                        )}

                        {order.paymentVerificationStatus !== "REJECTED" && (
                          <button
                            suppressHydrationWarning
                            type="button"
                            disabled={busyKey === `verify-${order.id}`}
                            onClick={() => {
                              setRejectOrderId(order.id);
                              setRejectReason("");
                            }}
                            className="px-4 py-2 rounded-full border border-red-200 text-red-700 hover:bg-red-50 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>
                              {isEn ? "Reject Transfer" : "رفض التحويل"}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="divide-y divide-[#E6E0D6]">
                  {order.vendorOrders.map((vo) => {
                    const draft = subDrafts[vo.id] ?? {
                      status: vo.status,
                      courierName: vo.courierName ?? "",
                      trackingNumber: vo.trackingNumber ?? "",
                      actualShippingCost:
                        vo.actualShippingCost !== null
                          ? String(vo.actualShippingCost)
                          : "",
                      codCollectedAmount:
                        vo.codCollectedAmount !== null
                          ? String(vo.codCollectedAmount)
                          : "",
                    };
                    const storeName = localize(
                      vo.vendor.storeName,
                      vo.vendor.storeNameEn
                    );

                    return (
                      <div key={vo.id} className="p-5 sm:p-6 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-extrabold text-sm">
                                {isEn ? `Store: ${storeName}` : `متجر: ${storeName}`}
                              </span>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                                  vo.status === "DELIVERED"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : vo.status === "PENDING_CONFIRMATION"
                                    ? "bg-amber-100 text-amber-900"
                                    : vo.status === "CANCELLED" ||
                                      vo.status === "RETURNED"
                                    ? "bg-red-100 text-red-700"
                                    : "bg-blue-100 text-blue-800"
                                }`}
                              >
                                {localizeRecordLabel(
                                  VENDOR_ORDER_STATUS_LABELS,
                                  VENDOR_ORDER_STATUS_LABELS_EN,
                                  vo.status,
                                  locale
                                )}
                              </span>
                              <span className="text-xs text-stone-500">
                                {isEn ? "Items: " : "منتجات: "}
                                {formatEGP(vo.subtotal, locale)} ·{" "}
                                {isEn ? "Customer Shipping: " : "شحن عميل: "}
                                {formatEGP(vo.shippingFee, locale)} ·{" "}
                                {isEn ? "Vendor Net: " : "صافي للتاجر: "}
                                <strong className="text-emerald-700">
                                  {formatEGP(vo.netPayout, locale)}
                                </strong>
                              </span>
                            </div>

                            {order.status !== "PENDING_CONFIRMATION" && (
                              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                {vo.telegramNotifiedAt && !vo.telegramLastError ? (
                                  <span className="text-emerald-700 font-bold">
                                    {isEn
                                      ? `✓ Vendor notified on Telegram (${new Date(vo.telegramNotifiedAt).toLocaleString("en-US", { timeStyle: "short", dateStyle: "short" })})`
                                      : `✓ تم إشعار التاجر على تليجرام (${new Date(vo.telegramNotifiedAt).toLocaleString("ar-EG", { timeStyle: "short", dateStyle: "short" })})`}
                                  </span>
                                ) : (
                                  <span className="text-amber-800 font-bold inline-flex items-center gap-1">
                                    <AlertTriangle className="w-3.5 h-3.5" />
                                    {vo.telegramLastError ||
                                      (isEn
                                        ? "Telegram alert not sent yet"
                                        : "لم يُرسل إشعار تليجرام بعد")}
                                  </span>
                                )}

                                <button
                                  suppressHydrationWarning
                                  type="button"
                                  disabled={busyKey === `tg-${vo.id}`}
                                  onClick={() =>
                                    handleResendTelegram(order.id, vo.id)
                                  }
                                  className="px-2.5 py-1 rounded-full bg-[#FAF8F5] border border-[#E6E0D6] font-bold hover:border-[#141414] inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Send className="w-3 h-3 text-[#A45A45]" />
                                  <span>
                                    {isEn
                                      ? "Resend Telegram Alert"
                                      : "إعادة إرسال إشعار تليجرام"}
                                  </span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {vo.items.map((item) => (
                            <span
                              key={item.id}
                              className="px-3 py-1.5 rounded-xl bg-[#FAF8F5] border border-[#E6E0D6] text-xs"
                            >
                              <strong>
                                {localize(
                                  item.variant.product.title,
                                  item.variant.product.titleEn
                                )}
                              </strong>{" "}
                              ·{" "}
                              {isEn
                                ? `Size (${item.variant.size}) × ${item.quantity}`
                                : `مقاس (${item.variant.size}) × ${item.quantity}`}
                            </span>
                          ))}
                        </div>

                        {order.status === "PENDING_CONFIRMATION" ? (
                          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs font-bold text-amber-900">
                            {isEn
                              ? "🔒 This shipment is hidden from the vendor portal until the master order is confirmed above."
                              : "🔒 هذه الشحنة مخفية عن لوحة التاجر حالياً لحين تأكيد الطلب الأم من الأعلى."}
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end pt-1">
                            <div className="space-y-1">
                              <label className="text-[11px] font-bold text-stone-500 block">
                                {isEn ? "Shipment Status" : "حالة الشحنة"}
                              </label>
                              <select
                                suppressHydrationWarning
                                value={draft.status}
                                onChange={(e) =>
                                  setSubDrafts((prev) => ({
                                    ...prev,
                                    [vo.id]: {
                                      ...draft,
                                      status: e.target
                                        .value as VendorOrderStatus,
                                    },
                                  }))
                                }
                                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3 py-2 text-xs font-bold"
                              >
                                {(
                                  [
                                    "CONFIRMED",
                                    "READY_FOR_PICKUP",
                                    "SHIPPED",
                                    "DELIVERED",
                                    "RETURNED",
                                    "CANCELLED",
                                  ] as VendorOrderStatus[]
                                ).map((st) => (
                                  <option key={st} value={st}>
                                    {localizeRecordLabel(
                                      VENDOR_ORDER_STATUS_LABELS,
                                      VENDOR_ORDER_STATUS_LABELS_EN,
                                      st,
                                      locale
                                    )}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="space-y-1">
                              <label className="text-[11px] font-bold text-stone-500 block">
                                {isEn ? "Courier" : "شركة الشحن"}
                              </label>
                              <select
                                suppressHydrationWarning
                                value={draft.courierName}
                                onChange={(e) =>
                                  setSubDrafts((prev) => ({
                                    ...prev,
                                    [vo.id]: {
                                      ...draft,
                                      courierName: e.target.value as
                                        | CourierName
                                        | "",
                                    },
                                  }))
                                }
                                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3 py-2 text-xs font-bold"
                              >
                                <option value="">
                                  {isEn ? "Select courier..." : "اختر الشركة..."}
                                </option>
                                {(
                                  Object.keys(COURIER_LABELS) as CourierName[]
                                ).map((c) => (
                                  <option key={c} value={c}>
                                    {localizeRecordLabel(
                                      COURIER_LABELS,
                                      COURIER_LABELS_EN,
                                      c,
                                      locale
                                    )}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="space-y-1">
                              <label className="text-[11px] font-bold text-stone-500 block">
                                {isEn ? "Tracking # (AWB)" : "رقم البوليصة (AWB)"}
                              </label>
                              <input
                                suppressHydrationWarning
                                type="text"
                                dir="ltr"
                                value={draft.trackingNumber}
                                onChange={(e) =>
                                  setSubDrafts((prev) => ({
                                    ...prev,
                                    [vo.id]: {
                                      ...draft,
                                      trackingNumber: e.target.value,
                                    },
                                  }))
                                }
                                placeholder="BOSTA-12345"
                                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3 py-2 text-xs font-mono text-start"
                              />
                            </div>

                            <div className="space-y-1">
                              <label className="text-[11px] font-bold text-stone-500 block">
                                {isEn
                                  ? "Actual Shipping Cost (EGP)"
                                  : "تكلفة الشحن الفعلية (ج.م)"}
                              </label>
                              <input
                                suppressHydrationWarning
                                type="number"
                                min={0}
                                step={1}
                                value={draft.actualShippingCost}
                                onChange={(e) =>
                                  setSubDrafts((prev) => ({
                                    ...prev,
                                    [vo.id]: {
                                      ...draft,
                                      actualShippingCost: e.target.value,
                                    },
                                  }))
                                }
                                placeholder="55"
                                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3 py-2 text-xs"
                              />
                            </div>

                            <div className="space-y-1">
                              <label className="text-[11px] font-bold text-stone-500 block">
                                {isEn
                                  ? "COD Collected Amount"
                                  : "مبلغ التحصيل (COD)"}
                              </label>
                              <input
                                suppressHydrationWarning
                                type="number"
                                min={0}
                                step={1}
                                value={draft.codCollectedAmount}
                                onChange={(e) =>
                                  setSubDrafts((prev) => ({
                                    ...prev,
                                    [vo.id]: {
                                      ...draft,
                                      codCollectedAmount: e.target.value,
                                    },
                                  }))
                                }
                                placeholder="0"
                                className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3 py-2 text-xs"
                              />
                            </div>

                            <button
                              suppressHydrationWarning
                              type="button"
                              disabled={busyKey === `vo-${vo.id}`}
                              onClick={() => handleSaveSubOrder(vo.id)}
                              className="w-full py-2.5 px-4 rounded-xl bg-[#141414] text-white text-xs font-extrabold hover:bg-[#A45A45] disabled:opacity-50 transition inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Truck className="w-3.5 h-3.5" />
                              <span>
                                {busyKey === `vo-${vo.id}`
                                  ? isEn
                                    ? "Saving..."
                                    : "جاري الحفظ..."
                                  : isEn
                                  ? "Save Shipment"
                                  : "حفظ الشحنة"}
                              </span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {previewUrl && (
        <div
          onClick={() => setPreviewUrl(null)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-2xl w-full p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between px-2">
              <h3 className="text-sm font-extrabold">
                {isEn ? "Transfer Receipt Preview" : "معاينة إيصال التحويل"}
              </h3>
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => setPreviewUrl(null)}
                className="p-2 rounded-full hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-[75vh] overflow-auto rounded-2xl border border-stone-200 bg-stone-50 flex items-center justify-center p-2">
              <img
                src={previewUrl}
                alt={isEn ? "Transfer Receipt" : "إيصال التحويل"}
                className="max-w-full max-h-[70vh] object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {rejectOrderId && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-[#E6E0D6]">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-red-700">
                {isEn
                  ? "Reject Transfer Receipt with Reason"
                  : "رفض إيصال التحويل مع ذكر السبب"}
              </h3>
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => setRejectOrderId(null)}
                className="p-2 rounded-full hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              suppressHydrationWarning
              rows={3}
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder={
                isEn
                  ? "e.g., Image unclear or transferred amount is short..."
                  : "مثال: الصورة غير واضحة أو المبلغ المحوّل أقل من المطلوب..."
              }
              className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] p-3 text-sm"
            />
            <button
              suppressHydrationWarning
              type="button"
              disabled={busyKey === `verify-${rejectOrderId}`}
              onClick={() =>
                handleVerifyPayment(rejectOrderId, "REJECT", rejectReason)
              }
              className="w-full py-3 rounded-full bg-red-600 text-white text-xs font-extrabold hover:bg-red-700 cursor-pointer"
            >
              {isEn ? "Confirm Rejection" : "تأكيد رفض الإيصال"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
