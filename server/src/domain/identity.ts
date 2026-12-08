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
 * Japonês combina kanji e kana; coreano admite hanja. Usa Script_Extensions (scx), não Script: a marca de som longo
 * "ー" é Script=Common, mas scx=Hiragana/Katakana (RT04 S-17).
 */
const SCRIPT_GROUPS: readonly RegExp[] = [
  /^\p{scx=Latin}$/u,
  /^\p{scx=Greek}$/u,
  /^\p{scx=Cyrillic}$/u,
  /^\p{scx=Armenian}$/u,
  /^\p{scx=Georgian}$/u,
  /^\p{scx=Arabic}$/u,
  /^\p{scx=Hebrew}$/u,
  /^[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}]$/u,
  /^[\p{scx=Hangul}\p{scx=Han}]$/u,
];

/**
 * Letras que nunca entram num nome (RT04 S-15 e S-16):
 * - ignoráveis por padrão (preenchedores Hangul U+115F, U+1160, U+3164, U+FFA0): letras invisíveis;
 * - modificadoras (Lm, ex.: "ʰ"), exceto as marcas de kana (ー ゝ ゞ ヽ ヾ), que são escrita comum do japonês;
 * - latim fonético e técnico (IPA, extensões fonéticas, latim estendido D e E: "ɑ", "ɡ", "ɪ", "ᴏ"), que só serve
 *   para imitar letras comuns.
 */
const FORBIDDEN_LETTER = /[\p{Default_Ignorable_Code_Point}\u0250-\u02AF\u1D00-\u1DBF\uA720-\uA7FF\uAB30-\uAB6F]/u;
const MODIFIER_LETTER = /\p{Lm}/u;
const KANA_MARK = /[\u30FC\u309D\u309E\u30FD\u30FE\u3005\u303B]/u;
// Letras das faixas IPA que s\u00E3o ortografia viva (azerbaijano, akan, ewe, hau\u00E7\u00E1, bambara): \u0259 \u025B \u0254 \u0257 \u0253 \u0263 \u0256 \u028B \u0272 (RT05 S-21).
const ORTHOGRAPHIC_IPA = /[\u0259\u025B\u0254\u0257\u0253\u0263\u0256\u028B\u0272]/u;

/** Forma canônica de um nome digitado: NFKC (o "é" composto e o "e" + acento combinante viram o mesmo texto). */
export function normalizeCharacterName(name: string): string {
  // NFKC, não só NFC: as formas de compatibilidade viram a comum ("ﾔﾏﾀﾞ" de meia largura → "ヤマダ"). RT05 S-21.
  return name.normalize('NFKC');
}

/**
 * 3 a 50 caracteres; letras de um único alfabeto, apóstrofo, hífen e espaços simples entre palavras.
 * Espera o nome já normalizado (`normalizeCharacterName`).
 */
export function validateCharacterName(name: string): boolean {
  const length = [...name].length;
  if (length < 3 || length > 50 || !CHARACTER_NAME_PATTERN.test(name)) return false;
  const letters = name.match(/\p{L}/gu) ?? [];
  const forbidden = (l: string) => (FORBIDDEN_LETTER.test(l) && !ORTHOGRAPHIC_IPA.test(l)) || (MODIFIER_LETTER.test(l) && !KANA_MARK.test(l));
  if (letters.some(forbidden)) return false;
  return SCRIPT_GROUPS.some((group) => letters.every((letter) => group.test(letter)));
}

/**
 * Dobra de caixa completa (aproxima o NFKC_Casefold do Unicode): minúscula → maiúscula → minúscula resolve
 * "ẞ"/"ß"/"SS" (RT04 S-14), "ς"/"σ"/"Σ" e "ı"/"I"; o ponto de "İ" (que vira "i" + U+0307) é descartado.
 */
function foldCase(text: string): string {
  return text.normalize('NFKC').toLowerCase().toUpperCase().toLowerCase().replace(/([ij])\u0307/g, '$1').normalize('NFKC');
}

/**
 * Chave de unicidade do nome no mundo (S-12): compatibilidade NFKC e caixa dobrada. "Nome", "NOME" e "ｎｏｍｅ"
 * (largura total) são o mesmo nome. O nome exibido continua como o jogador digitou.
 */
export function characterNameKey(name: string): string {
  return foldCase(name);
}

/**
 * Letras cirílicas e gregas que se confundem com latinas (subconjunto dos "confusables" da UTS #39), mapeadas ANTES
 * da dobra de caixa: "В" maiúsculo imita "B", mas "в" minúsculo não imita "b".
 */
const CONFUSABLE: Readonly<Record<string, string>> = {
  // cirílico maiúsculo
  А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', У: 'Y', Х: 'X', Ѕ: 'S', І: 'I', Ј: 'J',
  Ԛ: 'Q', Ԝ: 'W', Ү: 'Y', Ӏ: 'I',
  // cirílico minúsculo
  а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', ѕ: 's', і: 'i', ј: 'j', һ: 'h', ԁ: 'd', ԛ: 'q', ԝ: 'w', ӏ: 'l',
  ү: 'y',
  // grego maiúsculo
  Α: 'A', Β: 'B', Ε: 'E', Ζ: 'Z', Η: 'H', Ι: 'I', Κ: 'K', Μ: 'M', Ν: 'N', Ο: 'O', Ρ: 'P', Τ: 'T', Υ: 'Y', Χ: 'X',
  // grego minúsculo
  ο: 'o', ν: 'v', ι: 'i', α: 'a', ρ: 'p', υ: 'u',
};

/**
 * Esqueleto visual do nome (RT04 S-16): letras confundíveis trocadas pela latina equivalente, depois a dobra de caixa.
 * "Сосо Рара" (todo cirílico) e "ΑΒΕ ΚΑΤΟ" (todo grego) têm o mesmo esqueleto que "Coco Papa" e "ABE KATO".
 * Também é único no mundo, ao lado da chave.
 */
export function characterNameSkeleton(name: string): string {
  return foldCase([...name.normalize('NFKC')].map((c) => CONFUSABLE[c] ?? c).join(''));
}

/** Marcador de senha de conta eliminada: não é um hash scrypt válido, logo nenhuma senha confere. */
export const ERASED_PASSWORD = '!';

/** E-mail substituto de conta eliminada: único (pelo id), sintaticamente inválido para entrega (TLD reservado .invalid). */
export function erasedEmail(playerId: string): string {
  return `erased+${playerId}@erased.invalid`;
}
