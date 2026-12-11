CREATE TYPE "public"."stock_movement_type" AS ENUM('abertura', 'entrada', 'venda', 'ajuste');--> statement-breakpoint
CREATE TYPE "public"."payment_method" AS ENUM('pix', 'boleto', 'credito');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('pago', 'parcial', 'pendente');--> statement-breakpoint
CREATE TYPE "public"."payment_term" AS ENUM('avista', 'prazo');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('user', 'admin');--> statement-breakpoint
CREATE TABLE "customers" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(140) NOT NULL,
	"phone" varchar(32),
	"notes" text,
	"isActive" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" serial PRIMARY KEY NOT NULL,
	"saleId" integer NOT NULL,
	"amountCents" integer NOT NULL,
	"paymentMethod" "payment_method" NOT NULL,
	"note" text,
	"receivedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(120) NOT NULL,
	"unit" varchar(16) DEFAULT 'un' NOT NULL,
	"stockQuantity" integer DEFAULT 0 NOT NULL,
	"salePriceCents" integer DEFAULT 0 NOT NULL,
	"minimumStock" integer DEFAULT 0 NOT NULL,
	"isActive" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "products_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "purchaseItems" (
	"id" serial PRIMARY KEY NOT NULL,
	"purchaseId" integer NOT NULL,
	"productId" integer NOT NULL,
	"quantity" integer NOT NULL,
	"unitCostCents" integer NOT NULL,
	"totalCostCents" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "purchases" (
	"id" serial PRIMARY KEY NOT NULL,
	"supplierId" integer NOT NULL,
	"totalCents" integer NOT NULL,
	"note" text,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "saleItems" (
	"id" serial PRIMARY KEY NOT NULL,
	"saleId" integer NOT NULL,
	"productId" integer NOT NULL,
	"quantity" integer NOT NULL,
	"unitPriceCents" integer NOT NULL,
	"totalPriceCents" integer NOT NULL,
	"totalCostCents" integer
);
--> statement-breakpoint
CREATE TABLE "sales" (
	"id" serial PRIMARY KEY NOT NULL,
	"customerId" integer NOT NULL,
	"sellerId" integer NOT NULL,
	"paymentMethod" "payment_method" NOT NULL,
	"paymentTerm" "payment_term" NOT NULL,
	"dueDate" varchar(10),
	"totalCents" integer NOT NULL,
	"paymentStatus" "payment_status" DEFAULT 'pendente' NOT NULL,
	"note" text,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sellers" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(140) NOT NULL,
	"phone" varchar(32),
	"isActive" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stockLots" (
	"id" serial PRIMARY KEY NOT NULL,
	"productId" integer NOT NULL,
	"purchaseId" integer,
	"quantityRemaining" integer NOT NULL,
	"unitCostCents" integer,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stockMovements" (
	"id" serial PRIMARY KEY NOT NULL,
	"productId" integer NOT NULL,
	"movementType" "stock_movement_type" NOT NULL,
	"quantityDelta" integer NOT NULL,
	"unitCostCents" integer,
	"referenceId" integer,
	"note" text,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "suppliers" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(160) NOT NULL,
	"phone" varchar(32),
	"notes" text,
	"isActive" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"openId" varchar(64) NOT NULL,
	"name" text,
	"email" varchar(320),
	"loginMethod" varchar(64),
	"role" "user_role" DEFAULT 'user' NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	"lastSignedIn" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_openId_unique" UNIQUE("openId")
);
--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_saleId_sales_id_fk" FOREIGN KEY ("saleId") REFERENCES "public"."sales"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchaseItems" ADD CONSTRAINT "purchaseItems_purchaseId_purchases_id_fk" FOREIGN KEY ("purchaseId") REFERENCES "public"."purchases"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchaseItems" ADD CONSTRAINT "purchaseItems_productId_products_id_fk" FOREIGN KEY ("productId") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_supplierId_suppliers_id_fk" FOREIGN KEY ("supplierId") REFERENCES "public"."suppliers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saleItems" ADD CONSTRAINT "saleItems_saleId_sales_id_fk" FOREIGN KEY ("saleId") REFERENCES "public"."sales"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saleItems" ADD CONSTRAINT "saleItems_productId_products_id_fk" FOREIGN KEY ("productId") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_customerId_customers_id_fk" FOREIGN KEY ("customerId") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_sellerId_sellers_id_fk" FOREIGN KEY ("sellerId") REFERENCES "public"."sellers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stockLots" ADD CONSTRAINT "stockLots_productId_products_id_fk" FOREIGN KEY ("productId") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stockLots" ADD CONSTRAINT "stockLots_purchaseId_purchases_id_fk" FOREIGN KEY ("purchaseId") REFERENCES "public"."purchases"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stockMovements" ADD CONSTRAINT "stockMovements_productId_products_id_fk" FOREIGN KEY ("productId") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "customers_name_idx" ON "customers" USING btree ("name");--> statement-breakpoint
CREATE INDEX "payments_sale_idx" ON "payments" USING btree ("saleId");--> statement-breakpoint
CREATE INDEX "products_active_idx" ON "products" USING btree ("isActive");--> statement-breakpoint
CREATE INDEX "purchase_items_purchase_idx" ON "purchaseItems" USING btree ("purchaseId");--> statement-breakpoint
CREATE INDEX "purchases_date_idx" ON "purchases" USING btree ("createdAt");--> statement-breakpoint
CREATE INDEX "sale_items_sale_idx" ON "saleItems" USING btree ("saleId");--> statement-breakpoint
CREATE INDEX "sales_date_idx" ON "sales" USING btree ("createdAt");--> statement-breakpoint
CREATE INDEX "sales_customer_idx" ON "sales" USING btree ("customerId");--> statement-breakpoint
CREATE INDEX "sellers_name_idx" ON "sellers" USING btree ("name");--> statement-breakpoint
CREATE INDEX "stock_lots_product_idx" ON "stockLots" USING btree ("productId","createdAt");--> statement-breakpoint
CREATE INDEX "stock_movements_product_idx" ON "stockMovements" USING btree ("productId","createdAt");