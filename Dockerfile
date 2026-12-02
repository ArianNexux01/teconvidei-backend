# Backend Te Convidei (NestJS + Prisma + Chromium para gerar os PDFs dos convites)

FROM node:20-bookworm-slim AS build
WORKDIR /app

# O Prisma deteta o OpenSSL ao gerar o cliente: sem ele, gera o motor errado
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

# O Chromium vem do sistema na imagem final: não descarregar outro
ENV PUPPETEER_SKIP_DOWNLOAD=true

COPY package*.json ./
RUN npm ci

COPY . .
RUN npx prisma generate && npm run build


FROM node:20-bookworm-slim
WORKDIR /app

# chromium: geração de PDFs. openssl: necessário ao Prisma. fonts-liberation: tipos de letra de reserva.
RUN apt-get update \
    && apt-get install -y --no-install-recommends chromium fonts-liberation openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production \
    PUPPETEER_SKIP_DOWNLOAD=true \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/package.json ./package.json

EXPOSE 3001

# Aplica as migrações pendentes e arranca. Os segredos (JWT_SECRET, DATABASE_URL, ...) vêm do ambiente.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/src/main"]
