-- Contas com telefone e com Google: email e palavra-passe passam a ser opcionais
ALTER TABLE "users" ALTER COLUMN "email" DROP NOT NULL,
ALTER COLUMN "password" DROP NOT NULL,
ADD COLUMN "phone" TEXT,
ADD COLUMN "googleId" TEXT,
ADD COLUMN "name" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "users_googleId_key" ON "users"("googleId");
