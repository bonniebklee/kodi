import { beforeEach, describe, expect, it, vi } from "vitest";
import { lookupShop } from "./shopLookup";

const product = { role: "Shoes" as const, name: "Black chelsea boots", owned: false, brand: null, price: null, shopUrl: null };
const hit = { name: "Chelsea boot", brand: null, retailer: "J.Crew", image: null, price: 200, currency: "USD", url: "https://www.jcrew.com/p/1", retrievedAt: "", role: "Shoes" as const, explanation: "", score: 40 };
beforeEach(() => localStorage.clear());
describe("lookupShop", () => {
  it("shares one in-flight request between a prefetch and a later tap, then serves the browser cache", async () => {
    const shopFn = vi.fn(async () => ({ status: "success" as const, products: [hit], usage: { credits: 1, calls: 1, complete: true }, blocked: [], retrievedAt: "" }));
    const [a, b] = await Promise.all([lookupShop(shopFn, "menswear", product), lookupShop(shopFn, "menswear", product)]);
    expect(a).toEqual(hit); expect(b).toEqual(hit);
    expect(await lookupShop(shopFn, "menswear", product)).toEqual(hit);
    expect(shopFn).toHaveBeenCalledTimes(1);
  });
  it("turns a failed or malformed call into an error the tap can retry", async () => {
    const broken = vi.fn(() => undefined as never);
    expect(await lookupShop(broken, "menswear", product)).toEqual({ error: "Shopping connection interrupted." });
    const ok = vi.fn(async () => ({ status: "no-match" as const, products: [], usage: { credits: 1, calls: 1, complete: true }, blocked: [], retrievedAt: "" }));
    expect(await lookupShop(ok, "menswear", product)).toEqual({ error: "No store match for this piece yet." });
    expect(ok).toHaveBeenCalledTimes(1);
  });
  it("does not cache the Google Shopping fallback, so the next tap retries the stores", async () => {
    const google = { ...hit, retailer: "Google Shopping", price: null, currency: null };
    const shopFn = vi.fn(async () => ({ status: "success" as const, products: [google], usage: { credits: 0, calls: 1, complete: false }, blocked: [], retrievedAt: "" }));
    await lookupShop(shopFn, "menswear", product); await lookupShop(shopFn, "menswear", product);
    expect(shopFn).toHaveBeenCalledTimes(2);
  });
});
