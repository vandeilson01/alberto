ALTER TABLE public."saleItems" ALTER COLUMN "packageQuantity" TYPE numeric(10,2) USING "packageQuantity"::numeric;
