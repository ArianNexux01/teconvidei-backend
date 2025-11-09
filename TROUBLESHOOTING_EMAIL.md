# 🆘 Troubleshooting: Erro ECONNREFUSED 127.0.0.1:587

## ❌ Erro que você está vendo:

```
ERROR [NotificationService] connect ECONNREFUSED 127.0.0.1:587
```

## 🔍 Causa do Problema:

O sistema está tentando conectar a um servidor SMTP **local** (127.0.0.1:587) que não existe.

Isso acontece quando você tem **variáveis conflitantes** no `.env`.

## ✅ Solução Rápida:

### **Passo 1: Verificar o `.env`**

Abra o arquivo:
```bash
cat apps/backend/.env | grep SMTP
```

Você provavelmente verá algo assim (❌ ERRADO):
```env
SMTP_SERVICE=gmail
SMTP_HOST=localhost          # ❌ REMOVER esta linha
SMTP_PORT=587               # ❌ REMOVER esta linha
SMTP_USER=seu@gmail.com
SMTP_PASS=sua_senha_app
```

### **Passo 2: Corrigir o `.env`**

Edite `apps/backend/.env` e deixe **APENAS** assim:

```env
# ===== EMAIL (Gmail) =====
SMTP_SERVICE=gmail
SMTP_USER=seu@gmail.com
SMTP_PASS=sua_senha_de_app_16_caracteres
EMAIL_FROM="Te Convidei <seu@gmail.com>"
```

**⚠️ IMPORTANTE:**
- ✅ Use **SMTP_SERVICE=gmail** (sem HOST e PORT)
- ❌ **NÃO use** SMTP_HOST
- ❌ **NÃO use** SMTP_PORT
- ✅ Use a **senha de app** do Gmail (16 caracteres)

### **Passo 3: Remover linhas antigas**

Se você tiver estas linhas no `.env`, **DELETE-AS**:
```env
SMTP_HOST=localhost      # ❌ DELETAR
SMTP_PORT=587           # ❌ DELETAR
SMTP_HOST=127.0.0.1     # ❌ DELETAR
SMTP_SECURE=false       # ❌ DELETAR (não precisa)
```

### **Passo 4: Reiniciar o Backend**

```bash
# Parar o servidor (Ctrl+C)

# Limpar cache (opcional)
cd apps/backend
rm -rf dist/

# Iniciar novamente
npm run start:dev
```

### **Passo 5: Verificar Logs**

Você deve ver:
```
🔧 Configurações de email:
   SMTP_SERVICE: gmail
   SMTP_HOST: não definido          ✅ Correto!
   SMTP_PORT: não definido          ✅ Correto!
   SMTP_USER: seu@gmail.com
   SMTP_PASS: ****** (definido)
🔵 Usando configuração simplificada com service: gmail
✅ Nodemailer configurado com service: gmail
✅ Conexão SMTP verificada com sucesso!
```

## 📋 Exemplo de `.env` Correto:

```env
# Database
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/casamento_db?schema=public"

# JWT
JWT_SECRET=your_super_secret_jwt_key
JWT_EXPIRES_IN=1h
JWT_REFRESH_SECRET=your_super_secret_refresh_key
JWT_REFRESH_EXPIRES_IN=7d

# Application
NODE_ENV=development
PORT=4000
FRONTEND_URL=http://localhost:3000

# ===== EMAIL (Gmail) - CONFIGURAÇÃO CORRETA =====
SMTP_SERVICE=gmail
SMTP_USER=bentojulio2022@gmail.com
SMTP_PASS=qspi pyht dcgq edjn
EMAIL_FROM="Te Convidei <bentojulio2022@gmail.com>"

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379

# CORS
CORS_ORIGIN=http://localhost:3000
```

## 🔍 Debug: Ver todas as variáveis

```bash
cd apps/backend
cat .env | grep -E "(SMTP|EMAIL)"
```

Deve mostrar **APENAS**:
```
SMTP_SERVICE=gmail
SMTP_USER=seu@gmail.com
SMTP_PASS=sua_senha_app
EMAIL_FROM="Te Convidei <seu@gmail.com>"
```

## ⚠️ Erros Comuns:

### Erro 1: Variáveis duplicadas
```env
SMTP_SERVICE=gmail
SMTP_HOST=smtp.gmail.com  # ❌ CONFLITO! Remover esta linha
```

**Solução:** Deixe **APENAS** `SMTP_SERVICE=gmail`

### Erro 2: localhost no SMTP_HOST
```env
SMTP_HOST=localhost  # ❌ ERRADO!
```

**Solução:** **Remova** completamente essa linha do `.env`

### Erro 3: Usando senha normal ao invés de senha de app
```env
SMTP_PASS=MinhaSenh@123  # ❌ Senha normal não funciona
```

**Solução:** Gere senha de app em: https://myaccount.google.com/apppasswords

## 🎯 Checklist Final:

- [ ] `.env` tem **SMTP_SERVICE=gmail**
- [ ] `.env` **NÃO tem** SMTP_HOST
- [ ] `.env` **NÃO tem** SMTP_PORT
- [ ] `.env` tem **SMTP_USER** com seu email
- [ ] `.env` tem **SMTP_PASS** com senha de app (16 caracteres)
- [ ] Backend foi **reiniciado**
- [ ] Logs mostram **"✅ Conexão SMTP verificada"**

## 🆘 Ainda não funciona?

1. **Copie o conteúdo do seu `.env`** (sem mostrar a senha)
2. **Copie os logs completos** do backend
3. Verifique se não há **espaços extras** nas variáveis

---

**Resumo da Solução:**

1. ❌ Remova `SMTP_HOST` e `SMTP_PORT` do `.env`
2. ✅ Use apenas `SMTP_SERVICE=gmail`
3. ✅ Use senha de app do Gmail
4. 🔄 Reinicie o backend
5. ✅ Verifique os logs!

