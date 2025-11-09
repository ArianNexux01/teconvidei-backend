-- Script para corrigir todos os campos do wedding
-- Execute: psql postgresql://postgres:postgres@localhost:5432/casamento_db < fix-wedding-fields.sql

\echo '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'
\echo '🔧 Corrigindo campos da tabela weddings'
\echo '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'
\echo ''

-- 1. Adicionar campos novos se não existirem
\echo '1️⃣ Adicionando campos novos...'
ALTER TABLE weddings 
ADD COLUMN IF NOT EXISTS "venueName" TEXT,
ADD COLUMN IF NOT EXISTS "venueAddress" TEXT,
ADD COLUMN IF NOT EXISTS "story" TEXT,
ADD COLUMN IF NOT EXISTS "invitationTemplate" TEXT DEFAULT 'romantic';

-- 2. Converter ceremonyTime e receptionTime para TEXT
\echo '2️⃣ Convertendo campos de tempo para TEXT...'
DO $$
BEGIN
  -- Verificar se ceremonyTime é TIMESTAMP
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'weddings' 
    AND column_name = 'ceremonyTime' 
    AND data_type LIKE '%timestamp%'
  ) THEN
    ALTER TABLE weddings 
    ALTER COLUMN "ceremonyTime" TYPE TEXT USING "ceremonyTime"::TEXT;
    RAISE NOTICE 'ceremonyTime convertido para TEXT';
  END IF;

  -- Verificar se receptionTime é TIMESTAMP
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'weddings' 
    AND column_name = 'receptionTime' 
    AND data_type LIKE '%timestamp%'
  ) THEN
    ALTER TABLE weddings 
    ALTER COLUMN "receptionTime" TYPE TEXT USING "receptionTime"::TEXT;
    RAISE NOTICE 'receptionTime convertido para TEXT';
  END IF;
END $$;

-- 3. Garantir que invitationTemplate não seja NULL
\echo '3️⃣ Garantindo valor padrão para invitationTemplate...'
UPDATE weddings 
SET "invitationTemplate" = 'romantic' 
WHERE "invitationTemplate" IS NULL;

-- Tornar NOT NULL após garantir valor
ALTER TABLE weddings 
ALTER COLUMN "invitationTemplate" SET DEFAULT 'romantic';

-- 4. Mostrar estrutura da tabela
\echo ''
\echo '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'
\echo '📋 Campos da tabela weddings:'
\echo '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'
SELECT 
  column_name,
  data_type,
  CASE WHEN is_nullable = 'YES' THEN 'NULL' ELSE 'NOT NULL' END as nullable,
  column_default
FROM information_schema.columns
WHERE table_name = 'weddings'
ORDER BY ordinal_position;

-- 5. Mostrar dados atuais
\echo ''
\echo '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'
\echo '📊 Dados atuais dos weddings:'
\echo '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'
SELECT 
  id,
  "coupleName1",
  "coupleName2",
  "venueName",
  "venueAddress",
  LEFT("story", 30) as story_preview,
  "invitationTemplate",
  "updatedAt"
FROM weddings
ORDER BY "updatedAt" DESC;

\echo ''
\echo '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'
\echo '✅ Correção concluída!'
\echo '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'
\echo ''
\echo '🔄 Próximos passos:'
\echo '   1. cd apps/backend'
\echo '   2. npm run prisma:generate'
\echo '   3. npm run start:dev (reiniciar)'
\echo ''

