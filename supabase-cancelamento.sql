-- Use esta atualização somente em uma base Alberto existente que já tenha as migrações 0000 e 0001.
-- O script adiciona os campos de cancelamento e registra a migração 0002 para o Drizzle.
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
