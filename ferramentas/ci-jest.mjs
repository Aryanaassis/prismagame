/**
 * Ponte local: roda o CI universal do Gaunlet (ci.mjs, cópia intacta) usando o
 * Jest deste projeto como runner de testes, em vez do padrão `vitest run`.
 * Ref: .mom/memory/decisions.json DEC-03
 *
 * Uso: node ferramentas/ci-jest.mjs [--m360] [arquivos...]
 */

process.env.GAUNLET_TEST_RUNNER ??= 'npx';
process.env.GAUNLET_TEST_ARGS ??= 'jest --ci';

await import('./ci.mjs');
