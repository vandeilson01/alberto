-- Atualização idempotente para bases que já aplicaram as migrações 0000 a 0003.
-- Execute no SQL Editor do Supabase antes de publicar esta versão.
BEGIN;
ALTER TABLE public."sales" ADD COLUMN IF NOT EXISTS "discountCents" integer DEFAULT 0 NOT NULL;
INSERT INTO drizzle.__drizzle_migrations (hash, created_at)
SELECT 'e25fdff50078a0e9564a3643f4c659cae862f3d0239548d8efc2b17ece2ad1cb', 1796921671149
WHERE NOT EXISTS (SELECT 1 FROM drizzle.__drizzle_migrations WHERE hash = 'e25fdff50078a0e9564a3643f4c659cae862f3d0239548d8efc2b17ece2ad1cb');
COMMIT;
