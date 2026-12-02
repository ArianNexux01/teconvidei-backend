-- AlterTable
ALTER TABLE "weddings" ADD COLUMN     "checkInCode" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "weddings_checkInCode_key" ON "weddings"("checkInCode");
