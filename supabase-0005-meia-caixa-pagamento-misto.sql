-- Execute uma vez no SQL Editor do Supabase; seguro para reaplicação.
ALTER TYPE public.payment_method ADD VALUE IF NOT EXISTS 'dinheiro';
ALTER TYPE public.payment_method ADD VALUE IF NOT EXISTS 'misto';
ALTER TYPE public.package_type ADD VALUE IF NOT EXISTS 'meia_caixa';
