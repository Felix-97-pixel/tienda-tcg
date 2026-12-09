-- Migración 100% aditiva y segura (sin pérdida de datos):
-- SPEC-002: Ubicaciones Físicas de Inventario (Carpetas / Cajas TCG) y Snapshot de Picking en OrderItem

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'StorageLocationType') THEN
    CREATE TYPE "StorageLocationType" AS ENUM ('BINDER', 'BOX', 'DISPLAY', 'OTHER');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "StorageLocation" (
  "id" TEXT NOT NULL,
  "storeId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "code" TEXT,
  "type" "StorageLocationType" NOT NULL DEFAULT 'BINDER',
  "color" TEXT,
  "description" TEXT,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StorageLocation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "StorageLocation_storeId_name_key"
  ON "StorageLocation"("storeId", "name");

CREATE INDEX IF NOT EXISTS "StorageLocation_storeId_idx"
  ON "StorageLocation"("storeId");

CREATE INDEX IF NOT EXISTS "StorageLocation_storeId_type_idx"
  ON "StorageLocation"("storeId", "type");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'StorageLocation_storeId_fkey'
  ) THEN
    ALTER TABLE "StorageLocation"
      ADD CONSTRAINT "StorageLocation_storeId_fkey"
      FOREIGN KEY ("storeId") REFERENCES "Store"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

ALTER TABLE "InventoryItem"
  ADD COLUMN IF NOT EXISTS "storageLocationId" TEXT;

CREATE INDEX IF NOT EXISTS "InventoryItem_storeId_storageLocationId_idx"
  ON "InventoryItem"("storeId", "storageLocationId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'InventoryItem_storageLocationId_fkey'
  ) THEN
    ALTER TABLE "InventoryItem"
      ADD CONSTRAINT "InventoryItem_storageLocationId_fkey"
      FOREIGN KEY ("storageLocationId") REFERENCES "StorageLocation"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

ALTER TABLE "OrderItem"
  ADD COLUMN IF NOT EXISTS "storageLocationName" TEXT,
  ADD COLUMN IF NOT EXISTS "storageLocationCode" TEXT;
