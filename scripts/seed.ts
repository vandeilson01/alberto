import { eq } from "drizzle-orm";
import { customers, products, sellers, stockLots, stockMovements } from "../drizzle/schema";
import { closeDb, getDb } from "../server/db";

const initialProducts = [
  { name: "Skol", quantity: 170, price: 800 },
  { name: "Brahma", quantity: 170, price: 800 },
  { name: "Amstel", quantity: 165, price: 800 },
  { name: "Antárctica", quantity: 180, price: 800 },
  { name: "Brahma Duplo Malte", quantity: 180, price: 800 },
  { name: "Devassa", quantity: 136, price: 700 },
  { name: "Heineken", quantity: 240, price: 1200 },
  { name: "Stella", quantity: 240, price: 1200 },
];

async function main() {
  const db = await getDb();
  if (!db) throw new Error("DATABASE_URL não configurada.");
  for (const product of initialProducts) {
    const [existing] = await db.select({ id: products.id }).from(products).where(eq(products.name, product.name)).limit(1);
    if (existing) continue;
    await db.transaction(async tx => {
      const [created] = await tx.insert(products).values({ name: product.name, unit: "un", stockQuantity: product.quantity, salePriceCents: product.price, boxPriceCents: product.price * 24, minimumStock: 0 }).returning({ id: products.id });
      await tx.insert(stockLots).values({ productId: created.id, quantityRemaining: product.quantity, unitCostCents: null });
      await tx.insert(stockMovements).values({ productId: created.id, movementType: "abertura", quantityDelta: product.quantity, note: "Estoque inicial informado pelo usuário; custo ainda não cadastrado." });
    });
  }
  for (const name of ["Zélia", "Maria da Torre", "Selma", "Cândido"]) {
    const [existing] = await db.select({ id: customers.id }).from(customers).where(eq(customers.name, name)).limit(1);
    if (!existing) await db.insert(customers).values({ name });
  }
  for (const name of ["Alberto", "Andressa", "Silvana"]) {
    const [existing] = await db.select({ id: sellers.id }).from(sellers).where(eq(sellers.name, name)).limit(1);
    if (!existing) await db.insert(sellers).values({ name });
  }
  console.log("Carga inicial concluída: produtos, clientes e vendedores.");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => {
  await closeDb();
});
