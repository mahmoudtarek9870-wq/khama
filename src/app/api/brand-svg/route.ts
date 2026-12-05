import { NextRequest } from "next/server";
import { renderBrandSvg } from "@/lib/garment-svg";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const kind = searchParams.get("kind") || "logo";
  const name = searchParams.get("name") || "KHAMA";
  const subtitle = searchParams.get("subtitle") || undefined;
  const bg = searchParams.get("bg") || undefined;
  const fg = searchParams.get("fg") || undefined;

  const svg = renderBrandSvg({ kind, name, subtitle, bg, fg });
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
