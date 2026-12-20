// Same rows as the web's Discover (User-Panel/src/features/discover/shelves.ts); keep the two in step.
import type { ShelfOutfit } from "@/data/discover-shelves";
import { API_BASE_URL } from "@/lib/api/config";
import type { ApiMostDraped, ApiShowcaseBrand, ApiShowcaseProduct } from "./api";

/** One row of Discover: a title, a short line under it, and the pieces in it. */
export type Shelf = { id: string; title: string; sub: string; items: ShelfOutfit[] };

/** Discover shows at most this many rows, each with at least MIN pieces and at most MAX. */
export const MAX_SHELVES = 20;
const MIN = 4;
const MAX = 16;

type Brandish = { id: string; name: string; slug: string; logo: string; isVerified: boolean };

export function productToOutfit(p: ApiShowcaseProduct, b: Brandish): ShelfOutfit {
  return {
    id: p.id,
    title: p.title,
    brandId: b.id,
    brandName: b.name,
    brandLogo: b.logo,
    brandSlug: b.slug,
    isVerified: b.isVerified,
    price: Math.round(p.price || 0),
    originalPrice: p.originalPrice && p.originalPrice > p.price ? Math.round(p.originalPrice) : undefined,
    imageUrl: p.images[0] ?? "/logo-emblem.webp",
    category: p.category || "",
    occasion: p.occasions[0] ?? "",
    drapesCount: 0,
    likesCount: 0,
    sharesCount: 0,
    buyUrl: p.hasBuyLink ? `${API_BASE_URL}/brands/products/${p.id}/go` : "",
    colors: p.colors,
    sizes: p.sizes,
    fabric: p.fabric || "",
  };
}

type Entry = { o: ShelfOutfit; p?: ApiShowcaseProduct; order: number };

const titleCase = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

/** Most common values first, ignoring blanks; case-insensitive. */
function topValues(values: string[], n: number) {
  const counts = new Map<string, { label: string; n: number }>();
  for (const v of values) {
    const key = v.trim().toLowerCase();
    if (!key) continue;
    const cur = counts.get(key);
    counts.set(key, { label: cur?.label ?? v.trim(), n: (cur?.n ?? 0) + 1 });
  }
  return [...counts.values()].sort((a, b) => b.n - a.n).slice(0, n);
}

/**
 * Discover's rows, built only from what brands really published: trending, most draped, new, picks,
 * sale and price bands, then occasions, categories, colours and brands. A row that would have fewer
 * than four pieces is left out, so nothing looks empty.
 */
export function buildShelves({ outfits, showcase, mostDraped }: { outfits: ShelfOutfit[]; showcase: ApiShowcaseBrand[]; mostDraped: ApiMostDraped[] }): Shelf[] {
  // One entry per piece: feed posts first (they keep the newest-first order and like counts),
  // then catalog previews add the facts posts don't carry.
  const byId = new Map<string, Entry>();
  outfits.forEach((o, i) => byId.set(o.id, { o, order: i }));
  let order = outfits.length;
  for (const s of showcase) {
    const b: Brandish = { id: s.brand.id, name: s.brand.name, slug: s.brand.slug, logo: s.brand.logoUrl ?? "", isVerified: s.brand.isVerified };
    for (const p of s.products) {
      if (!p.images[0]) continue;
      const have = byId.get(p.id);
      if (have) have.p = p;
      else byId.set(p.id, { o: productToOutfit(p, b), p, order: order++ });
    }
  }
  const all = [...byId.values()].sort((a, b) => a.order - b.order);
  const shelves: Shelf[] = [];
  const used = new Set<string>();
  const add = (id: string, title: string, sub: string, list: Entry[] | ShelfOutfit[]) => {
    if (shelves.length >= MAX_SHELVES || used.has(id)) return;
    const items = (list as (Entry | ShelfOutfit)[]).map((x) => ("o" in x ? x.o : x)).slice(0, MAX);
    if (items.length < MIN) return;
    used.add(id);
    shelves.push({ id, title, sub, items });
  };

  const liked = all.filter((e) => e.o.likesCount > 0).sort((a, b) => b.o.likesCount - a.o.likesCount);
  add("trending", "Top outfits", "Most loved by shoppers right now", liked);

  add(
    "most-draped",
    "Most draped this week",
    "The pieces people tried on most",
    mostDraped.filter((m) => m.piece.images[0]).map((m) => ({ ...productToOutfit(m.piece, { id: m.brand.id, name: m.brand.name, slug: m.brand.slug, logo: m.brand.logo, isVerified: true }), drapesCount: m.drapes }))
  );

  const fresh = all.filter((e) => e.p?.newDrop);
  add("new", "New outfits", "Just landed from the brands", fresh.length >= MIN ? [...fresh, ...all.filter((e) => !e.p?.newDrop)] : all);
  add("picks", "Editor's picks", "Pieces the brands are proudest of", all.filter((e) => e.p?.featured));
  add("sale", "On sale", "Marked down from the original price", all.filter((e) => e.o.originalPrice && e.o.originalPrice > e.o.price));
  add("drape-ready", "Ready to drape", "Tap and see it on your own selfie", all.filter((e) => e.p?.isDrapeReady));
  add("under-999", "Under ₹999", "Easy on the wallet", all.filter((e) => e.o.price > 0 && e.o.price < 1000));
  add("under-2999", "₹1,000 – ₹2,999", "Everyday upgrades", all.filter((e) => e.o.price >= 1000 && e.o.price < 3000));
  add("premium", "₹3,000 – ₹9,999", "Worth the occasion", all.filter((e) => e.o.price >= 3000 && e.o.price < 10000));
  add("luxury", "Luxury edit", "₹10,000 and up", all.filter((e) => e.o.price >= 10000));

  for (const occ of topValues(all.flatMap((e) => e.p?.occasions ?? []), 4)) {
    add(`occ-${occ.label.toLowerCase()}`, `${titleCase(occ.label)} edit`, `Dressed for ${occ.label.toLowerCase()}`, all.filter((e) => e.p?.occasions.some((x) => x.toLowerCase() === occ.label.toLowerCase())));
  }
  for (const cat of topValues(all.map((e) => e.o.category), 6)) {
    add(`cat-${cat.label.toLowerCase()}`, titleCase(cat.label), `${cat.n} ${cat.n === 1 ? "piece" : "pieces"} to explore`, all.filter((e) => e.o.category.toLowerCase() === cat.label.toLowerCase()));
  }
  for (const col of topValues(all.flatMap((e) => e.o.colors ?? []), 2)) {
    add(`col-${col.label.toLowerCase()}`, `In ${col.label.toLowerCase()}`, "One colour, many ways", all.filter((e) => (e.o.colors ?? []).some((x) => x.toLowerCase() === col.label.toLowerCase())));
  }
  const bigBrands = [...showcase].sort((a, b) => b.products.length - a.products.length).slice(0, 4);
  for (const s of bigBrands) add(`brand-${s.brand.slug}`, `From ${s.brand.name}`, s.brand.category || "Shop the store", all.filter((e) => e.o.brandId === s.brand.id));

  return shelves;
}
