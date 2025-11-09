-- AlterTable
ALTER TABLE "guests"
  ADD COLUMN IF NOT EXISTS "invitationToken" TEXT,
  ADD COLUMN IF NOT EXISTS "invitationSentAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "invitationValidatedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "validatedBy" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "guests_invitationToken_key" ON "guests"("invitationToken");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "guests_invitationToken_idx" ON "guests"("invitationToken");

