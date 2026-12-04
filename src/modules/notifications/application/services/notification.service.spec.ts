import { normalizePhone, NotificationService } from './notification.service';

describe('normalizePhone', () => {
  it('assume Angola em números locais de 9 dígitos', () => {
    expect(normalizePhone('923 456 789')).toBe('+244923456789');
    expect(normalizePhone('923-456-789')).toBe('+244923456789');
  });

  it('aceita o formato internacional', () => {
    expect(normalizePhone('+244 923 456 789')).toBe('+244923456789');
    expect(normalizePhone('00244923456789')).toBe('+244923456789');
    expect(normalizePhone('+351912345678')).toBe('+351912345678');
  });

  it('recusa o que não é um telefone', () => {
    expect(normalizePhone('')).toBeNull();
    expect(normalizePhone(null)).toBeNull();
    expect(normalizePhone('abc')).toBeNull();
    expect(normalizePhone('12345')).toBeNull();
  });
});

describe('NotificationService.sendSMS (Ziett)', () => {
  const savedEnv = { ...process.env };
  const savedFetch = global.fetch;
  let fetchMock: jest.Mock;
  let service: NotificationService;

  const reply = (status: number, body: unknown, headers: Record<string, string> = {}) =>
    ({
      ok: status >= 200 && status < 300,
      status,
      statusText: 'x',
      headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
      json: async () => body,
    }) as unknown as Response;

  beforeEach(() => {
    delete process.env.SMS_SIMULATE;
    process.env.ZIETT_API_KEY = 'zk_test_abc';
    process.env.ZIETT_SENDER_ID = '019b4b56-e704-7c30-83a0-527df63c3e00';
    delete process.env.ZIETT_API_URL;
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
    service = new NotificationService();
    // Sem esperas reais nas repetições
    jest.spyOn(global, 'setTimeout').mockImplementation(((fn: () => void) => {
      fn();
      return 0 as unknown as NodeJS.Timeout;
    }) as typeof setTimeout);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    process.env = { ...savedEnv };
    global.fetch = savedFetch;
  });

  it('envia no formato da API da Ziett', async () => {
    fetchMock.mockResolvedValue(reply(202, { message_id: 'm1' }));

    await service.sendSMS('923 456 789', 'Codigo: K7M-29X');

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.ziett.co/c/v1/messages');
    expect(options.method).toBe('POST');
    expect(options.headers['X-API-KEY']).toBe('zk_test_abc');
    expect(options.headers['Idempotency-Key']).toMatch(/^[0-9a-f-]{36}$/);
    expect(JSON.parse(options.body)).toEqual({
      remitter_id: '019b4b56-e704-7c30-83a0-527df63c3e00',
      channel_type: 'SMS',
      target_e164: '+244923456789',
      content: 'Codigo: K7M-29X',
    });
  });

  it('falha de forma clara se o SMS não estiver configurado (nunca finge que enviou)', async () => {
    delete process.env.ZIETT_API_KEY;
    await expect(service.sendSMS('923456789', 'olá')).rejects.toThrow(/SMS não configurado/);
    expect(service.isSmsAvailable()).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('com SMS_SIMULATE só regista a mensagem, sem chamar a Ziett', async () => {
    delete process.env.ZIETT_API_KEY;
    process.env.SMS_SIMULATE = 'true';
    await expect(service.sendSMS('923456789', 'olá')).resolves.toBeUndefined();
    expect(service.isSmsAvailable()).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('recusa números inválidos antes de chamar a Ziett', async () => {
    await expect(service.sendSMS('abc', 'olá')).rejects.toThrow(/inválido/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('mostra o código e o motivo do erro da Ziett, sem repetir erros definitivos', async () => {
    fetchMock.mockResolvedValue(reply(402, { code: 'BILLING_INSUFFICIENT_FUNDS', message: 'Saldo insuficiente.' }));
    await expect(service.sendSMS('923456789', 'olá')).rejects.toThrow(/402 BILLING_INSUFFICIENT_FUNDS: Saldo insuficiente/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('inclui os campos inválidos nos erros de validação (422)', async () => {
    fetchMock.mockResolvedValue(
      reply(422, { code: 'VALIDATION_ERROR', message: 'Falhou.', fields: { target_e164: 'Número inválido.' } }),
    );
    await expect(service.sendSMS('923456789', 'olá')).rejects.toThrow(/target_e164: Número inválido/);
  });

  it('repete com a mesma chave de idempotência quando há limite de pedidos (429)', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(429, { code: 'RATE_LIMIT_EXCEEDED', message: 'Muitos pedidos' }, { 'retry-after': '1' }))
      .mockResolvedValueOnce(reply(202, { message_id: 'm2' }));

    await service.sendSMS('923456789', 'olá');

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const keys = fetchMock.mock.calls.map((call) => call[1].headers['Idempotency-Key']);
    expect(keys[0]).toBe(keys[1]);
  });

  it('repete em falhas do servidor e de rede, e desiste ao fim de 3 tentativas', async () => {
    fetchMock.mockResolvedValue(reply(503, { code: 'INTERNAL_SERVER_ERROR', message: 'indisponível' }));
    await expect(service.sendSMS('923456789', 'olá')).rejects.toThrow(/503/);
    expect(fetchMock).toHaveBeenCalledTimes(3);

    fetchMock.mockReset();
    fetchMock.mockRejectedValue(new Error('ECONNRESET'));
    await expect(service.sendSMS('923456789', 'olá')).rejects.toThrow(/inacessível: ECONNRESET/);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

describe('NotificationService: configuração do email', () => {
  const savedEnv = { ...process.env };
  const SMTP_VARS = ['SMTP_SERVICE', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_SECURE', 'SMTP_FROM'];
  let createTransport: jest.SpyInstance;

  beforeEach(() => {
    for (const name of SMTP_VARS) delete process.env[name];
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const nodemailer = require('nodemailer');
    createTransport = jest.spyOn(nodemailer, 'createTransport').mockReturnValue({
      verify: jest.fn().mockResolvedValue(true),
      sendMail: jest.fn().mockResolvedValue({ messageId: 'id', response: '250 OK' }),
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    process.env = { ...savedEnv };
  });

  it('usa SMTP_HOST e SMTP_PORT sem precisar de SMTP_SERVICE', () => {
    Object.assign(process.env, { SMTP_HOST: 'smtp.hostinger.com', SMTP_PORT: '465', SMTP_USER: 'a@b.com', SMTP_PASS: 'x' });
    const service = new NotificationService();
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ host: 'smtp.hostinger.com', port: 465, secure: true, auth: { user: 'a@b.com', pass: 'x' } }),
    );
    expect(service.isEmailAvailable()).toBe(true);
  });

  it('porta 587 usa STARTTLS', () => {
    Object.assign(process.env, { SMTP_HOST: 'smtp.x.com', SMTP_PORT: '587', SMTP_USER: 'a@b.com', SMTP_PASS: 'x' });
    new NotificationService();
    expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({ port: 587, secure: false }));
  });

  it('em produção sem SMTP falha com uma mensagem clara em vez de usar a conta de teste', async () => {
    process.env.NODE_ENV = 'production';
    const service = new NotificationService();
    expect(service.isEmailAvailable()).toBe(false);
    await expect(service.sendEmail({ to: 'x@y.com', subject: 's', html: 'h' })).rejects.toThrow(/Email não configurado/);
    expect(createTransport).not.toHaveBeenCalled();
  });

  it('com host mas sem credenciais não envia', async () => {
    Object.assign(process.env, { SMTP_HOST: 'smtp.x.com' });
    const service = new NotificationService();
    await expect(service.sendEmail({ to: 'x@y.com', subject: 's', html: 'h' })).rejects.toThrow(/SMTP_USER/);
  });
});
