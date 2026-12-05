import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, setSessionCookie } from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { registerSchema } from "@/lib/validations";

export async function POST(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const ip = getClientIp(request);
    const limitCheck = checkRateLimit({
      key: `register:${ip}`,
      limit: 10,
      windowMs: 15 * 60 * 1000,
      message: "تم تجاوز الحد المسموح لتسجيل الحسابات. يرجى الانتظار والمحاولة لاحقاً",
    });
    if (limitCheck.response) return limitCheck.response;

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;

    const parsed = registerSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات التسجيل غير مكتملة" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        { error: "هذا البريد الإلكتروني مسجل بالفعل" },
        { status: 409 }
      );
    }

    const user = await prisma.user.create({
      data: {
        name: parsed.data.name,
        email,
        phone: parsed.data.phone,
        passwordHash: hashPassword(parsed.data.password),
        role: "CUSTOMER",
        shoppingPreference: parsed.data.shoppingPreference ?? "ALL",
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        shoppingPreference: true,
        tokenVersion: true,
      },
    });

    await setSessionCookie(user.id, user.tokenVersion);
    return NextResponse.json(
      {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
          shoppingPreference: user.shoppingPreference,
          vendor: null,
        },
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "تعذر إنشاء الحساب" },
      { status: 500 }
    );
  }
}
