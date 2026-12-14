import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { escapeHtml } from '@shared/utils/escape-html';
import { NotificationService } from './notification.service';

/** Quem recebe os alertas quando ADMIN_ALERT_EMAILS não está definido no servidor. */
export const DEFAULT_ADMIN_ALERT_EMAILS = ['bentojulio2022@gmail.com', 'ariannexux0101@gmail.com'];

export interface NewAccountAlert {
  method: 'email' | 'google';
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  role: string;
  event?: { coupleName1?: string; coupleName2?: string; eventType?: string; weddingDate?: Date | string } | null;
}

export interface SignupErrorAlert {
  method: 'email' | 'google';
  email?: string | null;
  phone?: string | null;
  error: unknown;
}

const EVENT_TYPES: Record<string, string> = {
  WEDDING: 'Casamento',
  BIRTHDAY: 'Aniversário',
  CORPORATE: 'Evento de empresa',
  OTHER: 'Outro',
};

/**
 * Avisos por email à equipa: contas novas e erros no registo. O envio corre em segundo plano e
 * nunca atrasa nem faz falhar o pedido de quem se está a registar.
 */
@Injectable()
export class AdminAlertService {
  private readonly logger = new Logger(AdminAlertService.name);
  private readonly recipients: string[];

  constructor(
    private readonly notifications: NotificationService,
    config: ConfigService,
  ) {
    const configured = (config.get<string>('ADMIN_ALERT_EMAILS') || '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
    this.recipients = configured.length ? configured : DEFAULT_ADMIN_ALERT_EMAILS;
  }

  newAccount(alert: NewAccountAlert): void {
    const who = alert.name || alert.email || alert.phone || 'Sem nome';
    const couple = [alert.event?.coupleName1, alert.event?.coupleName2].filter(Boolean).join(' & ');
    const rows: [string, string | null | undefined][] = [
      ['Nome', alert.name],
      ['Email', alert.email],
      ['Telefone', alert.phone],
      ['Registo', alert.method === 'google' ? 'Conta Google' : 'Email ou telefone com palavra-passe'],
      ['Perfil', alert.role],
      ['Evento', couple || null],
      ['Tipo de evento', alert.event?.eventType ? EVENT_TYPES[alert.event.eventType] || alert.event.eventType : null],
      ['Data do evento', alert.event?.weddingDate ? new Date(alert.event.weddingDate).toISOString().slice(0, 10) : null],
      ['Criada em', this.timestamp()],
    ];
    this.send(`Nova conta no Te Convidei: ${who}`, 'Foi criada uma conta nova', rows);
  }

  signupError(alert: SignupErrorAlert): void {
    const error = alert.error as { message?: string; stack?: string; name?: string } | undefined;
    const rows: [string, string | null | undefined][] = [
      ['Registo', alert.method === 'google' ? 'Conta Google' : 'Email ou telefone com palavra-passe'],
      ['Email', alert.email],
      ['Telefone', alert.phone],
      ['Erro', `${error?.name || 'Error'}: ${error?.message || String(alert.error)}`],
      ['Quando', this.timestamp()],
    ];
    const stack = error?.stack ? error.stack.split('\n').slice(0, 8).join('\n') : null;
    this.send('Erro no registo de uma conta no Te Convidei', 'Uma tentativa de criar conta falhou', rows, stack);
  }

  private send(subject: string, heading: string, rows: [string, string | null | undefined][], details?: string | null) {
    const html = this.html(heading, rows, details);
    void Promise.all(
      this.recipients.map((to) =>
        this.notifications.sendEmail({ to, subject, html }).catch((error) => {
          this.logger.error(`Alerta "${subject}" não enviado para ${to}: ${(error as Error).message}`);
        }),
      ),
    );
  }

  private timestamp(): string {
    return new Date().toLocaleString('pt-PT', { timeZone: 'Africa/Luanda', dateStyle: 'short', timeStyle: 'medium' });
  }

  private html(heading: string, rows: [string, string | null | undefined][], details?: string | null): string {
    const body = rows
      .filter(([, value]) => value)
      .map(
        ([label, value]) =>
          `<tr><td style="padding:6px 12px 6px 0;color:#6b5a60;white-space:nowrap;vertical-align:top">${escapeHtml(label)}</td>` +
          `<td style="padding:6px 0;color:#2a1a20">${escapeHtml(value)}</td></tr>`,
      )
      .join('');
    const extra = details
      ? `<pre style="margin:16px 0 0;padding:12px;background:#f6f0f2;border-radius:8px;font-size:12px;white-space:pre-wrap;color:#4A1426">${escapeHtml(details)}</pre>`
      : '';
    return `<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#FBF6F1;font-family:Arial,sans-serif">
<div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:24px;border:1px solid #eadfe2">
<h1 style="margin:0 0 16px;font-size:18px;color:#A83A5A">${escapeHtml(heading)}</h1>
<table style="border-collapse:collapse;font-size:14px">${body}</table>${extra}
<p style="margin:20px 0 0;font-size:12px;color:#8a7a80">Alerta automático do Te Convidei.</p>
</div></body></html>`;
  }
}
