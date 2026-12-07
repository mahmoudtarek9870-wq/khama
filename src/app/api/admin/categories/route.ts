import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/auth";
import { assertSameOrigin, parseJsonBody } from "@/lib/http";
import {
  adminCategoryCreateSchema,
  adminCategoryUpdateSchema,
} from "@/lib/validations";
import { recordAuditLog } from "@/lib/audit";

export async function POST(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireAdminSession();
    if (!auth.user) return auth.errorResponse;

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;
    const parsed = adminCategoryCreateSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات القسم غير صالحة" },
        { status: 400 }
      );
    }

    const existing = await prisma.category.findUnique({
      where: { slug: parsed.data.slug },
    });
    if (existing) {
      return NextResponse.json(
        { error: "يوجد قسم بنفس الرابط (Slug) بالفعل" },
        { status: 409 }
      );
    }

    const parentId = parsed.data.parentId?.trim() || null;
    if (parentId) {
      const parent = await prisma.category.findUnique({
        where: { id: parentId },
        select: { id: true },
      });
      if (!parent) {
        return NextResponse.json(
          { error: "القسم الرئيسي المحدد غير موجود" },
          { status: 400 }
        );
      }
    }

    const category = await prisma.category.create({
      data: {
        name: parsed.data.name,
        nameEn: parsed.data.nameEn ?? null,
        slug: parsed.data.slug,
        parentId,
      },
      include: {
        parent: { select: { id: true, name: true, nameEn: true } },
        _count: { select: { products: true } },
      },
    });

    await recordAuditLog({
      actorId: auth.user.id,
      actorRole: auth.user.role,
      action: "ADMIN_CATEGORY_CREATE",
      targetType: "Category",
      targetId: category.id,
      request,
      metadata: { name: category.name, slug: category.slug },
    });

    return NextResponse.json({ category }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "تعذر إضافة القسم" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireAdminSession();
    if (!auth.user) return auth.errorResponse;

    const json = await parseJsonBody(request);
    if (json.errorResponse) return json.errorResponse;
    const parsed = adminCategoryUpdateSchema.safeParse(json.body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات القسم غير صالحة" },
        { status: 400 }
      );
    }

    const { id, name, nameEn, slug, parentId } = parsed.data;
    const existing = await prisma.category.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "القسم غير موجود" }, { status: 404 });
    }

    if (parentId !== undefined && parentId !== null) {
      if (parentId === id) {
        return NextResponse.json(
          { error: "لا يمكن ربط القسم بنفسه كقسم رئيسي" },
          { status: 400 }
        );
      }
      const parent = await prisma.category.findUnique({
        where: { id: parentId },
        select: { id: true },
      });
      if (!parent) {
        return NextResponse.json(
          { error: "القسم الرئيسي المحدد غير موجود" },
          { status: 400 }
        );
      }
    }

    if (slug !== undefined) {
      const duplicate = await prisma.category.findFirst({
        where: { slug, id: { not: id } },
        select: { id: true },
      });
      if (duplicate) {
        return NextResponse.json(
          { error: "يوجد قسم بنفس الرابط (Slug) بالفعل" },
          { status: 409 }
        );
      }
    }

    const category = await prisma.category.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(nameEn !== undefined ? { nameEn } : {}),
        ...(slug !== undefined ? { slug } : {}),
        ...(parentId !== undefined ? { parentId } : {}),
      },
      include: {
        parent: { select: { id: true, name: true, nameEn: true } },
        _count: { select: { products: true } },
      },
    });

    await recordAuditLog({
      actorId: auth.user.id,
      actorRole: auth.user.role,
      action: "ADMIN_CATEGORY_UPDATE",
      targetType: "Category",
      targetId: category.id,
      request,
    });

    return NextResponse.json({ category });
  } catch {
    return NextResponse.json(
      { error: "تعذر تحديث بيانات القسم" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  try {
    const auth = await requireAdminSession();
    if (!auth.user) return auth.errorResponse;

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "معرف القسم مطلوب" }, { status: 400 });
    }

    const existing = await prisma.category.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "القسم غير موجود" }, { status: 404 });
    }

    const [productsCount, childrenCount] = await Promise.all([
      prisma.product.count({ where: { categoryId: id } }),
      prisma.category.count({ where: { parentId: id } }),
    ]);
    if (productsCount > 0) {
      return NextResponse.json(
        { error: "لا يمكن حذف قسم يحتوي على منتجات حالية" },
        { status: 409 }
      );
    }
    if (childrenCount > 0) {
      return NextResponse.json(
        { error: "لا يمكن حذف قسم رئيسي يحتوي على أقسام فرعية" },
        { status: 409 }
      );
    }

    await prisma.category.delete({ where: { id } });
    await recordAuditLog({
      actorId: auth.user.id,
      actorRole: auth.user.role,
      action: "ADMIN_CATEGORY_DELETE",
      targetType: "Category",
      targetId: id,
      request,
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "تعذر حذف القسم" },
      { status: 500 }
    );
  }
}
