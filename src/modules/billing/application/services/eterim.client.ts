import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';

export type EterimMethod = 'GPO' | 'REF';
export type EterimStatus = 'pending' | 'paid' | 'expired' | 'failed' | 'cancelled';

export interface EterimTransaction {
  id: string;
  status: EterimStatus;
  amountKz: number;
  paymentUrl: string | null;
  referenceEntity: string | null;
  referenceNumber: string | null;
  expiresAt: string | null;
}

export interface CreateTransactionInput {
  method: EterimMethod;
  amount: number;
  description: string;
  customer: { phone: string; name?: string; email?: string };
  successUrl: string;
  failureUrl: string;
  metadata: Record<string, unknown>;
}

const REQUEST_TIMEOUT_MS = 15_000;

/**
 * Cliente HTTP da Eterim Pays (https://eterim.vero.ao/app/docs). Corre sempre no backend.
 * Com PAYMENTS_SIMULATE=true (e fora de produção) não chama a Eterim: devolve transações fictícias.
 */
@Injectable()
export class EterimClient {
  private readonly logger = new Logger(EterimClient.name);

  constructor(private readonly config: ConfigService) {}

  get simulate(): boolean {
    return this.config.get('PAYMENTS_SIMULATE') === 'true' && this.config.get('NODE_ENV') !== 'production';
  }

  get configured(): boolean {
    return !!this.config.get('ETERIM_API_KEY');
  }

  /** Há forma de criar pagamentos (real ou simulada)? */
  get available(): boolean {
    return this.simulate || this.configured;
  }

  async createTransaction(input: CreateTransactionInput): Promise<EterimTransaction> {
    if (this.simulate) {
      return this.fakeTransaction(input);
    }

    return this.request<EterimTransaction>('POST', '/api/transactions', {
      method: input.method,
      amount: input.amount,
      description: input.description,
      customer: input.customer,
      successUrl: input.successUrl,
      failureUrl: input.failureUrl,
      metadata: input.metadata,
    });
  }

  async getTransaction(id: string): Promise<EterimTransaction> {
    return this.request<EterimTransaction>('GET', `/api/transactions/${encodeURIComponent(id)}`);
  }

  private fakeTransaction(input: CreateTransactionInput): EterimTransaction {
    const id = `sim_${randomUUID()}`;
    const frontend = this.config.get('FRONTEND_URL') || 'http://localhost:3000';
    return {
      id,
      status: 'pending',
      amountKz: input.amount,
      paymentUrl: `${frontend}/checkout/simulado/${id}`,
      referenceEntity: input.method === 'REF' ? '00000' : null,
      referenceNumber: input.method === 'REF' ? '000000000' : null,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    };
  }

  private async request<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    const apiKey = this.config.get<string>('ETERIM_API_KEY');
    if (!apiKey) {
      throw new ServiceUnavailableException('Os pagamentos ainda não estão configurados.');
    }

    const baseUrl = (this.config.get<string>('ETERIM_BASE_URL') || 'https://pays.vero.ao').replace(/\/$/, '');

    let response: Response;
    try {
      response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      // Um timeout não quer dizer que o pagamento falhou: o cliente deve tentar de novo mais tarde
      this.logger.error(`Falha de rede ao contactar a Eterim: ${(error as Error).message}`);
      throw new ServiceUnavailableException('Não foi possível contactar o serviço de pagamentos. Tente novamente.');
    }

    const payload: any = await response.json().catch(() => ({}));

    if (response.ok) {
      return payload as T;
    }

    this.logger.error(`Eterim respondeu ${response.status} ${payload?.error ?? ''}: ${payload?.message ?? ''}`);

    if (response.status === 400) {
      throw new BadRequestException(
        payload?.error === 'WIPAY_PHONE_REQUIRED'
          ? 'Indique o número de telemóvel do cliente.'
          : 'Dados de pagamento inválidos.',
      );
    }

    // 401 (chave inválida), 429, 5xx: problema nosso ou do gateway, não do cliente
    throw new ServiceUnavailableException('O serviço de pagamentos está indisponível. Tente novamente.');
  }
}
