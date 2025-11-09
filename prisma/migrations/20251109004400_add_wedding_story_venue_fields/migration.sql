-- AlterTable
ALTER TABLE "weddings" 
  ADD COLUMN IF NOT EXISTS "venueName" TEXT,
  ADD COLUMN IF NOT EXISTS "venueAddress" TEXT,
  ADD COLUMN IF NOT EXISTS "story" TEXT,
  ALTER COLUMN "ceremonyTime" TYPE TEXT USING "ceremonyTime"::TEXT,
  ALTER COLUMN "receptionTime" TYPE TEXT USING "receptionTime"::TEXT;

