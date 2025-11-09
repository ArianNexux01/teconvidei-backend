# 📧 Configuração de Email com Nodemailer

## 🎯 Status Atual

O serviço de email está implementado com **Nodemailer** e possui dois modos:
- **Desenvolvimento**: Usa Ethereal Email (emails de teste)
- **Produção**: Usa seu servidor SMTP configurado

## ✅ O que está funcionando

- ✅ Estrutura completa de envio de emails
- ✅ Geração de PDF com QR Code
- ✅ Suporte a anexos (PDFs)
- ✅ Modo de desenvolvimento automático (Ethereal)
- ✅ Logs detalhados do fluxo
- ✅ Preview de emails em desenvolvimento

## 🚀 Modo de Desenvolvimento (Ethereal Email)

### Como Funciona

Se você **não configurar** variáveis SMTP no `.env`, o sistema automaticamente:
1. ✅ Cria uma conta de teste no Ethereal Email
2. ✅ Envia emails "de mentira" para essa conta
3. ✅ Gera links de preview para visualizar os emails
4. ✅ Não envia emails reais

### Exemplo de Log

```
⚠️  SMTP não configurado, usando modo de desenvolvimento
✅ Conta de teste Ethereal criada:
   User: test.xyz123@ethereal.email
   Preview URLs em: https://ethereal.email

📧 Enviando email para joao@exemplo.com
   Assunto: Convite de Casamento - Maria & José
   Anexos: 1
✅ Email enviado com sucesso!
   Message ID: <abc123@ethereal.email>
   📬 Preview: https://ethereal.email/message/WaQK...
   Acesse para ver o email: https://ethereal.email/message/WaQK...
```

**Basta copiar o link do preview e abrir no navegador!** 🎉

## 🔧 Configuração para Produção

### 1. Escolha um Provedor SMTP

#### Opção A: Gmail (Simples para testes)

```env
# .env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=seu.email@gmail.com
SMTP_PASS=sua_senha_de_app
EMAIL_FROM="Te Convidei <seu.email@gmail.com>"
```

**⚠️ Importante para Gmail:**
- Habilitar "Acesso de apps menos seguros" OU
- Gerar "Senha de app" (recomendado)
  1. Acesse: https://myaccount.google.com/apppasswords
  2. Crie uma nova senha de app
  3. Use essa senha no `SMTP_PASS`

#### Opção B: SMTP2GO (Recomendado)

```env
SMTP_HOST=mail.smtp2go.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=seu_usuario
SMTP_PASS=sua_senha
EMAIL_FROM="Te Convidei <noreply@teconvidei.com.br>"
```

- ✅ Gratuito até 1.000 emails/mês
- ✅ Fácil de configurar
- ✅ Dashboard com estatísticas
- ✅ Sem necessidade de domínio próprio

Cadastro: https://www.smtp2go.com

#### Opção C: SendGrid SMTP

```env
SMTP_HOST=smtp.sendgrid.net
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=apikey
SMTP_PASS=SG.xxxxxxxxxxxxxxxx
EMAIL_FROM="Te Convidei <noreply@teconvidei.com.br>"
```

#### Opção D: Mailgun SMTP

```env
SMTP_HOST=smtp.mailgun.org
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=postmaster@seu-dominio.mailgun.org
SMTP_PASS=sua_senha
EMAIL_FROM="Te Convidei <noreply@seu-dominio.com>"
```

#### Opção E: Servidor SMTP Próprio

```env
SMTP_HOST=mail.seudominio.com.br
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=noreply@seudominio.com.br
SMTP_PASS=sua_senha_forte
EMAIL_FROM="Te Convidei <noreply@seudominio.com.br>"
```

### 2. Portas SMTP

| Porta | Uso | Secure |
|-------|-----|--------|
| 25 | Padrão (pode ser bloqueada) | `false` |
| 587 | **Recomendado** (STARTTLS) | `false` |
| 465 | SSL/TLS | `true` |
| 2525 | Alternativa (SMTP2GO) | `false` |

### 3. Configurar `.env`

```env
# Email Configuration
SMTP_HOST=seu.servidor.smtp
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=seu_usuario
SMTP_PASS=sua_senha
EMAIL_FROM="Te Convidei <noreply@teconvidei.com.br>"

# Opcional
NODE_ENV=production
```

### 4. Reiniciar o Backend

```bash
# Parar o servidor
# Iniciar novamente
npm run start:dev
```

Você verá no console:
```
✅ Nodemailer configurado: seu.servidor.smtp:587
```

## 🧪 Testar Envio

### Via API (Postman/Insomnia)

```http
PUT http://localhost:4000/invitations/{invitation_id}/send
Authorization: Bearer {seu_token}
```

### Verificar Conexão SMTP

Você pode adicionar um endpoint de teste:

```typescript
// invitation.controller.ts
@Get('test-email')
async testEmail() {
  await this.notificationService.verifyConnection();
  return { success: true };
}
```

## 📊 Logs de Envio

### Desenvolvimento (Ethereal)

```
📧 Enviando email para convidado@exemplo.com
   Assunto: Convite de Casamento - Maria & José
   Anexos: 1
✅ Email enviado com sucesso!
   Message ID: <abc123@ethereal.email>
   📬 Preview: https://ethereal.email/message/WaQKnrcAAAAAWcfWaQKnxc2fqdcAAAAAV
   Acesse para ver o email: https://ethereal.email/message/WaQKnrc...
```

