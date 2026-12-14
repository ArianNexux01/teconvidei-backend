import { AdminAlertService, DEFAULT_ADMIN_ALERT_EMAILS } from './admin-alert.service';

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('AdminAlertService', () => {
  const config = (value?: string) => ({ get: () => value }) as any;

  it('envia o aviso de conta nova aos dois emails da equipa', async () => {
    const notifications = { sendEmail: jest.fn().mockResolvedValue(undefined) };
    const service = new AdminAlertService(notifications as any, config());
    service.newAccount({ method: 'email', name: 'Ana <b>', email: 'ana@exemplo.ao', role: 'COUPLE_ADMIN', event: { coupleName1: 'Ana', coupleName2: 'Rui', eventType: 'WEDDING' } });
    await flush();

    expect(notifications.sendEmail.mock.calls.map((call) => call[0].to)).toEqual(DEFAULT_ADMIN_ALERT_EMAILS);
    const { subject, html } = notifications.sendEmail.mock.calls[0][0];
    expect(subject).toContain('Nova conta');
    expect(html).toContain('Ana &amp; Rui');
    expect(html).toContain('Casamento');
    expect(html).toContain('Ana &lt;b&gt;');
  });

  it('ADMIN_ALERT_EMAILS substitui a lista por omissão', async () => {
    const notifications = { sendEmail: jest.fn().mockResolvedValue(undefined) };
    new AdminAlertService(notifications as any, config('a@x.co, b@x.co')).signupError({ method: 'google', error: new Error('boom') });
    await flush();
    expect(notifications.sendEmail.mock.calls.map((call) => call[0].to)).toEqual(['a@x.co', 'b@x.co']);
    expect(notifications.sendEmail.mock.calls[0][0].html).toContain('Error: boom');
  });

  it('uma falha de email não lança erro', async () => {
    const notifications = { sendEmail: jest.fn().mockRejectedValue(new Error('smtp')) };
    const service = new AdminAlertService(notifications as any, config());
    expect(() => service.newAccount({ method: 'email', role: 'COUPLE_ADMIN' })).not.toThrow();
    await flush();
  });
});
