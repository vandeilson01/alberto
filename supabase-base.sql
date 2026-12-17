-- Alberto: schema PostgreSQL + carga inicial para Supabase.
-- Execute no SQL Editor do projeto indicado pelo usuário, em um banco novo.
-- A conexão da aplicação é PostgreSQL; não cole chaves de API neste arquivo.
BEGIN;

DO $$
BEGIN
  CREATE TYPE "public"."stock_movement_type" AS ENUM('abertura', 'entrada', 'venda', 'ajuste');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE "public"."payment_method" AS ENUM('pix', 'boleto', 'credito');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE "public"."payment_status" AS ENUM('pago', 'parcial', 'pendente');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE "public"."payment_term" AS ENUM('avista', 'prazo');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE "public"."user_role" AS ENUM('user', 'admin');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "customers" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(140) NOT NULL,
	"phone" varchar(32),
	"notes" text,
	"isActive" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "payments" (
	"id" serial PRIMARY KEY NOT NULL,
	"saleId" integer NOT NULL,
	"amountCents" integer NOT NULL,
	"paymentMethod" "payment_method" NOT NULL,
	"note" text,
	"receivedAt" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "products" (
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

CREATE TABLE IF NOT EXISTS "purchaseItems" (
	"id" serial PRIMARY KEY NOT NULL,
	"purchaseId" integer NOT NULL,
	"productId" integer NOT NULL,
	"quantity" integer NOT NULL,
	"unitCostCents" integer NOT NULL,
	"totalCostCents" integer NOT NULL
);

CREATE TABLE IF NOT EXISTS "purchases" (
	"id" serial PRIMARY KEY NOT NULL,
	"supplierId" integer NOT NULL,
	"totalCents" integer NOT NULL,
	"note" text,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "saleItems" (
	"id" serial PRIMARY KEY NOT NULL,
	"saleId" integer NOT NULL,
	"productId" integer NOT NULL,
	"quantity" integer NOT NULL,
	"unitPriceCents" integer NOT NULL,
	"totalPriceCents" integer NOT NULL,
	"totalCostCents" integer
);

CREATE TABLE IF NOT EXISTS "sales" (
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

CREATE TABLE IF NOT EXISTS "sellers" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(140) NOT NULL,
	"phone" varchar(32),
	"isActive" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "stockLots" (
	"id" serial PRIMARY KEY NOT NULL,
	"productId" integer NOT NULL,
	"purchaseId" integer,
	"quantityRemaining" integer NOT NULL,
	"unitCostCents" integer,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "stockMovements" (
	"id" serial PRIMARY KEY NOT NULL,
	"productId" integer NOT NULL,
	"movementType" "stock_movement_type" NOT NULL,
	"quantityDelta" integer NOT NULL,
	"unitCostCents" integer,
	"referenceId" integer,
	"note" text,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "suppliers" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(160) NOT NULL,
	"phone" varchar(32),
	"notes" text,
	"isActive" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "users" (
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

DO $$
BEGIN
  ALTER TABLE "payments" ADD CONSTRAINT "payments_saleId_sales_id_fk" FOREIGN KEY ("saleId") REFERENCES "public"."sales"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "purchaseItems" ADD CONSTRAINT "purchaseItems_purchaseId_purchases_id_fk" FOREIGN KEY ("purchaseId") REFERENCES "public"."purchases"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "purchaseItems" ADD CONSTRAINT "purchaseItems_productId_products_id_fk" FOREIGN KEY ("productId") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "purchases" ADD CONSTRAINT "purchases_supplierId_suppliers_id_fk" FOREIGN KEY ("supplierId") REFERENCES "public"."suppliers"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "saleItems" ADD CONSTRAINT "saleItems_saleId_sales_id_fk" FOREIGN KEY ("saleId") REFERENCES "public"."sales"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "saleItems" ADD CONSTRAINT "saleItems_productId_products_id_fk" FOREIGN KEY ("productId") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "sales" ADD CONSTRAINT "sales_customerId_customers_id_fk" FOREIGN KEY ("customerId") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "sales" ADD CONSTRAINT "sales_sellerId_sellers_id_fk" FOREIGN KEY ("sellerId") REFERENCES "public"."sellers"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "stockLots" ADD CONSTRAINT "stockLots_productId_products_id_fk" FOREIGN KEY ("productId") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "stockLots" ADD CONSTRAINT "stockLots_purchaseId_purchases_id_fk" FOREIGN KEY ("purchaseId") REFERENCES "public"."purchases"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE "stockMovements" ADD CONSTRAINT "stockMovements_productId_products_id_fk" FOREIGN KEY ("productId") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS "customers_name_idx" ON "customers" USING btree ("name");

CREATE INDEX IF NOT EXISTS "payments_sale_idx" ON "payments" USING btree ("saleId");

CREATE INDEX IF NOT EXISTS "products_active_idx" ON "products" USING btree ("isActive");

CREATE INDEX IF NOT EXISTS "purchase_items_purchase_idx" ON "purchaseItems" USING btree ("purchaseId");

CREATE INDEX IF NOT EXISTS "purchases_date_idx" ON "purchases" USING btree ("createdAt");

CREATE INDEX IF NOT EXISTS "sale_items_sale_idx" ON "saleItems" USING btree ("saleId");

CREATE INDEX IF NOT EXISTS "sales_date_idx" ON "sales" USING btree ("createdAt");

CREATE INDEX IF NOT EXISTS "sales_customer_idx" ON "sales" USING btree ("customerId");

CREATE INDEX IF NOT EXISTS "sellers_name_idx" ON "sellers" USING btree ("name");

CREATE INDEX IF NOT EXISTS "stock_lots_product_idx" ON "stockLots" USING btree ("productId","createdAt");

CREATE INDEX IF NOT EXISTS "stock_movements_product_idx" ON "stockMovements" USING btree ("productId","createdAt");

-- Cadastros de abertura. Os custos não foram informados; ficam sem custo inicial.
WITH new_products AS (
  INSERT INTO public.products (name, unit, "stockQuantity", "salePriceCents", "minimumStock")
  VALUES
    ('Skol', 'un', 170, 800, 0),
    ('Brahma', 'un', 170, 800, 0),
    ('Amstel', 'un', 165, 800, 0),
    ('Antárctica', 'un', 180, 800, 0),
    ('Brahma Duplo Malte', 'un', 180, 800, 0),
    ('Devassa', 'un', 136, 700, 0),
    ('Heineken', 'un', 240, 1200, 0),
    ('Stella', 'un', 240, 1200, 0)
  ON CONFLICT (name) DO NOTHING
  RETURNING id, "stockQuantity"
), new_lots AS (
  INSERT INTO public."stockLots" ("productId", "quantityRemaining", "unitCostCents")
  SELECT id, "stockQuantity", NULL FROM new_products
  RETURNING "productId"
)
INSERT INTO public."stockMovements" ("productId", "movementType", "quantityDelta", "unitCostCents", "referenceId", note)
SELECT p.id, 'abertura', p."stockQuantity", NULL, NULL,
       'Estoque inicial informado pelo usuário; custo ainda não cadastrado.'
FROM new_products p
JOIN new_lots l ON l."productId" = p.id;
INSERT INTO public.customers (name)
SELECT v.name
FROM (VALUES ('Zélia'), ('Maria da Torre'), ('Selma'), ('Cândido')) AS v(name)
WHERE NOT EXISTS (SELECT 1 FROM public.customers c WHERE c.name = v.name);
INSERT INTO public.sellers (name)
SELECT v.name
FROM (VALUES ('Alberto'), ('Andressa'), ('Silvana')) AS v(name)
WHERE NOT EXISTS (SELECT 1 FROM public.sellers s WHERE s.name = v.name);
-- Sem políticas, a Data API não acessa as tabelas; o backend usa conexão PostgreSQL server-side.
ALTER TABLE public."customers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."payments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."products" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."purchaseItems" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."purchases" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."saleItems" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."sales" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."sellers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."stockLots" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."stockMovements" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."suppliers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."users" ENABLE ROW LEVEL SECURITY;

-- Marca a migração 0000 como aplicada para evitar que Drizzle tente recriar o schema.
-- Hash SHA-256 e timestamp conferidos com a migração e o _journal.json do pacote.
CREATE SCHEMA IF NOT EXISTS drizzle;
CREATE TABLE IF NOT EXISTS drizzle.__drizzle_migrations (
  id SERIAL PRIMARY KEY,
  hash text NOT NULL,
  created_at bigint
);
INSERT INTO drizzle.__drizzle_migrations (hash, created_at)
SELECT 'a61fc9ae78dc820a5518eee4f0a2e3d77246475cab3cb8b819d7ffaf8747f07c', 1796390533784
WHERE NOT EXISTS (
  SELECT 1 FROM drizzle.__drizzle_migrations WHERE hash = 'a61fc9ae78dc820a5518eee4f0a2e3d77246475cab3cb8b819d7ffaf8747f07c'
);
COMMIT;


-- Extensão de vendas: preço da caixa calculado sem desconto presumido.
-- Esta parte é idempotente e também atualiza bases criadas com a versão anterior.
DO $$ BEGIN CREATE TYPE public.package_type AS ENUM ('unidade', 'caixa'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.payment_entry_method AS ENUM ('dinheiro', 'pix', 'boleto', 'credito'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
ALTER TYPE public.payment_method ADD VALUE IF NOT EXISTS 'dinheiro' BEFORE 'pix';
ALTER TYPE public.payment_method ADD VALUE IF NOT EXISTS 'misto';
ALTER TYPE public.package_type ADD VALUE IF NOT EXISTS 'meia_caixa';
ALTER TABLE public."payments" ALTER COLUMN "paymentMethod" TYPE public.payment_entry_method USING "paymentMethod"::text::public.payment_entry_method;
ALTER TABLE public."products" ADD COLUMN IF NOT EXISTS "boxPriceCents" integer DEFAULT 0 NOT NULL;
UPDATE public."products" SET "boxPriceCents" = "salePriceCents" * 24 WHERE "boxPriceCents" = 0;
ALTER TABLE public."saleItems" ADD COLUMN IF NOT EXISTS "packageType" public.package_type DEFAULT 'unidade' NOT NULL;
ALTER TABLE public."saleItems" ADD COLUMN IF NOT EXISTS "packageQuantity" numeric(10,2) DEFAULT 1 NOT NULL;
ALTER TABLE public."saleItems" ADD COLUMN IF NOT EXISTS "unitsPerPackage" integer DEFAULT 1 NOT NULL;
ALTER TABLE public."sales" ADD COLUMN IF NOT EXISTS "installmentCount" integer DEFAULT 1 NOT NULL;
CREATE TABLE IF NOT EXISTS public."saleItemLots" (
  "id" serial PRIMARY KEY NOT NULL,
  "saleItemId" integer NOT NULL,
  "stockLotId" integer NOT NULL,
  "quantity" integer NOT NULL
);
DO $$ BEGIN ALTER TABLE public."saleItemLots" ADD CONSTRAINT "saleItemLots_saleItemId_saleItems_id_fk" FOREIGN KEY ("saleItemId") REFERENCES public."saleItems"("id"); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER TABLE public."saleItemLots" ADD CONSTRAINT "saleItemLots_stockLotId_stockLots_id_fk" FOREIGN KEY ("stockLotId") REFERENCES public."stockLots"("id"); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE INDEX IF NOT EXISTS "sale_item_lots_item_idx" ON public."saleItemLots" USING btree ("saleItemId");
ALTER TABLE public."saleItemLots" ENABLE ROW LEVEL SECURITY;

-- Linhas antigas eram sempre lançadas como unidades físicas; preservar esse snapshot.
UPDATE public."saleItems" SET "packageQuantity" = "quantity"
WHERE "packageType" = 'unidade' AND "packageQuantity" = 1 AND "unitsPerPackage" = 1;

-- Marca a nova migração como aplicada quando esta base completa for usada.
INSERT INTO drizzle.__drizzle_migrations (hash, created_at)
SELECT 'b017b547bdc000568279c125a9065e9a6370bc90315b1afe76fe1d4dde9fb999', 1796393877389
WHERE NOT EXISTS (
  SELECT 1 FROM drizzle.__drizzle_migrations WHERE hash = 'b017b547bdc000568279c125a9065e9a6370bc90315b1afe76fe1d4dde9fb999'
);


-- Cancelamento administrativo de vendas (migração 0002).
-- Para uma base já preenchida, use supabase-cancelamento.sql no SQL Editor.
ALTER TYPE public.stock_movement_type ADD VALUE IF NOT EXISTS 'cancelamento';
ALTER TABLE public."sales" ADD COLUMN IF NOT EXISTS "cancelledAt" timestamp with time zone;
ALTER TABLE public."sales" ADD COLUMN IF NOT EXISTS "cancelledBy" integer;
ALTER TABLE public."sales" ADD COLUMN IF NOT EXISTS "cancellationReason" text;
DO $$ BEGIN
  ALTER TABLE public."sales" ADD CONSTRAINT "sales_cancelledBy_users_id_fk" FOREIGN KEY ("cancelledBy") REFERENCES public."users"("id");
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
INSERT INTO drizzle.__drizzle_migrations (hash, created_at)
SELECT '920d22be45442da36b09ea2f60ad15aeb0b1829f678a0cd082b0c50352e61832', 1796820227940
WHERE NOT EXISTS (
  SELECT 1 FROM drizzle.__drizzle_migrations WHERE hash = '920d22be45442da36b09ea2f60ad15aeb0b1829f678a0cd082b0c50352e61832'
);

-- Taxa financeira e senha alterável pelo administrador (migração 0003).
ALTER TABLE public."sales" ADD COLUMN IF NOT EXISTS "feeCents" integer DEFAULT 0 NOT NULL;
ALTER TABLE public."users" ADD COLUMN IF NOT EXISTS "passwordHash" text;
INSERT INTO drizzle.__drizzle_migrations (hash, created_at)
SELECT '01574638ef027293ea20e14094504b4efdcd9ea686c9e126a3e413843a571cb9', 1796837399683
WHERE NOT EXISTS (SELECT 1 FROM drizzle.__drizzle_migrations WHERE hash = '01574638ef027293ea20e14094504b4efdcd9ea686c9e126a3e413843a571cb9');

-- Desconto por venda (migração 0004).
ALTER TABLE public."sales" ADD COLUMN IF NOT EXISTS "discountCents" integer DEFAULT 0 NOT NULL;
INSERT INTO drizzle.__drizzle_migrations (hash, created_at)
SELECT 'e25fdff50078a0e9564a3643f4c659cae862f3d0239548d8efc2b17ece2ad1cb', 1796921671149
WHERE NOT EXISTS (SELECT 1 FROM drizzle.__drizzle_migrations WHERE hash = 'e25fdff50078a0e9564a3643f4c659cae862f3d0239548d8efc2b17ece2ad1cb');
