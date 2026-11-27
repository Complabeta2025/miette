-- CreateEnum
CREATE TYPE "Role" AS ENUM ('BAKERY', 'COLLECTOR', 'ADMIN');

-- CreateEnum
CREATE TYPE "Category" AS ENUM ('PAIN', 'VIENNOISERIE', 'PATISSERIE', 'AUTRE');

-- CreateEnum
CREATE TYPE "Unit" AS ENUM ('KG', 'PIECES');

-- CreateEnum
CREATE TYPE "TransportMode" AS ENUM ('VELO_CARGO', 'UTILITAIRE_ELEC');

-- CreateEnum
CREATE TYPE "DestinationType" AS ENUM ('TRANSFORMATEUR', 'ASSOCIATION', 'METHANISATION');

-- CreateEnum
CREATE TYPE "RouteStatus" AS ENUM ('PLANIFIEE', 'EN_COURS', 'TERMINEE');

-- CreateEnum
CREATE TYPE "StopStatus" AS ENUM ('A_FAIRE', 'COLLECTE', 'ABSENT', 'ANNULE');

-- CreateEnum
CREATE TYPE "IssueType" AS ENUM ('COLLECTEUR_ABSENT', 'QUANTITE_ERRONEE', 'AUTRE');

-- CreateEnum
CREATE TYPE "IssueStatus" AS ENUM ('OUVERT', 'RESOLU');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "bakeryId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Bakery" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "postalCode" TEXT NOT NULL,
    "city" TEXT NOT NULL DEFAULT 'Paris',
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "contactName" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "pickupWindowStart" TEXT NOT NULL DEFAULT '17:30',
    "pickupWindowEnd" TEXT NOT NULL DEFAULT '19:30',
    "declarationCutoff" TEXT NOT NULL DEFAULT '17:00',
    "closedDays" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Bakery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Collector" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "transportMode" "TransportMode" NOT NULL DEFAULT 'VELO_CARGO',
    "capacityKg" DOUBLE PRECISION NOT NULL DEFAULT 80,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Collector_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Destination" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "DestinationType" NOT NULL,
    "address" TEXT,
    "acceptedCategories" "Category"[] DEFAULT ARRAY[]::"Category"[],
    "contact" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Destination_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "co2PerKgFood" DOUBLE PRECISION NOT NULL DEFAULT 2.0,
    "co2PerKmVeloCargo" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "co2PerKmUtilitaire" DOUBLE PRECISION NOT NULL DEFAULT 0.05,
    "detourVeloCargo" DOUBLE PRECISION NOT NULL DEFAULT 1.3,
    "detourUtilitaire" DOUBLE PRECISION NOT NULL DEFAULT 1.4,
    "pieceToKg" JSONB NOT NULL,
    "reminderMinutesBefore" INTEGER NOT NULL DEFAULT 30,
    "depotName" TEXT NOT NULL DEFAULT 'Dépôt',
    "depotAddress" TEXT NOT NULL DEFAULT '',
    "depotLat" DOUBLE PRECISION NOT NULL,
    "depotLng" DOUBLE PRECISION NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PickupDeclaration" (
    "id" TEXT NOT NULL,
    "bakeryId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "category" "Category",
    "estimatedQty" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "unit" "Unit" NOT NULL DEFAULT 'KG',
    "estimatedKg" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "photoUrl" TEXT,
    "nothingToDeclare" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PickupDeclaration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Route" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "collectorId" TEXT NOT NULL,
    "status" "RouteStatus" NOT NULL DEFAULT 'PLANIFIEE',
    "estimatedKg" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "distanceKm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "startedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Route_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PickupStop" (
    "id" TEXT NOT NULL,
    "routeId" TEXT NOT NULL,
    "bakeryId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "status" "StopStatus" NOT NULL DEFAULT 'A_FAIRE',
    "estimatedKg" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "collectedAt" TIMESTAMP(3),
    "temperatureC" DOUBLE PRECISION,
    "visualCheckOk" BOOLEAN,
    "notes" TEXT,
    "photoUrl" TEXT,
    "clientId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PickupStop_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Collection" (
    "id" TEXT NOT NULL,
    "stopId" TEXT NOT NULL,
    "category" "Category" NOT NULL,
    "actualWeightKg" DOUBLE PRECISION NOT NULL,
    "destinationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Collection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Issue" (
    "id" TEXT NOT NULL,
    "bakeryId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "type" "IssueType" NOT NULL,
    "message" TEXT NOT NULL,
    "status" "IssueStatus" NOT NULL DEFAULT 'OUVERT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Issue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" BIGSERIAL NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "prevHash" TEXT NOT NULL,
    "hash" TEXT NOT NULL,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_bakeryId_idx" ON "User"("bakeryId");

-- CreateIndex
CREATE UNIQUE INDEX "Collector_userId_key" ON "Collector"("userId");

-- CreateIndex
CREATE INDEX "PickupDeclaration_date_idx" ON "PickupDeclaration"("date");

-- CreateIndex
CREATE UNIQUE INDEX "PickupDeclaration_bakeryId_date_category_key" ON "PickupDeclaration"("bakeryId", "date", "category");

-- CreateIndex
CREATE INDEX "Route_date_idx" ON "Route"("date");

-- CreateIndex
CREATE UNIQUE INDEX "Route_date_collectorId_key" ON "Route"("date", "collectorId");

-- CreateIndex
CREATE UNIQUE INDEX "PickupStop_clientId_key" ON "PickupStop"("clientId");

-- CreateIndex
CREATE INDEX "PickupStop_bakeryId_idx" ON "PickupStop"("bakeryId");

-- CreateIndex
CREATE UNIQUE INDEX "Collection_stopId_category_key" ON "Collection"("stopId", "category");

-- CreateIndex
CREATE UNIQUE INDEX "AuditLog_hash_key" ON "AuditLog"("hash");

-- CreateIndex
CREATE INDEX "AuditLog_entity_entityId_idx" ON "AuditLog"("entity", "entityId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_bakeryId_fkey" FOREIGN KEY ("bakeryId") REFERENCES "Bakery"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Collector" ADD CONSTRAINT "Collector_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PickupDeclaration" ADD CONSTRAINT "PickupDeclaration_bakeryId_fkey" FOREIGN KEY ("bakeryId") REFERENCES "Bakery"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Route" ADD CONSTRAINT "Route_collectorId_fkey" FOREIGN KEY ("collectorId") REFERENCES "Collector"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PickupStop" ADD CONSTRAINT "PickupStop_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "Route"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PickupStop" ADD CONSTRAINT "PickupStop_bakeryId_fkey" FOREIGN KEY ("bakeryId") REFERENCES "Bakery"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Collection" ADD CONSTRAINT "Collection_stopId_fkey" FOREIGN KEY ("stopId") REFERENCES "PickupStop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Collection" ADD CONSTRAINT "Collection_destinationId_fkey" FOREIGN KEY ("destinationId") REFERENCES "Destination"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Issue" ADD CONSTRAINT "Issue_bakeryId_fkey" FOREIGN KEY ("bakeryId") REFERENCES "Bakery"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Journal d'audit append-only : toute modification ou suppression est refusée.
CREATE OR REPLACE FUNCTION audit_log_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'AuditLog est en ajout seul (append-only) : % refusé', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_log_no_update_delete
  BEFORE UPDATE OR DELETE ON "AuditLog"
  FOR EACH ROW EXECUTE FUNCTION audit_log_immutable();
