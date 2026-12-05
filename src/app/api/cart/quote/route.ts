import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { computeCartQuote } from "@/lib/checkout-engine";
import { parseJsonBody } from "@/lib/http";
import { cartQuoteSchema } from "@/lib/validations";

export async function POST(request: NextRequest) {
  try {
    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;
    const parsed = cartQuoteSchema.safeParse(json.body);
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

    // Redact internal merchant commission figures & promo IDs from public quote responses
    const sanitizedQuote = {
      ...quote,
      appliedPromoMeta: undefined,
      vendorGroups: quote.vendorGroups.map((g) => ({
        ...g,
        vendor: {
          ...g.vendor,
          commissionRate: 0,
        },
        commissionAmount: 0,
        netPayout: 0,
      })),
    };

    return NextResponse.json(sanitizedQuote);
  } catch {
    return NextResponse.json(
      { error: "تعذر حساب تفاصيل السلة" },
      { status: 500 }
    );
  }
}
