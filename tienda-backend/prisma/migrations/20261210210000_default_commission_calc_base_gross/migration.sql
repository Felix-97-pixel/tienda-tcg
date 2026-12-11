-- SPEC-005: Comisión 10% neto íntegro para TapTrade + 19% IVA (11.9% bruto sobre PVP)
-- Cambio no destructivo: actualiza el valor por defecto de commissionCalcBase a 'GROSS'
-- y alinea las empresas existentes que estaban en 'NET'. Las órdenes históricas conservan su snapshot.

ALTER TABLE "Company" ALTER COLUMN "commissionCalcBase" SET DEFAULT 'GROSS';
ALTER TABLE "VendorOrder" ALTER COLUMN "commissionCalcBase" SET DEFAULT 'GROSS';

UPDATE "Company" SET "commissionCalcBase" = 'GROSS' WHERE "commissionCalcBase" = 'NET';
