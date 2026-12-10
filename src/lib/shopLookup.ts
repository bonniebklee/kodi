import type { ConceptItem } from "@/data/moodboards";
import type { RealProduct, ShoppingInput, ShoppingResponse } from "./shopping";

export type ShopHit = RealProduct | { error: string };
type ShopFn = (args: { data: ShoppingInput }) => Promise<ShoppingResponse>;

// Store matches are cached in this browser (7 days) so a second tap is instant and spends no Firecrawl credits.
// Only successful matches are kept; "no match" and errors are not stored, so a retry is possible.
const SHOP_CACHE_KEY = "kodi.shopCache.v1";
const SHOP_CACHE_TTL = 7 * 24 * 60 * 60 * 1000;
const shopCacheId = (pref: string, p: ConceptItem) => JSON.stringify([pref, p.role, p.name.trim().toLowerCase()]);
export function readShopCache(pref: string, product: ConceptItem): RealProduct | null {
  try {
    const all = JSON.parse(localStorage.getItem(SHOP_CACHE_KEY) ?? "{}") as Record<string, { at: number; product: RealProduct }>;
    const entry = all[shopCacheId(pref, product)];
    return entry && Date.now() - entry.at < SHOP_CACHE_TTL ? entry.product : null;
  } catch { return null; }
}
function writeShopCache(pref: string, product: ConceptItem, hit: RealProduct) {
  try {
    const all = JSON.parse(localStorage.getItem(SHOP_CACHE_KEY) ?? "{}") as Record<string, { at: number; product: RealProduct }>;
    all[shopCacheId(pref, product)] = { at: Date.now(), product: hit };
    const keep = Object.entries(all).sort((a, b) => b[1].at - a[1].at).slice(0, 60);
    localStorage.setItem(SHOP_CACHE_KEY, JSON.stringify(Object.fromEntries(keep)));
  } catch { /* storage full or blocked: skip caching */ }
}

// One request per piece at a time: a prefetch started during generation is reused by the later "+" tap.
const inflight = new Map<string, Promise<ShopHit>>();
export function lookupShop(shopFn: ShopFn, pref: "menswear" | "womenswear", product: ConceptItem): Promise<ShopHit> {
  const cached = readShopCache(pref, product);
  if (cached) return Promise.resolve(cached);
  const id = shopCacheId(pref, product);
  const pending = inflight.get(id);
  if (pending) return pending;
  const request = Promise.resolve().then(() => shopFn({ data: { role: product.role as ShoppingInput["role"], description: product.name, preference: pref } }))
    .then((r): ShopHit => {
      const hit = r.status === "success" && r.products[0] ? r.products[0] : null;
      // The Google Shopping fallback is not cached, so the next tap tries the stores again.
      if (hit && hit.retailer !== "Google Shopping") writeShopCache(pref, product, hit);
      return hit ?? { error: r.error ?? "No store match for this piece yet." };
    })
    .catch((): ShopHit => ({ error: "Shopping connection interrupted." }))
    .finally(() => inflight.delete(id));
  inflight.set(id, request);
  return request;
}
