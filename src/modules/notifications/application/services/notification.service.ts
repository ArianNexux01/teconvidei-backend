import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { Transporter } from 'nodemailer';
import { randomUUID } from 'crypto';

const SMS_MAX_ATTEMPTS = 3;
const SMS_TIMEOUT_MS = 10_000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  attachments?: Array<{
    filename: string;
    content: Buffer;
    contentType: string;
  }>;
}

/**
 * Número em formato internacional. Aceita "923 456 789" (assume Angola, +244), "+244923456789"
 * e "00244923456789". Devolve null se não parecer um número de telefone.
 */
export function normalizePhone(raw: string | null | undefined): string | null {
  let value = (raw || '').trim().replace(/[\s().-]/g, '');
  if (!value) return null;
  if (value.startsWith('00')) value = `+${value.slice(2)}`;
  if (!value.startsWith('+')) {
    if (/^9\d{8}$/.test(value)) value = `+244${value}`;
    else return null;
  }
  return /^\+\d{9,15}$/.test(value) ? value : null;
}

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);
  private transporter: Transporter;

  constructor() {
    this.initializeTransporter();
  }

  private initializeTransporter() {
    const smtpService = process.env.SMTP_SERVICE; // gmail, outlook, etc.
    const smtpHost = process.env.SMTP_HOST;
    const smtpPort = process.env.SMTP_PORT;
    const smtpUser = process.env.SMTP_USER;
    const smtpPass = process.env.SMTP_PASS;

    // Debug: mostrar configurações (sem mostrar senha)
    this.logger.log('🔧 Configurações de email:');
    this.logger.log(`   SMTP_SERVICE: ${smtpService || 'não definido'}`);
    this.logger.log(`   SMTP_HOST: ${smtpHost || 'não definido'}`);
    this.logger.log(`   SMTP_PORT: ${smtpPort || 'não definido'}`);
    this.logger.log(`   SMTP_USER: ${smtpUser || 'não definido'}`);
    this.logger.log(`   SMTP_PASS: ${smtpPass ? '****** (definido)' : 'não definido'}`);

    // Opção 1: Usar service (Gmail, Outlook, etc.) - RECOMENDADO
    if (smtpService && smtpUser && smtpPass) {
      this.logger.log(`🔵 Usando configuração simplificada com service: ${smtpService}`);
      this.transporter = nodemailer.createTransport({
        service: smtpService,
        host: smtpHost,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        }
      });
      this.logger.log(`✅ Nodemailer configurado: ${smtpHost}:${smtpPort}`);
      this.verifyConnectionOnStartup();
      return;
    }

    // Opção 3: Modo desenvolvimento (Ethereal)
    this.logger.warn('⚠️  SMTP não configurado, usando modo de desenvolvimento');
    this.logger.warn('   💡 Para usar Gmail, adicione no .env:');
    this.logger.warn('   SMTP_SERVICE=gmail');
    this.logger.warn('   SMTP_USER=seu.email@gmail.com');
    this.logger.warn('   SMTP_PASS=sua_senha_de_app');
    this.createTestAccount();
  }

  private async verifyConnectionOnStartup() {
    try {
      await this.transporter.verify();
      this.logger.log('✅ Conexão SMTP verificada com sucesso!');
    } catch (error) {
      this.logger.error('❌ ERRO ao verificar conexão SMTP:');
      this.logger.error(`   ${error.message}`);
      this.logger.error('');
      this.logger.error('💡 Possíveis soluções:');
      this.logger.error('   1. Para Gmail: Use "Senha de app", não a senha normal');
      this.logger.error('      Gere em: https://myaccount.google.com/apppasswords');
      this.logger.error('   2. Verifique se SMTP_USER e SMTP_PASS estão corretos');
      this.logger.error('   3. Para Gmail: Habilite "Acesso de apps menos seguros"');
      this.logger.error('   4. Verifique se a conta Gmail não está bloqueada');
      this.logger.error('');
    }
  }

  private async createTestAccount() {
    try {
      const testAccount = await nodemailer.createTestAccount();
      
      this.transporter = nodemailer.createTransport({
        host: 'smtp.ethereal.email',
        port: 587,
        secure: false,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass,
        },
      });

      this.logger.log('✅ Conta de teste Ethereal criada:');
      this.logger.log(`   User: ${testAccount.user}`);
      this.logger.log(`   Preview URLs em: https://ethereal.email`);
    } catch (error) {
      this.logger.error('❌ Erro ao criar conta de teste:', error);
    }
  }

  /**
   * Envia email usando Nodemailer
   */
  async sendEmail(options: EmailOptions): Promise<void> {
    this.logger.log(`📧 Enviando email para ${options.to}`);
    this.logger.log(`   Assunto: ${options.subject}`);
    
    if (options.attachments) {
      this.logger.log(`   Anexos: ${options.attachments.length}`);
    }

    try {
      const info = await this.transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER || 'Te Convidei <convites@convideite.com>',
        to: options.to,
        subject: options.subject,
        html: options.html,
        attachments: options.attachments?.map(att => ({
          filename: att.filename,
          content: att.content,
          contentType: att.contentType,
        })),
      });

      this.logger.log(`✅ Email enviado com sucesso!`);
      this.logger.log(`   Message ID: ${info.messageId}`);
      this.logger.log(`   Response: ${info.response}`);

      // Se estiver usando Ethereal, mostrar URL de preview
      if (!process.env.SMTP_SERVICE && !process.env.SMTP_HOST) {
        const previewUrl = nodemailer.getTestMessageUrl(info);
        if (previewUrl) {
          this.logger.log(`   📬 Preview: ${previewUrl}`);
          this.logger.log(`   Acesse para ver o email: ${previewUrl}`);
        }
      }
    } catch (error) {
      this.logger.error(`❌ Erro ao enviar email para ${options.to}:`);
      this.logger.error(`   ${error.message}`);
      
      // Dicas específicas de erro
      if (error.message.includes('Invalid login')) {
        this.logger.error('');
        this.logger.error('💡 Erro de autenticação:');
        this.logger.error('   Para Gmail: Use "Senha de app" (não a senha normal)');
        this.logger.error('   Gere em: https://myaccount.google.com/apppasswords');
      }
      
      throw error;
    }
  }

  /**
   * Envia um SMS pela Ziett (https://ziett.co/pt/docs). Variáveis: ZIETT_API_KEY (zk_live_... envia
   * e cobra; zk_test_... simula) e ZIETT_SENDER_ID (UUID do Sender ID da organização).
   * Sem configuração falha de forma clara, em vez de fingir que enviou. Para desenvolvimento,
   * SMS_SIMULATE=true só escreve a mensagem no log.
   *
   * A Ziett responde 202 quando aceita a mensagem para a fila: isso não garante a entrega.
   */
  async sendSMS(to: string, message: string): Promise<void> {
    const phone = normalizePhone(to);
    if (!phone) throw new Error('Número de telefone inválido');

    if (process.env.SMS_SIMULATE === 'true') {
      this.logger.warn(`SMS simulado para ${phone}: ${message}`);
      return;
    }

    const apiKey = process.env.ZIETT_API_KEY;
    const senderId = process.env.ZIETT_SENDER_ID;
    if (!apiKey || !senderId) throw new Error('SMS não configurado (ZIETT_API_KEY e ZIETT_SENDER_ID)');

    const baseUrl = (process.env.ZIETT_API_URL || 'https://api.ziett.co/c/v1').replace(/\/+$/, '');
    // A mesma chave em todas as tentativas: se a resposta se perder, a Ziett não envia duas vezes
    const idempotencyKey = randomUUID();
    const body = JSON.stringify({
      remitter_id: senderId,
      channel_type: 'SMS',
      target_e164: phone,
      content: message,
    });

    let lastError = 'sem resposta';
    for (let attempt = 1; attempt <= SMS_MAX_ATTEMPTS; attempt++) {
      try {
        const response = await fetch(`${baseUrl}/messages`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-API-KEY': apiKey, 'Idempotency-Key': idempotencyKey },
          body,
          signal: AbortSignal.timeout(SMS_TIMEOUT_MS),
        });

        if (response.ok) {
          const result = (await response.json().catch(() => ({}))) as { message_id?: string };
          this.logger.log(`SMS aceite pela Ziett para ${phone}${result.message_id ? ` (${result.message_id})` : ''}`);
          return;
        }

        const error = (await response.json().catch(() => ({}))) as { code?: string; message?: string; fields?: Record<string, string> };
        lastError = `Ziett ${response.status}${error.code ? ` ${error.code}` : ''}: ${error.message || response.statusText}`;
        if (error.fields) lastError += ` (${Object.entries(error.fields).map(([k, v]) => `${k}: ${v}`).join('; ')})`;

        // Só vale a pena repetir quando o problema é passageiro: limite de pedidos ou falha do servidor
        const retryable = response.status === 429 || response.status >= 500;
        if (!retryable || attempt === SMS_MAX_ATTEMPTS) break;

        const retryAfter = Number(response.headers.get('retry-after'));
        const waitMs = Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter * 1000, 30_000) : 500 * 2 ** attempt;
        await sleep(waitMs + Math.random() * 250);
      } catch (error) {
        // Falha de rede ou tempo esgotado: tenta outra vez
        lastError = `Ziett inacessível: ${(error as Error).message}`;
        if (attempt === SMS_MAX_ATTEMPTS) break;
        await sleep(500 * 2 ** attempt + Math.random() * 250);
      }
    }

    this.logger.error(`SMS para ${phone} falhou: ${lastError}`);
    throw new Error(lastError);
  }

  /** Indica se há forma de enviar SMS neste ambiente (credenciais ou simulação). */
  isSmsAvailable(): boolean {
    return process.env.SMS_SIMULATE === 'true' || !!(process.env.ZIETT_API_KEY && process.env.ZIETT_SENDER_ID);
  }

  /**
   * Verifica se o transporter está pronto
   */
  async verifyConnection(): Promise<boolean> {
    try {
      await this.transporter.verify();
      this.logger.log('✅ Conexão SMTP verificada com sucesso');
      return true;
    } catch (error) {
      this.logger.error('❌ Erro ao verificar conexão SMTP:', error.message);
      return false;
    }
  }
}
