import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { adminVendorUpdateSchema } from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";
import { issueAndSendVendorActivation } from "@/lib/vendor-activation";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireAdminSession();
    if (!auth.user) return auth.errorResponse;

    const { id } = await context.params;
    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;
    const parsed = adminVendorUpdateSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات التحديث غير صالحة" },
        { status: 400 }
      );
    }

    const existing = await prisma.vendor.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, mustSetPassword: true, isActive: true } },
      },
    });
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

    let activationEmailSent = false;
    if (
      existing.status !== "APPROVED" &&
      updated.status === "APPROVED" &&
      existing.user.mustSetPassword &&
      existing.user.isActive
    ) {
      const delivery = await issueAndSendVendorActivation({
        vendorId: updated.id,
        request,
      });
      activationEmailSent = delivery.ok;
      await recordAuditLog({
        actorId: auth.user.id,
        actorRole: auth.user.role,
        action: "ADMIN_VENDOR_ACTIVATION_SENT",
        targetType: "Vendor",
        targetId: updated.id,
        request,
        metadata: {
          storeName: updated.storeName,
          activationEmailSent,
        },
      });
    }

    await recordAuditLog({
      actorId: auth.user.id,
      actorRole: auth.user.role,
      action: "ADMIN_VENDOR_UPDATE",
      targetType: "Vendor",
      targetId: updated.id,
      request,
      metadata: {
        status: updated.status,
        isVerified: updated.isVerified,
        commissionRate: updated.commissionRate,
      },
    });

    return NextResponse.json({ vendor: updated, activationEmailSent });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحديث بيانات البراند" },
      { status: 500 }
    );
  }
}
