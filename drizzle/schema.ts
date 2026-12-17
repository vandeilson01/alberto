import { boolean, index, integer, numeric, pgEnum, pgTable, serial, text, timestamp, varchar } from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", ["user", "admin"]);
export const paymentMethodEnum = pgEnum("payment_method", ["dinheiro", "pix", "boleto", "credito", "misto"]);
export const paymentEntryMethodEnum = pgEnum("payment_entry_method", ["dinheiro", "pix", "boleto", "credito"]);
export const packageTypeEnum = pgEnum("package_type", ["unidade", "meia_caixa", "caixa"]);
export const paymentTermEnum = pgEnum("payment_term", ["avista", "prazo"]);
export const paymentStatusEnum = pgEnum("payment_status", ["pago", "parcial", "pendente"]);
export const movementTypeEnum = pgEnum("stock_movement_type", ["abertura", "entrada", "venda", "ajuste", "cancelamento"]);

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: userRoleEnum("role").default("user").notNull(),
  passwordHash: text("passwordHash"),
  createdAt: timestamp("createdAt", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true, mode: "date" }).defaultNow().$onUpdate(() => new Date()).notNull(),
  lastSignedIn: timestamp("lastSignedIn", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
});

export const products = pgTable("products", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 120 }).notNull().unique(),
  unit: varchar("unit", { length: 16 }).default("un").notNull(),
  stockQuantity: integer("stockQuantity").default(0).notNull(),
  salePriceCents: integer("salePriceCents").default(0).notNull(),
  boxPriceCents: integer("boxPriceCents").default(0).notNull(),
  minimumStock: integer("minimumStock").default(0).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true, mode: "date" }).defaultNow().$onUpdate(() => new Date()).notNull(),
}, table => [index("products_active_idx").on(table.isActive)]);

export const customers = pgTable("customers", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 140 }).notNull(),
  phone: varchar("phone", { length: 32 }),
  notes: text("notes"),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, table => [index("customers_name_idx").on(table.name)]);

export const sellers = pgTable("sellers", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 140 }).notNull(),
  phone: varchar("phone", { length: 32 }),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, table => [index("sellers_name_idx").on(table.name)]);

export const suppliers = pgTable("suppliers", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  phone: varchar("phone", { length: 32 }),
  notes: text("notes"),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
});

export const purchases = pgTable("purchases", {
  id: serial("id").primaryKey(),
  supplierId: integer("supplierId").notNull().references(() => suppliers.id),
  totalCents: integer("totalCents").notNull(),
  note: text("note"),
  createdAt: timestamp("createdAt", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, table => [index("purchases_date_idx").on(table.createdAt)]);

export const purchaseItems = pgTable("purchaseItems", {
  id: serial("id").primaryKey(),
  purchaseId: integer("purchaseId").notNull().references(() => purchases.id),
  productId: integer("productId").notNull().references(() => products.id),
  quantity: integer("quantity").notNull(),
  unitCostCents: integer("unitCostCents").notNull(),
  totalCostCents: integer("totalCostCents").notNull(),
}, table => [index("purchase_items_purchase_idx").on(table.purchaseId)]);

export const sales = pgTable("sales", {
  id: serial("id").primaryKey(),
  customerId: integer("customerId").notNull().references(() => customers.id),
  sellerId: integer("sellerId").notNull().references(() => sellers.id),
  paymentMethod: paymentMethodEnum("paymentMethod").notNull(),
  paymentTerm: paymentTermEnum("paymentTerm").notNull(),
  installmentCount: integer("installmentCount").default(1).notNull(),
  dueDate: varchar("dueDate", { length: 10 }),
  feeCents: integer("feeCents").default(0).notNull(),
  discountCents: integer("discountCents").default(0).notNull(),
  totalCents: integer("totalCents").notNull(),
  paymentStatus: paymentStatusEnum("paymentStatus").default("pendente").notNull(),
  note: text("note"),
  cancelledAt: timestamp("cancelledAt", { withTimezone: true, mode: "date" }),
  cancelledBy: integer("cancelledBy").references(() => users.id),
  cancellationReason: text("cancellationReason"),
  createdAt: timestamp("createdAt", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, table => [index("sales_date_idx").on(table.createdAt), index("sales_customer_idx").on(table.customerId)]);

export const saleItems = pgTable("saleItems", {
  id: serial("id").primaryKey(),
  saleId: integer("saleId").notNull().references(() => sales.id),
  productId: integer("productId").notNull().references(() => products.id),
  quantity: integer("quantity").notNull(),
  packageType: packageTypeEnum("packageType").default("unidade").notNull(),
  packageQuantity: numeric("packageQuantity", { precision: 10, scale: 2, mode: "number" }).default(1).notNull(),
  unitsPerPackage: integer("unitsPerPackage").default(1).notNull(),
  unitPriceCents: integer("unitPriceCents").notNull(),
  totalPriceCents: integer("totalPriceCents").notNull(),
  totalCostCents: integer("totalCostCents"),
}, table => [index("sale_items_sale_idx").on(table.saleId)]);

export const saleItemLots = pgTable("saleItemLots", {
  id: serial("id").primaryKey(),
  saleItemId: integer("saleItemId").notNull().references(() => saleItems.id),
  stockLotId: integer("stockLotId").notNull().references(() => stockLots.id),
  quantity: integer("quantity").notNull(),
}, table => [index("sale_item_lots_item_idx").on(table.saleItemId)]);

export const payments = pgTable("payments", {
  id: serial("id").primaryKey(),
  saleId: integer("saleId").notNull().references(() => sales.id),
  amountCents: integer("amountCents").notNull(),
  paymentMethod: paymentEntryMethodEnum("paymentMethod").notNull(),
  note: text("note"),
  receivedAt: timestamp("receivedAt", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, table => [index("payments_sale_idx").on(table.saleId)]);

export const stockLots = pgTable("stockLots", {
  id: serial("id").primaryKey(),
  productId: integer("productId").notNull().references(() => products.id),
  purchaseId: integer("purchaseId").references(() => purchases.id),
  quantityRemaining: integer("quantityRemaining").notNull(),
  unitCostCents: integer("unitCostCents"),
  createdAt: timestamp("createdAt", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, table => [index("stock_lots_product_idx").on(table.productId, table.createdAt)]);

export const stockMovements = pgTable("stockMovements", {
  id: serial("id").primaryKey(),
  productId: integer("productId").notNull().references(() => products.id),
  movementType: movementTypeEnum("movementType").notNull(),
  quantityDelta: integer("quantityDelta").notNull(),
  unitCostCents: integer("unitCostCents"),
  referenceId: integer("referenceId"),
  note: text("note"),
  createdAt: timestamp("createdAt", { withTimezone: true, mode: "date" }).defaultNow().notNull(),
}, table => [index("stock_movements_product_idx").on(table.productId, table.createdAt)]);

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type Product = typeof products.$inferSelect;
export type Customer = typeof customers.$inferSelect;
export type Seller = typeof sellers.$inferSelect;
export type Supplier = typeof suppliers.$inferSelect;
export type Sale = typeof sales.$inferSelect;
