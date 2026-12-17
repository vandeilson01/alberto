import { z } from "zod";

export const productPricingSchema = z.object({
  salePriceCents: z.number().int().positive().max(2_000_000_000),
  boxPriceCents: z.number().int().positive().max(2_000_000_000),
});
