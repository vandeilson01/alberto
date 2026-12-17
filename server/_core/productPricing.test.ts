import { describe, expect, it } from "vitest";
import { productPricingSchema } from "./productPricing.js";

describe("productPricingSchema", () => {
  it("aceita preço por unidade e preço cadastrado para a caixa", () => {
    expect(productPricingSchema.safeParse({ salePriceCents: 800, boxPriceCents: 19_000 }).success).toBe(true);
    expect(productPricingSchema.safeParse({ salePriceCents: 800, boxPriceCents: 20_000 }).success).toBe(true);
  });

  it("rejeita preços nulos ou negativos", () => {
    expect(productPricingSchema.safeParse({ salePriceCents: 0, boxPriceCents: 1_000 }).success).toBe(false);
    expect(productPricingSchema.safeParse({ salePriceCents: 800, boxPriceCents: 0 }).success).toBe(false);
  });
});
