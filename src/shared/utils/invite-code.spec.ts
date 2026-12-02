import { formatInviteCode, generateInviteCode, INVITE_CODE_ALPHABET, INVITE_CODE_LENGTH, normalizeInviteCode } from './invite-code';

describe('invite-code', () => {
  it('gera códigos curtos só com caracteres sem ambiguidade', () => {
    for (let i = 0; i < 200; i++) {
      const code = generateInviteCode();
      expect(code).toHaveLength(INVITE_CODE_LENGTH);
      for (const char of code) expect(INVITE_CODE_ALPHABET).toContain(char);
    }
    expect(INVITE_CODE_ALPHABET).not.toMatch(/[01OIL]/);
  });

  it('normaliza o que o protocolo escreve', () => {
    expect(normalizeInviteCode('k7m-29x')).toBe('K7M29X');
    expect(normalizeInviteCode(' K7M 29X ')).toBe('K7M29X');
    expect(normalizeInviteCode('')).toBe('');
  });

  it('formata em dois grupos', () => {
    expect(formatInviteCode('K7M29X')).toBe('K7M-29X');
    expect(formatInviteCode('ABC')).toBe('ABC');
  });
});
