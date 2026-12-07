/**
 * Regras de identidade: contas (Players) e nomes de personagem.
 * Ref: Manifesto Cap. II 1.1–1.2; OWASP ASVS 4.0 V2.1 (senhas: comprimento mínimo 12,
 * máximo ≥ 64, sem regras de composição, contar caracteres Unicode).
 */

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;
export const EMAIL_MAX_LENGTH = 255;
/** Duração da sessão: 7 dias, com expiração absoluta. */
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CHARACTER_NAME_PATTERN = /^\p{L}[\p{L}'-]*(?: [\p{L}'-]+)*$/u;

export type PasswordRejection = 'PASSWORD_TOO_SHORT' | 'PASSWORD_TOO_LONG';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validateEmail(email: string): boolean {
  return email.length <= EMAIL_MAX_LENGTH && EMAIL_PATTERN.test(email);
}

export function validatePassword(password: string): { ok: true } | { ok: false; reason: PasswordRejection } {
  const length = [...password].length;
  if (password.trim().length === 0 || length < PASSWORD_MIN_LENGTH) return { ok: false, reason: 'PASSWORD_TOO_SHORT' };
  if (length > PASSWORD_MAX_LENGTH) return { ok: false, reason: 'PASSWORD_TOO_LONG' };
  return { ok: true };
}

/** 3 a 50 caracteres; letras (qualquer alfabeto), apóstrofo, hífen e espaços simples entre palavras. */
export function validateCharacterName(name: string): boolean {
  const length = [...name].length;
  return length >= 3 && length <= 50 && CHARACTER_NAME_PATTERN.test(name);
}

/** Marcador de senha de conta eliminada: não é um hash scrypt válido, logo nenhuma senha confere. */
export const ERASED_PASSWORD = '!';

/** E-mail substituto de conta eliminada: único (pelo id), sintaticamente inválido para entrega (TLD reservado .invalid). */
export function erasedEmail(playerId: string): string {
  return `erased+${playerId}@erased.invalid`;
}
