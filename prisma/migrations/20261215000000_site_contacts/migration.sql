-- CreateTable
CREATE TABLE "site_contacts" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "whatsapp" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "facebookUrl" TEXT,
    "facebookName" TEXT,
    "instagramUrl" TEXT,
    "instagramHandle" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "site_contacts_pkey" PRIMARY KEY ("id")
);
