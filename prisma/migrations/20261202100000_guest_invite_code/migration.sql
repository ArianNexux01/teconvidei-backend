-- AlterTable
ALTER TABLE "guests" ADD COLUMN     "inviteCode" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "guests_weddingId_inviteCode_key" ON "guests"("weddingId", "inviteCode");
