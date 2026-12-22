import * as Sentry from "@sentry/react-native";

// Off without EXPO_PUBLIC_SENTRY_DSN. The app sends selfies, twins and garment photos, so events keep
// no request body, token, user details or long string (stray base64)
const MAX_STRING = 2000;
const SECRET_QUERY = /(token|key|secret|signature|password|code)/i;

type AnyRecord = Record<string, any>;

function truncate(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…[truncated]` : value;
  if (depth > 8 || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((v) => truncate(v, depth + 1));
  const out: AnyRecord = {};
  for (const [k, v] of Object.entries(value)) out[k] = truncate(v, depth + 1);
  return out;
}

function scrubUrl(url: unknown): unknown {
  if (typeof url !== "string" || !url.includes("?")) return url;
  const [path, query] = url.split("?", 2);
  const kept = query.split("&").filter((pair) => !SECRET_QUERY.test(pair.split("=")[0] ?? "")).join("&");
  return kept ? `${path}?${kept}` : path;
}

export function scrubEvent<T>(event: T): T {
  const e = event as AnyRecord;
  if (e.request) {
    delete e.request.data;
    delete e.request.cookies;
    delete e.request.headers;
    e.request.url = scrubUrl(e.request.url);
  }
  delete e.user;
  if (Array.isArray(e.breadcrumbs)) {
    for (const b of e.breadcrumbs) if (b?.data?.url) b.data.url = scrubUrl(b.data.url);
  }
  return truncate(e) as T;
}

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.EXPO_PUBLIC_SENTRY_ENVIRONMENT || (__DEV__ ? "development" : "production"),
    tracesSampleRate: 0.1,
    // This SDK line has no dataCollection option; PII stays off and beforeSend does the rest
    sendDefaultPii: false,
    beforeSend: scrubEvent,
    beforeBreadcrumb: (crumb) => (crumb.category === "console" ? null : crumb),
  });
}
