-- CreateEnum
CREATE TYPE "PrintOrderKind" AS ENUM ('INVITATIONS', 'VOICE_BOOK');

-- CreateEnum
CREATE TYPE "SeatingRuleKind" AS ENUM ('TOGETHER', 'APART');

-- CreateEnum
CREATE TYPE "TranscriptStatus" AS ENUM ('PENDING', 'DONE', 'FAILED', 'MANUAL', 'SKIPPED');

-- AlterTable
ALTER TABLE "weddings" ADD COLUMN     "voiceBookOpen" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "guests" ADD COLUMN     "seatingWish" TEXT;

-- AlterTable
ALTER TABLE "tables" ADD COLUMN     "voiceToken" TEXT;

-- AlterTable
ALTER TABLE "print_orders" ADD COLUMN     "kind" "PrintOrderKind" NOT NULL DEFAULT 'INVITATIONS';

-- AlterTable
ALTER TABLE "pricing_settings" ADD COLUMN     "voiceBookPriceKz" INTEGER NOT NULL DEFAULT 15000;

-- CreateTable
CREATE TABLE "seating_rules" (
    "id" TEXT NOT NULL,
    "weddingId" TEXT NOT NULL,
    "guestAId" TEXT NOT NULL,
    "guestBId" TEXT NOT NULL,
    "kind" "SeatingRuleKind" NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "seating_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "voice_messages" (
    "id" TEXT NOT NULL,
    "weddingId" TEXT NOT NULL,
    "tableId" TEXT,
    "guestId" TEXT,
    "authorName" TEXT NOT NULL,
    "audioKey" TEXT NOT NULL,
    "audioUrl" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "durationSec" INTEGER,
    "listenToken" TEXT NOT NULL,
    "transcript" TEXT,
    "transcriptStatus" "TranscriptStatus" NOT NULL DEFAULT 'PENDING',
    "transcriptError" TEXT,
    "includeInBook" BOOLEAN NOT NULL DEFAULT true,
    "photoId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "voice_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "seating_rules_weddingId_idx" ON "seating_rules"("weddingId");

-- CreateIndex
CREATE UNIQUE INDEX "seating_rules_weddingId_guestAId_guestBId_key" ON "seating_rules"("weddingId", "guestAId", "guestBId");

-- CreateIndex
CREATE UNIQUE INDEX "voice_messages_listenToken_key" ON "voice_messages"("listenToken");

-- CreateIndex
CREATE INDEX "voice_messages_weddingId_idx" ON "voice_messages"("weddingId");

-- CreateIndex
CREATE UNIQUE INDEX "tables_voiceToken_key" ON "tables"("voiceToken");

-- AddForeignKey
ALTER TABLE "seating_rules" ADD CONSTRAINT "seating_rules_weddingId_fkey" FOREIGN KEY ("weddingId") REFERENCES "weddings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seating_rules" ADD CONSTRAINT "seating_rules_guestAId_fkey" FOREIGN KEY ("guestAId") REFERENCES "guests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seating_rules" ADD CONSTRAINT "seating_rules_guestBId_fkey" FOREIGN KEY ("guestBId") REFERENCES "guests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voice_messages" ADD CONSTRAINT "voice_messages_weddingId_fkey" FOREIGN KEY ("weddingId") REFERENCES "weddings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voice_messages" ADD CONSTRAINT "voice_messages_tableId_fkey" FOREIGN KEY ("tableId") REFERENCES "tables"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voice_messages" ADD CONSTRAINT "voice_messages_guestId_fkey" FOREIGN KEY ("guestId") REFERENCES "guests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voice_messages" ADD CONSTRAINT "voice_messages_photoId_fkey" FOREIGN KEY ("photoId") REFERENCES "photos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

