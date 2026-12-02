import {
  InvitationPDFData,
  nameLengthClass,
  renderInvitationTemplate,
  textLengthClass,
  TEMPLATE_NAME_PATTERN,
} from './invitation-template-renderer';

const base: InvitationPDFData = {
  guestName: 'Ana Costa',
  coupleName1: 'Mariana',
  coupleName2: 'Paulo',
  weddingDate: new Date(2027, 2, 20),
  ceremonyVenue: 'Igreja',
  receptionVenue: 'Salão',
};

describe('invitation-template-renderer', () => {
  describe('classes de comprimento', () => {
    it('nomes: short até 12 letras, medium até 22, long acima', () => {
      expect(nameLengthClass('Mariana', 'Paulo')).toBe('short');
      expect(nameLengthClass('Ana', 'Maria Fernanda')).toBe('medium'); // 14
      expect(nameLengthClass('Maria Fernanda Albuquerque', 'Paulo')).toBe('long'); // 26
      expect(nameLengthClass('  Ana  ', '')).toBe('short');
    });

    it('texto: soma locais, moradas, traje e mensagem', () => {
      expect(textLengthClass(base)).toBe('short');
      expect(textLengthClass({ ...base, customMessage: 'x'.repeat(300) })).toBe('medium');
      expect(textLengthClass({ ...base, customMessage: 'x'.repeat(300), ceremonyAddress: 'y'.repeat(200) })).toBe('long');
    });

    it('são entregues ao modelo como variáveis', () => {
      const html = renderInvitationTemplate('<body class="n-{{nameLength}} t-{{textLength}}">', base, 'qr');
      expect(html).toBe('<body class="n-short t-short">');
    });
  });

  describe('substituição segura', () => {
    it('escapa HTML nos dados do utilizador', () => {
      const html = renderInvitationTemplate('{{guestName}}', { ...base, guestName: '<script>alert(1)</script>' }, 'qr');
      expect(html).not.toContain('<script>');
      expect(html).toContain('&lt;script&gt;');
    });

    it('não interpreta sequências especiais do replace ($&, $1) nos valores', () => {
      const html = renderInvitationTemplate('{{coupleName1}}', { ...base, coupleName1: 'A$&B$1' }, 'qr');
      expect(html).toBe('A$&amp;B$1');
    });

    it('links só aceitam http(s)', () => {
      const html = renderInvitationTemplate(
        '{{ceremonyGoogleMapsLink}}|{{receptionGoogleMapsLink}}',
        base,
        'qr',
        'javascript:alert(1)',
        'https://maps.example/x',
      );
      expect(html).toBe('#|https://maps.example/x');
    });
  });

  describe('condicionais {{#if}}', () => {
    const tpl = 'A{{#if dressCode}}[Traje: {{dressCode}}]{{/if}}B{{#if ceremonyAddress}}[{{ceremonyAddress}}]{{/if}}C';

    it('mostra o bloco só quando a variável tem conteúdo', () => {
      expect(renderInvitationTemplate(tpl, { ...base, dressCode: 'Social', ceremonyAddress: 'Rua 1' }, 'qr')).toBe(
        'A[Traje: Social]B[Rua 1]C',
      );
      expect(renderInvitationTemplate(tpl, base, 'qr')).toBe('ABC');
    });

    it('ligações vazias (#) também escondem o bloco', () => {
      expect(renderInvitationTemplate('{{#if ceremonyGoogleMapsLink}}mapa{{/if}}', base, 'qr')).toBe('');
      expect(renderInvitationTemplate('{{#if ceremonyGoogleMapsLink}}mapa{{/if}}', base, 'qr', 'https://m.x')).toBe('mapa');
    });
  });

  describe('bloco dos pais', () => {
    it('sem nomes dos pais, o bloco .parents fica escondido; com nomes, aparece', () => {
      const tpl = '<html><head></head><body>{{parent1Name1}}</body></html>';
      expect(renderInvitationTemplate(tpl, base, 'qr')).toContain('.parents{display:none');
      expect(renderInvitationTemplate(tpl, { ...base, parents: ['Joaquim', '', '', ''] }, 'qr')).not.toContain('.parents{display:none');
    });
  });

  describe('nome do modelo', () => {
    it('só aceita nomes simples (sem caminhos)', () => {
      for (const ok of ['africano', 'art-deco', 'floral-elegante', 'a1']) expect(TEMPLATE_NAME_PATTERN.test(ok)).toBe(true);
      for (const bad of ['../etc/passwd', 'a/b', 'a\\b', '.hidden', 'UPPER', 'a--b', '-a', 'a-', '']) {
        expect(TEMPLATE_NAME_PATTERN.test(bad)).toBe(false);
      }
    });
  });
});
