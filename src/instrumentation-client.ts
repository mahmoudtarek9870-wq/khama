import * as Sentry from "@sentry/nextjs";
import {
  SENTRY_DATA_COLLECTION,
  SENTRY_TRACES_SAMPLE_RATE,
  sanitizeSentryEvent,
  sanitizeSentryLog,
} from "@/lib/sentry-privacy";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN?.trim();

if (dsn) {
  Sentry.init({
    dsn,
    environment:
      process.env.NEXT_PUBLIC_VERCEL_ENV ||
      process.env.NODE_ENV ||
      "development",
    tracesSampleRate: SENTRY_TRACES_SAMPLE_RATE,
    dataCollection: SENTRY_DATA_COLLECTION,
    beforeSend: sanitizeSentryEvent,
    beforeSendLog: sanitizeSentryLog,
    transportOptions: {
      fetchOptions: { credentials: "omit" },
    },
  });
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
