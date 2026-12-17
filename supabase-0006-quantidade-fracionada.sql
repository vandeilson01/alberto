-- Permite registrar meia caixa (0,5) e outras quantidades fracionadas. Seguro para reaplicação.
ALTER TABLE public."saleItems" ALTER COLUMN "packageQuantity" TYPE numeric(10,2) USING "packageQuantity"::numeric;
