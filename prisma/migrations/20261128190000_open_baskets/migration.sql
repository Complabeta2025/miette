ALTER TYPE "Role" ADD VALUE 'PICKER';

CREATE TYPE "BasketStatus" AS ENUM ('DISPONIBLE', 'RESERVE', 'RECUPERE', 'RETIRE');

CREATE TABLE "Basket" (
    "id" TEXT NOT NULL,
    "bakeryId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "contents" TEXT NOT NULL,
    "quantity" TEXT NOT NULL,
    "priceCents" INTEGER NOT NULL,
    "pickupStart" TIMESTAMP(3) NOT NULL,
    "pickupEnd" TIMESTAMP(3) NOT NULL,
    "status" "BasketStatus" NOT NULL DEFAULT 'DISPONIBLE',
    "pickerId" TEXT,
    "pickupCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Basket_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Basket_valid_window" CHECK ("pickupStart" < "pickupEnd"),
    CONSTRAINT "Basket_nonnegative_price" CHECK ("priceCents" >= 0),
    CONSTRAINT "Basket_valid_reservation" CHECK (
      ("status" = 'RESERVE' AND "pickerId" IS NOT NULL AND "pickupCode" IS NOT NULL)
      OR ("status" <> 'RESERVE' AND "pickupCode" IS NULL)
    )
);

CREATE INDEX "Basket_status_pickupEnd_idx" ON "Basket"("status", "pickupEnd");
CREATE INDEX "Basket_bakeryId_pickupEnd_idx" ON "Basket"("bakeryId", "pickupEnd");
CREATE INDEX "Basket_pickerId_pickupEnd_idx" ON "Basket"("pickerId", "pickupEnd");

ALTER TABLE "Basket" ADD CONSTRAINT "Basket_bakeryId_fkey"
    FOREIGN KEY ("bakeryId") REFERENCES "Bakery"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Basket" ADD CONSTRAINT "Basket_pickerId_fkey"
    FOREIGN KEY ("pickerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
