import { describe, expect, it, vi } from "vitest";
import { initialShoppingItems, ITEM_COLORS, ITEM_TYPES, MAX_ATTEMPTS, MAX_CANDIDATES, productRetailer, rankMatch, searchTerms, shoppingInput, shoppingKey, shoppingQuery } from "./shopping";
import { discoverProducts, parseProduct } from "./shopping.server";
import { looksFromPlan } from "./styleGeneration";

const input = { role: "Inner layer" as const, description: "ivory cotton poplin shirt", preference: "womenswear" as const };
const productUrl = "https://www.everlane.com/products/womens-poplin-shirt-ivory";
const doc = { metadata: { statusCode: 200, sourceURL: productUrl, "og:type": "product", "og:title": "Women's Ivory Cotton Poplin Shirt", "og:description": "Relaxed cotton poplin shirt", "og:price:amount": "85.00", "og:price:currency": "USD", "og:image:secure_url": "https://www.everlane.com/cdn/shop/files/shirt.jpg" } };
describe("shopping rules", () => {
  it("initially searches exactly two complementary roles, key additions first, never owned", () => {
    const items = [{ role: "Your piece" as const, name: "Jeans", owned: true, brand: null, price: null, shopUrl: null }, ...["Accessories", "Shoes", "Inner layer", "Bottoms"].map((role, i) => ({ role: role as "Shoes", name: role, owned: false, highlight: i === 1 || i === 2, brand: null, price: null, shopUrl: null }))];
    expect(initialShoppingItems(items).map((i) => i.role)).toEqual(["Shoes", "Inner layer"]);
  });
  it("limits each role to three candidates and two user attempts", () => { expect(MAX_CANDIDATES).toBe(3); expect(MAX_ATTEMPTS).toBe(2); });
  it("rejects search, category, home, Amazon and unsafe URLs", () => {
    for (const url of ["https://www.amazon.com/s?k=cream", "https://www.nordstrom.com/", "https://www.jcrew.com/buy/cream-shirts", "http://www.everlane.com/products/shirt", "https://www.everlane.com.evil.test/products/shirt", "https://user:password@www.everlane.com/products/shirt", "https://localhost/products/shirt"]) expect(productRetailer(url)).toBeNull();
    expect(productRetailer("https://www.nordstrom.com/s/cotton-shirt/123456")).toMatchObject({ name: "Nordstrom" });
    expect(productRetailer("https://www.ssense.com/en-us/women/product/brand/shirt/123")).toMatchObject({ name: "SSENSE" });
    expect(productRetailer("https://www.farfetch.com/shopping/women/brand-shirt-item-123.aspx")).toMatchObject({ name: "FARFETCH" });
  });
  it("rejects caller URLs rather than offering unrestricted fetch", () => { expect(shoppingInput.safeParse({ ...input, description: "https://private.test/product" }).success).toBe(false); });
  it("propagates clothing preference, budget and country into query", () => {
    const query = shoppingQuery({ ...input, country: "US", budget: { maximum: 100, currency: "USD" } });
    expect(query).toContain("women ivory shirt"); expect(query).toContain("under 100 USD"); expect(query).toContain("US");
    expect(shoppingQuery({ ...input, preference: "menswear" })).toContain("men ivory");
    expect(searchTerms({ ...input, description: "Fitted burgundy botanical-jacquard shirt" })).toBe("burgundy shirt");
    expect(searchTerms({ ...input, description: "Silver statement piece" })).toBe("Silver statement piece");
    expect(searchTerms({ ...input, description: "Relaxed black crewneck sweater" })).toBe("black sweater");
  });
  it("ranks matching color/material above retailer preference and rejects wrong category or over-budget", () => {
    const exact = rankMatch(input, "ivory cotton poplin shirt", 85, "USD");
    const less = rankMatch(input, "blue linen shirt", 85, "USD");
    expect(exact?.score ?? 0).toBeGreaterThan(less?.score ?? 0);
    expect(rankMatch(input, "ivory cotton trousers", 80, "USD")).toBeNull();
    expect(rankMatch({ ...input, budget: { maximum: 50, currency: "USD" } }, "ivory shirt", 85, "USD")).toBeNull();
  });
  it("requires a requested color and matches whole words only", () => {
    const knit = { ...input, description: "relaxed ivory fine-gauge crewneck" };
    expect(rankMatch(knit, "Relaxed Cloud 9 Terry Crewneck Sweatshirt navy multi", null, null)).toBeNull();
    expect(rankMatch(knit, "Cream merino crewneck sweater", null, null)).not.toBeNull();
    // "tailored" must not count as the color red, so a garnet shirt has no color requirement.
    expect(rankMatch({ ...input, description: "tailored deep garnet satin shirt" }, "black satin shirt", null, null)).not.toBeNull();
    expect(rankMatch({ ...input, description: "black boots" }, "black bootcut jeans", null, null)).toBeNull();
    const shirt = { ...input, preference: "menswear" as const, description: "Fitted burgundy botanical-jacquard shirt" };
    expect(rankMatch(shirt, "Men's '47 Burgundy Washington Commanders Super Rival T-Shirt", null, null)).toBeNull();
    expect(rankMatch(shirt, "Burgundy jacquard button-up shirt", null, null)).not.toBeNull();
    expect(rankMatch({ ...input, description: "white t-shirt" }, "Supima white t-shirt", null, null)).not.toBeNull();
    expect(rankMatch({ ...input, description: "off-white poplin shirt" }, "off-white shirt", null, null)).not.toBeNull();
  });
  it("ranks the exact garment word above a related one and scrapes exact matches first", async () => {
    const knit = { ...input, preference: "menswear" as const, description: "Relaxed black crewneck sweater" };
    const exact = rankMatch(knit, "Black merino crewneck sweater", null, null), related = rankMatch(knit, "Black Training 90s Crewneck Sweatshirt", null, null);
    expect(exact?.score ?? 0).toBeGreaterThan(related?.score ?? 0);
    const item = "https://www.everlane.com/products/knit-";
    const transport = vi.fn(async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      if (body.query) return new Response(JSON.stringify({ success: true, creditsUsed: 2, data: { web: [{ url: `${item}sweatshirt`, title: "Black crewneck sweatshirt" }, ...[1, 2, 3].map((i) => ({ url: `${item}${i}`, title: "Black crewneck sweater" }))] } }));
      return new Response(JSON.stringify({ success: true, creditsUsed: 1, data: { metadata: { statusCode: 200, sourceURL: JSON.parse(String(init?.body)).url, "og:type": "product", "og:title": "Black crewneck sweater" } } }));
    }) as unknown as typeof fetch;
    await discoverProducts(knit, "test", transport);
    const scraped = vi.mocked(transport).mock.calls.filter(([url]) => String(url).endsWith("/scrape")).map(([, init]) => JSON.parse(String(init?.body)).url);
    expect(scraped).toHaveLength(3); expect(scraped).not.toContain(`${item}sweatshirt`);
  });
  it("ranks wrong-color search results last and scrapes the best three in parallel", async () => {
    const item = "https://www.everlane.com/products/item-";
    let open = 0, peak = 0;
    const transport = vi.fn(async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      if (body.query) return new Response(JSON.stringify({ success: true, creditsUsed: 2, data: { web: [{ url: `${item}a`, title: "Navy poplin shirt" }, { url: `${item}b`, title: "Ivory poplin shirt" }, { url: `${item}c`, title: "Ecru poplin shirt" }, { url: `${item}d`, title: "Ivory cotton poplin shirt" }] } }));
      open++; peak = Math.max(peak, open); await new Promise((r) => setTimeout(r, 10)); open--;
      return new Response(JSON.stringify({ success: true, creditsUsed: 1, data: doc }));
    }) as unknown as typeof fetch;
    const result = await discoverProducts(input, "test", transport);
    const scraped = vi.mocked(transport).mock.calls.filter(([url]) => String(url).endsWith("/scrape")).map(([, init]) => JSON.parse(String(init?.body)).url);
    expect(scraped).not.toContain(`${item}a`);
    expect(scraped).toHaveLength(3);
    expect(peak).toBe(3);
    expect(result.products).toHaveLength(3);
  });
  it("retains verified page fields together and never invents unknown prices", () => {
    expect(parseProduct(input, productUrl, doc)).toMatchObject({ name: "Women's Ivory Cotton Poplin Shirt", price: 85, currency: "USD", role: "Inner layer", url: productUrl, image: doc.metadata["og:image:secure_url"] });
    expect(parseProduct(input, productUrl, { metadata: { "og:type": "product", "og:title": "Ivory Shirt" } })?.price).toBeNull();
    expect(parseProduct(input, productUrl, { metadata: { ...doc.metadata, "og:price:amount": "0" } })?.price).toBeNull();
    expect(parseProduct(input, productUrl, { metadata: { "og:title": "Ivory Shirt" } })).toBeNull();
  });
  it("keys results by outfit, preference, budget and country", () => {
    const look = looksFromPlan({ presentation: "studio", looks: [{ tier: "safe", shift: "", name: "A", explanation: "A", styling: "Ivory shirt", items: [{ role: "Inner layer", name: input.description, highlight: true }, { role: "Shoes", name: "Black flats", highlight: true }] }] }, "Jeans", "owned", "womenswear")[0];
    if (!look) throw new Error("Missing test look");
    const item = look.items[1];
    if (!item) throw new Error("Missing test item");
    expect(shoppingKey(look, item)).not.toBe(shoppingKey({ ...look, preference: "menswear" }, item));
    expect(shoppingKey(look, item)).not.toBe(shoppingKey({ ...look, styling: "Black shirt" }, item));
    expect(shoppingKey(look, item)).not.toBe(shoppingKey(look, item, "GB"));
    expect(shoppingKey(look, item)).not.toBe(shoppingKey(look, item, undefined, { maximum: 50, currency: "USD" }));
  });
  it("falls back to a Google Shopping search when no store page matches", async () => {
    const transport = vi.fn(async () => new Response(JSON.stringify({ success: true, creditsUsed: 2, data: { web: [] } }))) as unknown as typeof fetch;
    const result = await discoverProducts(input, "test", transport);
    expect(result.status).toBe("success"); expect(result.usage.calls).toBe(2);
    expect(result.products).toHaveLength(1);
    expect(result.products[0]).toMatchObject({ retailer: "Google Shopping", price: null, image: null });
    expect(result.products[0]?.url).toContain("google.com/search?tbm=shop&q=women's%20ivory%20shirt");
  });
  it("shows the closest same-type product when none matches the color", async () => {
    const transport = vi.fn(async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      const blue = "https://www.everlane.com/products/womens-poplin-shirt-blue";
      if (body.query) return new Response(JSON.stringify({ success: true, creditsUsed: 2, data: { web: [{ url: blue, title: "Poplin shirt" }] } }));
      return new Response(JSON.stringify({ success: true, creditsUsed: 1, data: { metadata: { ...doc.metadata, sourceURL: blue, "og:title": "Women's Blue Cotton Poplin Shirt" } } }));
    }) as unknown as typeof fetch;
    const result = await discoverProducts(input, "test", transport);
    expect(result.products[0]?.name).toBe("Women's Blue Cotton Poplin Shirt");
  });
  it("retries Firecrawl's 429 rate limit instead of failing the piece", async () => {
    let first = true;
    const transport = vi.fn(async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      if (first) { first = false; return new Response("Too many requests", { status: 429, headers: { "retry-after": "0.01" } }); }
      return new Response(JSON.stringify(body.query ? { success: true, creditsUsed: 2, data: { web: [{ url: productUrl }] } } : { success: true, creditsUsed: 1, data: doc }));
    }) as unknown as typeof fetch;
    const result = await discoverProducts(input, "test", transport);
    expect(result.products[0]?.retailer).toBe("Everlane");
  });
  it("every color and type the stylist may use is understood by search", () => {
    for (const type of ITEM_TYPES) expect(rankMatch({ ...input, description: `black ${type}` }, `black ${type}`, null, null), type).not.toBeNull();
    for (const color of ITEM_COLORS) expect(searchTerms({ ...input, description: `${color} shirt` }), color).toBe(`${color} shirt`);
  });
  it("records a service error and still offers a Google Shopping search", async () => {
    const result = await discoverProducts(input, "test", async () => new Response("Credit limit reached", { status: 403 }));
    expect(result.products[0]?.retailer).toBe("Google Shopping"); expect(result.blocked.join(" ")).toContain("403"); expect(result.usage.complete).toBe(false);
  });
  it("scrapes no more than three candidate pages and records actual usage", async () => {
    const transport = vi.fn(async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      return new Response(JSON.stringify(body.query ? { success: true, creditsUsed: 2, data: { web: Array.from({ length: 6 }, (_, i) => ({ url: `${productUrl}-${i}` })) } } : { success: true, creditsUsed: 1, data: doc }));
    }) as unknown as typeof fetch;
    const result = await discoverProducts(input, "test", transport);
    expect(result.products).toHaveLength(3); expect(result.usage).toEqual({ credits: 5, calls: 4, complete: true });
  });
});