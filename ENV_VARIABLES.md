# 🔧 Variáveis de Ambiente

## 📋 Arquivo `.env` Completo

Crie um arquivo `.env` na raiz de `apps/backend/` com o seguinte conteúdo:

```env
# ===== DATABASE =====
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/casamento_db?schema=public"

# ===== JWT =====
JWT_SECRET=your_super_secret_jwt_key_change_this_in_production
JWT_EXPIRES_IN=1h
JWT_REFRESH_SECRET=your_super_secret_refresh_key_change_this_in_production
JWT_REFRESH_EXPIRES_IN=7d

# ===== APPLICATION =====
NODE_ENV=development
PORT=4000

# ===== FRONTEND URL =====
# Usado para links nos emails e QR Codes
FRONTEND_URL=http://localhost:3000

# ===== EMAIL (Nodemailer) =====
# 
# 🔹 MODO DESENVOLVIMENTO (padrão):
#    Se você NÃO configurar SMTP_HOST, o sistema usa Ethereal Email automaticamente
#    - Emails enviados para conta de teste
#    - Links de preview gerados nos logs
#    - Perfeito para desenvolvimento!
#
# 🔹 MODO PRODUÇÃO:
#    Descomente e configure as variáveis abaixo
#

# Servidor SMTP (deixe comentado para modo desenvolvimento)
# SMTP_HOST=smtp.gmail.com
# SMTP_PORT=587
# SMTP_SECURE=false

# Credenciais SMTP
# SMTP_USER=seu.email@gmail.com
# SMTP_PASS=sua_senha_de_app

# Remetente
EMAIL_FROM="Te Convidei <noreply@teconvidei.com.br>"

# ===== REDIS =====
REDIS_HOST=localhost
REDIS_PORT=6379
# REDIS_PASSWORD=your_redis_password

# ===== CORS =====
CORS_ORIGIN=http://localhost:3000
```

---

## 📧 Configurações de Email por Provedor

### 🟢 Opção 1: Gmail (Testes)

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=seu.email@gmail.com
SMTP_PASS=sua_senha_de_app
EMAIL_FROM="Te Convidei <seu.email@gmail.com>"
```

**⚠️ Importante:**
1. Acesse: https://myaccount.google.com/apppasswords
2. Gere uma "Senha de app"
3. Use essa senha no `SMTP_PASS`

### 🟢 Opção 2: SMTP2GO (Recomendado)

```env
SMTP_HOST=mail.smtp2go.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=seu_usuario
SMTP_PASS=sua_senha
EMAIL_FROM="Te Convidei <noreply@teconvidei.com.br>"
```

**✅ Vantagens:**
- Gratuito até 1.000 emails/mês
- Dashboard com estatísticas
- Fácil configuração

Cadastro: https://www.smtp2go.com

### 🟢 Opção 3: SendGrid SMTP

```env
SMTP_HOST=smtp.sendgrid.net
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=apikey
SMTP_PASS=SG.xxxxxxxxxxxxxxxx
EMAIL_FROM="Te Convidei <noreply@teconvidei.com.br>"
```

### 🟢 Opção 4: Mailgun SMTP

```env
SMTP_HOST=smtp.mailgun.org
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=postmaster@seu-dominio.mailgun.org
SMTP_PASS=sua_senha
EMAIL_FROM="Te Convidei <noreply@seu-dominio.com>"
```

### 🟢 Opção 5: Servidor Próprio

```env
SMTP_HOST=mail.seudominio.com.br
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=noreply@seudominio.com.br
SMTP_PASS=sua_senha_forte
EMAIL_FROM="Te Convidei <noreply@seudominio.com.br>"
```

---

## 🎯 Configuração Rápida

### Para Desenvolvimento (Recomendado)

**Não configure nada!** 

Deixe `.env` assim:
```env
# EMAIL - usar Ethereal automático
EMAIL_FROM="Te Convidei <noreply@teconvidei.com.br>"
```

O sistema criará automaticamente uma conta de teste e mostrará links de preview nos logs! 🎉

### Para Produção (Gmail Rápido)

1. **Gerar senha de app no Gmail:**
   - Acesse: https://myaccount.google.com/apppasswords
   - Gere uma senha

2. **Adicionar no `.env`:**
```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=seu.email@gmail.com
SMTP_PASS=xxxx xxxx xxxx xxxx
EMAIL_FROM="Te Convidei <seu.email@gmail.com>"
```

3. **Reiniciar backend:**
```bash
npm run start:dev
```

---

## 🔐 Segurança

### ✅ Fazer

- Usar `.env` (já está no `.gitignore`)
- Senhas fortes
- Senhas de app (Gmail)
- Variáveis diferentes em produção

### ❌ Nunca

- Commitar `.env` no Git
- Usar senhas reais (Gmail)
- Compartilhar credenciais
- Hardcodar senhas no código

---

## 📊 Verificar Configuração

### Ver variáveis carregadas

```bash
cd apps/backend
cat .env | grep SMTP
```

### Logs do backend

Ao iniciar, você verá:

**Desenvolvimento (sem SMTP configurado):**
```
⚠️  SMTP não configurado, usando modo de desenvolvimento
✅ Conta de teste Ethereal criada:
   User: test.xyz123@ethereal.email
```

**Produção (com SMTP configurado):**
```
✅ Nodemailer configurado: smtp.gmail.com:587
```

---

## 🆘 Problemas Comuns

### "SMTP não configurado"

**Causa**: Variáveis `SMTP_*` não estão no `.env`

**Solução**: 
- Para dev: Está OK! Use Ethereal
- Para prod: Adicione as variáveis e reinicie

### "Invalid login"

**Causa**: `SMTP_USER` ou `SMTP_PASS` incorretos

**Solução**:
- Gmail: Use senha de app, não a senha normal
- Outros: Verifique credenciais

### "Connection timeout"

**Causa**: `SMTP_HOST` ou `SMTP_PORT` incorretos, ou firewall

**Solução**:
- Verificar host e porta
- Testar com outra porta (2525)
- Verificar firewall

---

## 📚 Mais Informações

- Guia completo: `EMAIL_SETUP.md`
- Nodemailer: https://nodemailer.com
- Ethereal Email: https://ethereal.email

**Pronto para enviar convites! 📧💕**

