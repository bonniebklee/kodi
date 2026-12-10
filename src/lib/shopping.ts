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
/** Color + garment type ("black boots"), optionally with the word before the type ("black chelsea boots"). */
export function searchTerms(input: ShoppingInput, withModifier = false) {
  const wanted = words(input.description);
  const color = colors.flat().find((w) => has(wanted, w));
  const type = typeWord(wanted);
  const modifier = withModifier && type ? modifierWord(wanted, type) : undefined;
  return type ? [color, modifier, type].filter(Boolean).join(" ") : input.description;
}
export function shoppingQuery(input: ShoppingInput, withModifier = false) {
  const department = input.preference === "menswear" ? "men" : "women";
  const sites = RETAILERS.map((r) => `site:${r.domain}`).join(" OR ");
  return `${department} ${searchTerms(input, withModifier)} ${input.role === "Shoes" ? "shoes" : ""} ${input.budget ? `under ${input.budget.maximum} ${input.budget.currency}` : ""} ${input.country ?? ""} (${sites})`;
}
const groups = [
  ["shirt", "blouse", "button-up", "poplin"], ["knit", "sweater", "crewneck", "jumper", "cardigan", "turtleneck"],
  ["hoodie", "hooded", "sweatshirt"], ["tee", "t-shirt"], ["trousers", "pants", "chinos"], ["jeans", "denim"], ["skirt"], ["shorts"],
  ["flats", "ballerina", "ballet"], ["loafers", "loafer"], ["sneakers", "trainers", "sneaker"], ["boots", "boot"],
  ["sandals", "sandal"], ["belt"], ["scarf"], ["bag", "tote"], ["jewelry", "necklace", "earrings"],
];
const colors = [["ivory", "cream", "off-white", "ecru"], ["black"], ["white"], ["grey", "gray", "charcoal"], ["navy"], ["blue"], ["brown", "tan", "camel"], ["green"], ["red", "burgundy", "wine", "maroon", "oxblood"], ["pink"]];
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
/** The word right before the garment type ("chelsea" in "leather chelsea boots"); none when it is a color. */
export function modifierWord(text: string, type: string): string | undefined {
  const tokens = text.split(/\s+/).map((t) => t.replace(/[^\w-]/g, "")).filter(Boolean);
  let at = -1;
  tokens.forEach((t, i) => { if (has(t, type)) at = i; });
  const before = at > 0 ? tokens[at - 1] : undefined;
  return before && !colors.flat().some((c) => has(before, c)) ? before : undefined;
}
export function rankMatch(input: ShoppingInput, text: string, price: number | null, currency: string | null) {
  const wanted = words(input.description), actual = words(text);
  const type = typeWord(wanted);
  const category = type ? groups.find((g) => g.includes(type)) : undefined;
  if (!type || !category || !(category.some((w) => has(actual, w)) || new RegExp(`\\w${type}s?\\b`).test(actual))) return null;
  if (input.preference === "menswear" && /\b(women'?s?|womenswear|ladies)\b/.test(actual)) return null;
  if (input.preference === "womenswear" && /\b(men'?s?|menswear)\b/.test(actual)) return null;
  // Type tiers: exact word "shirt" > a word ending in it "sweatshirt" > a related word "crewneck".
  const exact = has(actual, type), compound = !exact && new RegExp(`\\w${type}s?\\b`).test(actual);
  let score = exact ? 18 : compound ? 14 : 10;
  const matched: string[] = [exact ? "type" : "category"];
  // The word before the type ("chelsea" boots) outranks every type tier, so those results show first.
  const modifier = modifierWord(wanted, type);
  if (modifier && has(actual, modifier)) { score += 20; matched.push("style"); }
  // A requested color is required: a navy sweatshirt is not an ivory crewneck.
  const color = colors.find((g) => g.some((w) => has(wanted, w)));
  if (color && !color.some((w) => has(actual, w))) return null;
  if (color) { score += 6; matched.push("color"); }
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