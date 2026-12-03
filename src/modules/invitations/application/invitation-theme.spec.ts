import { buildPublicTheme, contrast, parseColor } from './invitation-theme';
import { ProbeResult, ProbedStyle } from './invitation-theme-probe';

const style = (over: Partial<ProbedStyle> = {}): ProbedStyle => ({
  fontFamily: '"Great Vibes", cursive',
  color: 'rgb(107, 29, 51)',
  fontStyle: 'normal',
  fontWeight: '400',
  letterSpacing: 'normal',
  textTransform: 'none',
  fontSize: '48px',
  ...over,
});

const probe = (over: Partial<ProbeResult> = {}): ProbeResult => ({
  names: style(),
  body: style({ fontFamily: 'Lora, serif', color: 'rgb(60, 40, 40)', fontSize: '16px' }),
  label: style({ fontFamily: 'Lora, serif', textTransform: 'uppercase', letterSpacing: '3px', fontSize: '12px' }),
  accent: 'rgb(184, 140, 80)',
  pageBackground: null,
  fontLinks: ['https://fonts.googleapis.com/css2?family=Great+Vibes&display=swap'],
  ...over,
});

describe('tema da página pública a partir do convite', () => {
  it('lê as cores do Chromium e ignora as transparentes', () => {
    expect(parseColor('rgb(11, 19, 48)')).toEqual([11, 19, 48]);
    expect(parseColor('rgba(11, 19, 48, 0.9)')).toEqual([11, 19, 48]);
    expect(parseColor('rgba(0, 0, 0, 0)')).toBeNull();
    expect(parseColor('#FBF7F2')).toEqual([251, 247, 242]);
    expect(parseColor('transparent')).toBeNull();
  });

  it('mantém as letras e as cores do convite quando se leem sobre o fundo', () => {
    const theme = buildPublicTheme(probe(), 'rgb(252, 240, 242)');

    expect(theme.background).toBe('rgb(252, 240, 242)');
    expect(theme.isDark).toBe(false);
    expect(theme.names).toMatchObject({ fontFamily: '"Great Vibes", cursive', color: 'rgb(107, 29, 51)' });
    expect(theme.body.fontFamily).toBe('Lora, serif');
    // 3px numa etiqueta de 12px passa a 0.25em, para servir a qualquer tamanho
    expect(theme.label).toMatchObject({ textTransform: 'uppercase', letterSpacing: '0.25em' });
  });

  it('troca por tinta legível o texto que no convite estava numa faixa que já não aparece', () => {
    // Letras brancas que estavam numa barra escura, agora sobre fundo claro
    const theme = buildPublicTheme(
      probe({ names: style({ color: 'rgb(255, 255, 255)' }), body: style({ color: 'rgb(250, 250, 250)' }), accent: null }),
      'rgb(251, 247, 242)',
    );
    const bg = parseColor(theme.background)!;

    expect(contrast(parseColor(theme.body.color)!, bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(parseColor(theme.names.color)!, bg)).toBeGreaterThanOrEqual(3);
    expect(contrast(parseColor(theme.accent)!, bg)).toBeGreaterThanOrEqual(3);
  });

  it('reconhece convites escuros', () => {
    const theme = buildPublicTheme(
      probe({ names: style({ color: 'rgb(212, 175, 55)' }), body: style({ color: 'rgb(240, 236, 228)' }) }),
      'rgb(11, 19, 48)',
    );
    expect(theme.isDark).toBe(true);
    expect(theme.names.color).toBe('rgb(212, 175, 55)');
  });

  it('só deixa passar folhas de estilo do Google Fonts', () => {
    const theme = buildPublicTheme(
      probe({ fontLinks: ['https://fonts.googleapis.com/css2?family=Lora', 'https://evil.example/css', 'http://fonts.googleapis.com/css?x'] }),
      null,
    );
    expect(theme.fontLinks).toEqual(['https://fonts.googleapis.com/css2?family=Lora']);
  });

  it('sem leitura do convite, cai no papel e numa serifa', () => {
    const theme = buildPublicTheme({ names: null, body: null, label: null, accent: null, pageBackground: null, fontLinks: [] }, null);
    expect(theme.background).toBe('rgb(251, 247, 242)');
    expect(theme.names.fontFamily).toContain('serif');
  });
});
