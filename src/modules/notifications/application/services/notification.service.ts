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
  private transporter: Transporter | null = null;
  /** Conta de teste Ethereal (só fora de produção): é criada de forma assíncrona. */
  private testAccountReady: Promise<void> | null = null;
  /** Motivo pelo qual o email não está disponível, quando não está. */
  private emailUnavailableReason: string | null = null;
  private usingTestAccount = false;

  constructor() {
    this.initializeTransporter();
  }

  /**
   * Três formas de configurar, por ordem:
   *  1. SMTP_SERVICE (gmail, outlook, ...) + SMTP_USER + SMTP_PASS
   *  2. SMTP_HOST (+ SMTP_PORT, por omissão 587) + SMTP_USER + SMTP_PASS. Porta 465 usa TLS direto;
   *     SMTP_SECURE=true/false força o modo.
   *  3. Nada disto: fora de produção usa uma conta de teste Ethereal; em produção o envio falha
   *     com uma mensagem clara, em vez de fingir que enviou.
   */
  private initializeTransporter() {
    const service = process.env.SMTP_SERVICE?.trim();
    const host = process.env.SMTP_HOST?.trim();
    const user = process.env.SMTP_USER?.trim();
    const pass = process.env.SMTP_PASS;
    const isProduction = process.env.NODE_ENV === 'production';
    const timeouts = { connectionTimeout: 15_000, greetingTimeout: 15_000, socketTimeout: 60_000 };

    this.logger.log(
      `Email: SMTP_SERVICE=${service || '-'} SMTP_HOST=${host || '-'} SMTP_PORT=${process.env.SMTP_PORT || '-'} ` +
        `SMTP_USER=${user || '-'} SMTP_PASS=${pass ? 'definida' : '-'} SMTP_FROM=${process.env.SMTP_FROM || '-'}`,
    );

    if ((service || host) && (!user || !pass)) {
      this.emailUnavailableReason = 'Email mal configurado: faltam SMTP_USER e/ou SMTP_PASS';
      this.logger.error(this.emailUnavailableReason);
      return;
    }

    if (service) {
      this.transporter = nodemailer.createTransport({ service, auth: { user, pass }, ...timeouts });
      this.logger.log(`Email via serviço ${service}`);
      void this.verifyConnection();
      return;
    }

    if (host) {
      const port = Number(process.env.SMTP_PORT) || 587;
      const secureEnv = process.env.SMTP_SECURE?.trim().toLowerCase();
      const secure = secureEnv ? secureEnv === 'true' : port === 465;
      this.transporter = nodemailer.createTransport({ host, port, secure, auth: { user, pass }, ...timeouts });
      this.logger.log(`Email via ${host}:${port} (${secure ? 'TLS' : 'STARTTLS'})`);
      void this.verifyConnection();
      return;
    }

    if (isProduction) {
      this.emailUnavailableReason = 'Email não configurado no servidor (SMTP_HOST, SMTP_USER e SMTP_PASS)';
      this.logger.error(`${this.emailUnavailableReason}. Os convites não serão enviados por email.`);
      return;
    }

    this.logger.warn('SMTP não configurado: a usar uma conta de teste Ethereal (os emails não chegam ao destino)');
    this.usingTestAccount = true;
    this.testAccountReady = this.createTestAccount();
  }

  private async createTestAccount(): Promise<void> {
    try {
      const testAccount = await nodemailer.createTestAccount();
      this.transporter = nodemailer.createTransport({
        host: 'smtp.ethereal.email',
        port: 587,
        secure: false,
        auth: { user: testAccount.user, pass: testAccount.pass },
      });
      this.logger.log(`Conta de teste Ethereal criada: ${testAccount.user} (pré-visualização em https://ethereal.email)`);
    } catch (error) {
      this.emailUnavailableReason = `Não foi possível criar a conta de teste Ethereal: ${(error as Error).message}`;
      this.logger.error(this.emailUnavailableReason);
    }
  }

  /** Indica se há forma de enviar email neste ambiente. */
  isEmailAvailable(): boolean {
    return !this.emailUnavailableReason && (this.transporter !== null || this.testAccountReady !== null);
  }

  /**
   * Envia email usando Nodemailer. Lança erro se o email não estiver configurado ou o envio falhar.
   */
  async sendEmail(options: EmailOptions): Promise<void> {
    if (this.testAccountReady) await this.testAccountReady;
    if (!this.transporter) {
      throw new Error(this.emailUnavailableReason || 'Email não configurado');
    }

    try {
      const info = await this.transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER || 'Te Convidei <convites@convideite.com>',
        to: options.to,
        subject: options.subject,
        html: options.html,
        attachments: options.attachments?.map((att) => ({
          filename: att.filename,
          content: att.content,
          contentType: att.contentType,
        })),
      });

      this.logger.log(`Email enviado para ${options.to} (${info.messageId}): ${info.response}`);
      if (this.usingTestAccount) {
        const previewUrl = nodemailer.getTestMessageUrl(info);
        if (previewUrl) this.logger.log(`Pré-visualização: ${previewUrl}`);
      }
    } catch (error) {
      const message = (error as Error).message;
      this.logger.error(`Erro ao enviar email para ${options.to}: ${message}`);
      if (/Invalid login|535|EAUTH/i.test(message)) {
        this.logger.error('Autenticação SMTP recusada: verifique SMTP_USER e SMTP_PASS (no Gmail, use uma senha de app).');
      } else if (/ETIMEDOUT|ECONNREFUSED|ESOCKET|ECONNECTION|Greeting never received/i.test(message)) {
        this.logger.error('Sem ligação ao servidor SMTP: verifique SMTP_HOST/SMTP_PORT e se o fornecedor do servidor bloqueia essa porta.');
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

  /** Verifica a ligação ao servidor SMTP e regista o resultado. */
  async verifyConnection(): Promise<boolean> {
    if (this.testAccountReady) await this.testAccountReady;
    if (!this.transporter) return false;
    try {
      await this.transporter.verify();
      this.logger.log('Ligação SMTP verificada');
      return true;
    } catch (error) {
      this.logger.error(`Falha ao verificar a ligação SMTP: ${(error as Error).message}`);
      return false;
    }
  }
}
