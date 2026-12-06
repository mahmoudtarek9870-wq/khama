import crypto from "crypto";
import { prisma } from "./prisma";
import { GOVERNORATE_RATES, formatEGP } from "./constants";

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function getAppBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "") ||
    "http://localhost:3000"
  );
}

export interface TelegramNotifyResult {
  vendorOrderId: string;
  vendorId: string;
  storeName: string;
  ok: boolean;
  skipped?: boolean;
  error?: string;
}

export class TelegramService {
  static async sendRawMessage(
    chatId: string,
    htmlMessage: string
  ): Promise<{ ok: true } | { ok: false; error: string }> {
    const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
    if (!token) {
      return {
        ok: false,
        error: "TELEGRAM_BOT_TOKEN غير مُعدّ في متغيرات البيئة",
      };
    }

    try {
      const res = await fetch(
        `https://api.telegram.org/bot${token}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: chatId,
            text: htmlMessage,
            parse_mode: "HTML",
            disable_web_page_preview: true,
          }),
          signal: AbortSignal.timeout(8000),
        }
      );

      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        description?: string;
      } | null;

      if (!res.ok || !data?.ok) {
        return {
          ok: false,
          error:
            data?.description ||
            `فشل إرسال إشعار تليجرام (HTTP ${res.status})`,
        };
      }

      return { ok: true };
    } catch (err) {
      const rawMsg =
        err instanceof Error ? err.message : "خطأ غير متوقع في الاتصال بتليجرام";
      const safeMsg = rawMsg.replace(/bot[^/\s]+/gi, "bot[REDACTED]");
      return { ok: false, error: safeMsg };
    }
  }

  static formatSubOrderMessage(params: {
    storeName: string;
    orderNumber: string;
    subOrderId: string;
    orderDate: Date;
    governorate: string;
    shippingAddress: string;
    subtotal: number;
    items: Array<{
      productTitle: string;
      size: string;
      color: string;
      quantity: number;
      unitPrice: number;
    }>;
  }): string {
    const govLabel =
      GOVERNORATE_RATES[params.governorate]?.label ?? params.governorate;
    const dateStr = new Intl.DateTimeFormat("ar-EG", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(params.orderDate);
    const dashboardUrl = `${getAppBaseUrl()}/vendor`;

    const itemsLines = params.items
      .map(
        (item, idx) =>
          `${idx + 1}. <b>${escapeHtml(item.productTitle)}</b>\n   المقاس: ${escapeHtml(item.size)} | الكمية: ${item.quantity} (${escapeHtml(formatEGP(item.unitPrice * item.quantity))})`
      )
      .join("\n");

    return [
      `🛍️ <b>طلب مؤكد جديد — ${escapeHtml(params.storeName)}</b>`,
      ``,
      `📦 رقم الطلب الفرعي: <code>#${escapeHtml(params.subOrderId.slice(-8).toUpperCase())}</code> (طلب ${escapeHtml(params.orderNumber)})`,
      `🗓️ التاريخ: ${escapeHtml(dateStr)}`,
      `📍 منطقة التوصيل: ${escapeHtml(govLabel)} — ${escapeHtml(params.shippingAddress)}`,
      ``,
      `<b>القطع المطلوبة (متجر ${escapeHtml(params.storeName)} فقط):</b>`,
      itemsLines,
      ``,
      `💰 <b>إجمالي منتجات المتجر:</b> ${escapeHtml(formatEGP(params.subtotal))}`,
      ``,
      `👉 يرجى تجهيز الشحنة وتحديدها <b>«جاهز للاستلام»</b> من لوحة التاجر:`,
      `<a href="${escapeHtml(dashboardUrl)}">فتح لوحة التاجر (${escapeHtml(dashboardUrl)})</a>`,
    ].join("\n");
  }

  static async notifyVendorSubOrder(
    vendorOrderId: string
  ): Promise<TelegramNotifyResult> {
    const vo = await prisma.vendorOrder.findUnique({
      where: { id: vendorOrderId },
      include: {
        vendor: true,
        order: true,
        items: {
          include: {
            variant: {
              include: { product: { select: { title: true } } },
            },
          },
        },
      },
    });

    if (!vo) {
      return {
        vendorOrderId,
        vendorId: "",
        storeName: "",
        ok: false,
        error: "الطلب الفرعي غير موجود",
      };
    }

    // Strict Gate: Never notify vendors while pending confirmation
    if (
      vo.order.status === "PENDING_CONFIRMATION" ||
      vo.status === "PENDING_CONFIRMATION"
    ) {
      return {
        vendorOrderId: vo.id,
        vendorId: vo.vendorId,
        storeName: vo.vendor.storeName,
        ok: false,
        skipped: true,
        error: "الطلب ما زال بانتظار تأكيد الإدارة",
      };
    }

    if (!vo.vendor.telegramNotificationsEnabled) {
      const errMsg = "إشعارات تليجرام معطلة في إعدادات المتجر";
      await prisma.vendorOrder.update({
        where: { id: vo.id },
        data: { telegramLastError: errMsg },
      });
      return {
        vendorOrderId: vo.id,
        vendorId: vo.vendorId,
        storeName: vo.vendor.storeName,
        ok: false,
        skipped: true,
        error: errMsg,
      };
    }

    const chatId = vo.vendor.telegramChatId?.trim();
    if (!chatId) {
      const errMsg = "لم يقم التاجر بربط Telegram Chat ID بعد";
      await prisma.vendorOrder.update({
        where: { id: vo.id },
        data: { telegramLastError: errMsg },
      });
      return {
        vendorOrderId: vo.id,
        vendorId: vo.vendorId,
        storeName: vo.vendor.storeName,
        ok: false,
        skipped: true,
        error: errMsg,
      };
    }

    const message = TelegramService.formatSubOrderMessage({
      storeName: vo.vendor.storeName,
      orderNumber: vo.order.orderNumber,
      subOrderId: vo.id,
      orderDate: vo.order.createdAt,
      governorate: vo.order.governorate,
      shippingAddress: vo.order.shippingAddress,
      subtotal: vo.subtotal,
      items: vo.items.map((it) => ({
        productTitle: it.variant.product.title,
        size: it.variant.size,
        color: it.variant.colorName,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
      })),
    });

    const result = await TelegramService.sendRawMessage(chatId, message);
    if (!result.ok) {
      console.error(
        `[TelegramService] Failed notifying vendor ${vo.vendor.storeName} (${vo.id}):`,
        result.error
      );
      await prisma.vendorOrder.update({
        where: { id: vo.id },
        data: { telegramLastError: result.error },
      });
      return {
        vendorOrderId: vo.id,
        vendorId: vo.vendorId,
        storeName: vo.vendor.storeName,
        ok: false,
        error: result.error,
      };
    }

    await prisma.vendorOrder.update({
      where: { id: vo.id },
      data: {
        telegramNotifiedAt: new Date(),
        telegramLastError: null,
      },
    });

    return {
      vendorOrderId: vo.id,
      vendorId: vo.vendorId,
      storeName: vo.vendor.storeName,
      ok: true,
    };
  }

  static async notifyVendorsForOrder(
    orderId: string
  ): Promise<TelegramNotifyResult[]> {
    const subOrders = await prisma.vendorOrder.findMany({
      where: { orderId },
      select: { id: true },
    });

    const settled = await Promise.allSettled(
      subOrders.map((so) => TelegramService.notifyVendorSubOrder(so.id))
    );

    return settled.map((res, idx) =>
      res.status === "fulfilled"
        ? res.value
        : {
            vendorOrderId: subOrders[idx]!.id,
            vendorId: "",
            storeName: "",
            ok: false,
            error:
              res.reason instanceof Error
                ? res.reason.message
                : "خطأ غير متوقع",
          }
    );
  }

  static async ensureVendorLinkToken(vendorId: string): Promise<string> {
    const vendor = await prisma.vendor.findUnique({
      where: { id: vendorId },
      select: { id: true, telegramLinkToken: true },
    });
    if (vendor?.telegramLinkToken) return vendor.telegramLinkToken;

    const token = `khm_${crypto.randomBytes(8).toString("hex")}`;
    await prisma.vendor.update({
      where: { id: vendorId },
      data: { telegramLinkToken: token },
    });
    return token;
  }
}
