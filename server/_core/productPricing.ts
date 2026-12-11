import { z } from "zod";

export const productPricingSchema = z.object({
  salePriceCents: z.number().int().positive().max(2_000_000_000),
  boxPriceCents: z.number().int().positive().max(2_000_000_000),
}).refine(prices => prices.boxPriceCents < prices.salePriceCents * 24, {
  message: "A caixa de 24 deve custar menos que 24 unidades avulsas.",
  path: ["boxPriceCents"],
});
