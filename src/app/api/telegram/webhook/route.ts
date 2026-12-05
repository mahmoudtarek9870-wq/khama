import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { TelegramService } from "@/lib/telegram";

interface TelegramUpdate {
  message?: {
    chat?: { id?: number | string };
    text?: string;
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as
      | TelegramUpdate
      | null;
    const chatId = body?.message?.chat?.id;
    const text = body?.message?.text?.trim();

    if (!chatId || !text) {
      return NextResponse.json({ ok: true });
    }

    const chatIdStr = String(chatId);

    if (text.startsWith("/start")) {
      const parts = text.split(/\s+/);
      const token = parts[1]?.trim();

      if (token) {
        const vendor = await prisma.vendor.findUnique({
          where: { telegramLinkToken: token },
          select: { id: true, storeName: true },
        });

        if (vendor) {
          await prisma.vendor.update({
            where: { id: vendor.id },
            data: {
              telegramChatId: chatIdStr,
              telegramNotificationsEnabled: true,
            },
          });

          await TelegramService.sendRawMessage(
            chatIdStr,
            `✅ تم ربط متجر <b>${vendor.storeName}</b> بنجاح!\nستصلك إشعارات الطلبات المؤكدة هنا فوراً.\nمعرف المحادثة: <code>${chatIdStr}</code>`
          );
          return NextResponse.json({ ok: true, linkedVendorId: vendor.id });
        }
      }

      await TelegramService.sendRawMessage(
        chatIdStr,
        `👋 أهلاً بك في بوت إشعارات <b>مرسال (MERSAL)</b>.\nمعرف محادثتك هو:\n<code>${chatIdStr}</code>\nيمكنك نسخه ولصقه في إعدادات التاجر في لوحة التحكم أو إرسال /start مع رمز الربط الخاص بمتجرك.`
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true });
  }
}
