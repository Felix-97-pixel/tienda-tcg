-- Migración 100% aditiva y segura (sin pérdida de datos):
-- SPEC-004: Solicitudes / Postulaciones de Cuentas de Tienda con Filtro Manual en Superadmin

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'StoreApplicationStatus') THEN
    CREATE TYPE "StoreApplicationStatus" AS ENUM ('NEW', 'IN_PROGRESS', 'CLOSED');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "StoreApplication" (
  "id" TEXT NOT NULL,
  "applicantName" TEXT NOT NULL,
  "applicantEmail" TEXT NOT NULL,
  "applicantPhone" TEXT NOT NULL,
  "storeName" TEXT NOT NULL,
  "desiredSubdomain" TEXT,
  "businessType" TEXT NOT NULL DEFAULT 'PHYSICAL_STORE',
  "hasSiiActivity" BOOLEAN NOT NULL DEFAULT false,
  "rut" TEXT,
  "city" TEXT,
  "address" TEXT,
  "socialUrl" TEXT,
  "gamesOfInterest" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "estimatedInventory" TEXT,
  "message" TEXT,
  "status" "StoreApplicationStatus" NOT NULL DEFAULT 'NEW',
  "adminNotes" TEXT,
  "reviewedByUserId" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StoreApplication_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "StoreApplication_status_idx"
  ON "StoreApplication"("status");

CREATE INDEX IF NOT EXISTS "StoreApplication_applicantEmail_idx"
  ON "StoreApplication"("applicantEmail");

CREATE INDEX IF NOT EXISTS "StoreApplication_createdAt_idx"
  ON "StoreApplication"("createdAt");
