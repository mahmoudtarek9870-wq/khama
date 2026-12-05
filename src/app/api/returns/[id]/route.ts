import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { updateReturnStatusSchema } from "@/lib/validations";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireRole(
      ["VENDOR", "ADMIN"],
      "غير مصرح لك بإدارة طلبات الاستبدال والاسترجاع"
    );
    if (!auth.user) return auth.errorResponse;
    const user = auth.user;

    const { id } = await context.params;
    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;
    const parsed = updateReturnStatusSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "حالة الطلب غير صالحة" },
        { status: 400 }
      );
    }

    const existing = await prisma.returnRequest.findUnique({
      where: { id },
      include: { vendorOrder: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "طلب الاستبدال غير موجود" },
        { status: 404 }
      );
    }

    if (
      user.role === "VENDOR" &&
      existing.vendorOrder.vendorId !== user.vendor?.id
    ) {
      return NextResponse.json(
        { error: "هذا الطلب لا يخص براندك" },
        { status: 403 }
      );
    }

    const updated = await prisma.returnRequest.update({
      where: { id },
      data: { status: parsed.data.status },
    });

    return NextResponse.json({ returnRequest: updated });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحديث حالة طلب الاستبدال" },
      { status: 500 }
    );
  }
}
