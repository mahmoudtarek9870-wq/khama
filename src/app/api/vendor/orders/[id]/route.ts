import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireVendorSession } from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { vendorOrderUpdateSchema } from "@/lib/validations";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireVendorSession();
    if (!auth.user) return auth.errorResponse;

    const { id } = await context.params;
    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;
    const parsed = vendorOrderUpdateSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات التحديث غير صالحة" },
        { status: 400 }
      );
    }

    const existing = await prisma.vendorOrder.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: "الطلب الفرعي غير موجود" },
        { status: 404 }
      );
    }
    if (existing.vendorId !== auth.vendor.id) {
      return NextResponse.json(
        { error: "لا تملك صلاحية تعديل هذا الطلب" },
        { status: 403 }
      );
    }

    if (existing.status === "PENDING_CONFIRMATION") {
      return NextResponse.json(
        { error: "الطلب ما زال بانتظار تأكيد الإدارة ولا يمكن تجهيزه حالياً" },
        { status: 403 }
      );
    }

    if (
      existing.status === "SHIPPED" ||
      existing.status === "DELIVERED" ||
      existing.status === "CANCELLED" ||
      existing.status === "RETURNED"
    ) {
      return NextResponse.json(
        { error: "لا يمكن تعديل شحنة تم شحنها أو تسليمها بالفعل" },
        { status: 400 }
      );
    }

    const updated = await prisma.vendorOrder.update({
      where: { id },
      data: {
        status: parsed.data.status,
        readyAt: existing.readyAt ?? new Date(),
      },
    });

    return NextResponse.json({ vendorOrder: updated });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحديث حالة الطلب" },
      { status: 500 }
    );
  }
}
