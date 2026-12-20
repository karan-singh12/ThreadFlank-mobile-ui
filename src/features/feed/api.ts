// Same client as the web (User-Panel/src/features/feed/api.ts).
import { apiRequest } from "@/lib/api/client";

/** One thing a brand made in its AI studio: a promo reel, a motion clip, or a piece shot on a model. */
export interface ApiFeedMedia {
  id: string;
  kind: "reel" | "clip" | "shoot";
  mediaType: "video" | "image";
  url: string;
  poster?: string;
  aspectRatio: string;
  title: string;
  /** A shoot on an AI model (false for a studio photo tool). */
  onModel?: boolean;
  at: string;
  brand: { id: string; name: string; slug: string; logoUrl: string | null; isVerified: boolean };
  /** The catalog piece it shows, while that piece is live. */
  piece?: { id: string; title: string; price: number; image: string };
}

export interface ApiFeedMediaPage {
  items: ApiFeedMedia[];
  /** Pass back as `before` for the next page; null at the end. */
  nextCursor: string | null;
}

export const feedApi = {
  /** Brands' finished reels, clips and model shoots, newest first. An older backend without the route gives an empty page. */
  async media(params: { before?: string | null; limit?: number; brandId?: string } = {}): Promise<ApiFeedMediaPage> {
    const q = new URLSearchParams();
    if (params.before) q.set("before", params.before);
    if (params.limit) q.set("limit", String(params.limit));
    if (params.brandId) q.set("brandId", params.brandId);
    const s = q.toString();
    try {
      return (await apiRequest<ApiFeedMediaPage>(`/feed/media${s ? `?${s}` : ""}`)).data ?? { items: [], nextCursor: null };
    } catch {
      return { items: [], nextCursor: null };
    }
  },
};
