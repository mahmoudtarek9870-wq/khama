import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { adminVendorUpdateSchema } from "@/lib/validations";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "ADMIN") {
      return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
    }

    const { id } = await context.params;
    const body = await request.json();
    const parsed = adminVendorUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات التحديث غير صالحة" },
        { status: 400 }
      );
    }

    const existing = await prisma.vendor.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "البراند غير موجود" }, { status: 404 });
    }

    const updated = await prisma.vendor.update({
      where: { id },
      data: {
        ...(parsed.data.status !== undefined
          ? {
              status: parsed.data.status,
              isVerified:
                parsed.data.isVerified !== undefined
                  ? parsed.data.isVerified
                  : parsed.data.status === "APPROVED",
            }
          : {}),
        ...(parsed.data.commissionRate !== undefined
          ? { commissionRate: parsed.data.commissionRate }
          : {}),
        ...(parsed.data.isVerified !== undefined
          ? { isVerified: parsed.data.isVerified }
          : {}),
        ...(parsed.data.telegramChatId !== undefined
          ? {
              telegramChatId:
                parsed.data.telegramChatId && parsed.data.telegramChatId.trim()
                  ? parsed.data.telegramChatId.trim()
                  : null,
            }
          : {}),
        ...(parsed.data.telegramNotificationsEnabled !== undefined
          ? {
              telegramNotificationsEnabled:
                parsed.data.telegramNotificationsEnabled,
            }
          : {}),
      },
    });

    return NextResponse.json({ vendor: updated });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحديث بيانات البراند" },
      { status: 500 }
    );
  }
}
