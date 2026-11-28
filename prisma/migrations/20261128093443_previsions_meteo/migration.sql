-- CreateTable
CREATE TABLE "WeatherDay" (
    "id" TEXT NOT NULL,
    "placeKey" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "tempMaxC" DOUBLE PRECISION NOT NULL,
    "tempMinC" DOUBLE PRECISION NOT NULL,
    "precipMm" DOUBLE PRECISION NOT NULL,
    "source" TEXT NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WeatherDay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Forecast" (
    "id" TEXT NOT NULL,
    "bakeryId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "predictedKg" DOUBLE PRECISION NOT NULL,
    "maeKg" DOUBLE PRECISION,
    "model" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Forecast_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WeatherDay_placeKey_date_key" ON "WeatherDay"("placeKey", "date");

-- CreateIndex
CREATE UNIQUE INDEX "Forecast_bakeryId_date_key" ON "Forecast"("bakeryId", "date");

-- AddForeignKey
ALTER TABLE "Forecast" ADD CONSTRAINT "Forecast_bakeryId_fkey" FOREIGN KEY ("bakeryId") REFERENCES "Bakery"("id") ON DELETE CASCADE ON UPDATE CASCADE;
