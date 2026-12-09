"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";

export function SentryProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
    if (!dsn) return; // not configured: send nothing
    Sentry.init({
      dsn,
      tracesSampleRate: 0.1,
      debug: false,
      // Clinical app: no user context is ever attached (Sentry does not send PII unless told to).
      beforeBreadcrumb(breadcrumb) {
        // Drop query strings from navigation/XHR breadcrumbs (they can carry patient ids or search text).
        if (breadcrumb.data?.url && typeof breadcrumb.data.url === "string") breadcrumb.data.url = breadcrumb.data.url.split("?")[0];
        if (breadcrumb.data?.to && typeof breadcrumb.data.to === "string") breadcrumb.data.to = breadcrumb.data.to.split("?")[0];
        return breadcrumb;
      },
    });
  }, []);

  return <>{children}</>;
}
