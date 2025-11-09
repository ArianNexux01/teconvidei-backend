# 📧 Módulo de Notificações

## 🎯 Visão Geral

Módulo responsável por envio de emails e SMS usando **Nodemailer**.

## ✨ Funcionalidades

- ✅ Envio de emails com HTML
- ✅ Suporte a anexos (PDFs, imagens)
- ✅ Modo desenvolvimento automático (Ethereal Email)
- ✅ Modo produção configurável (qualquer SMTP)
- ✅ Logs detalhados
- ✅ Preview de emails em desenvolvimento
- ✅ Verificação de conexão SMTP

## 🚀 Como Usar

### Injetar o Serviço

```typescript
import { NotificationService } from '@modules/notifications/application/services/notification.service';

@Injectable()
export class SeuService {
  constructor(
    private readonly notificationService: NotificationService,
  ) {}
}
```

### Enviar Email Simples

```typescript
await this.notificationService.sendEmail({
  to: 'usuario@exemplo.com',
  subject: 'Bem-vindo ao Te Convidei',
  html: '<h1>Olá!</h1><p>Bem-vindo à plataforma.</p>',
});
```

### Enviar Email com Anexo

```typescript
const pdfBuffer = Buffer.from('...'); // seu PDF

await this.notificationService.sendEmail({
  to: 'usuario@exemplo.com',
  subject: 'Seu Convite',
  html: '<p>Segue seu convite em anexo.</p>',
  attachments: [
    {
      filename: 'convite.pdf',
      content: pdfBuffer,
      contentType: 'application/pdf',
    },
  ],
});
```

### Verificar Conexão SMTP

```typescript
const isConnected = await this.notificationService.verifyConnection();
if (isConnected) {
  console.log('SMTP OK!');
}
```

## ⚙️ Configuração

### Modo Desenvolvimento (Padrão)

**Não precisa configurar nada!**

Se você não definir variáveis `SMTP_*` no `.env`, o sistema:
1. Cria automaticamente uma conta de teste no Ethereal
2. Envia emails "de mentira"
3. Gera links de preview nos logs

**Exemplo de log:**
```
⚠️  SMTP não configurado, usando modo de desenvolvimento
✅ Conta de teste Ethereal criada:
   User: test.abc123@ethereal.email
   Preview URLs em: https://ethereal.email

📧 Enviando email para usuario@exemplo.com
   Assunto: Seu Convite
   Anexos: 1
✅ Email enviado com sucesso!
   Message ID: <xyz@ethereal.email>
   📬 Preview: https://ethereal.email/message/WaQK...
```

**Copie o link do preview e abra no navegador para ver o email!**

### Modo Produção

Adicione no `.env`:

```env
# Gmail (exemplo)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=seu.email@gmail.com
SMTP_PASS=sua_senha_de_app
EMAIL_FROM="Te Convidei <seu.email@gmail.com>"
```

Reinicie o backend:
```bash
npm run start:dev
```

Você verá:
```
✅ Nodemailer configurado: smtp.gmail.com:587
```

## 📋 Variáveis de Ambiente

| Variável | Obrigatório | Descrição | Exemplo |
|----------|-------------|-----------|---------|
| `SMTP_HOST` | Não* | Servidor SMTP | `smtp.gmail.com` |
| `SMTP_PORT` | Não* | Porta SMTP | `587` |
| `SMTP_SECURE` | Não | SSL/TLS | `false` |
| `SMTP_USER` | Não* | Usuário SMTP | `user@gmail.com` |
| `SMTP_PASS` | Não* | Senha SMTP | `senha123` |
| `EMAIL_FROM` | Sim | Remetente | `"Nome <email@domain.com>"` |

**\* Não obrigatório em desenvolvimento** (usa Ethereal automático)

## 🧪 Testar

### Via Controller

Adicione um endpoint de teste:

```typescript
// notification.controller.ts (criar se não existir)
import { Controller, Get } from '@nestjs/common';
import { NotificationService } from '../application/services/notification.service';

@Controller('notifications')
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  @Get('test')
  async test() {
    await this.notificationService.sendEmail({
      to: 'teste@exemplo.com',
      subject: 'Email de Teste',
      html: '<h1>Funciona!</h1><p>Este é um email de teste.</p>',
    });
    
    return { success: true, message: 'Email enviado! Veja o preview nos logs.' };
  }

  @Get('verify')
  async verify() {
    const isConnected = await this.notificationService.verifyConnection();
    return { connected: isConnected };
  }
}
```

Teste:
```bash
curl http://localhost:4000/notifications/test
```

## 📊 Logs

### Desenvolvimento
```
📧 Enviando email para usuario@exemplo.com
   Assunto: Convite de Casamento
   Anexos: 1
✅ Email enviado com sucesso!
   Message ID: <abc@ethereal.email>
   📬 Preview: https://ethereal.email/message/WaQK...
   Acesse para ver o email: https://ethereal.email/message/WaQK...
```

### Produção
```
📧 Enviando email para usuario@exemplo.com
   Assunto: Convite de Casamento
   Anexos: 1
✅ Email enviado com sucesso!
   Message ID: <20240315120000.1234@dominio.com>
```

### Erro
```
❌ Erro ao enviar email para usuario@exemplo.com:
Error: Invalid login: 535-5.7.8 Username and Password not accepted
```

## 🔧 Troubleshooting

### "Cannot find module nodemailer"

```bash
npm install nodemailer @types/nodemailer
```

### "Invalid login"

- Gmail: Use senha de app (https://myaccount.google.com/apppasswords)
- Outros: Verifique credenciais

### Preview não aparece

- Copie o link completo do log
- Acesse diretamente no navegador
- Link expira em 24h

## 📚 Recursos

### Documentação Completa
- `EMAIL_SETUP.md` - Guia completo de configuração
- `ENV_VARIABLES.md` - Todas as variáveis de ambiente

### Links Externos
- Nodemailer: https://nodemailer.com
- Ethereal Email: https://ethereal.email
- SMTP2GO: https://www.smtp2go.com

## 🎯 Exemplos de Uso

### Email de Boas-vindas
```typescript
await this.notificationService.sendEmail({
  to: user.email,
  subject: 'Bem-vindo ao Te Convidei! 💕',
  html: `
    <h2>Olá, ${user.name}!</h2>
    <p>Estamos felizes em tê-lo(a) conosco!</p>
  `,
});
```

### Email de Confirmação RSVP
```typescript
await this.notificationService.sendEmail({
  to: guest.email,
  subject: 'Presença Confirmada! ✓',
  html: `
    <h2>Obrigado por confirmar!</h2>
    <p>${guest.firstName}, sua presença foi confirmada!</p>
    <p><strong>Data:</strong> ${wedding.weddingDate}</p>
  `,
});
```

### Email de Lembrete
```typescript
await this.notificationService.sendEmail({
  to: guest.email,
  subject: 'Lembrete: Casamento em 7 dias! 📅',
  html: `
    <h2>Faltam apenas 7 dias!</h2>
    <p>Não esqueça do casamento de ${wedding.coupleName1} & ${wedding.coupleName2}!</p>
  `,
});
```

---

**Pronto para enviar emails! 📧✨**

