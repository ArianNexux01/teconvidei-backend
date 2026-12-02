import { randomInt } from 'crypto';

/** Sem 0/O, 1/I/L: o código é ditado por telefone e escrito à mão na porta do evento. */
export const INVITE_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const INVITE_CODE_LENGTH = 6;

export function generateInviteCode(): string {
  let code = '';
  for (let i = 0; i < INVITE_CODE_LENGTH; i++) code += INVITE_CODE_ALPHABET[randomInt(INVITE_CODE_ALPHABET.length)];
  return code;
}

/** Aceita "k7m-29x", "K7M 29X" ou "K7M29X". */
export function normalizeInviteCode(raw: string): string {
  return (raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Forma legível, em dois grupos: K7M-29X. */
export function formatInviteCode(code: string): string {
  return code.length === INVITE_CODE_LENGTH ? `${code.slice(0, 3)}-${code.slice(3)}` : code;
}
