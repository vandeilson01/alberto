import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, gt, gte, inArray, isNull, lt } from "drizzle-orm";
import { z } from "zod";
import { packageUnits, packagePrice } from "../../shared/packagePricing.js";
import {
  customers,
  payments,
  products,
  purchaseItems,
  purchases,
  saleItems,
  saleItemLots,
  sales,
  sellers,
  stockLots,
  stockMovements,
  suppliers,
} from "../../drizzle/schema.js";
import { getDb } from "../db.js";
import { getBrazilDayRange } from "../_core/brazilDate.js";
import { productPricingSchema } from "../_core/productPricing.js";
import { adminProcedure, protectedProcedure, router } from "../_core/trpc.js";

const money = z.number().int().min(0).max(2_000_000_000);
const positiveId = z.number().int().positive();
const positiveQuantity = z.number().int().positive().max(100_000);
const saleQuantity = z.number().min(0.5).max(100_000).multipleOf(0.5);
const boxSize = z.number().int().refine(value => [1, 4, 6, 8, 12, 24].includes(value), "Escolha 24, 12, 8, 6 ou 4 unidades por caixa.");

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
    const [productRows, allSaleRows, paymentRows, allItemRows, lotRows] = await Promise.all([
      db.select({ id: products.id, stockQuantity: products.stockQuantity, minimumStock: products.minimumStock, isActive: products.isActive }).from(products),
      db.select({ id: sales.id, totalCents: sales.totalCents, feeCents: sales.feeCents, discountCents: sales.discountCents, paymentStatus: sales.paymentStatus, createdAt: sales.createdAt, cancelledAt: sales.cancelledAt }).from(sales),
      db.select({ saleId: payments.saleId, amountCents: payments.amountCents }).from(payments),
      db.select({ saleId: saleItems.saleId, totalPriceCents: saleItems.totalPriceCents, totalCostCents: saleItems.totalCostCents }).from(saleItems),
      db.select({ quantityRemaining: stockLots.quantityRemaining, unitCostCents: stockLots.unitCostCents }).from(stockLots),
    ]);
    const saleRows = allSaleRows.filter(sale => sale.cancelledAt === null);
    const activeSaleIds = new Set(saleRows.map(sale => sale.id));
    const itemRows = allItemRows.filter(item => activeSaleIds.has(item.saleId));
    const receivedCents = paymentRows.reduce((sum, payment) => sum + payment.amountCents, 0);
    const activeReceivedBySale = new Map<number, number>();
    for (const payment of paymentRows) if (activeSaleIds.has(payment.saleId)) activeReceivedBySale.set(payment.saleId, (activeReceivedBySale.get(payment.saleId) ?? 0) + payment.amountCents);
    const soldCents = saleRows.reduce((sum, sale) => sum + sale.totalCents, 0);
    const pendingCents = saleRows.reduce((sum, sale) => sum + Math.max(0, sale.totalCents - (activeReceivedBySale.get(sale.id) ?? 0)), 0);
    const knownProfitCents = itemRows.reduce((sum, item) => sum + (item.totalCostCents === null ? 0 : item.totalPriceCents - item.totalCostCents), 0) + saleRows.reduce((sum, sale) => sum + sale.feeCents - sale.discountCents, 0);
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

  dailyReport: protectedProcedure
    .input(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }))
    .query(async ({ input }) => {
      let range: ReturnType<typeof getBrazilDayRange>;
      try {
        range = getBrazilDayRange(input.date);
      } catch {
        asError("Informe uma data válida para o relatório.");
      }
      const db = await database();
      const [saleRows, cancelledRows] = await Promise.all([
        db.select().from(sales).where(and(gte(sales.createdAt, range.start), lt(sales.createdAt, range.end), isNull(sales.cancelledAt))).orderBy(desc(sales.createdAt)),
        db.select({ id: sales.id, totalCents: sales.totalCents }).from(sales).where(and(gte(sales.cancelledAt, range.start), lt(sales.cancelledAt, range.end))),
      ]);
      const saleIds = saleRows.map(sale => sale.id);
      const [dayPayments, salePayments, itemRows] = await Promise.all([
        db
          .select({ id: payments.id, saleId: payments.saleId, amountCents: payments.amountCents, paymentMethod: payments.paymentMethod, receivedAt: payments.receivedAt, note: payments.note, saleCancelledAt: sales.cancelledAt })
          .from(payments)
          .innerJoin(sales, eq(payments.saleId, sales.id))
          .where(and(gte(payments.receivedAt, range.start), lt(payments.receivedAt, range.end)))
          .orderBy(asc(payments.receivedAt)),
        saleIds.length
          ? db.select({ saleId: payments.saleId, amountCents: payments.amountCents }).from(payments).where(inArray(payments.saleId, saleIds))
          : Promise.resolve([]),
        saleIds.length ? db.select().from(saleItems).where(inArray(saleItems.saleId, saleIds)) : Promise.resolve([]),
      ]);
      const productIds = Array.from(new Set(itemRows.map(item => item.productId)));
      const customerIds = Array.from(new Set(saleRows.map(sale => sale.customerId)));
      const sellerIds = Array.from(new Set(saleRows.map(sale => sale.sellerId)));
      const [productRows, customerRows, sellerRows] = await Promise.all([
        productIds.length ? db.select({ id: products.id, name: products.name }).from(products).where(inArray(products.id, productIds)) : Promise.resolve([]),
        customerIds.length ? db.select({ id: customers.id, name: customers.name }).from(customers).where(inArray(customers.id, customerIds)) : Promise.resolve([]),
        sellerIds.length ? db.select({ id: sellers.id, name: sellers.name }).from(sellers).where(inArray(sellers.id, sellerIds)) : Promise.resolve([]),
      ]);
      const productNameById = new Map(productRows.map(row => [row.id, row.name]));
      const customerNameById = new Map(customerRows.map(row => [row.id, row.name]));
      const sellerNameById = new Map(sellerRows.map(row => [row.id, row.name]));
      const paidBySale = new Map<number, number>();
      for (const payment of salePayments) paidBySale.set(payment.saleId, (paidBySale.get(payment.saleId) ?? 0) + payment.amountCents);
      const receivedTodayBySale = new Map<number, number>();
      const paidTodayByMethod = new Map<string, number>();
      let receivedCents = 0;
      for (const payment of dayPayments) {
        receivedCents += payment.amountCents;
        receivedTodayBySale.set(payment.saleId, (receivedTodayBySale.get(payment.saleId) ?? 0) + payment.amountCents);
        paidTodayByMethod.set(payment.paymentMethod, (paidTodayByMethod.get(payment.paymentMethod) ?? 0) + payment.amountCents);
      }
      const productSummary = new Map<number, { productId: number; productName: string; boxCount: number; halfBoxCount: number; unitCount: number; totalUnits: number }>;
      for (const item of itemRows) {
        const summary = productSummary.get(item.productId) ?? {
          productId: item.productId,
          productName: productNameById.get(item.productId) ?? `Produto #${item.productId}`,
          boxCount: 0,
          halfBoxCount: 0,
          unitCount: 0,
          totalUnits: 0,
        };
        if (item.packageType === "caixa") summary.boxCount += item.packageQuantity;
        else if (item.packageType === "meia_caixa") summary.halfBoxCount += item.packageQuantity;
        else summary.unitCount += item.packageQuantity;
        summary.totalUnits += item.quantity;
        productSummary.set(item.productId, summary);
      }
      const soldCents = saleRows.reduce((sum, sale) => sum + sale.totalCents, 0);
      const pendingCents = saleRows.reduce((sum, sale) => sum + Math.max(0, sale.totalCents - (paidBySale.get(sale.id) ?? 0)), 0);
      return {
        date: input.date,
        salesCount: saleRows.length,
        soldCents,
        receivedCents,
        pendingCents,
        cancelledSalesCount: cancelledRows.length,
        cancelledSalesCents: cancelledRows.reduce((sum, sale) => sum + sale.totalCents, 0),
        paymentsByMethod: Array.from(paidTodayByMethod, ([paymentMethod, amountCents]) => ({ paymentMethod, amountCents })),
        payments: dayPayments,
        products: Array.from(productSummary.values()).sort((a, b) => a.productName.localeCompare(b.productName, "pt-BR")),
        sales: saleRows.map(sale => ({
          ...sale,
          customerName: customerNameById.get(sale.customerId) ?? "—",
          sellerName: sellerNameById.get(sale.sellerId) ?? "—",
          receivedTodayCents: receivedTodayBySale.get(sale.id) ?? 0,
          balanceCents: Math.max(0, sale.totalCents - (paidBySale.get(sale.id) ?? 0)),
          items: itemRows.filter(item => item.saleId === sale.id).map(item => ({
            ...item,
            productName: productNameById.get(item.productId) ?? `Produto #${item.productId}`,
          })),
        })),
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
        const knownCostCents = cost ? Math.round(cost.cents / cost.units) : null;
        return { ...product, knownCostUnits: cost?.units ?? 0, knownCostCents, knownCostBoxCents: knownCostCents === null ? null : knownCostCents * 24 };
      });
    }),
    create: protectedProcedure.input(z.object({ name: z.string().trim().min(2).max(120), unit: z.string().trim().min(1).max(16).default("un"), minimumStock: z.number().int().min(0).max(100_000).default(0) }).and(productPricingSchema)).mutation(async ({ input }) => {
      const db = await database();
      await db.insert(products).values({ name: input.name, unit: input.unit, salePriceCents: input.salePriceCents, boxPriceCents: input.boxPriceCents, minimumStock: input.minimumStock });
      return { success: true };
    }),
    update: protectedProcedure.input(z.object({ id: positiveId, name: z.string().trim().min(2).max(120), unit: z.string().trim().min(1).max(16), minimumStock: z.number().int().min(0).max(100_000) }).and(productPricingSchema)).mutation(async ({ input }) => {
      const db = await database();
      await db.update(products).set({ name: input.name, unit: input.unit, salePriceCents: input.salePriceCents, boxPriceCents: input.boxPriceCents, minimumStock: input.minimumStock }).where(eq(products.id, input.id));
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
        const [purchase] = await tx.insert(purchases).values({ supplierId: input.supplierId, totalCents, note: input.note || null }).returning({ id: purchases.id });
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
    create: protectedProcedure.input(z.object({
      customerId: positiveId,
      sellerId: positiveId,
      paymentMethod: z.enum(["dinheiro", "pix", "boleto", "credito"]),
      paymentTerm: z.enum(["avista", "prazo"]),
      installmentCount: z.number().int().min(1).max(60).default(1),
      dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
      feeCents: money.default(0),
      discountCents: money.default(0),
      note: z.string().trim().max(500).optional(),
      items: z.array(z.object({ productId: positiveId, packageType: z.enum(["unidade", "meia_caixa", "caixa"]), packageQuantity: saleQuantity, unitsPerPackage: boxSize.optional() }).refine(item => item.packageType !== "unidade" || Number.isInteger(item.packageQuantity), { message: "A quantidade avulsa deve ser inteira." })).min(1).max(50),
      payments: z.array(z.object({ amountCents: z.number().int().positive().max(2_000_000_000), paymentMethod: z.enum(["dinheiro", "pix", "boleto", "credito"]) })).max(10).default([]),
    }).refine(value => value.paymentTerm !== "prazo" || value.dueDate, { message: "Informe o vencimento de uma venda a prazo.", path: ["dueDate"] })).mutation(async ({ input }) => {
      const db = await database();
      const receivedCents = input.payments.reduce((sum, payment) => sum + payment.amountCents, 0);
      await db.transaction(async tx => {
        const [customer] = await tx.select({ id: customers.id }).from(customers).where(and(eq(customers.id, input.customerId), eq(customers.isActive, true))).limit(1);
        const [seller] = await tx.select({ id: sellers.id }).from(sellers).where(and(eq(sellers.id, input.sellerId), eq(sellers.isActive, true))).limit(1);
        if (!customer) asError("Selecione um cliente ativo.");
        if (!seller) asError("Selecione um vendedor ativo.");
        const prepared: Array<{ productId: number; quantity: number; packageType: "unidade" | "meia_caixa" | "caixa"; packageQuantity: number; unitsPerPackage: number; price: number; total: number; cost: number | null; allocations: Array<{ stockLotId: number; quantity: number }> }> = [];
        let totalCents = 0;
        for (const item of input.items) {
          const [product] = await tx.select().from(products).where(and(eq(products.id, item.productId), eq(products.isActive, true))).limit(1).for("update");
          if (!product) asError("Um dos produtos selecionados não está disponível.");
          const unitsPerPackage = packageUnits(item.packageType, item.unitsPerPackage ?? 24);
          const quantity = item.packageQuantity * unitsPerPackage;
          if (product.stockQuantity < quantity) asError(`Estoque insuficiente para ${product.name}. Disponível: ${product.stockQuantity} unidades.`);
          const price = packagePrice(item.packageType, product.salePriceCents, product.boxPriceCents);
          const lots = await tx.select().from(stockLots).where(and(eq(stockLots.productId, item.productId), gt(stockLots.quantityRemaining, 0))).orderBy(asc(stockLots.createdAt), asc(stockLots.id)).for("update");
          let remaining = quantity;
          let costTotal = 0;
          let costKnown = true;
          const allocations: Array<{ stockLotId: number; quantity: number }> = [];
          for (const lot of lots) {
            if (remaining <= 0) break;
            const take = Math.min(lot.quantityRemaining, remaining);
            await tx.update(stockLots).set({ quantityRemaining: lot.quantityRemaining - take }).where(eq(stockLots.id, lot.id));
            allocations.push({ stockLotId: lot.id, quantity: take });
            if (lot.unitCostCents === null) costKnown = false;
            else costTotal += lot.unitCostCents * take;
            remaining -= take;
          }
          if (remaining > 0) asError(`Os lotes cadastrados não correspondem ao estoque de ${product.name}.`);
          const lineTotal = Math.round(item.packageQuantity * price);
          totalCents += lineTotal;
          prepared.push({ productId: product.id, quantity, packageType: item.packageType, packageQuantity: item.packageQuantity, unitsPerPackage, price, total: lineTotal, cost: costKnown ? costTotal : null, allocations });
          await tx.update(products).set({ stockQuantity: product.stockQuantity - quantity }).where(eq(products.id, product.id));
        }
        if (input.discountCents > totalCents) asError("O desconto não pode ultrapassar o subtotal dos itens.");
        totalCents = totalCents - input.discountCents + input.feeCents;
        if (receivedCents > totalCents) asError("Os pagamentos não podem exceder o total da venda.");
        if (input.paymentTerm === "avista" && receivedCents !== totalCents) asError("Venda à vista precisa ter o total dividido entre os pagamentos informados.");
        const paymentMethod = input.payments[0]?.paymentMethod ?? input.paymentMethod;
        const [sale] = await tx.insert(sales).values({ customerId: input.customerId, sellerId: input.sellerId, paymentMethod, paymentTerm: input.paymentTerm, installmentCount: input.installmentCount, dueDate: input.paymentTerm === "prazo" ? input.dueDate : null, feeCents: input.feeCents, discountCents: input.discountCents, totalCents, paymentStatus: receivedCents === totalCents ? "pago" : receivedCents > 0 ? "parcial" : "pendente", note: input.note || null }).returning({ id: sales.id });
        for (const item of prepared) {
          const [saleItem] = await tx.insert(saleItems).values({ saleId: sale.id, productId: item.productId, quantity: item.quantity, packageType: item.packageType, packageQuantity: item.packageQuantity, unitsPerPackage: item.unitsPerPackage, unitPriceCents: item.price, totalPriceCents: item.total, totalCostCents: item.cost }).returning({ id: saleItems.id });
          for (const allocation of item.allocations) await tx.insert(saleItemLots).values({ saleItemId: saleItem.id, stockLotId: allocation.stockLotId, quantity: allocation.quantity });
          await tx.insert(stockMovements).values({ productId: item.productId, movementType: "venda", quantityDelta: -item.quantity, referenceId: sale.id, note: `Venda #${sale.id}` });
        }
        for (const payment of input.payments) await tx.insert(payments).values({ saleId: sale.id, amountCents: payment.amountCents, paymentMethod: payment.paymentMethod, note: "Pagamento na venda" });
      });
      return { success: true };
    }),
    update: protectedProcedure.input(z.object({
      saleId: positiveId,
      customerId: positiveId,
      sellerId: positiveId,
      paymentMethod: z.enum(["dinheiro", "pix", "boleto", "credito", "misto"]),
      paymentTerm: z.enum(["avista", "prazo"]),
      installmentCount: z.number().int().min(1).max(60).default(1),
      dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
      feeCents: money.default(0),
      discountCents: money.default(0),
      note: z.string().trim().max(500).optional(),
      items: z.array(z.object({ productId: positiveId, packageType: z.enum(["unidade", "meia_caixa", "caixa"]), packageQuantity: saleQuantity, unitsPerPackage: boxSize.optional() }).refine(item => item.packageType !== "unidade" || Number.isInteger(item.packageQuantity), { message: "A quantidade avulsa deve ser inteira." })).min(1).max(50),
    }).refine(value => value.paymentTerm !== "prazo" || value.dueDate, { message: "Informe o vencimento de uma venda a prazo.", path: ["dueDate"] })).mutation(async ({ input }) => {
      const db = await database();
      await db.transaction(async tx => {
        const [sale] = await tx.select().from(sales).where(eq(sales.id, input.saleId)).limit(1).for("update");
        if (!sale) asError("Venda não encontrada.");
        if (sale.cancelledAt) asError("Esta venda está cancelada e não pode ser editada.");
        const paymentRows = await tx.select({ amountCents: payments.amountCents, paymentMethod: payments.paymentMethod }).from(payments).where(eq(payments.saleId, sale.id));
        const receivedCents = paymentRows.reduce((sum, payment) => sum + payment.amountCents, 0);
        const oldItems = await tx.select().from(saleItems).where(eq(saleItems.saleId, sale.id));
        const oldItemIds = oldItems.map(item => item.id);
        if (oldItemIds.length) {
          const allocations = await tx.select().from(saleItemLots).where(inArray(saleItemLots.saleItemId, oldItemIds)).for("update");
          const mappedItemIds = new Set(allocations.map(allocation => allocation.saleItemId));
          for (const allocation of allocations) {
            const [lot] = await tx.select().from(stockLots).where(eq(stockLots.id, allocation.stockLotId)).limit(1).for("update");
            if (!lot) asError("Não foi possível restaurar um lote consumido pela venda.");
            await tx.update(stockLots).set({ quantityRemaining: lot.quantityRemaining + allocation.quantity }).where(eq(stockLots.id, lot.id));
          }
          for (const item of oldItems) {
            const [product] = await tx.select().from(products).where(eq(products.id, item.productId)).limit(1).for("update");
            if (!product) asError("Produto relacionado à venda não encontrado.");
            if (!mappedItemIds.has(item.id)) {
              const estimatedUnitCost = item.totalCostCents === null ? null : Math.round(item.totalCostCents / item.quantity);
              await tx.insert(stockLots).values({ productId: product.id, purchaseId: null, quantityRemaining: item.quantity, unitCostCents: estimatedUnitCost, createdAt: sale.createdAt });
            }
            await tx.update(products).set({ stockQuantity: product.stockQuantity + item.quantity }).where(eq(products.id, product.id));
            await tx.insert(stockMovements).values({ productId: item.productId, movementType: "ajuste", quantityDelta: item.quantity, referenceId: sale.id, note: `Estorno de estoque na edição da venda #${sale.id}` });
          }
          await tx.delete(saleItemLots).where(inArray(saleItemLots.saleItemId, oldItemIds));
          await tx.delete(saleItems).where(eq(saleItems.saleId, sale.id));
        }
        const [customer] = await tx.select({ id: customers.id }).from(customers).where(and(eq(customers.id, input.customerId), eq(customers.isActive, true))).limit(1);
        const [seller] = await tx.select({ id: sellers.id }).from(sellers).where(and(eq(sellers.id, input.sellerId), eq(sellers.isActive, true))).limit(1);
        if (!customer) asError("Selecione um cliente ativo.");
        if (!seller) asError("Selecione um vendedor ativo.");
        const prepared: Array<{ productId: number; quantity: number; packageType: "unidade" | "meia_caixa" | "caixa"; packageQuantity: number; unitsPerPackage: number; price: number; total: number; cost: number | null; allocations: Array<{ stockLotId: number; quantity: number }> }> = [];
        let totalCents = 0;
        for (const item of input.items) {
          const [product] = await tx.select().from(products).where(and(eq(products.id, item.productId), eq(products.isActive, true))).limit(1).for("update");
          if (!product) asError("Um dos produtos selecionados não está disponível.");
          const unitsPerPackage = packageUnits(item.packageType, item.unitsPerPackage ?? 24);
          const quantity = item.packageQuantity * unitsPerPackage;
          if (product.stockQuantity < quantity) asError(`Estoque insuficiente para ${product.name}. Disponível: ${product.stockQuantity} unidades.`);
          const price = packagePrice(item.packageType, product.salePriceCents, product.boxPriceCents);
          const lots = await tx.select().from(stockLots).where(and(eq(stockLots.productId, item.productId), gt(stockLots.quantityRemaining, 0))).orderBy(asc(stockLots.createdAt), asc(stockLots.id)).for("update");
          let remaining = quantity;
          let costTotal = 0;
          let costKnown = true;
          const allocations: Array<{ stockLotId: number; quantity: number }> = [];
          for (const lot of lots) {
            if (remaining <= 0) break;
            const take = Math.min(lot.quantityRemaining, remaining);
            await tx.update(stockLots).set({ quantityRemaining: lot.quantityRemaining - take }).where(eq(stockLots.id, lot.id));
            allocations.push({ stockLotId: lot.id, quantity: take });
            if (lot.unitCostCents === null) costKnown = false;
            else costTotal += lot.unitCostCents * take;
            remaining -= take;
          }
          if (remaining > 0) asError(`Os lotes cadastrados não correspondem ao estoque de ${product.name}.`);
          const lineTotal = Math.round(item.packageQuantity * price);
          totalCents += lineTotal;
          prepared.push({ productId: product.id, quantity, packageType: item.packageType, packageQuantity: item.packageQuantity, unitsPerPackage, price, total: lineTotal, cost: costKnown ? costTotal : null, allocations });
          await tx.update(products).set({ stockQuantity: product.stockQuantity - quantity }).where(eq(products.id, product.id));
        }
        if (input.discountCents > totalCents) asError("O desconto não pode ultrapassar o subtotal dos itens.");
        totalCents = totalCents - input.discountCents + input.feeCents;
        if (receivedCents > totalCents) asError("Os pagamentos não podem exceder o total da venda.");
        if (input.paymentTerm === "avista" && receivedCents !== totalCents) asError("Venda à vista precisa ter o total dividido entre os pagamentos informados.");
        const paymentMethod = input.paymentMethod === "misto" ? (paymentRows[0]?.paymentMethod ?? "dinheiro") : input.paymentMethod;
        await tx.update(sales).set({ customerId: input.customerId, sellerId: input.sellerId, paymentMethod, paymentTerm: input.paymentTerm, installmentCount: input.installmentCount, dueDate: input.paymentTerm === "prazo" ? input.dueDate : null, feeCents: input.feeCents, discountCents: input.discountCents, totalCents, paymentStatus: receivedCents === totalCents ? "pago" : receivedCents > 0 ? "parcial" : "pendente", note: input.note || null }).where(eq(sales.id, sale.id));
        for (const item of prepared) {
          const [saleItem] = await tx.insert(saleItems).values({ saleId: sale.id, productId: item.productId, quantity: item.quantity, packageType: item.packageType, packageQuantity: item.packageQuantity, unitsPerPackage: item.unitsPerPackage, unitPriceCents: item.price, totalPriceCents: item.total, totalCostCents: item.cost }).returning({ id: saleItems.id });
          for (const allocation of item.allocations) await tx.insert(saleItemLots).values({ saleItemId: saleItem.id, stockLotId: allocation.stockLotId, quantity: allocation.quantity });
          await tx.insert(stockMovements).values({ productId: item.productId, movementType: "venda", quantityDelta: -item.quantity, referenceId: sale.id, note: `Venda #${sale.id}` });
        }
      });
      return { success: true };
    }),
    cancel: adminProcedure.input(z.object({ saleId: positiveId, reason: z.string().trim().min(3).max(500) })).mutation(async ({ ctx, input }) => {
      const db = await database();
      await db.transaction(async tx => {
        const [sale] = await tx.select().from(sales).where(eq(sales.id, input.saleId)).limit(1).for("update");
        if (!sale) asError("Venda não encontrada.");
        if (sale.cancelledAt) asError("Esta venda já está cancelada.");
        const oldItems = await tx.select().from(saleItems).where(eq(saleItems.saleId, sale.id));
        const oldItemIds = oldItems.map(item => item.id);
        const allocations = oldItemIds.length
          ? await tx.select().from(saleItemLots).where(inArray(saleItemLots.saleItemId, oldItemIds)).for("update")
          : [];
        const allocatedQuantityByItem = new Map<number, number>();
        for (const allocation of allocations) allocatedQuantityByItem.set(allocation.saleItemId, (allocatedQuantityByItem.get(allocation.saleItemId) ?? 0) + allocation.quantity);
        for (const allocation of allocations) {
          const [lot] = await tx.select().from(stockLots).where(eq(stockLots.id, allocation.stockLotId)).limit(1).for("update");
          if (!lot) asError("Não foi possível restaurar um lote consumido pela venda.");
          await tx.update(stockLots).set({ quantityRemaining: lot.quantityRemaining + allocation.quantity }).where(eq(stockLots.id, lot.id));
        }
        for (const item of oldItems) {
          const [product] = await tx.select().from(products).where(eq(products.id, item.productId)).limit(1).for("update");
          if (!product) asError("Produto relacionado à venda não encontrado.");
          const allocatedQuantity = allocatedQuantityByItem.get(item.id) ?? 0;
          if (allocatedQuantity > item.quantity) asError("Os lotes vinculados à venda excedem a quantidade vendida.");
          const unallocatedQuantity = item.quantity - allocatedQuantity;
          if (unallocatedQuantity > 0) {
            const estimatedUnitCost = item.totalCostCents === null ? null : Math.round(item.totalCostCents / item.quantity);
            await tx.insert(stockLots).values({ productId: product.id, purchaseId: null, quantityRemaining: unallocatedQuantity, unitCostCents: estimatedUnitCost });
          }
          await tx.update(products).set({ stockQuantity: product.stockQuantity + item.quantity }).where(eq(products.id, product.id));
          await tx.insert(stockMovements).values({ productId: item.productId, movementType: "cancelamento", quantityDelta: item.quantity, referenceId: sale.id, note: `Cancelamento da venda #${sale.id}: ${input.reason}` });
        }
        await tx.update(sales).set({ cancelledAt: new Date(), cancelledBy: ctx.user.id, cancellationReason: input.reason }).where(eq(sales.id, sale.id));
      });
      return { success: true };
    }),
    deleteCancelled: adminProcedure.input(z.object({ saleId: positiveId })).mutation(async ({ input }) => {
      const db = await database();
      await db.transaction(async tx => {
        const [sale] = await tx.select().from(sales).where(eq(sales.id, input.saleId)).limit(1).for("update");
        if (!sale) asError("Venda não encontrada.");
        if (!sale.cancelledAt) asError("Só é permitido excluir uma venda já cancelada.");
        const items = await tx.select({ id: saleItems.id }).from(saleItems).where(eq(saleItems.saleId, sale.id));
        const itemIds = items.map(item => item.id);
        if (itemIds.length) await tx.delete(saleItemLots).where(inArray(saleItemLots.saleItemId, itemIds));
        await tx.delete(payments).where(eq(payments.saleId, sale.id));
        await tx.delete(saleItems).where(eq(saleItems.saleId, sale.id));
        await tx.delete(sales).where(eq(sales.id, sale.id));
      });
      return { success: true };
    }),
    receivePayment: protectedProcedure.input(z.object({ saleId: positiveId, amountCents: z.number().int().positive().max(2_000_000_000), paymentMethod: z.enum(["dinheiro", "pix", "boleto", "credito"]), note: z.string().trim().max(500).optional() })).mutation(async ({ input }) => {
      const db = await database();
      await db.transaction(async tx => {
        const [sale] = await tx.select().from(sales).where(eq(sales.id, input.saleId)).limit(1).for("update");
        if (!sale) asError("Venda não encontrada.");
        if (sale.cancelledAt) asError("Não é possível lançar recebimentos em uma venda cancelada.");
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
      return db.select({ id: payments.id, saleId: payments.saleId, amountCents: payments.amountCents, paymentMethod: payments.paymentMethod, note: payments.note, receivedAt: payments.receivedAt, saleCancelledAt: sales.cancelledAt }).from(payments).innerJoin(sales, eq(payments.saleId, sales.id)).orderBy(desc(payments.receivedAt)).limit(200);
    }),
  }),

  movements: protectedProcedure.query(async () => {
    const db = await database();
    return db.select().from(stockMovements).orderBy(desc(stockMovements.createdAt)).limit(200);
  }),
});
