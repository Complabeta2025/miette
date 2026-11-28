-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "StopStatus" ADD VALUE 'PARTIEL';
ALTER TYPE "StopStatus" ADD VALUE 'REFUSE';
ALTER TYPE "StopStatus" ADD VALUE 'REPORTE';

-- AlterTable
ALTER TABLE "Collection" ADD COLUMN     "piecesTaken" INTEGER;

-- AlterTable
ALTER TABLE "PickupStop" ADD COLUMN     "cashDueCents" INTEGER,
ADD COLUMN     "cashReceivedCents" INTEGER,
ADD COLUMN     "reason" TEXT,
ADD COLUMN     "trip" INTEGER NOT NULL DEFAULT 1;
