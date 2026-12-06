import crypto from "node:crypto";
import type { Prisma } from "@prisma/client";
import { hashPassword, verifyPassword } from "@/lib/auth";

export interface AccountDeletionGuardrailInput {
  user: {
    id: string;
    role: string;
    passwordHash: string;
    mustSetPassword?: boolean;
    vendor: {
      id: string;
      status: string;
    } | null;
  };
  currentPassword: string;
  openCustomerOrdersCount: number;
  openVendorOrdersCount: number;
  unsettledLedgerCount: number;
}

export type AccountDeletionGuardrailResult =
  | { ok: true }
  | { ok: false; status: 403 | 409; error: string };

export const OPEN_ORDER_STATUSES = ["PENDING_CONFIRMATION", "CONFIRMED"] as const;
export const OPEN_VENDOR_ORDER_STATUSES = [
  "PENDING_CONFIRMATION",
  "CONFIRMED",
  "READY_FOR_PICKUP",
  "SHIPPED",
] as const;

export function evaluateAccountDeletionGuardrails(
  input: AccountDeletionGuardrailInput
): AccountDeletionGuardrailResult {
  const {
    user,
    currentPassword,
    openCustomerOrdersCount,
    openVendorOrdersCount,
    unsettledLedgerCount,
  } = input;

  if (user.role === "ADMIN") {
    return {
      ok: false,
      status: 403,
      error: "حسابات الإدارة محمية ولا يمكن حذفها ذاتياً",
    };
  }

  if (user.mustSetPassword) {
    return {
      ok: false,
      status: 403,
      error: "يرجى تعيين كلمة مرور لحسابك أولاً قبل طلب حذف الحساب",
    };
  }

  if (!verifyPassword(currentPassword, user.passwordHash)) {
    return {
      ok: false,
      status: 403,
      error: "كلمة المرور الحالية غير صحيحة",
    };
  }

  const hasBlockingVendorState =
    Boolean(user.vendor && (user.vendor.status === "APPROVED" || user.vendor.status === "PENDING")) ||
    openVendorOrdersCount > 0 ||
    unsettledLedgerCount > 0;

  if (user.role === "VENDOR" || hasBlockingVendorState) {
    return {
      ok: false,
      status: 409,
      error:
        "لا يمكن حذف حساب التاجر لوجود متجر نشط أو طلبات/مستحقات قيد التسوية. يرجى التواصل مع الدعم لإغلاق المتجر وتسوية الحساب أولاً.",
    };
  }

  if (openCustomerOrdersCount > 0) {
    return {
      ok: false,
      status: 409,
      error:
        "لا يمكن حذف الحساب حالياً لوجود طلبات جارية قيد التنفيذ أو الشحن. يمكنك الحذف فور اكتمال الطلبات أو إلغائها.",
    };
  }

  return { ok: true };
}

export async function anonymizeUserAccountInTx(
  tx: Prisma.TransactionClient,
  params: {
    userId: string;
    originalEmail: string;
    originalPhone: string;
  }
): Promise<{ anonymizedEmail: string }> {
  const { userId, originalEmail, originalPhone } = params;
  const anonymizedEmail = `deleted-${userId}@deleted.mersal.invalid`;
  const unmatchablePasswordHash = hashPassword(
    crypto.randomBytes(32).toString("hex")
  );

  await tx.user.update({
    where: { id: userId },
    data: {
      name: "Deleted Account",
      email: anonymizedEmail,
      phone: "",
      passwordHash: unmatchablePasswordHash,
      isActive: false,
      shoppingPreference: "ALL",
      googleId: null,
      emailVerifiedAt: null,
      phoneVerifiedAt: null,
      mustSetPassword: false,
      twoFactorEnabled: false,
      twoFactorSecretEnc: null,
      twoFactorBackupCodesJson: null,
      tokenVersion: { increment: 1 },
    },
  });

  await tx.wishlistItem.deleteMany({ where: { userId } });
  await tx.authToken.deleteMany({ where: { userId } });
  await tx.emailOtp.deleteMany({
    where: {
      OR: [{ userId }, { email: originalEmail }],
    },
  });

  if (originalPhone.trim()) {
    await tx.phoneOtp.deleteMany({
      where: {
        OR: [{ userId }, { phone: originalPhone }],
      },
    });
  } else {
    await tx.phoneOtp.deleteMany({ where: { userId } });
  }

  return { anonymizedEmail };
}
