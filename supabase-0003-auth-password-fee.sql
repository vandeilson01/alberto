-- Atualização idempotente para bancos Alberto que já aplicaram as migrações 0000 a 0002.
-- Execute no SQL Editor do Supabase antes de publicar a nova versão.
BEGIN;
ALTER TABLE public."sales" ADD COLUMN IF NOT EXISTS "feeCents" integer DEFAULT 0 NOT NULL;
ALTER TABLE public."users" ADD COLUMN IF NOT EXISTS "passwordHash" text;
INSERT INTO drizzle.__drizzle_migrations (hash, created_at)
SELECT '01574638ef027293ea20e14094504b4efdcd9ea686c9e126a3e413843a571cb9', 1796837399683
WHERE NOT EXISTS (SELECT 1 FROM drizzle.__drizzle_migrations WHERE hash = '01574638ef027293ea20e14094504b4efdcd9ea686c9e126a3e413843a571cb9');
COMMIT;
