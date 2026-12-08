-- Migración 100% aditiva y segura (sin pérdida de datos):
-- Soporte para Mercado Pago Marketplace Split (DIRECT_SPLIT) y Reserva Granular de Stock (15 min)

-- 1. Agregar estado PARTIALLY_PAID al enum OrderStatus
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'PARTIALLY_PAID';

-- 2. Vincular StockReservation de forma granular a VendorOrder
ALTER TABLE "StockReservation"
  ADD COLUMN IF NOT EXISTS "vendorOrderId" TEXT;

CREATE INDEX IF NOT EXISTS "StockReservation_vendorOrderId_idx"
  ON "StockReservation"("vendorOrderId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'StockReservation_vendorOrderId_fkey'
  ) THEN
    ALTER TABLE "StockReservation"
      ADD CONSTRAINT "StockReservation_vendorOrderId_fkey"
      FOREIGN KEY ("vendorOrderId") REFERENCES "VendorOrder"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- 3. Campos de trazabilidad Mercado Pago Marketplace Split en VendorOrder
ALTER TABLE "VendorOrder"
  ADD COLUMN IF NOT EXISTS "mpPreferenceId" TEXT,
  ADD COLUMN IF NOT EXISTS "mpPaymentId" TEXT,
  ADD COLUMN IF NOT EXISTS "mpPaymentStatus" TEXT,
  ADD COLUMN IF NOT EXISTS "mpInitPoint" TEXT,
  ADD COLUMN IF NOT EXISTS "paidAt" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "VendorOrder_mpPaymentId_key"
  ON "VendorOrder"("mpPaymentId");

CREATE INDEX IF NOT EXISTS "VendorOrder_mpPreferenceId_idx"
  ON "VendorOrder"("mpPreferenceId");
