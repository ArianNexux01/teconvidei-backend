-- AlterTable
ALTER TABLE "weddings"
  ADD COLUMN IF NOT EXISTS "invitationTemplate" TEXT NOT NULL DEFAULT 'romantic';

