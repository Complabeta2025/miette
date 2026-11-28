-- CreateEnum
CREATE TYPE "SaleMode" AS ENUM ('DON', 'VENTE');

-- AlterTable
ALTER TABLE "Bakery" ADD COLUMN     "pendingApproval" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "PickupDeclaration" ADD COLUMN     "mode" "SaleMode" NOT NULL DEFAULT 'DON',
ADD COLUMN     "totalPriceCents" INTEGER,
ADD COLUMN     "unitPriceCents" INTEGER;

-- CreateTable
CREATE TABLE "PasswordResetToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordResetToken_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PasswordResetToken_tokenHash_key" ON "PasswordResetToken"("tokenHash");

-- CreateIndex
CREATE INDEX "PasswordResetToken_userId_idx" ON "PasswordResetToken"("userId");

-- AddForeignKey
ALTER TABLE "PasswordResetToken" ADD CONSTRAINT "PasswordResetToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
