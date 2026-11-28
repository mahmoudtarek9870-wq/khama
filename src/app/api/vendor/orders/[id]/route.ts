import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { vendorOrderUpdateSchema } from "@/lib/validations";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "VENDOR" || !user.vendor) {
      return NextResponse.json(
        { error: "غير مصرح بتحديث الطلب" },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const body = await request.json();
    const parsed = vendorOrderUpdateSchema.safeParse(body);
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
    if (existing.vendorId !== user.vendor.id) {
      return NextResponse.json(
        { error: "لا تملك صلاحية تعديل هذا الطلب" },
        { status: 403 }
      );
    }

    const updated = await prisma.vendorOrder.update({
      where: { id },
      data: {
        status: parsed.data.status,
        trackingNumber:
          parsed.data.trackingNumber !== undefined
            ? parsed.data.trackingNumber || null
            : existing.trackingNumber,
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
