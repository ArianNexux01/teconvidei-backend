# 📧 Configurar Gmail - Passo a Passo

## ⚠️ IMPORTANTE: Senha de App (NÃO use sua senha normal!)

O Gmail **não aceita** a senha normal da sua conta por questões de segurança. Você precisa gerar uma **"Senha de app"**.

## 🚀 Passo a Passo (5 minutos)

### 1️⃣ Habilitar Verificação em 2 Etapas

**Antes de gerar a senha de app, você precisa ter verificação em 2 etapas ativada:**

1. Acesse: https://myaccount.google.com/security
2. Procure por **"Verificação em duas etapas"**
3. Clique em **"Começar"**
4. Siga as instruções para configurar (SMS, app autenticador, etc.)
5. ✅ Aguarde até ver "Verificação em duas etapas: ativada"

### 2️⃣ Gerar Senha de App

1. Acesse: https://myaccount.google.com/apppasswords
   
   **OU**
   
   - Vá em: https://myaccount.google.com
   - Clique em **"Segurança"** no menu lateral
   - Role até **"Senhas de app"** (aparece só se verificação em 2 etapas estiver ativa)

2. Você verá a tela **"Senhas de app"**

3. Em **"Selecionar app"**, escolha:
   - **"Outro (nome personalizado)"**
   - Digite: **"Te Convidei"**

4. Clique em **"Gerar"**

5. Uma janela aparecerá com uma senha de **16 caracteres** (exemplo: `abcd efgh ijkl mnop`)

6. ✅ **COPIE ESSA SENHA!** Você vai usar no `.env`

### 3️⃣ Configurar o `.env`

Abra o arquivo `.env` em `apps/backend/.env` e adicione:

```env
# ===== EMAIL (Gmail) =====
SMTP_SERVICE=gmail
SMTP_USER=seu.email@gmail.com
SMTP_PASS=abcd efgh ijkl mnop
EMAIL_FROM="Te Convidei <seu.email@gmail.com>"
```

**Importante:**
- ✅ Troque `seu.email@gmail.com` pelo seu email real
- ✅ Cole a senha de app de 16 caracteres em `SMTP_PASS`
- ✅ Pode copiar com espaços ou sem, tanto faz

**Exemplo real:**
```env
SMTP_SERVICE=gmail
SMTP_USER=joao.silva@gmail.com
SMTP_PASS=xywz abcd efgh ijkl
EMAIL_FROM="Te Convidei <joao.silva@gmail.com>"
```

### 4️⃣ Reiniciar o Backend

```bash
cd apps/backend

# Parar o servidor (Ctrl+C se estiver rodando)

# Iniciar novamente
npm run start:dev
```

### 5️⃣ Verificar Logs

Você deve ver no console:

```
🔧 Configurações de email:
   SMTP_SERVICE: gmail
   SMTP_HOST: não definido
   SMTP_PORT: não definido
   SMTP_USER: seu.email@gmail.com
   SMTP_PASS: ****** (definido)
🔵 Usando configuração simplificada com service: gmail
✅ Nodemailer configurado com service: gmail
✅ Conexão SMTP verificada com sucesso!
```

✅ **Se ver isso, está funcionando!**

❌ **Se ver erro, veja a seção "Problemas Comuns" abaixo**

### 6️⃣ Testar Envio

1. Acesse o dashboard
2. Vá em **Convites**
3. Crie um convite e envie para um convidado

Nos logs você verá:
```
📧 Enviando email para convidado@exemplo.com
   Assunto: Convite de Casamento - Maria & José
   Anexos: 1
✅ Email enviado com sucesso!
   Message ID: <abc123@gmail.com>
   Response: 250 2.0.0 OK
```

---

## 🆘 Problemas Comuns

### ❌ Erro: "Invalid login: 535-5.7.8 Username and Password not accepted"

**Causa:** Senha incorreta ou não é senha de app

**Solução:**
1. ✅ Certifique-se de usar **senha de app**, não a senha normal
2. ✅ Gere uma nova senha de app em: https://myaccount.google.com/apppasswords
3. ✅ Cole a senha no `.env` exatamente como aparece
4. ✅ Reinicie o backend

### ❌ Erro: "Missing credentials"

