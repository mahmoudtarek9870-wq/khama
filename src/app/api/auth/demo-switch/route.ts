import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { setSessionCookie } from "@/lib/auth";
import { demoSwitchSchema } from "@/lib/validations";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = demoSwitchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "طلب تبديل الدور غير صالح" },
        { status: 400 }
      );
    }

    const { role, vendorSlug } = parsed.data;
    let user = null;

    if (role === "CUSTOMER") {
      user =
        (await prisma.user.findUnique({
          where: { email: "customer@khama.eg" },
          include: { vendor: true },
        })) ??
        (await prisma.user.findFirst({
          where: { role: "CUSTOMER" },
          include: { vendor: true },
        }));
    } else if (role === "ADMIN") {
      user =
        (await prisma.user.findUnique({
          where: { email: "admin@khama.eg" },
          include: { vendor: true },
        })) ??
        (await prisma.user.findFirst({
          where: { role: "ADMIN" },
          include: { vendor: true },
        }));
    } else if (role === "VENDOR") {
      const targetSlug = vendorSlug || "cairo-street";
      const vendor =
        (await prisma.vendor.findUnique({
          where: { slug: targetSlug },
          include: { user: { include: { vendor: true } } },
        })) ??
        (await prisma.vendor.findFirst({
          where: { status: "APPROVED" },
          include: { user: { include: { vendor: true } } },
        }));
      user = vendor?.user ?? null;
    }

    if (!user) {
      return NextResponse.json(
        { error: "لم يتم العثور على الحساب التجريبي المطلوب" },
        { status: 404 }
      );
    }

    await setSessionCookie(user.id);

    return NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        vendor: user.vendor
          ? {
              id: user.vendor.id,
              storeName: user.vendor.storeName,
              slug: user.vendor.slug,
              status: user.vendor.status,
              isVerified: user.vendor.isVerified,
              commissionRate: user.vendor.commissionRate,
              freeShippingThreshold: user.vendor.freeShippingThreshold,
            }
          : null,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "تعذر تبديل الدور حالياً" },
      { status: 500 }
    );
  }
}
