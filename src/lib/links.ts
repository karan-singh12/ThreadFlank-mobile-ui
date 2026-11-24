import { router, type Href } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { colors } from "@/theme";

/** Web paths that exist as screens in the app (the mobile routes mirror the web routes). */
const APP_PREFIXES = ["/discover", "/drape", "/wardrobe", "/saved", "/messages", "/events", "/profile", "/trending", "/stylist", "/post", "/look", "/notifications", "/credits", "/contact", "/legal", "/brands", "/creator", "/launch"];

/** Web paths whose app screen lives at a different path: /brands/x is a store (/brand/x), /campaigns/x an edit (/campaign/x). */
const REWRITES: [RegExp, string][] = [
  [/^\/brands\/(?!directory)([^/]+)$/, "/brand/$1"],
  [/^\/campaigns\/([^/]+)$/, "/campaign/$1"],
];

const ALIASES: Record<string, string> = {
  "/pricing": "/credits",
  "/terms": "/legal/terms",
  "/disclaimer": "/legal/disclaimer",
  "/privacy": "/legal/privacy",
};

/** Opens an in-app link from a notification or the API (e.g. "/events/abc?plan=1"); returns false if unknown. */
export function openAppLink(link: string | null | undefined) {
  if (!link) return false;
  const path = link.replace(/^https?:\/\/[^/]+/i, "");
  const [pathname] = path.split(/[?#]/);
  const alias = ALIASES[pathname];
  if (alias) {
    router.push(alias as Href);
    return true;
  }
  for (const [from, to] of REWRITES) {
    if (from.test(pathname)) {
      // Keep the query (e.g. ?inbox=1 opens the brand conversation).
      router.push((pathname.replace(from, to) + path.slice(pathname.length)) as Href);
      return true;
    }
  }
  if (APP_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    router.push(path as Href);
    return true;
  }
  return false;
}

/** Opens an external page (store links, product pages) in the in-app browser. */
export function openExternal(url: string) {
  return WebBrowser.openBrowserAsync(url, {
    toolbarColor: colors.canvas,
    controlsColor: colors.accentBright,
    presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
  }).catch(() => undefined);
}
