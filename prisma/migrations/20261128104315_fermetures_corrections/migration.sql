-- AlterEnum
ALTER TYPE "IssueType" ADD VALUE 'CORRECTION_DECLARATION';

-- CreateTable
CREATE TABLE "BakeryClosure" (
    "id" TEXT NOT NULL,
    "bakeryId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "reason" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BakeryClosure_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BakeryClosure_bakeryId_date_key" ON "BakeryClosure"("bakeryId", "date");

-- AddForeignKey
ALTER TABLE "BakeryClosure" ADD CONSTRAINT "BakeryClosure_bakeryId_fkey" FOREIGN KEY ("bakeryId") REFERENCES "Bakery"("id") ON DELETE CASCADE ON UPDATE CASCADE;
