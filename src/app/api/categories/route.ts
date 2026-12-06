import { NextResponse, connection } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  await connection();
  try {
    const categories = await prisma.category.findMany({
      include: {
        parent: { select: { id: true, name: true, nameEn: true, slug: true } },
        children: { select: { id: true, name: true, nameEn: true, slug: true } },
        _count: { select: { products: true } },
      },
      orderBy: [{ parentId: "asc" }, { name: "asc" }],
    });

    return NextResponse.json(
      { categories },
      {
        headers: {
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { error: "تعذر تحميل الأقسام" },
      { status: 500 }
    );
  }
}