**Abra o link do Preview para ver o email!**

### Produção (SMTP Real)

```
📧 Enviando email para convidado@exemplo.com
   Assunto: Convite de Casamento - Maria & José
   Anexos: 1
✅ Email enviado com sucesso!
   Message ID: <20240315120000.1234@dominio.com>
```

## 🎨 Template do Email

O email é gerado em:
```
apps/backend/src/modules/invitations/application/services/invitation.service.ts
```

**Já inclui:**
- ✅ HTML responsivo
- ✅ Informações do casamento
- ✅ Link para RSVP
- ✅ PDF do convite anexado
- ✅ QR Code no PDF
- ✅ Design elegante

## 🔐 Segurança

### Variáveis de Ambiente
- ✅ **Nunca** commitar senhas no código
- ✅ Usar `.env` (já no `.gitignore`)
- ✅ Senha forte para SMTP
- ✅ Habilitar autenticação de 2 fatores

### Gmail Específico
- ✅ Usar "Senha de app" ao invés da senha real
- ✅ Não habilitar "Apps menos seguros"
- ✅ Monitorar atividade da conta

### Domínio Próprio
- ✅ Configurar SPF record
- ✅ Configurar DKIM
- ✅ Configurar DMARC
- ✅ Evitar ser marcado como spam

## 🆘 Troubleshooting

### Email não está sendo enviado

**1. Verificar logs do backend**
```bash
# Procurar por erros
grep "❌" logs/app.log
```

**2. Testar conexão SMTP**
```typescript
await notificationService.verifyConnection();
```

**3. Verificar variáveis de ambiente**
```bash
# .env
cat apps/backend/.env | grep SMTP
```

### Erro: "Invalid login"

- ✅ Verificar `SMTP_USER` e `SMTP_PASS`
- ✅ Para Gmail, usar "Senha de app"
- ✅ Verificar se a conta não está bloqueada

### Erro: "Connection timeout"

- ✅ Verificar `SMTP_HOST` e `SMTP_PORT`
- ✅ Firewall pode estar bloqueando
- ✅ Testar com outra porta (2525, 465)

### Email vai para spam

- ✅ Usar domínio próprio (não @gmail.com)
- ✅ Configurar registros DNS (SPF, DKIM)
- ✅ Evitar palavras "spam" no assunto
- ✅ Incluir link de descadastro
- ✅ Verificar reputação do IP/domínio

### Preview não aparece (Ethereal)

- ✅ Copiar o link completo do log
- ✅ Acessar https://ethereal.email
- ✅ Usar o link direto fornecido
- ✅ Email é válido por 24 horas

## 📋 Checklist de Produção

- [ ] Escolher provedor SMTP
- [ ] Criar conta no provedor
- [ ] Gerar credenciais SMTP
- [ ] Adicionar variáveis no `.env`
- [ ] **Reiniciar o backend**
- [ ] Verificar logs de conexão
- [ ] Enviar email de teste
- [ ] Verificar recebimento
- [ ] Verificar se não foi para spam
- [ ] Configurar DNS (se domínio próprio)
- [ ] Monitorar taxa de entrega

## 🎯 Comparação de Provedores

| Provedor | Gratuito | Limite/mês | Facilidade | Domínio Próprio |
|----------|----------|------------|------------|-----------------|
| **SMTP2GO** | ✅ | 1.000 | ⭐⭐⭐⭐⭐ | Opcional |
| **Gmail** | ✅ | 500/dia | ⭐⭐⭐⭐ | Obrigatório (@gmail) |
| **SendGrid** | ✅ | 100/dia | ⭐⭐⭐⭐ | Recomendado |
| **Mailgun** | ✅ | 5.000 | ⭐⭐⭐⭐ | Recomendado |
| **AWS SES** | ❌ | Pay-as-go | ⭐⭐⭐ | Obrigatório |
| **Próprio** | ❌ | Ilimitado | ⭐⭐ | Obrigatório |

## 🚀 Recomendações

### Para Desenvolvimento
✅ **Não configurar nada!** Use o Ethereal automático.

### Para Testes/Staging
✅ **Gmail** com senha de app (rápido e fácil)

### Para Produção (Pequeno Volume)
✅ **SMTP2GO** (1.000 emails/mês grátis)

### Para Produção (Grande Volume)
✅ **SendGrid** ou **Mailgun** (escalável)

### Para Produção (Empresa)
✅ **Servidor SMTP próprio** (controle total)

## 📞 Suporte

### Links Úteis
- Nodemailer Docs: https://nodemailer.com
- Ethereal Email: https://ethereal.email
- SMTP2GO: https://www.smtp2go.com
- SendGrid: https://sendgrid.com
- Mailgun: https://www.mailgun.com

### Testar SMTP
- https://www.smtper.net/
- https://mxtoolbox.com/diagnostic.aspx

---

**Agora você tem envio de emails profissional com Nodemailer! 📧✨**

**Desenvolvimento**: Funciona automaticamente com preview!
**Produção**: Configure `.env` e pronto!
