import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { computeCartQuote } from "@/lib/checkout-engine";
import { cartQuoteSchema } from "@/lib/validations";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = cartQuoteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات السلة غير صالحة" },
        { status: 400 }
      );
    }

    const quote = await computeCartQuote(prisma, {
      items: parsed.data.items,
      governorate: parsed.data.governorate,
      promoCode: parsed.data.promoCode,
      locale: parsed.data.locale,
      strict: false,
    });

    return NextResponse.json(quote);
  } catch {
    return NextResponse.json(
      { error: "تعذر حساب تفاصيل السلة" },
      { status: 500 }
    );
  }
}
