import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { TelegramService } from "@/lib/telegram";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "ADMIN") {
      return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
    }

    const { id } = await context.params;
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
      const single = await TelegramService.notifyVendorSubOrder(
        body.vendorOrderId
      );
      return NextResponse.json({ results: [single] });
    }

    const results = await TelegramService.notifyVendorsForOrder(order.id);
    return NextResponse.json({ results });
  } catch {
    return NextResponse.json(
      { error: "تعذر إعادة إرسال إشعار تليجرام" },
      { status: 500 }
    );
  }
}
