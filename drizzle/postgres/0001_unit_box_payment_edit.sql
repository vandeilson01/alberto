CREATE TYPE "public"."package_type" AS ENUM('unidade', 'caixa');--> statement-breakpoint
CREATE TYPE "public"."payment_entry_method" AS ENUM('dinheiro', 'pix', 'boleto', 'credito');--> statement-breakpoint
ALTER TYPE "public"."payment_method" ADD VALUE 'dinheiro' BEFORE 'pix';--> statement-breakpoint
ALTER TYPE "public"."payment_method" ADD VALUE 'misto';--> statement-breakpoint
CREATE TABLE "saleItemLots" (
	"id" serial PRIMARY KEY NOT NULL,
	"saleItemId" integer NOT NULL,
	"stockLotId" integer NOT NULL,
	"quantity" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "paymentMethod" SET DATA TYPE "public"."payment_entry_method" USING "paymentMethod"::text::"public"."payment_entry_method";--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "boxPriceCents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
UPDATE "products" SET "boxPriceCents" = "salePriceCents" * 24 WHERE "boxPriceCents" = 0;--> statement-breakpoint
ALTER TABLE "saleItems" ADD COLUMN "packageType" "package_type" DEFAULT 'unidade' NOT NULL;--> statement-breakpoint
ALTER TABLE "saleItems" ADD COLUMN "packageQuantity" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "saleItems" ADD COLUMN "unitsPerPackage" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
UPDATE "saleItems" SET "packageQuantity" = "quantity" WHERE "packageType" = 'unidade' AND "packageQuantity" = 1 AND "unitsPerPackage" = 1;--> statement-breakpoint
ALTER TABLE "sales" ADD COLUMN "installmentCount" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "saleItemLots" ADD CONSTRAINT "saleItemLots_saleItemId_saleItems_id_fk" FOREIGN KEY ("saleItemId") REFERENCES "public"."saleItems"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saleItemLots" ADD CONSTRAINT "saleItemLots_stockLotId_stockLots_id_fk" FOREIGN KEY ("stockLotId") REFERENCES "public"."stockLots"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sale_item_lots_item_idx" ON "saleItemLots" USING btree ("saleItemId");
--> statement-breakpoint
ALTER TABLE "saleItemLots" ENABLE ROW LEVEL SECURITY;
