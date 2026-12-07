import type * as Sentry from "@sentry/nextjs";

type SentryInitOptions = NonNullable<Parameters<typeof Sentry.init>[0]>;
type SentryDataCollection = NonNullable<SentryInitOptions["dataCollection"]>;
type SentryErrorEvent = Parameters<
  NonNullable<SentryInitOptions["beforeSend"]>
>[0];
type SentryLogEvent = Parameters<
  NonNullable<SentryInitOptions["beforeSendLog"]>
>[0];

/**
 * Strict MERSAL privacy posture: disable automatic collection of user PII,
 * cookies, request/response headers, HTTP bodies, query params, DB bind values,
 * and local stack variables.
 */
export const SENTRY_DATA_COLLECTION: SentryDataCollection = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [],
  urlQueryParams: false,
  databaseQueryData: false,
  stackFrameVariables: false,
};

export const SENTRY_TRACES_SAMPLE_RATE =
  process.env.NODE_ENV === "development" ? 1.0 : 0.1;

const SENSITIVE_KEY_PATTERN =
  /pass(word)?|token|secret|cookie|authorization|auth|phone|email|kyc|national.?id|payout|receipt|iban|totp|otp|session|credential/i;

function scrubRecord(
  input: Record<string, unknown>,
  depth = 0
): Record<string, unknown> {
  if (depth > 4) return {};
  const cleaned: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(input)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      cleaned[key] = "[Filtered]";
    } else if (val && typeof val === "object" && !Array.isArray(val)) {
      cleaned[key] = scrubRecord(val as Record<string, unknown>, depth + 1);
    } else {
      cleaned[key] = val;
    }
  }
  return cleaned;
}

export function sanitizeSentryEvent(event: SentryErrorEvent): SentryErrorEvent {
  if ("user" in event) {
    delete event.user;
  }

  if (event.request) {
    delete event.request.cookies;
    delete event.request.headers;
    delete event.request.data;
    delete event.request.query_string;
    delete event.request.env;
  }

  if (event.extra) {
    event.extra = scrubRecord(event.extra);
  }

  if (event.contexts) {
    const cleanContexts: typeof event.contexts = {};
    for (const [ctxKey, ctxVal] of Object.entries(event.contexts)) {
      if (ctxVal && typeof ctxVal === "object") {
        cleanContexts[ctxKey] = scrubRecord(ctxVal as Record<string, unknown>);
      }
    }
    event.contexts = cleanContexts;
  }

  return event;
}

export function sanitizeSentryLog(log: SentryLogEvent): SentryLogEvent {
  if (log.attributes) {
    log.attributes = scrubRecord(
      log.attributes as Record<string, unknown>
    ) as SentryLogEvent["attributes"];
  }
  return log;
}
