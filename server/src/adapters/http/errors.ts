/** Mapeamento único de motivos de rejeição do domínio/aplicação para status HTTP. */

const STATUS_BY_REASON: Readonly<Record<string, number>> = {
  INVALID_EMAIL: 400,
  PASSWORD_TOO_SHORT: 400,
  PASSWORD_TOO_LONG: 400,
  INVALID_NAME: 400,
  INVALID_CREDENTIALS: 401,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_ALLOWED: 403,
  CHARACTER_NOT_FOUND: 404,
  EMAIL_TAKEN: 409,
  NAME_TAKEN: 409,
  TAG_TAKEN: 409,
  ALREADY_IN_CLAN: 409,
  TARGET_IN_CLAN: 409,
  ALREADY_INVITED: 409,
  ALREADY_APPLIED: 409,
  CLAN_NOT_FOUND: 404,
  RECRUITMENT_CLOSED: 409,
  NO_APPLICATION: 404,
  CLAN_IN_ARREARS: 409,
  INVALID_AMOUNT: 400,
  CHARACTER_LIMIT: 409,
  ACCOUNT_CLOSED: 409,
  BUSY: 409,
  INVALID_EDIT: 400,
  TILE_NOT_FOUND: 404,
  TILE_OCCUPIED: 409,
  WEIGHT_OVERFLOW: 409,
  RATE_LIMITED: 429,
};

/** Rejeições de regra de jogo válidas sintaticamente, mas impossíveis no estado atual: 422. */
export function statusForReason(reason: string): number {
  return STATUS_BY_REASON[reason] ?? 422;
}
