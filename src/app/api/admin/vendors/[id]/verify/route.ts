import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { adminVendorVerifySchema } from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";
import { canGrantVerifiedBadge } from "@/lib/vendor-verification";

async function handleVerifyToggle(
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

    const parsed = adminVendorVerifySchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "بيانات توثيق المتجر غير صالحة",
        },
        { status: 400 }
      );
    }

    const existing = await prisma.vendor.findUnique({
      where: { id },
      select: {
        id: true,
        storeName: true,
        status: true,
        isVerified: true,
        kycStatus: true,
        kycNationalIdFrontUrl: true,
      },
    });
    if (!existing) {
      return NextResponse.json({ error: "البراند غير موجود" }, { status: 404 });
    }

    if (parsed.data.isVerified) {
      const eligibility = canGrantVerifiedBadge(existing);
      if (!eligibility.ok) {
        return NextResponse.json({ error: eligibility.reason }, { status: 400 });
      }
    }

    const [updated, activeProductsCount] = await Promise.all([
      prisma.vendor.update({
        where: { id: existing.id },
        data: { isVerified: parsed.data.isVerified },
      }),
      prisma.product.count({
        where: {
          vendorId: existing.id,
          isActive: true,
          variants: { some: { stockQuantity: { gt: 0 } } },
        },
      }),
    ]);

    await recordAuditLog({
      actorId: auth.user.id,
      actorRole: auth.user.role,
      action: parsed.data.isVerified
        ? "ADMIN_VENDOR_VERIFIED"
        : "ADMIN_VENDOR_UNVERIFIED",
      targetType: "Vendor",
      targetId: updated.id,
      request,
      metadata: {
        storeName: updated.storeName,
        previousIsVerified: existing.isVerified,
        isVerified: updated.isVerified,
        kycStatus: existing.kycStatus,
        activeProductsCount,
      },
    });

    return NextResponse.json({
      vendor: updated,
      activeProductsCount,
    });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحديث حالة توثيق المتجر" },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return handleVerifyToggle(request, context);
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return handleVerifyToggle(request, context);
}
