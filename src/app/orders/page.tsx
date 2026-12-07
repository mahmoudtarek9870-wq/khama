"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Package,
  RefreshCw,
  Truck,
  X,
  XCircle,
} from "lucide-react";
import type {
  CourierName,
  OrderStatus,
  PaymentMethod,
  PaymentScope,
  PaymentVerificationStatus,
  ProductSize,
  ReturnStatus,
  ReturnType,
  VendorOrderStatus,
} from "@prisma/client";
import { useAuthCart } from "@/components/AuthCartProvider";
import { DashboardAuthSkeleton } from "@/components/DashboardAccessStates";
import { useLocale } from "@/components/I18nProvider";
import { encodeRouteSlug } from "@/lib/slugs";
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
  PRODUCT_SIZES,
  RETURN_STATUS_LABELS,
  RETURN_STATUS_LABELS_EN,
  RETURN_TYPE_LABELS,
  RETURN_TYPE_LABELS_EN,
  VENDOR_ORDER_STATUS_LABELS,
  VENDOR_ORDER_STATUS_LABELS_EN,
  VENDOR_ORDER_STEPS,
  formatEGP,
  getGovernorateLabel,
  localizeRecordLabel,
} from "@/lib/constants";

interface OrderReturnRequest {
  id: string;
  type: ReturnType;
  requestedSize: ProductSize | null;
  reason: string;
  status: ReturnStatus;
  createdAt: string;
}

interface OrderItemDTO {
  id: string;
  quantity: number;
  unitPrice: number;
  variant: {
    id: string;
    size: ProductSize;
    colorName: string;
    colorHex: string;
    images: { imageUrl: string }[];
    product: {
      id: string;
      title: string;
      titleEn: string | null;
      slug: string;
      images: { imageUrl: string }[];
    };
  };
  returnRequests: OrderReturnRequest[];
}

interface VendorOrderDTO {
  id: string;
  subtotal: number;
  shippingFee: number;
  discountAllocated: number;
  status: VendorOrderStatus;
  courierName: CourierName | null;
  trackingNumber: string | null;
  vendor: {
    id: string;
    storeName: string;
    storeNameEn: string | null;
    slug: string;
    logoUrl: string;
    returnPolicy: string;
    returnPolicyEn: string | null;
  };
  items: OrderItemDTO[];
}

interface MasterOrderDTO {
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
  paymentVerificationStatus: PaymentVerificationStatus;
  paymentRejectionReason: string | null;
  createdAt: string;
  vendorOrders: VendorOrderDTO[];
}

const CANCELLABLE_SUBORDER_STATUSES = new Set<VendorOrderStatus>([
  "PENDING_CONFIRMATION",
  "CONFIRMED",
  "READY_FOR_PICKUP",
]);

const BLOCKED_AFTER_SHIPPED_STATUSES = new Set<VendorOrderStatus>([
  "SHIPPED",
  "DELIVERED",
  "RETURNED",
]);

