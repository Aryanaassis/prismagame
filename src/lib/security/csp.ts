/**
 * Content-Security-Policy estrita com nonce por requisição (OWASP ASVS V14.4; M360 M06 × POV 07).
 * Scripts: só os que carregam o nonce e o que eles carregarem ('strict-dynamic'); nada inline sem nonce.
 * Estilos inline seguem permitidos (atributos style do React/Tailwind não aceitam nonce).
 */
export interface CspOptions {
  readonly nonce: string;
  /** Destinos extras de conexão (ex.: o WebSocket do servidor de jogo, que pode estar em outra porta). */
  readonly connectSources: readonly string[];
  /** Em desenvolvimento o Next precisa de eval (HMR). */
  readonly development: boolean;
}

export function contentSecurityPolicy({ nonce, connectSources, development }: CspOptions): string {
  const scripts = ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", ...(development ? ["'unsafe-eval'"] : [])];
  return [
    "default-src 'self'",
    `script-src ${scripts.join(' ')}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src ${["'self'", ...connectSources].join(' ')}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    // Sem upgrade-insecure-requests: reescreveria ws:// → wss:// e quebraria os eventos em silêncio num deploy
    // http (medido no navegador). https é imposto por HSTS (next.config.ts), o padrão para isso.
  ].join('; ');
}

/** Nonce imprevisível (128 bits do gerador criptográfico), em base64. */
export function newNonce(): string {
  return btoa(crypto.randomUUID());
}
