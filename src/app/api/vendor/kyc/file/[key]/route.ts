import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuthenticatedUser } from "@/lib/auth";
import {
  readKycPrivateFile,
  readKycSidecarOwner,
  resolveSafeKycFile,
} from "@/lib/kyc-storage";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const auth = await requireAuthenticatedUser(
    "يجب تسجيل الدخول لعرض مستندات التوثيق"
  );
  if (!auth.user) return auth.errorResponse;

  const { key: rawKey } = await context.params;
  const resolved = resolveSafeKycFile(rawKey);
  if (!resolved) {
    return NextResponse.json(
      { error: "مفتاح مستند التوثيق غير صالح" },
      { status: 400 }
    );
  }

  let authorized = auth.user.role === "ADMIN";

  if (!authorized && auth.user.vendor) {
    const ownedRecord = await prisma.vendor.findFirst({
      where: {
        id: auth.user.vendor.id,
        OR: [
          { kycNationalIdFrontUrl: resolved.key },
          { kycNationalIdBackUrl: resolved.key },
          { kycCommercialRegUrl: resolved.key },
          { kycTaxCardUrl: resolved.key },
        ],
      },
      select: { id: true },
    });
    if (ownedRecord) {
      authorized = true;
    }
  }

  if (!authorized) {
    const sidecarOwner = await readKycSidecarOwner(resolved.key);
    if (
      sidecarOwner &&
      (sidecarOwner.ownerUserId === auth.user.id ||
        (auth.user.vendor && sidecarOwner.vendorId === auth.user.vendor.id))
    ) {
      authorized = true;
    }
  }

  if (!authorized) {
    return NextResponse.json(
      { error: "غير مصرح بالوصول إلى هذا المستند" },
      { status: 403 }
    );
  }

  const fileBuffer = await readKycPrivateFile(resolved.key);
  if (!fileBuffer) {
    return NextResponse.json(
      { error: "مستند التوثيق غير موجود" },
      { status: 404 }
    );
  }

  return new NextResponse(new Uint8Array(fileBuffer), {
    status: 200,
    headers: {
      "Content-Type": resolved.contentType,
      "Content-Disposition": `inline; filename="${resolved.key}"`,
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
    },
  });
}
