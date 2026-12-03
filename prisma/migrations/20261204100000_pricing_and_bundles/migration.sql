-- Pacotes com convites impressos incluídos e pacotes personalizados
ALTER TABLE "plans" ADD COLUMN "includedPrints" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "plans" ADD COLUMN "isCustom" BOOLEAN NOT NULL DEFAULT false;

-- Convites de uma encomenda pagos pelo pacote
ALTER TABLE "print_orders" ADD COLUMN "creditsUsed" INTEGER NOT NULL DEFAULT 0;

-- Preços editáveis pelo admin
CREATE TABLE "pricing_settings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "printedInvitePriceKz" INTEGER NOT NULL DEFAULT 1000,
    "customEnabled" BOOLEAN NOT NULL DEFAULT true,
    "customBaseKz" INTEGER NOT NULL DEFAULT 5000,
    "customGuestPriceKz" INTEGER NOT NULL DEFAULT 60,
    "customPrintPriceKz" INTEGER NOT NULL DEFAULT 900,
    "customMinGuests" INTEGER NOT NULL DEFAULT 20,
    "customMaxGuests" INTEGER NOT NULL DEFAULT 2000,
    "customMaxPrints" INTEGER NOT NULL DEFAULT 2000,
    "customMaxPhotos" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pricing_settings_pkey" PRIMARY KEY ("id")
);
