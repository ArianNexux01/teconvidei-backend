-- Add ADMIN role to UserRole enum
ALTER TYPE "UserRole" ADD VALUE 'ADMIN';

-- Add Google Maps links to weddings table
ALTER TABLE "weddings" 
ADD COLUMN IF NOT EXISTS "ceremonyGoogleMapsLink" TEXT,
ADD COLUMN IF NOT EXISTS "receptionGoogleMapsLink" TEXT;

-- Create invitation_templates table
CREATE TABLE "invitation_templates" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "description" TEXT,
    "category" TEXT,
    "htmlContent" TEXT NOT NULL,
    "preview" TEXT DEFAULT '📄',
    "colors" JSONB,
    "tags" JSONB,
    "variables" JSONB,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "invitation_templates_pkey" PRIMARY KEY ("id")
);

-- Create unique index on name
CREATE UNIQUE INDEX "invitation_templates_name_key" ON "invitation_templates"("name");

-- Create indexes
CREATE INDEX "invitation_templates_isActive_idx" ON "invitation_templates"("isActive");
CREATE INDEX "invitation_templates_category_idx" ON "invitation_templates"("category");

