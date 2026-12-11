import { describe, expect, it } from "vitest";
import { productPricingSchema } from "./productPricing.js";

describe("productPricingSchema", () => {
  it("accepts a box price below 24 individual units", () => {
    expect(productPricingSchema.safeParse({ salePriceCents: 800, boxPriceCents: 19_000 }).success).toBe(true);
  });

  it("rejects a box price that makes each boxed unit as expensive or more", () => {
    expect(productPricingSchema.safeParse({ salePriceCents: 800, boxPriceCents: 19_200 }).success).toBe(false);
    expect(productPricingSchema.safeParse({ salePriceCents: 800, boxPriceCents: 20_000 }).success).toBe(false);
  });
});