function OrdersContent() {
  const { user, authLoading, demoSwitchEnabled, switchDemoRole, showToast } =
    useAuthCart();
  const { locale, localize } = useLocale();
  const isEn = locale === "en";
  const ForwardArrow = isEn ? ArrowRight : ArrowLeft;
  const searchParams = useSearchParams();
  const newlyPlacedOrder = searchParams.get("new");

  const [orders, setOrders] = useState<MasterOrderDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalTarget, setModalTarget] = useState<{
    vendorOrderId: string;
    orderItem: OrderItemDTO;
    brandName: string;
  } | null>(null);
  const [returnType, setReturnType] = useState<ReturnType>("EXCHANGE");
  const [requestedSize, setRequestedSize] = useState<ProductSize>("L");
  const [reason, setReason] = useState("");
  const [submittingReturn, setSubmittingReturn] = useState(false);

  const [cancelTarget, setCancelTarget] = useState<{
    orderId: string;
    orderNumber: string;
    vendorOrderId?: string;
    storeName?: string;
    paidAmount: number;
  } | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancellingOrder, setCancellingOrder] = useState(false);

  useEffect(() => {
    if (!cancelTarget && !modalTarget) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (cancelTarget && !cancellingOrder) setCancelTarget(null);
        if (modalTarget && !submittingReturn) setModalTarget(null);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [cancelTarget, modalTarget, cancellingOrder, submittingReturn]);

  const loadOrders = useCallback(async () => {
    await Promise.resolve();
    if (authLoading) return;
    if (!user) {
      setOrders([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/orders", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders || []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [authLoading, user]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadOrders();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadOrders]);

  const openReturnModal = (
    vendorOrderId: string,
    orderItem: OrderItemDTO,
    brandName: string
  ) => {
    const alternativeSize =
      PRODUCT_SIZES.find((s) => s !== orderItem.variant.size) ?? "L";
    setReturnType("EXCHANGE");
    setRequestedSize(alternativeSize);
    setReason("");
    setModalTarget({ vendorOrderId, orderItem, brandName });
  };

  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalTarget) return;
    setSubmittingReturn(true);
    try {
      const res = await fetch("/api/returns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vendorOrderId: modalTarget.vendorOrderId,
          orderItemId: modalTarget.orderItem.id,
          type: returnType,
          requestedSize: returnType === "EXCHANGE" ? requestedSize : null,
          reason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(
          data.error ||
            (isEn ? "Unable to submit request" : "تعذر إرسال الطلب"),
          "error"
        );
        return;
      }

      showToast(
        isEn
          ? "Return/exchange request sent to the store"
          : "تم إرسال طلب الاستبدال/الاسترجاع إلى المتجر بنجاح"
      );
      setModalTarget(null);
      await loadOrders();
    } catch {
      showToast(
        isEn
          ? "An error occurred while sending request"
          : "حدث خطأ أثناء إرسال الطلب",
        "error"
      );
    } finally {
      setSubmittingReturn(false);
    }
  };

  const openCancelModal = (params: {
    orderId: string;
    orderNumber: string;
    vendorOrderId?: string;
    storeName?: string;
    paidAmount: number;
  }) => {
    setCancelReason("");
    setCancelTarget(params);
  };

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setCancellingOrder(true);
    try {
      const res = await fetch(`/api/orders/${cancelTarget.orderId}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vendorOrderId: cancelTarget.vendorOrderId,
          reason: cancelReason.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(
          data.error ||
            (isEn ? "Unable to cancel order" : "تعذر إلغاء الطلب حالياً"),
          "error"
        );
        return;
      }

      showToast(
        cancelTarget.vendorOrderId
          ? isEn
            ? "Store shipment cancelled and stock restored"
            : "تم إلغاء الشحنة وإرجاع المخزون بنجاح"
          : isEn
          ? "Order cancelled and stock restored"
          : "تم إلغاء الطلب وإرجاع المخزون بنجاح"
      );
      setCancelTarget(null);
      await loadOrders();
    } catch {
      showToast(
        isEn ? "An error occurred while cancelling" : "حدث خطأ أثناء إلغاء الطلب",
        "error"
      );
    } finally {
      setCancellingOrder(false);
    }
  };

  if (authLoading) {
    return <DashboardAuthSkeleton isEn={isEn} />;
  }

  if (!user && !loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white rounded-3xl border border-[#E6E0D6] p-10 text-center space-y-5">
          <h1 className="text-2xl font-extrabold">
            {isEn
              ? "Sign in to track your orders"
              : "سجّل دخولك لمتابعة طلباتك"}
          </h1>
          <p className="text-sm text-stone-500">
            {demoSwitchEnabled
              ? isEn
                ? "Sign in to your account or activate the demo buyer account to view existing orders."
                : "يمكنك الدخول بحسابك أو تفعيل حساب المشتري التجريبي لاستعراض الطلبات الجاهزة."
              : isEn
              ? "Sign in to your MERSAL account to view your orders and track shipments."
              : "سجّل الدخول بحسابك في مرسال لمتابعة طلباتك وحالة الشحنات."}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            {demoSwitchEnabled && (
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => switchDemoRole("CUSTOMER")}
                className="px-6 py-3 rounded-full border border-[#E6E0D6] text-sm font-bold cursor-pointer"
              >
                {isEn ? "Use Demo Customer" : "تفعيل المشتري التجريبي"}
              </button>
            )}
            <Link
              href="/auth"
              className="px-6 py-3 rounded-full bg-[#141414] text-white text-sm font-extrabold hover:bg-[#A45A45] transition"
            >
              {isEn ? "Sign In" : "تسجيل الدخول"}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold">
            {isEn ? "My Orders & Shipment Tracking" : "طلباتي وتتبع الشحنات"}
          </h1>
          <p className="text-sm text-stone-500 mt-1">
            {isEn
              ? "Each order is split by brand with independent shipping tracking and post-delivery exchange requests"
              : "يظهر كل طلب مقسماً حسب المتجر مع حالة شحن مستقلة وإمكانية الاستبدال بعد التوصيل"}
          </p>
        </div>
        <Link
          href="/shop"
          className="text-sm font-bold text-[#A45A45] hover:underline inline-flex items-center gap-1"
        >
          <span>{isEn ? "Continue Shopping" : "مواصلة التسوق"}</span>
          <ForwardArrow className="w-4 h-4" />
        </Link>
      </div>

      {newlyPlacedOrder && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 flex items-center gap-3 text-emerald-900">
          <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0" />
          <div>
            <p className="font-extrabold text-sm">
              {isEn
                ? `Order #${newlyPlacedOrder} confirmed and routed to stores!`
                : `تم تأكيد طلبك رقم ${newlyPlacedOrder} وتوزيعه على المتاجر!`}
            </p>
            <p className="text-xs mt-0.5">
              {isEn
                ? "You can track preparation and shipping per store right here."
                : "يمكنك متابعة تجهيز وشحن كل متجر بشكل مستقل من هنا."}
            </p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          <div className="h-64 rounded-3xl bg-stone-200 animate-pulse" />
          <div className="h-64 rounded-3xl bg-stone-200 animate-pulse" />
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white rounded-3xl border border-[#E6E0D6] p-12 text-center space-y-4">
          <Package className="w-10 h-10 text-stone-400 mx-auto" />
          <h2 className="text-xl font-extrabold">
            {isEn ? "No orders yet" : "لا توجد طلبات حتى الآن"}
          </h2>
          <p className="text-sm text-stone-500">
            {isEn
              ? "Start exploring the latest collections from Egyptian brands."
              : "ابدأ باكتشاف أحدث قطع المتاجر المصرية في الكتالوج."}
          </p>
          <Link
            href="/shop"
            className="inline-block px-6 py-3 rounded-full bg-[#141414] text-white text-sm font-bold"
          >
            {isEn ? "Browse Catalog" : "تصفح المتاجر"}
          </Link>
        </div>
      ) : (
        <div className="space-y-8">
          {orders.map((order) => {
            const hasShippedOrBeyond = order.vendorOrders.some((vo) =>
              BLOCKED_AFTER_SHIPPED_STATUSES.has(vo.status)
            );
            const hasCancellableSubOrder = order.vendorOrders.some((vo) =>
              CANCELLABLE_SUBORDER_STATUSES.has(vo.status)
            );
            const canCancelEntireOrder =
              order.status !== "CANCELLED" &&
              !hasShippedOrBeyond &&
              hasCancellableSubOrder;

            return (
              <section
                key={order.id}
                className="bg-white rounded-3xl border border-[#E6E0D6] overflow-hidden shadow-sm"
              >
              <div className="px-6 py-5 bg-[#FAF8F5] border-b border-[#E6E0D6] flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-extrabold text-base text-[#141414]">
                      {isEn
                        ? `Order #${order.orderNumber}`
                        : `طلب #${order.orderNumber}`}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-white border border-stone-200 text-xs font-bold">
                      {isEn
                        ? `${order.vendorOrders.length} store ${order.vendorOrders.length === 1 ? "shipment" : "shipments"}`
                        : `${order.vendorOrders.length} شحنات متجر`}
                    </span>
                    {order.promoCodeUsed && (
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                        {isEn
                          ? `Code ${order.promoCodeUsed}`
                          : `كود ${order.promoCodeUsed}`}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-stone-500">
                    {new Date(order.createdAt).toLocaleDateString(
                      isEn ? "en-US" : "ar-EG",
                      {
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      }
                    )}{" "}
                    · {getGovernorateLabel(order.governorate, locale)} —{" "}
                    {order.shippingAddress} ·{" "}
                    {localizeRecordLabel(
                      PAYMENT_METHOD_LABELS,
                      PAYMENT_METHOD_LABELS_EN,
                      order.paymentMethod,
                      locale
                    )}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1.5 text-[11px]">
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-extrabold ${
                        order.status === "COMPLETED"
                          ? "bg-emerald-100 text-emerald-800"
                          : order.status === "CANCELLED"
                          ? "bg-red-100 text-red-700"
                          : order.status === "CONFIRMED"
                          ? "bg-blue-100 text-blue-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {localizeRecordLabel(
                        ORDER_STATUS_LABELS,
                        ORDER_STATUS_LABELS_EN,
                        order.status,
                        locale
                      )}
                    </span>
                    {order.paymentMethod !== "COD" && (
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-bold ${
                          order.paymentVerificationStatus === "APPROVED"
                            ? "bg-emerald-100 text-emerald-800"
                            : order.paymentVerificationStatus === "REJECTED"
                            ? "bg-red-100 text-red-700"
                            : "bg-amber-100 text-amber-800"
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
                    {order.paymentScope !== "NONE" && (
                      <span className="text-stone-600 font-bold">
                        (
                        {localizeRecordLabel(
                          PAYMENT_SCOPE_LABELS,
                          PAYMENT_SCOPE_LABELS_EN,
                          order.paymentScope,
                          locale
                        )}
                        )
                      </span>
                    )}
                  </div>
                  {order.paymentVerificationStatus === "REJECTED" &&
                    order.paymentRejectionReason && (
                      <p className="text-xs font-bold text-red-700 mt-1">
                        {isEn
                          ? `Receipt rejection reason: ${order.paymentRejectionReason}`
                          : `سبب رفض الإيصال: ${order.paymentRejectionReason}`}
                      </p>
                    )}
                </div>

                <div className="text-end space-y-1.5">
                  <span className="text-xs text-stone-500 block">
                    {isEn ? "Order Total" : "إجمالي الطلب"}
                  </span>
                  <span className="text-lg font-extrabold text-[#141414] block">
                    {formatEGP(order.totalAmount, locale)}
                  </span>
                  {order.paidAmount > 0 && (
                    <span className="text-[11px] font-bold text-emerald-700 block">
                      {isEn ? "Paid by transfer: " : "مدفوع بالتحويل: "}
                      {formatEGP(order.paidAmount, locale)}
                    </span>
                  )}
                  <span className="text-[11px] font-bold text-stone-600 block">
                    {isEn ? "Due on delivery: " : "المطلوب عند الاستلام: "}
                    {formatEGP(order.remainingCodAmount, locale)}
                  </span>
                  {canCancelEntireOrder && (
                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={() =>
                        openCancelModal({
                          orderId: order.id,
                          orderNumber: order.orderNumber,
                          paidAmount: order.paidAmount,
                        })
                      }
                      className="mt-1 px-3.5 py-1.5 rounded-full border border-red-200 bg-red-50 text-red-700 text-xs font-extrabold hover:bg-red-600 hover:text-white transition inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>{isEn ? "Cancel Order" : "إلغاء الطلب"}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="divide-y divide-[#E6E0D6]">
                {order.vendorOrders.map((vo) => {
                  const currentStepIdx = VENDOR_ORDER_STEPS.indexOf(vo.status);
                  const storeName = localize(
                    vo.vendor.storeName,
                    vo.vendor.storeNameEn
                  );
                  const isSubOrderCancellable =
                    order.vendorOrders.length > 1 &&
                    CANCELLABLE_SUBORDER_STATUSES.has(vo.status);

                  return (
                    <div key={vo.id} className="p-6 space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <Link
                          href={`/brand/${encodeRouteSlug(vo.vendor.slug)}`}
                          className="flex items-center gap-3 group"
                        >
                          <img
                            src={vo.vendor.logoUrl}
                            alt={storeName}
                            className="w-10 h-10 rounded-xl border border-stone-200"
                          />
                          <div>
                            <h3 className="font-extrabold text-sm group-hover:text-[#A45A45]">
                              {storeName}
                            </h3>
                            <span className="text-xs text-stone-500">
                              {isEn ? "Items: " : "المنتجات: "}
                              {formatEGP(vo.subtotal, locale)} ·{" "}
                              {isEn ? "Shipping: " : "الشحن: "}
                              {vo.shippingFee === 0
                                ? isEn
                                  ? "Free"
                                  : "مجاني"
                                : formatEGP(vo.shippingFee, locale)}
                            </span>
                          </div>
                        </Link>

                        <div className="flex flex-wrap items-center gap-2">
                          {(vo.courierName || vo.trackingNumber) && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-stone-100 text-xs font-mono font-bold text-stone-700">
                              <Truck className="w-3.5 h-3.5 text-[#A45A45]" />
                              {vo.courierName
                                ? `${localizeRecordLabel(COURIER_LABELS, COURIER_LABELS_EN, vo.courierName, locale)} · `
                                : ""}
                              {vo.trackingNumber ?? ""}
                            </span>
                          )}
                          <span
                            className={`px-3 py-1 rounded-full text-xs font-extrabold ${
                              vo.status === "DELIVERED"
                                ? "bg-emerald-100 text-emerald-800"
                                : vo.status === "CANCELLED" ||
                                  vo.status === "RETURNED"
                                ? "bg-red-100 text-red-700"
                                : "bg-amber-100 text-amber-900"
                            }`}
                          >
                            {localizeRecordLabel(
                              VENDOR_ORDER_STATUS_LABELS,
                              VENDOR_ORDER_STATUS_LABELS_EN,
                              vo.status,
                              locale
                            )}
                          </span>
                          {vo.status === "SHIPPED" && (
                            <span className="px-2.5 py-1 rounded-full bg-stone-100 border border-stone-200 text-[11px] font-bold text-stone-600">
                              {isEn
                                ? "Shipped — cannot be cancelled"
                                : "تم الشحن — لا يمكن الإلغاء"}
                            </span>
                          )}
                          {isSubOrderCancellable && (
                            <button
                              suppressHydrationWarning
                              type="button"
                              onClick={() =>
                                openCancelModal({
                                  orderId: order.id,
                                  orderNumber: order.orderNumber,
                                  vendorOrderId: vo.id,
                                  storeName,
                                  paidAmount: 0,
                                })
                              }
                              className="px-3 py-1 rounded-full border border-red-200 bg-red-50 text-red-700 text-xs font-extrabold hover:bg-red-600 hover:text-white transition inline-flex items-center gap-1 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>
                                {isEn ? "Cancel Shipment" : "إلغاء الشحنة"}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>

                      {vo.status !== "CANCELLED" && vo.status !== "RETURNED" && (
                        <div className="grid grid-cols-5 gap-2 pt-1">
                          {VENDOR_ORDER_STEPS.map((step, idx) => {
                            const done = idx <= currentStepIdx;
                            return (
                              <div key={step} className="space-y-1.5">
                                <div
                                  className={`h-1.5 rounded-full transition-colors ${
                                    done ? "bg-[#141414]" : "bg-stone-200"
                                  }`}
                                />
                                <span
                                  className={`block text-[10px] sm:text-xs font-bold text-center ${
                                    done ? "text-[#141414]" : "text-stone-400"
                                  }`}
                                >
                                  {localizeRecordLabel(
                                    VENDOR_ORDER_STATUS_LABELS,
                                    VENDOR_ORDER_STATUS_LABELS_EN,
                                    step,
                                    locale
                                  )}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div className="space-y-3 pt-2">
                        {vo.items.map((item) => {
                          const productTitle = localize(
                            item.variant.product.title,
                            item.variant.product.titleEn
                          );
                          const img =
                            item.variant.images[0]?.imageUrl ??
                            item.variant.product.images[0]?.imageUrl ??
                            "/api/garment-svg?type=tee&color=%2318181B";
                          const latestReturn = item.returnRequests[0];

                          return (
                            <div
                              key={item.id}
                              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-3.5"
                            >
                              <div className="flex items-center gap-3.5 min-w-0">
                                <img
                                  src={img}
                                  alt={productTitle}
                                  className="w-14 h-16 rounded-xl object-cover border border-stone-200 shrink-0"
                                />
                                <div className="min-w-0">
                                  <Link
                                    href={`/product/${encodeRouteSlug(item.variant.product.slug)}`}
                                    className="font-bold text-sm hover:text-[#A45A45] line-clamp-1"
                                  >
                                    {productTitle}
                                  </Link>
                                  <p className="text-xs text-stone-500 mt-0.5">
                                    {isEn
                                      ? `Size ${item.variant.size} · Qty ${item.quantity} × ${formatEGP(item.unitPrice, locale)}`
                                      : `مقاس ${item.variant.size} · الكمية ${item.quantity} × ${formatEGP(item.unitPrice, locale)}`}
                                  </p>

                                  {latestReturn && (
                                    <div className="mt-1.5 inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-stone-200 text-[11px] font-bold">
                                      <RefreshCw className="w-3 h-3 text-[#A45A45]" />
                                      <span>
                                        {localizeRecordLabel(
                                          RETURN_TYPE_LABELS,
                                          RETURN_TYPE_LABELS_EN,
                                          latestReturn.type,
                                          locale
                                        )}
                                        {latestReturn.requestedSize
                                          ? isEn
                                            ? ` to ${latestReturn.requestedSize}`
                                            : ` إلى ${latestReturn.requestedSize}`
                                          : ""}
                                        :
                                      </span>
                                      <span
                                        className={
                                          latestReturn.status === "APPROVED" ||
                                          latestReturn.status === "COMPLETED"
                                            ? "text-emerald-700"
                                            : latestReturn.status === "REJECTED"
                                            ? "text-red-600"
                                            : "text-amber-700"
                                        }
                                      >
                                        {localizeRecordLabel(
                                          RETURN_STATUS_LABELS,
                                          RETURN_STATUS_LABELS_EN,
                                          latestReturn.status,
                                          locale
                                        )}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              </div>

                              {vo.status === "DELIVERED" && !latestReturn && (
                                <button
                                  suppressHydrationWarning
                                  type="button"
                                  onClick={() =>
                                    openReturnModal(vo.id, item, storeName)
                                  }
                                  className="px-4 py-2 rounded-full bg-white border border-[#141414] text-xs font-extrabold text-[#141414] hover:bg-[#141414] hover:text-white transition inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                  <span>
                                    {isEn
                                      ? "Request Exchange or Return"
                                      : "طلب استبدال أو استرجاع"}
                                  </span>
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
            );
          })}
        </div>
      )}

      {cancelTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? "Confirm Order Cancellation" : "تأكيد إلغاء الطلب"}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-5 shadow-2xl border border-stone-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-red-600" aria-hidden="true" />
                <h3 className="text-lg font-extrabold">
                  {cancelTarget.vendorOrderId
                    ? isEn
                      ? "Confirm Shipment Cancellation"
                      : "تأكيد إلغاء الشحنة"
                    : isEn
                    ? "Confirm Order Cancellation"
                    : "تأكيد إلغاء الطلب"}
                </h3>
              </div>
              <button
                suppressHydrationWarning
                type="button"
                aria-label={isEn ? "Close" : "إغلاق"}
                onClick={() => setCancelTarget(null)}
                className="p-2 rounded-full hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-3.5 text-xs space-y-1.5">
              <p className="font-extrabold text-[#141414]">
                {isEn
                  ? `Order #${cancelTarget.orderNumber}`
                  : `طلب #${cancelTarget.orderNumber}`}
                {cancelTarget.storeName ? ` · ${cancelTarget.storeName}` : ""}
              </p>
              <p className="text-stone-600">
                {isEn
                  ? "Reserved stock will be returned immediately. Cancellation cannot be undone."
                  : "سيتم إلغاء الطلب قبل الشحن وإرجاع القطع المحجوزة للمخزون فوراً ولا يمكن التراجع بعد التأكيد."}
              </p>
              {cancelTarget.paidAmount > 0 && (
                <p className="text-amber-800 font-bold">
                  {isEn
                    ? `Note: ${formatEGP(cancelTarget.paidAmount, locale)} paid via transfer will be reviewed by support for refund.`
                    : `ملحوظة: المبلغ المدفوع بالتحويل (${formatEGP(cancelTarget.paidAmount, locale)}) سيتم التنسيق لاسترداده عبر فريق مرسال.`}
                </p>
              )}
            </div>

            <form onSubmit={handleConfirmCancel} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-stone-600 block">
                  {isEn
                    ? "Cancellation Reason (optional)"
                    : "سبب الإلغاء (اختياري)"}
                </label>
                <textarea
                  suppressHydrationWarning
                  rows={2}
                  maxLength={300}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder={
                    isEn
                      ? "e.g., Changed my mind or ordered wrong size..."
                      : "مثال: تغيير الرأي أو اختيار مقاس مختلف..."
                  }
                  className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] p-3 text-sm focus:outline-none focus:border-[#141414]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  suppressHydrationWarning
                  type="submit"
                  disabled={cancellingOrder}
                  className="flex-1 py-3 rounded-full bg-red-600 text-white font-extrabold text-sm hover:bg-red-700 disabled:opacity-50 transition cursor-pointer"
                >
                  {cancellingOrder
                    ? isEn
                      ? "Cancelling..."
                      : "جاري الإلغاء..."
                    : isEn
                    ? "Confirm Cancel"
                    : "تأكيد الإلغاء"}
                </button>
                <button
                  suppressHydrationWarning
                  type="button"
                  onClick={() => setCancelTarget(null)}
                  className="px-5 py-3 rounded-full border border-[#E6E0D6] text-sm font-bold hover:border-[#141414] transition cursor-pointer"
                >
                  {isEn ? "Keep Order" : "تراجع"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modalTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? "Request Exchange or Return" : "طلب استبدال أو استرجاع"}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-5 shadow-2xl border border-stone-200">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">
                {isEn ? "Request Exchange or Return" : "طلب استبدال أو استرجاع"}
              </h3>
              <button
                suppressHydrationWarning
                type="button"
                aria-label={isEn ? "Close" : "إغلاق"}
                onClick={() => setModalTarget(null)}
                className="p-2 rounded-full hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-3.5 text-xs space-y-1">
              <p className="font-extrabold text-[#141414]">
                {localize(
                  modalTarget.orderItem.variant.product.title,
                  modalTarget.orderItem.variant.product.titleEn
                )}
              </p>
              <p className="text-stone-500">
                {isEn
                  ? `Store: ${modalTarget.brandName} · Current size: ${modalTarget.orderItem.variant.size}`
                  : `المتجر: ${modalTarget.brandName} · المقاس الحالي: ${modalTarget.orderItem.variant.size}`}
              </p>
            </div>

            <form onSubmit={handleSubmitReturn} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-stone-600 block">
                  {isEn ? "Request Type" : "نوع الطلب"}
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {(["EXCHANGE", "REFUND"] as ReturnType[]).map((typeOption) => (
                    <button
                      suppressHydrationWarning
                      key={typeOption}
                      type="button"
                      onClick={() => setReturnType(typeOption)}
                      className={`py-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                        returnType === typeOption
                          ? "bg-[#141414] text-white border-[#141414]"
                          : "bg-[#FAF8F5] text-stone-700 border-[#E6E0D6]"
                      }`}
                    >
                      {localizeRecordLabel(
                        RETURN_TYPE_LABELS,
                        RETURN_TYPE_LABELS_EN,
                        typeOption,
                        locale
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {returnType === "EXCHANGE" && (
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-stone-600 block">
                    {isEn
                      ? `Requested Size (replacing ${modalTarget.orderItem.variant.size})`
                      : `المقاس المطلوب بدلاً من ${modalTarget.orderItem.variant.size}`}
                  </label>
                  <select
                    suppressHydrationWarning
                    value={requestedSize}
                    onChange={(e) =>
                      setRequestedSize(e.target.value as ProductSize)
                    }
                    className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] px-3.5 py-2.5 text-sm font-bold"
                  >
                    {PRODUCT_SIZES.map((sz) => (
                      <option key={sz} value={sz}>
                        {sz}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-stone-600 block">
                  {isEn ? "Reason" : "سبب الطلب"}
                </label>
                <textarea
                  suppressHydrationWarning
                  rows={3}
                  required
                  minLength={5}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={
                    isEn
                      ? "e.g., Runs slightly snug and I need a size up..."
                      : "مثال: المقاس ضيق قليلاً وأحتاج مقاس أكبر..."
                  }
                  className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] p-3 text-sm focus:outline-none focus:border-[#141414]"
                />
              </div>

              <button
                suppressHydrationWarning
                type="submit"
                disabled={submittingReturn}
                className="w-full py-3.5 rounded-full bg-[#141414] text-white font-extrabold text-sm hover:bg-[#A45A45] disabled:opacity-50 transition cursor-pointer"
              >
                {submittingReturn
                  ? isEn
                    ? "Sending..."
                    : "جاري الإرسال..."
                  : isEn
                  ? "Submit Request to Store"
                  : "إرسال الطلب للمتجر"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function OrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-4">
          <div className="h-12 w-60 rounded-xl bg-stone-200 animate-pulse" />
          <div className="h-72 rounded-3xl bg-stone-200 animate-pulse" />
        </div>
      }
    >
      <OrdersContent />
    </Suspense>
  );
}
