-- AlterTable
ALTER TABLE "vendors" ADD COLUMN     "proposedMessage" TEXT,
ADD COLUMN     "proposedPrice" DOUBLE PRECISION,
ADD COLUMN     "respondedAt" TIMESTAMP(3),
ADD COLUMN     "responseMessage" TEXT,
ADD COLUMN     "vendorProfileId" TEXT,
ALTER COLUMN "status" SET DEFAULT 'PENDING';

-- CreateTable
CREATE TABLE "vendor_contract_messages" (
    "id" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "senderName" TEXT NOT NULL,
    "senderRole" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vendor_contract_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_profiles" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "category" "VendorCategory" NOT NULL,
    "businessName" TEXT NOT NULL,
    "contactPerson" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "website" TEXT,
    "description" TEXT,
    "address" TEXT,
    "city" TEXT,
    "state" TEXT,
    "priceRange" TEXT,
    "services" TEXT[],
    "portfolio" TEXT[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "rating" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "reviewCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vendor_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_reviews" (
    "id" TEXT NOT NULL,
    "vendorProfileId" TEXT NOT NULL,
    "weddingId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vendor_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "vendor_contract_messages_contractId_idx" ON "vendor_contract_messages"("contractId");

-- CreateIndex
CREATE INDEX "vendor_contract_messages_createdAt_idx" ON "vendor_contract_messages"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "vendor_profiles_userId_key" ON "vendor_profiles"("userId");

-- CreateIndex
CREATE INDEX "vendor_profiles_category_idx" ON "vendor_profiles"("category");

-- CreateIndex
CREATE INDEX "vendor_profiles_city_idx" ON "vendor_profiles"("city");

-- CreateIndex
CREATE INDEX "vendor_profiles_rating_idx" ON "vendor_profiles"("rating");

-- CreateIndex
CREATE INDEX "vendor_reviews_vendorProfileId_idx" ON "vendor_reviews"("vendorProfileId");

-- CreateIndex
CREATE INDEX "vendor_reviews_weddingId_idx" ON "vendor_reviews"("weddingId");

-- CreateIndex
CREATE INDEX "vendors_vendorProfileId_idx" ON "vendors"("vendorProfileId");

-- CreateIndex
CREATE INDEX "vendors_status_idx" ON "vendors"("status");

-- AddForeignKey
ALTER TABLE "vendors" ADD CONSTRAINT "vendors_vendorProfileId_fkey" FOREIGN KEY ("vendorProfileId") REFERENCES "vendor_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_contract_messages" ADD CONSTRAINT "vendor_contract_messages_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_profiles" ADD CONSTRAINT "vendor_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_reviews" ADD CONSTRAINT "vendor_reviews_vendorProfileId_fkey" FOREIGN KEY ("vendorProfileId") REFERENCES "vendor_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_reviews" ADD CONSTRAINT "vendor_reviews_weddingId_fkey" FOREIGN KEY ("weddingId") REFERENCES "weddings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
