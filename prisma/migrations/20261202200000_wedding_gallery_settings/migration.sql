-- AlterTable
ALTER TABLE "weddings" ADD COLUMN     "galleryAutoApprove" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "galleryUploadsOpen" BOOLEAN NOT NULL DEFAULT true;
