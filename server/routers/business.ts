import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, gt, inArray } from "drizzle-orm";
import { z } from "zod";
import {
  customers,
  payments,
  products,
  purchaseItems,
  purchases,
  saleItems,
  sales,
  sellers,
  stockLots,
  stockMovements,
  suppliers,
} from "../../drizzle/schema";
import { getDb } from "../db";
import { protectedProcedure, router } from "../_core/trpc";

const money = z.number().int().min(0).max(2_000_000_000);
const positiveId = z.number().int().positive();
const positiveQuantity = z.number().int().positive().max(100_000);

async function database() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Banco de dados indisponível." });
  return db;
}

function asError(message: string): never {
  throw new TRPCError({ code: "BAD_REQUEST", message });
}

export const businessRouter = router({
  dashboard: protectedProcedure.query(async () => {
    const db = await database();
    const [productRows, saleRows, paymentRows, itemRows, lotRows] = await Promise.all([
      db.select({ id: products.id, stockQuantity: products.stockQuantity, minimumStock: products.minimumStock, isActive: products.isActive }).from(products),
      db.select({ id: sales.id, totalCents: sales.totalCents, paymentStatus: sales.paymentStatus, createdAt: sales.createdAt }).from(sales),
      db.select({ saleId: payments.saleId, amountCents: payments.amountCents }).from(payments),
      db.select({ totalPriceCents: saleItems.totalPriceCents, totalCostCents: saleItems.totalCostCents }).from(saleItems),
      db.select({ quantityRemaining: stockLots.quantityRemaining, unitCostCents: stockLots.unitCostCents }).from(stockLots),
    ]);
    const receivedCents = paymentRows.reduce((sum, payment) => sum + payment.amountCents, 0);
    const soldCents = saleRows.reduce((sum, sale) => sum + sale.totalCents, 0);
    const pendingCents = Math.max(0, soldCents - receivedCents);
    const knownProfitCents = itemRows.reduce((sum, item) => sum + (item.totalCostCents === null ? 0 : item.totalPriceCents - item.totalCostCents), 0);
    const uncostedItems = itemRows.filter(item => item.totalCostCents === null).length;
    const inventoryCostCents = lotRows.reduce((sum, lot) => sum + (lot.unitCostCents === null ? 0 : lot.quantityRemaining * lot.unitCostCents), 0);
    return {
      productCount: productRows.filter(product => product.isActive).length,
      stockUnits: productRows.reduce((sum, product) => sum + product.stockQuantity, 0),
      lowStockCount: productRows.filter(product => product.isActive && product.minimumStock > 0 && product.stockQuantity <= product.minimumStock).length,
      salesCount: saleRows.length,
      soldCents,
      receivedCents,
      pendingCents,
      knownProfitCents,
      uncostedItems,
      inventoryCostCents,
      pendingSalesCount: saleRows.filter(sale => sale.paymentStatus !== "pago").length,
      recentSales: saleRows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 5),
    };
  }),

  products: router({
    list: protectedProcedure.query(async () => {
      const db = await database();
      const rows = await db.select().from(products).where(eq(products.isActive, true)).orderBy(asc(products.name));
      const lots = await db.select().from(stockLots).where(gt(stockLots.quantityRemaining, 0));
      const costByProduct = new Map<number, { units: number; cents: number }>();
      for (const lot of lots) {
        if (lot.unitCostCents === null) continue;
        const current = costByProduct.get(lot.productId) ?? { units: 0, cents: 0 };
        current.units += lot.quantityRemaining;
        current.cents += lot.quantityRemaining * lot.unitCostCents;
        costByProduct.set(lot.productId, current);
      }
      return rows.map(product => {
        const cost = costByProduct.get(product.id);
        return { ...product, knownCostUnits: cost?.units ?? 0, knownCostCents: cost ? Math.round(cost.cents / cost.units) : null };
      });
    }),
    create: protectedProcedure.input(z.object({ name: z.string().trim().min(2).max(120), unit: z.string().trim().min(1).max(16).default("un"), salePriceCents: money, minimumStock: z.number().int().min(0).max(100_000).default(0) })).mutation(async ({ input }) => {
      const db = await database();
      await db.insert(products).values({ name: input.name, unit: input.unit, salePriceCents: input.salePriceCents, minimumStock: input.minimumStock });
      return { success: true };
    }),
    update: protectedProcedure.input(z.object({ id: positiveId, name: z.string().trim().min(2).max(120), unit: z.string().trim().min(1).max(16), salePriceCents: money, minimumStock: z.number().int().min(0).max(100_000) })).mutation(async ({ input }) => {
      const db = await database();
      await db.update(products).set({ name: input.name, unit: input.unit, salePriceCents: input.salePriceCents, minimumStock: input.minimumStock }).where(eq(products.id, input.id));
      return { success: true };
    }),
    adjustStock: protectedProcedure.input(z.object({ productId: positiveId, delta: z.number().int().min(-100_000).max(100_000).refine(value => value !== 0), note: z.string().trim().min(3).max(500) })).mutation(async ({ input }) => {
      const db = await database();
      await db.transaction(async tx => {
        const [product] = await tx.select().from(products).where(eq(products.id, input.productId)).limit(1).for("update");
        if (!product) asError("Produto não encontrado.");
        if (product.stockQuantity + input.delta < 0) asError("O ajuste não pode deixar o estoque negativo.");
        if (input.delta > 0) {
          await tx.insert(stockLots).values({ productId: product.id, quantityRemaining: input.delta, unitCostCents: null });
        } else {
          let remaining = Math.abs(input.delta);
          const lots = await tx.select().from(stockLots).where(and(eq(stockLots.productId, product.id), gt(stockLots.quantityRemaining, 0))).orderBy(asc(stockLots.createdAt), asc(stockLots.id)).for("update");
          for (const lot of lots) {
            if (remaining <= 0) break;
            const take = Math.min(lot.quantityRemaining, remaining);
            await tx.update(stockLots).set({ quantityRemaining: lot.quantityRemaining - take }).where(eq(stockLots.id, lot.id));
            remaining -= take;
          }
          if (remaining > 0) asError("Os lotes de estoque não correspondem ao saldo atual; revise o estoque antes de continuar.");
        }
        await tx.update(products).set({ stockQuantity: product.stockQuantity + input.delta }).where(eq(products.id, product.id));
        await tx.insert(stockMovements).values({ productId: product.id, movementType: "ajuste", quantityDelta: input.delta, note: input.note });
      });
      return { success: true };
    }),
  }),

  customers: router({
    list: protectedProcedure.query(async () => {
      const db = await database();
      return db.select().from(customers).where(eq(customers.isActive, true)).orderBy(asc(customers.name));
    }),
    create: protectedProcedure.input(z.object({ name: z.string().trim().min(2).max(140), phone: z.string().trim().max(32).optional() })).mutation(async ({ input }) => {
      const db = await database();
      await db.insert(customers).values({ name: input.name, phone: input.phone || null });
      return { success: true };
    }),
  }),

  sellers: router({
    list: protectedProcedure.query(async () => {
      const db = await database();
      return db.select().from(sellers).where(eq(sellers.isActive, true)).orderBy(asc(sellers.name));
    }),
    create: protectedProcedure.input(z.object({ name: z.string().trim().min(2).max(140), phone: z.string().trim().max(32).optional() })).mutation(async ({ input }) => {
      const db = await database();
      await db.insert(sellers).values({ name: input.name, phone: input.phone || null });
      return { success: true };
    }),
  }),

  suppliers: router({
    list: protectedProcedure.query(async () => {
      const db = await database();
      return db.select().from(suppliers).where(eq(suppliers.isActive, true)).orderBy(asc(suppliers.name));
    }),
    create: protectedProcedure.input(z.object({ name: z.string().trim().min(2).max(160), phone: z.string().trim().max(32).optional(), notes: z.string().trim().max(1000).optional() })).mutation(async ({ input }) => {
      const db = await database();
      await db.insert(suppliers).values({ name: input.name, phone: input.phone || null, notes: input.notes || null });
      return { success: true };
    }),
  }),

  purchases: router({
    list: protectedProcedure.query(async () => {
      const db = await database();
      return db.select().from(purchases).orderBy(desc(purchases.createdAt)).limit(100);
    }),
    create: protectedProcedure.input(z.object({ supplierId: positiveId, note: z.string().trim().max(500).optional(), items: z.array(z.object({ productId: positiveId, quantity: positiveQuantity, unitCostCents: money })).min(1).max(50) })).mutation(async ({ input }) => {
      const db = await database();
      const consolidated = new Map<number, { quantity: number; unitCostCents: number }>();
      for (const item of input.items) {
        const existing = consolidated.get(item.productId);
        if (existing && existing.unitCostCents !== item.unitCostCents) asError("Um produto não pode ter custos diferentes na mesma entrada.");
        consolidated.set(item.productId, { quantity: (existing?.quantity ?? 0) + item.quantity, unitCostCents: item.unitCostCents });
      }
      const totalCents = Array.from(consolidated.values()).reduce((sum, item) => sum + item.quantity * item.unitCostCents, 0);
      await db.transaction(async tx => {
        const [supplier] = await tx.select({ id: suppliers.id }).from(suppliers).where(and(eq(suppliers.id, input.supplierId), eq(suppliers.isActive, true))).limit(1);
        if (!supplier) asError("Selecione um fornecedor ativo.");
        const [purchase] = await tx.insert(purchases).values({ supplierId: input.supplierId, totalCents, note: input.note || null }).$returningId();
        for (const [productId, item] of consolidated) {
          const [product] = await tx.select().from(products).where(and(eq(products.id, productId), eq(products.isActive, true))).limit(1).for("update");
          if (!product) asError("Um dos produtos selecionados não está disponível.");
          await tx.insert(purchaseItems).values({ purchaseId: purchase.id, productId, quantity: item.quantity, unitCostCents: item.unitCostCents, totalCostCents: item.quantity * item.unitCostCents });
          await tx.insert(stockLots).values({ productId, purchaseId: purchase.id, quantityRemaining: item.quantity, unitCostCents: item.unitCostCents });
          await tx.update(products).set({ stockQuantity: product.stockQuantity + item.quantity }).where(eq(products.id, productId));
          await tx.insert(stockMovements).values({ productId, movementType: "entrada", quantityDelta: item.quantity, unitCostCents: item.unitCostCents, referenceId: purchase.id, note: input.note || null });
        }
      });
      return { success: true };
    }),
  }),

  sales: router({
    list: protectedProcedure.query(async () => {
      const db = await database();
      const rows = await db.select().from(sales).orderBy(desc(sales.createdAt)).limit(100);
      if (rows.length === 0) return [];
      const lines = await db.select().from(saleItems).where(inArray(saleItems.saleId, rows.map(sale => sale.id)));
      const productIds = Array.from(new Set(lines.map(line => line.productId)));
      const productRows = productIds.length ? await db.select({ id: products.id, name: products.name }).from(products).where(inArray(products.id, productIds)) : [];
      const names = new Map(productRows.map(product => [product.id, product.name]));
      return rows.map(sale => ({
        ...sale,
        items: lines.filter(line => line.saleId === sale.id).map(line => ({ ...line, productName: names.get(line.productId) ?? `Produto #${line.productId}` })),
      }));
    }),
    create: protectedProcedure.input(z.object({ customerId: positiveId, sellerId: positiveId, paymentMethod: z.enum(["pix", "boleto", "credito"]), paymentTerm: z.enum(["avista", "prazo"]), dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(), note: z.string().trim().max(500).optional(), items: z.array(z.object({ productId: positiveId, quantity: positiveQuantity })).min(1).max(50) }).refine(value => value.paymentTerm !== "prazo" || value.dueDate, { message: "Informe o vencimento de uma venda a prazo.", path: ["dueDate"] })).mutation(async ({ input }) => {
      const db = await database();
      const quantities = new Map<number, number>();
      for (const item of input.items) quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity);
      await db.transaction(async tx => {
        const [customer] = await tx.select({ id: customers.id }).from(customers).where(and(eq(customers.id, input.customerId), eq(customers.isActive, true))).limit(1);
        const [seller] = await tx.select({ id: sellers.id }).from(sellers).where(and(eq(sellers.id, input.sellerId), eq(sellers.isActive, true))).limit(1);
        if (!customer) asError("Selecione um cliente ativo.");
        if (!seller) asError("Selecione um vendedor ativo.");
        const prepared: Array<{ productId: number; quantity: number; price: number; total: number; cost: number | null }> = [];
        let totalCents = 0;
        for (const [productId, quantity] of quantities) {
          const [product] = await tx.select().from(products).where(and(eq(products.id, productId), eq(products.isActive, true))).limit(1).for("update");
          if (!product) asError("Um dos produtos selecionados não está disponível.");
          if (product.stockQuantity < quantity) asError(`Estoque insuficiente para ${product.name}. Disponível: ${product.stockQuantity}.`);
          const lots = await tx.select().from(stockLots).where(and(eq(stockLots.productId, productId), gt(stockLots.quantityRemaining, 0))).orderBy(asc(stockLots.createdAt), asc(stockLots.id)).for("update");
          let remaining = quantity;
          let costTotal = 0;
          let costKnown = true;
          for (const lot of lots) {
            if (remaining <= 0) break;
            const take = Math.min(lot.quantityRemaining, remaining);
            await tx.update(stockLots).set({ quantityRemaining: lot.quantityRemaining - take }).where(eq(stockLots.id, lot.id));
            if (lot.unitCostCents === null) costKnown = false;
            else costTotal += lot.unitCostCents * take;
            remaining -= take;
          }
          if (remaining > 0) asError(`Os lotes cadastrados não correspondem ao estoque de ${product.name}.`);
          const lineTotal = product.salePriceCents * quantity;
          totalCents += lineTotal;
          prepared.push({ productId, quantity, price: product.salePriceCents, total: lineTotal, cost: costKnown ? costTotal : null });
          await tx.update(products).set({ stockQuantity: product.stockQuantity - quantity }).where(eq(products.id, productId));
        }
        const [sale] = await tx.insert(sales).values({ customerId: input.customerId, sellerId: input.sellerId, paymentMethod: input.paymentMethod, paymentTerm: input.paymentTerm, dueDate: input.paymentTerm === "prazo" ? input.dueDate : null, totalCents, paymentStatus: input.paymentTerm === "avista" ? "pago" : "pendente", note: input.note || null }).$returningId();
        for (const item of prepared) {
          await tx.insert(saleItems).values({ saleId: sale.id, productId: item.productId, quantity: item.quantity, unitPriceCents: item.price, totalPriceCents: item.total, totalCostCents: item.cost });
          await tx.insert(stockMovements).values({ productId: item.productId, movementType: "venda", quantityDelta: -item.quantity, referenceId: sale.id, note: `Venda #${sale.id}` });
        }
        if (input.paymentTerm === "avista") {
          await tx.insert(payments).values({ saleId: sale.id, amountCents: totalCents, paymentMethod: input.paymentMethod, note: "Pagamento à vista" });
        }
      });
      return { success: true };
    }),
    receivePayment: protectedProcedure.input(z.object({ saleId: positiveId, amountCents: z.number().int().positive().max(2_000_000_000), paymentMethod: z.enum(["pix", "boleto", "credito"]), note: z.string().trim().max(500).optional() })).mutation(async ({ input }) => {
      const db = await database();
      await db.transaction(async tx => {
        const [sale] = await tx.select().from(sales).where(eq(sales.id, input.saleId)).limit(1).for("update");
        if (!sale) asError("Venda não encontrada.");
        const received = await tx.select({ amountCents: payments.amountCents }).from(payments).where(eq(payments.saleId, sale.id));
        const outstanding = sale.totalCents - received.reduce((sum, payment) => sum + payment.amountCents, 0);
        if (input.amountCents > outstanding) asError("O recebimento não pode ser maior que o saldo pendente.");
        await tx.insert(payments).values({ saleId: sale.id, amountCents: input.amountCents, paymentMethod: input.paymentMethod, note: input.note || null });
        const remaining = outstanding - input.amountCents;
        await tx.update(sales).set({ paymentStatus: remaining === 0 ? "pago" : "parcial" }).where(eq(sales.id, sale.id));
      });
      return { success: true };
    }),
  }),

  payments: router({
    list: protectedProcedure.query(async () => {
      const db = await database();
      return db.select().from(payments).orderBy(desc(payments.receivedAt)).limit(200);
    }),
  }),

  movements: protectedProcedure.query(async () => {
    const db = await database();
    return db.select().from(stockMovements).orderBy(desc(stockMovements.createdAt)).limit(200);
  }),
});
