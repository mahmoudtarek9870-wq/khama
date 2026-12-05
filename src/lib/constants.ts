import type {
  CourierName,
  FitFeedback,
  LedgerEntryType,
  LedgerStatus,
  OrderStatus,
  PaymentMethod,
  PaymentScope,
  PaymentVerificationStatus,
  PayoutMethod,
  ProductSize,
  ReturnStatus,
  ReturnType,
  VendorOrderStatus,
  VendorStatus,
} from "@prisma/client";
import type { Locale } from "@/lib/i18n/types";

export type GovernorateKey =
  | "Cairo"
  | "Giza"
  | "Alexandria"
  | "Delta"
  | "UpperEgypt";

export const GOVERNORATES: ReadonlyArray<{
  key: GovernorateKey;
  label: string;
  labelEn: string;
  shippingFee: number;
}> = [
  { key: "Cairo", label: "القاهرة", labelEn: "Cairo", shippingFee: 60 },
  { key: "Giza", label: "الجيزة", labelEn: "Giza", shippingFee: 60 },
  {
    key: "Alexandria",
    label: "الإسكندرية",
    labelEn: "Alexandria",
    shippingFee: 70,
  },
  {
    key: "Delta",
    label: "محافظات الدلتا والقناة",
    labelEn: "Delta & Canal Governorates",
    shippingFee: 80,
  },
  {
    key: "UpperEgypt",
    label: "محافظات الصعيد والبحر الأحمر",
    labelEn: "Upper Egypt & Red Sea",
    shippingFee: 95,
  },
];

export const GOVERNORATE_RATES: Record<
  string,
  { label: string; labelEn: string; shippingFee: number }
> = Object.fromEntries(
  GOVERNORATES.map((g) => [
    g.key,
    { label: g.label, labelEn: g.labelEn, shippingFee: g.shippingFee },
  ])
);

export function getShippingFeeForGovernorate(gov: string): number {
  return GOVERNORATE_RATES[gov]?.shippingFee ?? 80;
}

export function getGovernorateLabel(gov: string, locale: Locale = "ar"): string {
  const entry = GOVERNORATE_RATES[gov];
  if (!entry) return gov;
  return locale === "en" ? entry.labelEn : entry.label;
}

export const PRODUCT_SIZES: ProductSize[] = [
  "XS",
  "S",
  "M",
  "L",
  "XL",
  "XXL",
];

export const VENDOR_STATUS_LABELS: Record<VendorStatus, string> = {
  PENDING: "قيد المراجعة",
  APPROVED: "متجر معتمد",
  SUSPENDED: "موقوف مؤقتاً",
};

export const VENDOR_ORDER_STATUS_LABELS: Record<VendorOrderStatus, string> = {
  PENDING_CONFIRMATION: "بانتظار التأكيد",
  CONFIRMED: "مؤكد - قيد التجهيز",
  READY_FOR_PICKUP: "جاهز للاستلام",
  SHIPPED: "تم الشحن",
  DELIVERED: "تم التوصيل",
  CANCELLED: "ملغي",
  RETURNED: "مرتجع",
};

export const VENDOR_ORDER_STEPS: VendorOrderStatus[] = [
  "PENDING_CONFIRMATION",
  "CONFIRMED",
  "READY_FOR_PICKUP",
  "SHIPPED",
  "DELIVERED",
];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING_CONFIRMATION: "بانتظار التأكيد",
  CONFIRMED: "مؤكد - قيد التجهيز",
  COMPLETED: "مكتمل",
  CANCELLED: "ملغي",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  COD: "الدفع عند الاستلام (COD)",
  INSTAPAY: "تحويل إنستا باي (InstaPay)",
  VODAFONE_CASH: "فودافون كاش (Vodafone Cash)",
  ONLINE: "الدفع الإلكتروني (معطل حالياً)",
};

export const PAYMENT_SCOPE_LABELS: Record<PaymentScope, string> = {
  NONE: "بدون تحويل مقدم (الدفع بالكامل عند الاستلام)",
  SHIPPING_DEPOSIT: "دفع عربون الشحن فقط والباقي عند الاستلام",
  FULL: "دفع كامل قيمة الطلب مقدماً",
};

export const PAYMENT_VERIFICATION_LABELS: Record<
  PaymentVerificationStatus,
  string
> = {
  NOT_REQUIRED: "غير مطلوب",
  PENDING_REVIEW: "بانتظار مراجعة الإيصال",
  APPROVED: "تم تأكيد التحويل",
  REJECTED: "تم رفض الإيصال",
};

export const COURIER_LABELS: Record<CourierName, string> = {
  BOSTA: "بوسطة (Bosta)",
  TURBO: "تربو (Turbo)",
  MYLERZ: "مايلرز (Mylerz)",
  SIDEUP: "سايد أب (SideUp)",
  OTHER: "شركة شحن أخرى",
};

export const PAYOUT_METHOD_LABELS: Record<PayoutMethod, string> = {
  INSTAPAY: "تحويل إنستا باي",
  BANK_TRANSFER: "تحويل بنكي",
  VODAFONE_CASH: "فودافون كاش",
  CASH: "نقدي (كاش)",
};

export const LEDGER_STATUS_LABELS: Record<LedgerStatus, string> = {
  UNSETTLED: "مستحق للتاجر",
  SETTLED: "تمت التسوية",
};

