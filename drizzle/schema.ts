import { boolean, index, int, mysqlEnum, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export const products = mysqlTable("products", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 120 }).notNull().unique(),
  unit: varchar("unit", { length: 16 }).default("un").notNull(),
  stockQuantity: int("stockQuantity").default(0).notNull(),
  salePriceCents: int("salePriceCents").default(0).notNull(),
  minimumStock: int("minimumStock").default(0).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, table => [index("products_active_idx").on(table.isActive)]);

export const customers = mysqlTable("customers", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 140 }).notNull(),
  phone: varchar("phone", { length: 32 }),
  notes: text("notes"),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => [index("customers_name_idx").on(table.name)]);

export const sellers = mysqlTable("sellers", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 140 }).notNull(),
  phone: varchar("phone", { length: 32 }),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => [index("sellers_name_idx").on(table.name)]);

export const suppliers = mysqlTable("suppliers", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  phone: varchar("phone", { length: 32 }),
  notes: text("notes"),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => [index("suppliers_name_idx").on(table.name)]);

export const purchases = mysqlTable("purchases", {
  id: int("id").autoincrement().primaryKey(),
  supplierId: int("supplierId").notNull().references(() => suppliers.id),
  totalCents: int("totalCents").notNull(),
  note: text("note"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => [index("purchases_date_idx").on(table.createdAt)]);

export const purchaseItems = mysqlTable("purchaseItems", {
  id: int("id").autoincrement().primaryKey(),
  purchaseId: int("purchaseId").notNull().references(() => purchases.id),
  productId: int("productId").notNull().references(() => products.id),
  quantity: int("quantity").notNull(),
  unitCostCents: int("unitCostCents").notNull(),
  totalCostCents: int("totalCostCents").notNull(),
}, table => [index("purchase_items_purchase_idx").on(table.purchaseId)]);

export const sales = mysqlTable("sales", {
  id: int("id").autoincrement().primaryKey(),
  customerId: int("customerId").notNull().references(() => customers.id),
  sellerId: int("sellerId").notNull().references(() => sellers.id),
  paymentMethod: mysqlEnum("paymentMethod", ["pix", "boleto", "credito"]).notNull(),
  paymentTerm: mysqlEnum("paymentTerm", ["avista", "prazo"]).notNull(),
  dueDate: varchar("dueDate", { length: 10 }),
  totalCents: int("totalCents").notNull(),
  paymentStatus: mysqlEnum("paymentStatus", ["pago", "parcial", "pendente"]).default("pendente").notNull(),
  note: text("note"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => [index("sales_date_idx").on(table.createdAt), index("sales_customer_idx").on(table.customerId)]);

export const saleItems = mysqlTable("saleItems", {
  id: int("id").autoincrement().primaryKey(),
  saleId: int("saleId").notNull().references(() => sales.id),
  productId: int("productId").notNull().references(() => products.id),
  quantity: int("quantity").notNull(),
  unitPriceCents: int("unitPriceCents").notNull(),
  totalPriceCents: int("totalPriceCents").notNull(),
  totalCostCents: int("totalCostCents"),
}, table => [index("sale_items_sale_idx").on(table.saleId)]);

export const payments = mysqlTable("payments", {
  id: int("id").autoincrement().primaryKey(),
  saleId: int("saleId").notNull().references(() => sales.id),
  amountCents: int("amountCents").notNull(),
  paymentMethod: mysqlEnum("paymentMethod", ["pix", "boleto", "credito"]).notNull(),
  note: text("note"),
  receivedAt: timestamp("receivedAt").defaultNow().notNull(),
}, table => [index("payments_sale_idx").on(table.saleId)]);

export const stockLots = mysqlTable("stockLots", {
  id: int("id").autoincrement().primaryKey(),
  productId: int("productId").notNull().references(() => products.id),
  purchaseId: int("purchaseId").references(() => purchases.id),
  quantityRemaining: int("quantityRemaining").notNull(),
  unitCostCents: int("unitCostCents"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => [index("stock_lots_product_idx").on(table.productId, table.createdAt)]);

export const stockMovements = mysqlTable("stockMovements", {
  id: int("id").autoincrement().primaryKey(),
  productId: int("productId").notNull().references(() => products.id),
  movementType: mysqlEnum("movementType", ["abertura", "entrada", "venda", "ajuste"]).notNull(),
  quantityDelta: int("quantityDelta").notNull(),
  unitCostCents: int("unitCostCents"),
  referenceId: int("referenceId"),
  note: text("note"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => [index("stock_movements_product_idx").on(table.productId, table.createdAt)]);

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type Product = typeof products.$inferSelect;
export type Customer = typeof customers.$inferSelect;
export type Seller = typeof sellers.$inferSelect;
export type Supplier = typeof suppliers.$inferSelect;
export type Sale = typeof sales.$inferSelect;
