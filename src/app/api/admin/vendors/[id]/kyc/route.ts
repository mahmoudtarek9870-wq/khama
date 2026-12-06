import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { adminVendorKycReviewSchema } from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";
import {
  resolveAppBaseUrl,
  sendVendorKycStatusEmail,
} from "@/lib/mailer";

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

    const parsed = adminVendorKycReviewSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات مراجعة التوثيق غير صالحة" },
        { status: 400 }
      );
    }

    const existing = await prisma.vendor.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, name: true, email: true } },
      },
    });
    if (!existing) {
      return NextResponse.json({ error: "المتجر غير موجود" }, { status: 404 });
    }

    if (parsed.data.action === "APPROVE") {
      if (
        !existing.kycNationalIdFrontUrl ||
        !existing.pickupAddress ||
        !existing.payoutMethod ||
        !existing.payoutDestination
      ) {
        return NextResponse.json(
          {
            error:
              "لا يمكن اعتماد التوثيق قبل استكمال التاجر لبيانات الاستلام والتحصيل وصورة البطاقة",
          },
          { status: 400 }
        );
      }
    }

    const now = new Date();
    const isApprove = parsed.data.action === "APPROVE";

    const updated = await prisma.vendor.update({
      where: { id: existing.id },
      data: {
        kycStatus: isApprove ? "VERIFIED" : "REJECTED",
        kycReviewedAt: now,
        kycRejectionReason: isApprove ? null : parsed.data.reason,
        ...(isApprove ? { isVerified: true } : {}),
      },
    });

    await recordAuditLog({
      actorId: auth.user.id,
      actorRole: auth.user.role,
      action: isApprove ? "ADMIN_VENDOR_KYC_APPROVED" : "ADMIN_VENDOR_KYC_REJECTED",
      targetType: "Vendor",
      targetId: updated.id,
      request,
      metadata: {
        storeName: updated.storeName,
        kycStatus: updated.kycStatus,
        reason: isApprove ? null : parsed.data.reason,
      },
    });

    const mailRes = await sendVendorKycStatusEmail({
      to: existing.user.email,
      storeName: existing.storeName,
      ownerName: existing.founderName ?? existing.user.name,
      decision: parsed.data.action,
      reason: parsed.data.reason,
      portalUrl: `${resolveAppBaseUrl(request)}/vendor`,
    }).catch(() => ({ ok: false, provider: "error" }));

    return NextResponse.json({
      vendor: updated,
      emailSent: mailRes.ok,
    });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحديث حالة توثيق التاجر" },
      { status: 500 }
    );
  }
}
