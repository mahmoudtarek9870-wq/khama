import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isDemoSwitchEnabled, setSessionCookie } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/http";
import { demoSwitchSchema } from "@/lib/validations";

const DEMO_VENDOR_SELECT = {
  id: true,
  storeName: true,
  storeNameEn: true,
  slug: true,
  status: true,
  isVerified: true,
  commissionRate: true,
  freeShippingThreshold: true,
} as const;

export async function POST(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    if (!isDemoSwitchEnabled()) {
      return NextResponse.json(
        { error: "مبدّل الحسابات التجريبية معطّل في بيئة الإنتاج" },
        { status: 403 }
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "صيغة الطلب غير صالحة" },
        { status: 400 }
      );
    }

    const parsed = demoSwitchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "طلب تبديل الدور غير صالح" },
        { status: 400 }
      );
    }

    const { role, vendorSlug } = parsed.data;
    const userSelect = {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      shoppingPreference: true,
      isActive: true,
      tokenVersion: true,
      vendor: { select: DEMO_VENDOR_SELECT },
    } as const;

    let user = null;

    if (role === "CUSTOMER") {
      user =
        (await prisma.user.findUnique({
          where: { email: "customer@khama.eg" },
          select: userSelect,
        })) ??
        (await prisma.user.findFirst({
          where: { role: "CUSTOMER" },
          select: userSelect,
        }));
    } else if (role === "ADMIN") {
      user =
        (await prisma.user.findUnique({
          where: { email: "admin@khama.eg" },
          select: userSelect,
        })) ??
        (await prisma.user.findFirst({
          where: { role: "ADMIN" },
          select: userSelect,
        }));
    } else if (role === "VENDOR") {
      const targetSlug = vendorSlug || "cairo-street";
      const vendor =
        (await prisma.vendor.findUnique({
          where: { slug: targetSlug },
          select: {
            user: { select: userSelect },
          },
        })) ??
        (await prisma.vendor.findFirst({
          where: { status: "APPROVED" },
          select: {
            user: { select: userSelect },
          },
        }));
      user = vendor?.user ?? null;
    }

    if (!user || !user.isActive) {
      return NextResponse.json(
        { error: "لم يتم العثور على الحساب التجريبي المطلوب" },
        { status: 404 }
      );
    }

    await setSessionCookie(user.id, user.tokenVersion);

    return NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        vendor: user.vendor,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "تعذر تبديل الدور حالياً" },
      { status: 500 }
    );
  }
}
