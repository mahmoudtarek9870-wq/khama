import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { vendorSettingsSchema } from "@/lib/validations";

export async function PATCH(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user || user.role !== "VENDOR" || !user.vendor) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
    }

    const body = await request.json();
    const parsed = vendorSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات الإعدادات غير صالحة" },
        { status: 400 }
      );
    }

    const updated = await prisma.vendor.update({
      where: { id: user.vendor.id },
      data: {
        storeNameEn:
          parsed.data.storeNameEn !== undefined
            ? parsed.data.storeNameEn
            : undefined,
        bio: parsed.data.bio,
        bioEn:
          parsed.data.bioEn !== undefined ? parsed.data.bioEn : undefined,
        returnPolicy: parsed.data.returnPolicy,
        returnPolicyEn:
          parsed.data.returnPolicyEn !== undefined
            ? parsed.data.returnPolicyEn
            : undefined,
        freeShippingThreshold:
          parsed.data.freeShippingThreshold === 0
            ? null
            : parsed.data.freeShippingThreshold ?? null,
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
      { error: "تعذر تحديث إعدادات المتجر" },
      { status: 500 }
    );
  }
}
