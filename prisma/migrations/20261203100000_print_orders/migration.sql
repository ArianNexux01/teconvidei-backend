-- CreateEnum
CREATE TYPE "PrintOrderStatus" AS ENUM ('PENDING_PAYMENT', 'PAID', 'IN_PRODUCTION', 'READY', 'DELIVERED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PrintDeliveryMethod" AS ENUM ('DELIVERY', 'PICKUP');

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "printOrderId" TEXT,
ALTER COLUMN "planId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "print_orders" (
    "id" TEXT NOT NULL,
    "weddingId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "PrintOrderStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
    "guestIds" TEXT[],
    "quantity" INTEGER NOT NULL,
    "unitPriceKz" INTEGER NOT NULL,
    "totalKz" INTEGER NOT NULL,
    "template" TEXT NOT NULL,
    "deliveryMethod" "PrintDeliveryMethod" NOT NULL,
    "recipientName" TEXT NOT NULL,
    "recipientPhone" TEXT NOT NULL,
    "deliveryAddress" TEXT,
    "notes" TEXT,
    "adminNote" TEXT,
    "paidAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "print_orders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "print_orders_weddingId_idx" ON "print_orders"("weddingId");

-- CreateIndex
CREATE INDEX "print_orders_status_idx" ON "print_orders"("status");

-- CreateIndex
CREATE INDEX "payments_printOrderId_idx" ON "payments"("printOrderId");

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_printOrderId_fkey" FOREIGN KEY ("printOrderId") REFERENCES "print_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "print_orders" ADD CONSTRAINT "print_orders_weddingId_fkey" FOREIGN KEY ("weddingId") REFERENCES "weddings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "print_orders" ADD CONSTRAINT "print_orders_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

