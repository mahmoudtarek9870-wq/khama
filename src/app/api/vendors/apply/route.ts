import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { buildBrandAssetUrl } from "@/lib/garment-svg";
import { getDefaultCommissionRate } from "@/lib/constants";
import { vendorApplySchema } from "@/lib/validations";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = vendorApplySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات الطلب غير مكتملة" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const rawSlug = data.storeName
      .toLowerCase()
      .replace(/[^\w\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-");
    const slug = `${rawSlug || "brand"}-${crypto.randomUUID().slice(0, 5)}`;

    const email =
      data.email?.toLowerCase() ||
      `brand-${crypto.randomUUID().slice(0, 6)}@khama.eg`;

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      const existingVendor = await prisma.vendor.findUnique({
        where: { userId: existingUser.id },
      });
      if (existingVendor) {
        return NextResponse.json(
          { error: "يوجد طلب براند مسجل بهذا البريد الإلكتروني بالفعل" },
          { status: 409 }
        );
      }
    }

    const vendor = await prisma.$transaction(async (tx) => {
      const owner =
        existingUser ??
        (await tx.user.create({
          data: {
            name: data.ownerName || data.storeName,
            email,
            phone: data.phone,
            passwordHash: hashPassword("khama123"),
            role: "VENDOR",
          },
        }));

      if (existingUser && existingUser.role === "CUSTOMER") {
        await tx.user.update({
          where: { id: existingUser.id },
          data: { role: "VENDOR" },
        });
      }

      return tx.vendor.create({
        data: {
          userId: owner.id,
          storeName: data.storeName,
          slug,
          logoUrl: buildBrandAssetUrl({
            kind: "logo",
            name: data.storeName,
            bg: "#18181B",
            fg: "#FAF8F5",
          }),
          coverUrl: buildBrandAssetUrl({
            kind: "cover",
            name: data.storeName,
            subtitle: "EMERGING EGYPTIAN BRAND",
            bg: "#27272A",
            fg: "#FAF8F5",
          }),
          bio: data.bio,
          returnPolicy: data.returnPolicy,
          socialHandle: data.socialHandle,
          commissionRate: getDefaultCommissionRate(),
          telegramLinkToken: `khm_${crypto.randomBytes(8).toString("hex")}`,
          freeShippingThreshold: 1500,
          status: "PENDING",
          isVerified: false,
        },
      });
    });

    return NextResponse.json(
      {
        vendor: {
          id: vendor.id,
          storeName: vendor.storeName,
          slug: vendor.slug,
          status: vendor.status,
        },
        message: "تم استلام طلب انضمام براندك بنجاح! سيقوم فريق خامة بمراجعته قريباً.",
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "حدث خطأ أثناء إرسال الطلب، حاول مرة أخرى" },
      { status: 500 }
    );
  }
}
