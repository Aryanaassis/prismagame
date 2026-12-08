/**
 * Regras de identidade: contas (Players) e nomes de personagem.
 * Ref: Manifesto Cap. II 1.1–1.2; OWASP ASVS 4.0 V2.1 (senhas: comprimento mínimo 12,
 * máximo ≥ 64, sem regras de composição, contar caracteres Unicode).
 */

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;
export const EMAIL_MAX_LENGTH = 255;
/**
 * Personagens por conta: 3 (decisão do PO, DEC-44). O Manifesto não define o número; sem limite, uma conta reservava
 * nomes em massa, que são únicos no mundo todo (rito tático RT02, achado S-04).
 */
export const MAX_CHARACTERS_PER_PLAYER = 3;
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

/**
 * Alfabetos aceitos num nome; todas as letras de um nome vêm de UM grupo (rito tático RT03, achado S-12): misturar
 * alfabetos permite homóglifos ("Nome Disputadо" com "о" cirílico) que imitam o nome de outro jogador.
 * Japonês combina kanji e kana; coreano admite hanja.
 */
const SCRIPT_GROUPS: readonly RegExp[] = [
  /^\p{Script=Latin}$/u,
  /^\p{Script=Greek}$/u,
  /^\p{Script=Cyrillic}$/u,
  /^\p{Script=Armenian}$/u,
  /^\p{Script=Georgian}$/u,
  /^\p{Script=Arabic}$/u,
  /^\p{Script=Hebrew}$/u,
  /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]$/u,
  /^[\p{Script=Hangul}\p{Script=Han}]$/u,
];

/** Forma canônica de um nome digitado: NFC (o "é" composto e o "e" + acento combinante viram o mesmo texto). */
export function normalizeCharacterName(name: string): string {
  return name.normalize('NFC');
}

/**
 * 3 a 50 caracteres; letras de um único alfabeto, apóstrofo, hífen e espaços simples entre palavras.
 * Espera o nome já normalizado (`normalizeCharacterName`).
 */
export function validateCharacterName(name: string): boolean {
  const length = [...name].length;
  if (length < 3 || length > 50 || !CHARACTER_NAME_PATTERN.test(name)) return false;
  const letters = name.match(/\p{L}/gu) ?? [];
  return SCRIPT_GROUPS.some((group) => letters.every((letter) => group.test(letter)));
}

/**
 * Chave de unicidade do nome no mundo (S-12): compatibilidade NFKC e caixa dobrada. "Nome", "NOME" e "ｎｏｍｅ"
 * (largura total) são o mesmo nome. O nome exibido continua como o jogador digitou.
 */
export function characterNameKey(name: string): string {
  return name.normalize('NFKC').toUpperCase().toLowerCase();
}

/** Marcador de senha de conta eliminada: não é um hash scrypt válido, logo nenhuma senha confere. */
export const ERASED_PASSWORD = '!';

/** E-mail substituto de conta eliminada: único (pelo id), sintaticamente inválido para entrega (TLD reservado .invalid). */
export function erasedEmail(playerId: string): string {
  return `erased+${playerId}@erased.invalid`;
}