**Causa:** `SMTP_USER` ou `SMTP_PASS` não estão definidos no `.env`

**Solução:**
1. ✅ Verifique se o `.env` tem as variáveis
2. ✅ Certifique-se de que não tem espaços extras
3. ✅ Reinicie o backend

### ❌ Não vejo a opção "Senhas de app"

**Causa:** Verificação em 2 etapas não está ativada

**Solução:**
1. ✅ Ative a verificação em 2 etapas primeiro
2. ✅ Acesse: https://myaccount.google.com/security
3. ✅ Aguarde alguns minutos
4. ✅ Tente novamente

### ❌ Email não chega na caixa de entrada

**Causa:** Email pode estar na pasta Spam ou Lixeira

**Solução:**
1. ✅ Verifique a pasta **Spam** do destinatário
2. ✅ Verifique a pasta **Promoções**
3. ✅ Marque como "Não é spam"

### ❌ Erro: "Application-specific password required"

**Causa:** Tentando usar senha normal ao invés de senha de app

**Solução:**
1. ✅ Gere uma senha de app: https://myaccount.google.com/apppasswords
2. ✅ Use essa senha no `.env`

---

## 📋 Checklist Final

Antes de testar, certifique-se:

- [ ] Verificação em 2 etapas está **ativada**
- [ ] Senha de app foi **gerada**
- [ ] `.env` tem `SMTP_SERVICE=gmail`
- [ ] `.env` tem `SMTP_USER` com seu email
- [ ] `.env` tem `SMTP_PASS` com senha de app de 16 caracteres
- [ ] `.env` tem `EMAIL_FROM` configurado
- [ ] Backend foi **reiniciado**
- [ ] Logs mostram "✅ Conexão SMTP verificada"

---

## 🎯 Exemplo de `.env` Completo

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

# ===== EMAIL (Gmail) =====
SMTP_SERVICE=gmail
SMTP_USER=joao.silva@gmail.com
SMTP_PASS=xywz abcd efgh ijkl
EMAIL_FROM="Te Convidei <joao.silva@gmail.com>"

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379

# CORS
CORS_ORIGIN=http://localhost:3000
```

---

## 🔐 Segurança

### ✅ Boas Práticas

- Use senha de app (nunca a senha real)
- Não compartilhe a senha de app
- Revogue senhas de app antigas
- Use `.env` (já está no `.gitignore`)

### 🗑️ Revogar Senha de App

Se precisar revogar:
1. Acesse: https://myaccount.google.com/apppasswords
2. Clique no ❌ ao lado da senha
3. Gere uma nova se necessário

---

## 📊 Debug Avançado

### Ver todas as variáveis de ambiente

```bash
cd apps/backend
cat .env | grep SMTP
```

### Testar conexão manualmente

Adicione um endpoint de teste em `invitation.controller.ts`:

```typescript
@Get('test-email')
async testEmail() {
  await this.notificationService.sendEmail({
    to: 'seu.email@gmail.com',
    subject: 'Teste do Nodemailer',
    html: '<h1>Funciona!</h1><p>Email de teste enviado com sucesso.</p>',
  });
  return { success: true };
}
```

Teste:
```bash
curl http://localhost:4000/invitations/test-email
```

---

## 💡 Dicas

### Limite de Envio do Gmail

O Gmail tem limites:
- **Contas pessoais**: 500 emails/dia
- **Google Workspace**: 2.000 emails/dia

Para mais emails, considere:
- SMTP2GO (1.000/mês grátis)
- SendGrid (100/dia grátis)
- Mailgun (5.000/mês grátis)

### Melhor Deliverability

Para emails não irem para spam:
1. ✅ Use domínio próprio (não @gmail.com)
2. ✅ Configure SPF, DKIM, DMARC
3. ✅ Evite palavras spam no assunto
4. ✅ Inclua link de descadastro

---

## 🆘 Ainda não funciona?

1. **Verifique os logs** do backend linha por linha
2. **Copie a mensagem de erro** exata
3. **Teste com outro provedor** (SMTP2GO, por exemplo)
4. **Verifique se o email está bloqueado** no Gmail

---

**Pronto! Agora seus convites devem ser enviados pelo Gmail! 📧✨**

