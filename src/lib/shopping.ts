import { z } from "zod";
import type { ConceptItem } from "@/data/moodboards";
import type { GeneratedLook } from "./styleGeneration";

export const MAX_CANDIDATES = 3;
/** Search results to read per query; only MAX_CANDIDATES of them are scraped. */
export const SEARCH_LIMIT = 10;
export const MAX_ATTEMPTS = 2;
export const SHOPPING_TTL = 30 * 60 * 1000;
export const RETAILERS = [
  { domain: "nordstrom.com", name: "Nordstrom", product: /\/s\/[^/]+\/\d+/ },
  { domain: "ssense.com", name: "SSENSE", product: /\/product\// },
  { domain: "farfetch.com", name: "FARFETCH", product: /-item-\d+\.aspx/ },
  { domain: "uniqlo.com", name: "Uniqlo", product: /\/products\// },
  { domain: "jcrew.com", name: "J.Crew", product: /\/p\// },
  { domain: "everlane.com", name: "Everlane", product: /\/products\// },
  { domain: "cos.com", name: "COS", product: /\/product[./-]/ },
  { domain: "arket.com", name: "ARKET", product: /\/product[./-]/ },
  { domain: "net-a-porter.com", name: "NET-A-PORTER", product: /\/product\// },
  { domain: "mrporter.com", name: "MR PORTER", product: /\/product\// },
  { domain: "bloomingdales.com", name: "Bloomingdale’s", product: /\/shop\/product\// },
  { domain: "macys.com", name: "Macy’s", product: /\/shop\/product\// },
];
export function productRetailer(raw: string) {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
    return RETAILERS.find((r) => (url.hostname === r.domain || url.hostname === `www.${r.domain}`) && r.product.test(url.pathname)) ?? null;
  } catch { return null; }
}
export const shoppingInput = z.object({
  role: z.enum(["Inner layer", "Bottoms", "Shoes", "Accessories"]),
  description: z.string().trim().min(3).max(240).refine((s) => !/https?:|www\./i.test(s), "Clothing descriptions only"),
  preference: z.enum(["menswear", "womenswear"]),
  country: z.string().regex(/^[A-Z]{2}$/).optional(),
  budget: z.object({ maximum: z.number().positive().max(100000), currency: z.string().regex(/^[A-Z]{3}$/) }).optional(),
});
export type ShoppingInput = z.infer<typeof shoppingInput>;
export interface RealProduct {
  name: string; brand: string | null; retailer: string; image: string | null;
  price: number | null; currency: string | null; url: string; retrievedAt: string;
  role: ShoppingInput["role"]; explanation: string; score: number;
}
export interface ShoppingResponse {
  status: "success" | "no-match" | "error"; products: RealProduct[]; error?: string;
  usage: { credits: number; calls: number; complete: boolean }; blocked: string[]; retrievedAt: string;
}
export type ShoppingRecord = Omit<ShoppingResponse, "status"> & { status: ShoppingResponse["status"] | "loading"; attempts: number };
export function shoppingKey(look: GeneratedLook, item: ConceptItem, country?: string, budget?: ShoppingInput["budget"]) {
  return JSON.stringify([look.preference, look.styling, look.items.map((i) => [i.role, i.name]), item.role, item.name, country ?? "", budget ?? null]);
}
export function initialShoppingItems(items: ConceptItem[]) {
  return items.filter((i) => !i.owned).sort((a, b) => Number(Boolean(b.highlight)) - Number(Boolean(a.highlight))).slice(0, 2);
}
/** Just color + garment type ("burgundy shirt"); full AI descriptions are too specific for retailer search. */
export function searchTerms(input: ShoppingInput) {
  const wanted = words(input.description);
  const color = colors.flat().find((w) => has(wanted, w));
  const type = typeWord(wanted);
  return type ? [color, type].filter(Boolean).join(" ") : input.description;
}
export function shoppingQuery(input: ShoppingInput) {
  const department = input.preference === "menswear" ? "men" : "women";
  const sites = RETAILERS.map((r) => `site:${r.domain}`).join(" OR ");
  return `${department} ${searchTerms(input)} ${input.role === "Shoes" ? "shoes" : ""} ${input.budget ? `under ${input.budget.maximum} ${input.budget.currency}` : ""} ${input.country ?? ""} (${sites})`;
}
const groups = [
  ["shirt", "blouse", "button-up", "poplin"], ["polo"], ["knit", "sweater", "crewneck", "jumper", "cardigan", "turtleneck"],
  ["hoodie", "hooded", "sweatshirt"], ["tee", "t-shirt"], ["jacket", "blazer", "bomber"], ["coat", "overcoat", "trench"],
  ["trousers", "pants", "chinos"], ["jeans", "denim"], ["skirt"], ["shorts"], ["dress"],
  ["flats", "ballerina", "ballet"], ["loafers", "loafer"], ["sneakers", "trainers", "sneaker"], ["boots", "boot"], ["derbies", "derby"],
  ["sandals", "sandal"], ["belt"], ["scarf"], ["bag", "tote"], ["watch"], ["jewelry", "necklace", "earrings", "bracelet", "ring"],
];
const colors = [["ivory", "cream", "off-white", "ecru"], ["beige", "khaki", "sand"], ["black"], ["white"], ["grey", "gray", "charcoal"], ["navy"], ["blue"], ["brown", "tan", "camel"], ["green", "olive"], ["red", "burgundy", "wine", "maroon", "oxblood"], ["pink"], ["yellow"], ["purple"], ["orange"], ["silver"], ["gold"]];
/** Plain names the stylist must use for items, so every item name is searchable ("green turtleneck"). */
export const ITEM_COLORS = ["black", "white", "ivory", "cream", "beige", "khaki", "grey", "charcoal", "navy", "blue", "brown", "tan", "camel", "green", "olive", "red", "burgundy", "pink", "yellow", "purple", "orange", "silver", "gold"];
export const ITEM_TYPES = ["shirt", "polo", "t-shirt", "sweater", "cardigan", "turtleneck", "hoodie", "sweatshirt", "jacket", "blazer", "coat", "trousers", "chinos", "jeans", "shorts", "skirt", "dress", "loafers", "sneakers", "boots", "derbies", "sandals", "flats", "belt", "scarf", "bag", "watch", "necklace", "bracelet", "ring"];
/** Last-resort pick: a Google Shopping search for the piece, so a lookup never ends empty. */
export function googleShoppingLink(input: ShoppingInput): RealProduct {
  const q = `${input.preference === "menswear" ? "men's" : "women's"} ${searchTerms(input)}`;
  return { name: input.description, brand: null, retailer: "Google Shopping", image: null, price: null, currency: null, url: `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(q)}`, retrievedAt: new Date().toISOString(), role: input.role, explanation: "Search results for this piece", score: 0 };
}
const materials = ["cotton", "poplin", "wool", "cashmere", "linen", "leather", "suede", "silk", "denim"];
const shapes = ["wide", "straight", "slim", "fitted", "relaxed", "pointed", "cropped", "pleated", "ribbed"];
// Whole words (plural allowed) so "tailored" never reads as "red" or "bootcut" as "boot".
const has = (text: string, word: string) => new RegExp(`\\b${word}s?\\b`).test(text);
// "T-shirt" contains the word "shirt"; read it as "tee" so T-shirts never pass as shirts.
const words = (text: string) => text.toLowerCase().replace(/\bt-?shirts?\b/g, "tee");
// The garment type is the last type word in a description ("crewneck sweater" → "sweater").
function typeWord(text: string): string | undefined {
  let best: string | undefined, at = -1;
  for (const w of groups.flat()) for (const m of text.matchAll(new RegExp(`\\b${w}s?\\b`, "g"))) if ((m.index ?? -1) > at) { at = m.index ?? -1; best = w; }
  return best;
}
export function rankMatch(input: ShoppingInput, text: string, price: number | null, currency: string | null, requireColor = true) {
  const wanted = words(input.description), actual = words(text);
  const type = typeWord(wanted);
  const category = type ? groups.find((g) => g.includes(type)) : undefined;
  if (!type || !category || !category.some((w) => has(actual, w))) return null;
  if (input.preference === "menswear" && /\b(women'?s?|womenswear|ladies)\b/.test(actual)) return null;
  if (input.preference === "womenswear" && /\b(men'?s?|menswear)\b/.test(actual)) return null;
  // The exact type word ranks first ("sweater"); a related word ("crewneck" on a sweatshirt) ranks lower.
  const exact = has(actual, type);
  let score = exact ? 18 : 10;
  const matched: string[] = [exact ? "type" : "category"];
  // A requested color is required unless relaxed for the "always show one" fallback; a match ranks higher either way.
  const color = colors.find((g) => g.some((w) => has(wanted, w)));
  const colorOk = !color || color.some((w) => has(actual, w));
  if (!colorOk && requireColor) return null;
  if (color && colorOk) { score += 6; matched.push("color"); }
  for (const [words, weight, label] of [[materials, 3, "material"], [shapes, 4, "silhouette"]] as const) {
    const requested = words.filter((w) => wanted.includes(w));
    if (requested.some((w) => actual.includes(w))) { score += weight; matched.push(label); }
  }
  if (input.budget && price !== null && currency === input.budget.currency) {
    if (price > input.budget.maximum) return null;
    score += 2; matched.push("budget");
  }
  return { score, explanation: `Similar ${matched.join(", ")} to the ${input.role.toLowerCase()} in this look.` };
}