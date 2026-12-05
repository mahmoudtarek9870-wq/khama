import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { TelegramService } from "@/lib/telegram";
import { recordAuditLog } from "@/lib/audit";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireAdminSession();
    if (!auth.user) return auth.errorResponse;

    const { id } = await context.params;
    const limitCheck = checkRateLimit({
      key: `resend-tg:${auth.user.id}:${getClientIp(request)}:${id}`,
      limit: 10,
      windowMs: 15 * 60 * 1000,
      message: "تم تجاوز الحد المسموح لإعادة إرسال إشعارات تليجرام",
    });
    if (limitCheck.response) return limitCheck.response;
    const body = (await request.json().catch(() => ({}))) as {
      vendorOrderId?: string;
    };

    const order = await prisma.order.findUnique({ where: { id } });
    if (!order) {
      return NextResponse.json({ error: "الطلب غير موجود" }, { status: 404 });
    }

    if (order.status === "PENDING_CONFIRMATION") {
      return NextResponse.json(
        { error: "لا يمكن إرسال إشعار للتجار قبل تأكيد الطلب" },
        { status: 400 }
      );
    }

    if (body.vendorOrderId) {
      const targetSubOrder = await prisma.vendorOrder.findFirst({
        where: { id: body.vendorOrderId, orderId: order.id },
        select: { id: true },
      });
      if (!targetSubOrder) {
        return NextResponse.json(
          { error: "الطلب الفرعي لا ينتمي إلى هذا الطلب" },
          { status: 404 }
        );
      }
      const single = await TelegramService.notifyVendorSubOrder(
        targetSubOrder.id
      );
      return NextResponse.json({ results: [single] });
    }

    const results = await TelegramService.notifyVendorsForOrder(order.id);
    await recordAuditLog({
      actorId: auth.user.id,
      actorRole: auth.user.role,
      action: "ADMIN_ORDER_RESEND_TELEGRAM",
      targetType: "Order",
      targetId: order.id,
      request,
      metadata: { orderNumber: order.orderNumber },
    });
    return NextResponse.json({ results });
  } catch {
    return NextResponse.json(
      { error: "تعذر إعادة إرسال إشعار تليجرام" },
      { status: 500 }
    );
  }
}
