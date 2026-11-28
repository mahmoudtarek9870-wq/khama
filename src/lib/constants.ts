import type {
  FitFeedback,
  PaymentMethod,
  ProductSize,
  ReturnStatus,
  ReturnType,
  VendorOrderStatus,
  VendorStatus,
} from "@prisma/client";

export const GOVERNORATES = [
  { key: "Cairo", label: "القاهرة", shippingFee: 60 },
  { key: "Giza", label: "الجيزة", shippingFee: 60 },
  { key: "Alexandria", label: "الإسكندرية", shippingFee: 70 },
  { key: "Delta", label: "الدلتا ومدن القناة", shippingFee: 80 },
  { key: "UpperEgypt", label: "الصعيد وسيناء والبحر الأحمر", shippingFee: 95 },
] as const;

export type GovernorateKey = (typeof GOVERNORATES)[number]["key"];

export const SHIPPING_RATES: Record<string, number> = {
  Cairo: 60,
  Giza: 60,
  Alexandria: 70,
  Delta: 80,
  UpperEgypt: 95,
};

export const PRODUCT_SIZES: ProductSize[] = ["XS", "S", "M", "L", "XL", "XXL"];

export const VENDOR_ORDER_STATUS_LABELS: Record<VendorOrderStatus, string> = {
  PENDING: "قيد المراجعة",
  CONFIRMED: "تم التأكيد",
  PROCESSING: "جاري التجهيز",
  SHIPPED: "تم الشحن",
  DELIVERED: "تم التوصيل",
  CANCELLED: "ملغي",
};

export const VENDOR_ORDER_STEPS: VendorOrderStatus[] = [
  "PENDING",
  "CONFIRMED",
  "PROCESSING",
  "SHIPPED",
  "DELIVERED",
];

export const VENDOR_STATUS_LABELS: Record<VendorStatus, string> = {
  PENDING: "قيد المراجعة",
  APPROVED: "معتمد ونشط",
  SUSPENDED: "موقوف",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  COD: "الدفع عند الاستلام (COD)",
  INSTAPAY: "تحويل إنستاباي (InstaPay)",
  ONLINE: "بطاقة بنكية (أونلاين)",
};

export const FIT_FEEDBACK_LABELS: Record<FitFeedback, string> = {
  RUNS_SMALL: "أضيق من المعتاد",
  TRUE_TO_SIZE: "مظبوط بالملّي",
  RUNS_LARGE: "أوسع من المعتاد",
};

export const RETURN_TYPE_LABELS: Record<ReturnType, string> = {
  EXCHANGE: "استبدال مقاس",
  REFUND: "استرجاع واسترداد",
};

export const RETURN_STATUS_LABELS: Record<ReturnStatus, string> = {
  PENDING: "قيد المراجعة",
  APPROVED: "تمت الموافقة",
  REJECTED: "مرفوض",
  COMPLETED: "مكتمل",
};

export function formatEGP(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  return `${rounded.toLocaleString("en-US", {
    minimumFractionDigits: rounded % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })} ج.م`;
}

export function roundMoney(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function getGovernorateLabel(key: string): string {
  return GOVERNORATES.find((g) => g.key === key)?.label ?? key;
}

export function getShippingFeeForGovernorate(governorate: string): number {
  return SHIPPING_RATES[governorate] ?? 80;
}
