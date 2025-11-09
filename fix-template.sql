-- Script para corrigir o campo invitationTemplate
-- Execute: psql postgresql://postgres:postgres@localhost:5432/casamento_db < fix-template.sql

-- 1. Adicionar coluna se não existir
ALTER TABLE weddings 
ADD COLUMN IF NOT EXISTS "invitationTemplate" TEXT NOT NULL DEFAULT 'romantic';

-- 2. Verificar se foi criada
SELECT 
  column_name, 
  data_type, 
  column_default
FROM information_schema.columns
WHERE table_name = 'weddings' 
  AND column_name = 'invitationTemplate';

-- 3. Mostrar todos os weddings com seus templates
SELECT 
  id,
  "coupleName1",
  "coupleName2",
  "invitationTemplate"
FROM weddings;

-- 4. (Opcional) Atualizar para testar
-- Descomente a linha abaixo para testar com 'elegant'
-- UPDATE weddings SET "invitationTemplate" = 'elegant' WHERE id = 'SEU_WEDDING_ID';

-- 5. Confirmação
\echo '✅ Campo invitationTemplate configurado!'
\echo 'Template atual dos casamentos:'

