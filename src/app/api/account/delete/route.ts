import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  clearSessionCookie,
  clearTwoFactorChallengeCookie,
  requireAuthenticatedUser,
} from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { recordAuditLog } from "@/lib/audit";
import { deleteAccountSchema } from "@/lib/validations";
import {
  anonymizeUserAccountInTx,
  evaluateAccountDeletionGuardrails,
  OPEN_ORDER_STATUSES,
  OPEN_VENDOR_ORDER_STATUSES,
} from "@/lib/account-deletion";

export async function POST(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireAuthenticatedUser(
      "يجب تسجيل الدخول أولاً لحذف الحساب"
    );
    if (!auth.user) return auth.errorResponse;
    const sessionUser = auth.user;

    const ip = getClientIp(request);
    const deleteLimit = checkRateLimit({
      key: `account-delete:${sessionUser.id}:${ip}`,
      limit: 5,
      windowMs: 15 * 60 * 1000,
      message: "تم تجاوز الحد المسموح لمحاولات حذف الحساب. يرجى الانتظار قليلاً",
    });
    if (deleteLimit.response) return deleteLimit.response;

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;

    const parsed = deleteAccountSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ??
            "يرجى إدخال كلمة المرور الحالية لتأكيد حذف الحساب",
        },
        { status: 400 }
      );
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: sessionUser.id },
      select: {
        id: true,
        role: true,
        email: true,
        phone: true,
        passwordHash: true,
        mustSetPassword: true,
        vendor: {
          select: {
            id: true,
            status: true,
          },
        },
      },
    });

    if (!dbUser) {
      return NextResponse.json(
        { error: "الحساب غير موجود" },
        { status: 404 }
      );
    }

    const [openCustomerOrdersCount, openVendorOrdersCount, unsettledLedgerCount] =
      await Promise.all([
        prisma.order.count({
          where: {
            customerId: dbUser.id,
            OR: [
              { status: { in: [...OPEN_ORDER_STATUSES] } },
              {
                vendorOrders: {
                  some: { status: { in: [...OPEN_VENDOR_ORDER_STATUSES] } },
                },
              },
            ],
          },
        }),
        dbUser.vendor
          ? prisma.vendorOrder.count({
              where: {
                vendorId: dbUser.vendor.id,
                status: { in: [...OPEN_VENDOR_ORDER_STATUSES] },
              },
            })
          : Promise.resolve(0),
        dbUser.vendor
          ? prisma.vendorLedgerEntry.count({
              where: {
                vendorId: dbUser.vendor.id,
                status: "UNSETTLED",
              },
            })
          : Promise.resolve(0),
      ]);

    const check = evaluateAccountDeletionGuardrails({
      user: dbUser,
      currentPassword: parsed.data.currentPassword,
      openCustomerOrdersCount,
      openVendorOrdersCount,
      unsettledLedgerCount,
    });

    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: check.status });
    }

    await prisma.$transaction(async (tx) => {
      await anonymizeUserAccountInTx(tx, {
        userId: dbUser.id,
        originalEmail: dbUser.email,
        originalPhone: dbUser.phone,
      });
    });

    await recordAuditLog({
      actorId: dbUser.id,
      actorRole: dbUser.role,
      action: "ACCOUNT_SELF_DELETED",
      targetType: "User",
      targetId: dbUser.id,
      request,
    });

    await clearSessionCookie();
    await clearTwoFactorChallengeCookie();

    return NextResponse.json({
      ok: true,
      message: "تم حذف الحساب وإخفاء البيانات الشخصية بنجاح",
    });
  } catch {
    return NextResponse.json(
      { error: "تعذر إتمام عملية حذف الحساب حالياً" },
      { status: 500 }
    );
  }
}
