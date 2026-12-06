import { NextRequest, NextResponse } from "next/server";

export class SafeDomainError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function parseJsonBody(
  request: NextRequest
): Promise<
  | { body: unknown; errorResponse?: never }
  | { body?: never; errorResponse: NextResponse }
> {
  try {
    const body = await request.json();
    return { body };
  } catch {
    return {
      errorResponse: NextResponse.json(
        { error: "صيغة البيانات المرسلة (JSON) غير صالحة" },
        { status: 400 }
      ),
    };
  }
}

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Verifies same-origin guarantees on mutating browser requests.
 * Requests without Origin/Referer (e.g. direct server/CLI callers) are allowed
 * unless Sec-Fetch-Site explicitly marks the request as cross-site.
 */
export function assertSameOrigin(request: Request): NextResponse | null {
  if (!MUTATING_METHODS.has(request.method.toUpperCase())) {
    return null;
  }

  const forbidden = () =>
    NextResponse.json(
      { error: "طلب مرفوض: تعارض في مصدر الطلب (CSRF Protection)" },
      { status: 403 }
    );

  const secFetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (secFetchSite === "cross-site") {
    return forbidden();
  }

  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const hostHeader = forwardedHost || request.headers.get("host")?.trim();
  let expectedHost = hostHeader?.toLowerCase() ?? "";
  if (!expectedHost && request.url) {
    try {
      expectedHost = new URL(request.url).host.toLowerCase();
    } catch {
      expectedHost = "";
    }
  }

  const allowedHosts = new Set<string>();
  if (expectedHost) {
    allowedHosts.add(expectedHost);
  }

  const normalizeEnvHost = (raw: string | undefined) => {
    const val = raw?.trim();
    if (!val) return;
    try {
      const url = val.includes("://") ? new URL(val) : new URL(`https://${val}`);
      if (url.host) {
        allowedHosts.add(url.host.toLowerCase());
      }
    } catch {
      // ignore invalid env host
    }
  };

  normalizeEnvHost(process.env.NEXT_PUBLIC_APP_URL);
  normalizeEnvHost(process.env.APP_BASE_URL);
  normalizeEnvHost(process.env.VERCEL_PROJECT_PRODUCTION_URL);
  normalizeEnvHost(process.env.VERCEL_URL);

  if (allowedHosts.size === 0) {
    return forbidden();
  }

  const origin = request.headers.get("origin")?.trim();
  if (origin !== undefined) {
    if (origin === "" || origin.toLowerCase() === "null") {
      return forbidden();
    }
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (!allowedHosts.has(originHost)) {
        return forbidden();
      }
      return null;
    } catch {
      return forbidden();
    }
  }

  const referer = request.headers.get("referer")?.trim();
  if (referer !== undefined) {
    try {
      const refererHost = new URL(referer).host.toLowerCase();
      if (!allowedHosts.has(refererHost)) {
        return forbidden();
      }
      return null;
    } catch {
      return forbidden();
    }
  }

  return null;
}
