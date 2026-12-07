/**
 * Guardas de entrada para as rotas de API do Next.js.
 * Ref: AGENTS.md §6 (achados críticos de segurança), .mom/constraints/rules.json
 * ("Rotas de API validam e sanitizam toda entrada do cliente").
 */

const SPRITE_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/;

/** Id de sprite seguro para virar nome de arquivo: sem separadores de caminho, pontos ou maiúsculas. */
export function isSafeSpriteId(value: unknown): value is string {
  return typeof value === 'string' && SPRITE_ID_PATTERN.test(value);
}

/** Endpoints da Pixellab v2 efetivamente usados por `src/lib/pixellab-client.ts`. */
export const PIXELLAB_ALLOWED_ENDPOINTS: readonly string[] = Object.freeze([
  '/balance',
  '/create-character-with-4-directions',
  '/animate-character',
  '/create-tileset',
  '/create-isometric-tile',
  '/inpaint',
  '/rotate',
  '/animate-with-skeleton',
]);

export function isAllowedPixellabEndpoint(value: unknown): value is string {
  return typeof value === 'string' && PIXELLAB_ALLOWED_ENDPOINTS.includes(value);
}
