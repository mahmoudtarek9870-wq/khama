"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Package,
  RefreshCw,
  Truck,
  X,
  ArrowLeft,
} from "lucide-react";
import type {
  CourierName,
  OrderStatus,
  PaymentMethod,
  PaymentScope,
  ProductSize,
  PaymentVerificationStatus,
  ReturnStatus,
  ReturnType,
  VendorOrderStatus,
} from "@prisma/client";
import { useAuthCart } from "@/components/AuthCartProvider";
import {
  COURIER_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_SCOPE_LABELS,
  PAYMENT_VERIFICATION_LABELS,
  PRODUCT_SIZES,
  RETURN_STATUS_LABELS,
  RETURN_TYPE_LABELS,
  VENDOR_ORDER_STATUS_LABELS,
  VENDOR_ORDER_STEPS,
  formatEGP,
  getGovernorateLabel,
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
    slug: string;
    logoUrl: string;
    returnPolicy: string;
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

function OrdersContent() {
  const { user, switchDemoRole, showToast } = useAuthCart();
  const searchParams = useSearchParams();
  const newlyPlacedOrder = searchParams.get("new");

  const [orders, setOrders] = useState<MasterOrderDTO[]>([]);
  const [loading, setLoading] = useState(true);

  // Return/Exchange modal state
  const [modalTarget, setModalTarget] = useState<{
    vendorOrderId: string;
    orderItem: OrderItemDTO;
    brandName: string;
  } | null>(null);
  const [returnType, setReturnType] = useState<ReturnType>("EXCHANGE");
  const [requestedSize, setRequestedSize] = useState<ProductSize>("L");
  const [reason, setReason] = useState("");
  const [submittingReturn, setSubmittingReturn] = useState(false);

  const loadOrders = useCallback(async () => {
    await Promise.resolve();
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
  }, [user]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadOrders();
    }, 0);
    return () => clearTimeout(t);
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
        showToast(data.error || "تعذر إرسال الطلب", "error");
        return;
      }

      showToast("تم إرسال طلب الاستبدال/الاسترجاع إلى البراند بنجاح");
      setModalTarget(null);
      await loadOrders();
    } catch {
      showToast("حدث خطأ أثناء إرسال الطلب", "error");
    } finally {
      setSubmittingReturn(false);
    }
  };

  if (!user && !loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white rounded-3xl border border-[#E6E0D6] p-10 text-center space-y-4">
          <h1 className="text-2xl font-extrabold">سجّل دخولك لمتابعة طلباتك</h1>
          <p className="text-sm text-stone-500">
            يمكنك الدخول بحسابك أو تفعيل حساب المشتري التجريبي لاستعراض
            الطلبات الجاهزة.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button suppressHydrationWarning
              type="button"
              onClick={() => switchDemoRole("CUSTOMER")}
              className="px-6 py-3 rounded-full bg-[#141414] text-white text-sm font-bold cursor-pointer"
            >
              تفعيل المشتري التجريبي
            </button>
            <Link
              href="/auth"
              className="px-6 py-3 rounded-full border border-[#E6E0D6] text-sm font-bold"
            >
              تسجيل الدخول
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
            طلباتي وتتبع الشحنات
          </h1>
          <p className="text-sm text-stone-500 mt-1">
            يظهر كل طلب مقسماً حسب البراند مع حالة شحن مستقلة وإمكانية الاستبدال
            بعد التوصيل
          </p>
        </div>
        <Link
          href="/shop"
          className="text-sm font-bold text-[#A45A45] hover:underline inline-flex items-center gap-1"
        >
          <span>مواصلة التسوق</span>
          <ArrowLeft className="w-4 h-4" />
        </Link>
      </div>

      {newlyPlacedOrder && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 flex items-center gap-3 text-emerald-900">
          <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0" />
          <div>
            <p className="font-extrabold text-sm">
              تم تأكيد طلبك رقم {newlyPlacedOrder} وتوزيعه على البراندات!
            </p>
            <p className="text-xs mt-0.5">
              يمكنك متابعة تجهيز وشحن كل براند بشكل مستقل من هنا.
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
          <h2 className="text-xl font-extrabold">لا توجد طلبات حتى الآن</h2>
          <p className="text-sm text-stone-500">
            ابدأ باكتشاف أحدث قطع البراندات المصرية في الكتالوج.
          </p>
          <Link
            href="/shop"
            className="inline-block px-6 py-3 rounded-full bg-[#141414] text-white text-sm font-bold"
          >
            تصفح المتجر
          </Link>
        </div>
      ) : (
        <div className="space-y-8">
          {orders.map((order) => (
            <section
              key={order.id}
              className="bg-white rounded-3xl border border-[#E6E0D6] overflow-hidden shadow-sm"
            >
              {/* Master Order Header */}
              <div className="px-6 py-5 bg-[#FAF8F5] border-b border-[#E6E0D6] flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-extrabold text-base text-[#141414]">
                      طلب #{order.orderNumber}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-white border border-stone-200 text-xs font-bold">
                      {order.vendorOrders.length} شحنات براند
                    </span>
                    {order.promoCodeUsed && (
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                        كود {order.promoCodeUsed}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-stone-500">
                    {new Date(order.createdAt).toLocaleDateString("ar-EG", {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    })}{" "}
                    · {getGovernorateLabel(order.governorate)} —{" "}
                    {order.shippingAddress} ·{" "}
                    {PAYMENT_METHOD_LABELS[order.paymentMethod]}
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
                      {ORDER_STATUS_LABELS[order.status]}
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
                        {PAYMENT_VERIFICATION_LABELS[order.paymentVerificationStatus]}
                      </span>
                    )}
                    {order.paymentScope !== "NONE" && (
                      <span className="text-stone-600 font-bold">
                        ({PAYMENT_SCOPE_LABELS[order.paymentScope]})
                      </span>
                    )}
                  </div>
                  {order.paymentVerificationStatus === "REJECTED" &&
                    order.paymentRejectionReason && (
                      <p className="text-xs font-bold text-red-700 mt-1">
                        سبب رفض الإيصال: {order.paymentRejectionReason}
                      </p>
                    )}
                </div>

                <div className="text-left space-y-0.5">
                  <span className="text-xs text-stone-500 block">
                    إجمالي الطلب
                  </span>
                  <span className="text-lg font-extrabold text-[#141414] block">
                    {formatEGP(order.totalAmount)}
                  </span>
                  {order.paidAmount > 0 && (
                    <span className="text-[11px] font-bold text-emerald-700 block">
                      مدفوع بالتحويل: {formatEGP(order.paidAmount)}
                    </span>
                  )}
                  <span className="text-[11px] font-bold text-stone-600 block">
                    المطلوب عند الاستلام: {formatEGP(order.remainingCodAmount)}
                  </span>
                </div>
              </div>

              {/* Split Brand Sub-Orders */}
              <div className="divide-y divide-[#E6E0D6]">
                {order.vendorOrders.map((vo) => {
                  const currentStepIdx = VENDOR_ORDER_STEPS.indexOf(vo.status);

                  return (
                    <div key={vo.id} className="p-6 space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <Link
                          href={`/brand/${vo.vendor.slug}`}
                          className="flex items-center gap-3 group"
                        >
                          <img
                            src={vo.vendor.logoUrl}
                            alt={vo.vendor.storeName}
                            className="w-10 h-10 rounded-xl border border-stone-200"
                          />
                          <div>
                            <h3 className="font-extrabold text-sm group-hover:text-[#A45A45]">
                              {vo.vendor.storeName}
                            </h3>
                            <span className="text-xs text-stone-500">
                              المنتجات: {formatEGP(vo.subtotal)} · الشحن:{" "}
                              {vo.shippingFee === 0
                                ? "مجاني"
                                : formatEGP(vo.shippingFee)}
                            </span>
                          </div>
                        </Link>

                        <div className="flex flex-wrap items-center gap-2">
                          {(vo.courierName || vo.trackingNumber) && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-stone-100 text-xs font-mono font-bold text-stone-700">
                              <Truck className="w-3.5 h-3.5 text-[#A45A45]" />
                              {vo.courierName
                                ? `${COURIER_LABELS[vo.courierName]} · `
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
                            {VENDOR_ORDER_STATUS_LABELS[vo.status]}
                          </span>
                        </div>
                      </div>

                      {/* Independent Status Stepper */}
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
                                  {VENDOR_ORDER_STATUS_LABELS[step]}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Sub-Order Items */}
                      <div className="space-y-3 pt-2">
                        {vo.items.map((item) => {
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
                                  alt={item.variant.product.title}
                                  className="w-14 h-16 rounded-xl object-cover border border-stone-200 shrink-0"
                                />
                                <div className="min-w-0">
                                  <Link
                                    href={`/product/${item.variant.product.slug}`}
                                    className="font-bold text-sm hover:text-[#A45A45] line-clamp-1"
                                  >
                                    {item.variant.product.title}
                                  </Link>
                                  <p className="text-xs text-stone-500 mt-0.5">
                                    {item.variant.colorName} · مقاس{" "}
                                    {item.variant.size} · الكمية {item.quantity}{" "}
                                    × {formatEGP(item.unitPrice)}
                                  </p>

                                  {latestReturn && (
                                    <div className="mt-1.5 inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-stone-200 text-[11px] font-bold">
                                      <RefreshCw className="w-3 h-3 text-[#A45A45]" />
                                      <span>
                                        {RETURN_TYPE_LABELS[latestReturn.type]}
                                        {latestReturn.requestedSize
                                          ? ` إلى ${latestReturn.requestedSize}`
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
                                        {RETURN_STATUS_LABELS[latestReturn.status]}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              </div>

                              {vo.status === "DELIVERED" && !latestReturn && (
                                <button suppressHydrationWarning
                                  type="button"
                                  onClick={() =>
                                    openReturnModal(
                                      vo.id,
                                      item,
                                      vo.vendor.storeName
                                    )
                                  }
                                  className="px-4 py-2 rounded-full bg-white border border-[#141414] text-xs font-extrabold text-[#141414] hover:bg-[#141414] hover:text-white transition inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                  <span>طلب استبدال أو استرجاع</span>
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
          ))}
        </div>
      )}

      {/* Return / Exchange Modal */}
      {modalTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-5 shadow-2xl border border-stone-200">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">
                طلب استبدال أو استرجاع
              </h3>
              <button suppressHydrationWarning
                type="button"
                onClick={() => setModalTarget(null)}
                className="p-2 rounded-full hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-[#FAF8F5] border border-[#E6E0D6] p-3.5 text-xs space-y-1">
              <p className="font-extrabold text-[#141414]">
                {modalTarget.orderItem.variant.product.title}
              </p>
              <p className="text-stone-500">
                البراند: {modalTarget.brandName} · المقاس الحالي:{" "}
                {modalTarget.orderItem.variant.size} (
                {modalTarget.orderItem.variant.colorName})
              </p>
            </div>

            <form onSubmit={handleSubmitReturn} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-stone-600 block">
                  نوع الطلب
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {(["EXCHANGE", "REFUND"] as ReturnType[]).map((t) => (
                    <button suppressHydrationWarning
                      key={t}
                      type="button"
                      onClick={() => setReturnType(t)}
                      className={`py-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                        returnType === t
                          ? "bg-[#141414] text-white border-[#141414]"
                          : "bg-[#FAF8F5] text-stone-700 border-[#E6E0D6]"
                      }`}
                    >
                      {RETURN_TYPE_LABELS[t]}
                    </button>
                  ))}
                </div>
              </div>

              {returnType === "EXCHANGE" && (
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-stone-600 block">
                    المقاس المطلوب بدلاً من {modalTarget.orderItem.variant.size}
                  </label>
                  <select suppressHydrationWarning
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
                  سبب الطلب
                </label>
                <textarea suppressHydrationWarning
                  rows={3}
                  required
                  minLength={5}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="مثال: المقاس ضيق قليلاً وأحتاج مقاس أكبر..."
                  className="w-full rounded-xl border border-[#E6E0D6] bg-[#FAF8F5] p-3 text-sm focus:outline-none focus:border-[#141414]"
                />
              </div>

              <button suppressHydrationWarning
                type="submit"
                disabled={submittingReturn}
                className="w-full py-3.5 rounded-full bg-[#141414] text-white font-extrabold text-sm hover:bg-[#A45A45] disabled:opacity-50 transition cursor-pointer"
              >
                {submittingReturn ? "جاري الإرسال..." : "إرسال الطلب للبراند"}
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
