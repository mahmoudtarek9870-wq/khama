import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { issueAndSendVendorActivation } from "@/lib/vendor-activation";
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
      key: `resend-activation:${auth.user.id}:${getClientIp(request)}:${id}`,
      limit: 5,
      windowMs: 15 * 60 * 1000,
      message: "تم تجاوز الحد المسموح لإعادة إرسال رابط التفعيل لهذا المتجر",
    });
    if (limitCheck.response) return limitCheck.response;

    const vendor = await prisma.vendor.findUnique({
      where: { id },
      select: {
        id: true,
        storeName: true,
        status: true,
        user: {
          select: {
            id: true,
            mustSetPassword: true,
            isActive: true,
          },
        },
      },
    });

    if (!vendor) {
      return NextResponse.json({ error: "المتجر غير موجود" }, { status: 404 });
    }
    if (vendor.status !== "APPROVED") {
      return NextResponse.json(
        { error: "يجب اعتماد المتجر أولاً قبل إرسال رابط التفعيل" },
        { status: 400 }
      );
    }
    if (!vendor.user.mustSetPassword) {
      return NextResponse.json(
        { error: "قام صاحب المتجر بتعيين كلمة المرور وتفعيل حسابه بالفعل" },
        { status: 400 }
      );
    }

    const delivery = await issueAndSendVendorActivation({
      vendorId: vendor.id,
      request,
    });

    await recordAuditLog({
      actorId: auth.user.id,
      actorRole: auth.user.role,
      action: "ADMIN_VENDOR_ACTIVATION_RESENT",
      targetType: "Vendor",
      targetId: vendor.id,
      request,
      metadata: { storeName: vendor.storeName, sent: delivery.ok },
    });

    return NextResponse.json({
      ok: true,
      sent: delivery.ok,
    });
  } catch {
    return NextResponse.json(
      { error: "تعذر إرسال رابط التفعيل حالياً" },
      { status: 500 }
    );
  }
}