export const LEDGER_ENTRY_TYPE_LABELS: Record<LedgerEntryType, string> = {
  ORDER_DELIVERY: "مستحق توصيل طلب",
  ADJUSTMENT: "تسوية / خصم إضافي",
};

export const FIT_FEEDBACK_LABELS: Record<FitFeedback, string> = {
  RUNS_SMALL: "ضيق نسبياً — يُفضل مقاس أكبر",
  TRUE_TO_SIZE: "مضبوط تماماً على المقاس",
  RUNS_LARGE: "واسع نسبياً — يُفضل مقاس أصغر",
};

export const RETURN_TYPE_LABELS: Record<ReturnType, string> = {
  EXCHANGE: "استبدال مقاس / لون",
  REFUND: "استرجاع واسترداد",
};

export const RETURN_STATUS_LABELS: Record<ReturnStatus, string> = {
  PENDING: "قيد مراجعة المتجر",
  APPROVED: "تمت الموافقة",
  REJECTED: "مرفوض",
  COMPLETED: "مكتمل",
};

export const BODY_SHAPE_LABELS: Record<string, string> = {
  slim: "نحيف / ممشوق",
  athletic: "رياضي / متوسط",
  broad: "عريض الأكتاف / ممتلئ",
};

export const VENDOR_STATUS_LABELS_EN: Record<VendorStatus, string> = {
  PENDING: "Under Review",
  APPROVED: "Approved Store",
  SUSPENDED: "Temporarily Suspended",
};

export const VENDOR_ORDER_STATUS_LABELS_EN: Record<VendorOrderStatus, string> = {
  PENDING_CONFIRMATION: "Pending Confirmation",
  CONFIRMED: "Confirmed - Preparing",
  READY_FOR_PICKUP: "Ready for Pickup",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  RETURNED: "Returned",
};

export const ORDER_STATUS_LABELS_EN: Record<OrderStatus, string> = {
  PENDING_CONFIRMATION: "Pending Confirmation",
  CONFIRMED: "Confirmed - Preparing",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export const PAYMENT_METHOD_LABELS_EN: Record<PaymentMethod, string> = {
  COD: "Cash on Delivery (COD)",
  INSTAPAY: "InstaPay Transfer",
  VODAFONE_CASH: "Vodafone Cash",
  ONLINE: "Card / Online (Disabled)",
};

export const PAYMENT_SCOPE_LABELS_EN: Record<PaymentScope, string> = {
  NONE: "No Upfront Payment (Full COD)",
  SHIPPING_DEPOSIT: "Shipping Deposit Upfront + COD Remainder",
  FULL: "Full Order Paid Upfront",
};

export const PAYMENT_VERIFICATION_LABELS_EN: Record<
  PaymentVerificationStatus,
  string
> = {
  NOT_REQUIRED: "Not Required",
  PENDING_REVIEW: "Awaiting Receipt Review",
  APPROVED: "Transfer Verified",
  REJECTED: "Receipt Rejected",
};

export const COURIER_LABELS_EN: Record<CourierName, string> = {
  BOSTA: "Bosta",
  TURBO: "Turbo",
  MYLERZ: "Mylerz",
  SIDEUP: "SideUp",
  OTHER: "Other Courier",
};

export const PAYOUT_METHOD_LABELS_EN: Record<PayoutMethod, string> = {
  INSTAPAY: "InstaPay Transfer",
  BANK_TRANSFER: "Bank Transfer",
  VODAFONE_CASH: "Vodafone Cash",
  CASH: "Cash",
};

export const LEDGER_STATUS_LABELS_EN: Record<LedgerStatus, string> = {
  UNSETTLED: "Due to Vendor",
  SETTLED: "Settled",
};

export const LEDGER_ENTRY_TYPE_LABELS_EN: Record<LedgerEntryType, string> = {
  ORDER_DELIVERY: "Delivered Order Payout",
  ADJUSTMENT: "Adjustment / Fee",
};

export const FIT_FEEDBACK_LABELS_EN: Record<FitFeedback, string> = {
  RUNS_SMALL: "Runs Small — Size Up Recommended",
  TRUE_TO_SIZE: "True to Size",
  RUNS_LARGE: "Runs Large — Size Down Recommended",
};

export const RETURN_TYPE_LABELS_EN: Record<ReturnType, string> = {
  EXCHANGE: "Size / Variant Exchange",
  REFUND: "Return & Refund",
};

export const RETURN_STATUS_LABELS_EN: Record<ReturnStatus, string> = {
  PENDING: "Under Store Review",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  COMPLETED: "Completed",
};

export function localizeRecordLabel<T extends string>(
  arMap: Record<T, string>,
  enMap: Record<T, string>,
  key: T,
  locale: Locale = "ar"
): string {
  return locale === "en" ? enMap[key] ?? arMap[key] : arMap[key];
}

export function formatEGP(amount: number, locale: Locale = "ar"): string {
  const rounded = Math.round(amount * 100) / 100;
  const num = rounded.toLocaleString("en-US", {
    minimumFractionDigits: rounded % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return locale === "en" ? `EGP ${num}` : `${num} ج.م`;
}

export function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

export function isOnlineGatewaysEnabled(): boolean {
  return process.env.ENABLE_ONLINE_GATEWAYS === "true";
}

export function getDefaultCommissionRate(): number {
  const raw = Number(process.env.DEFAULT_COMMISSION_RATE);
  if (!Number.isFinite(raw) || raw < 0 || raw > 50) return 12;
  return roundMoney(raw);
}
