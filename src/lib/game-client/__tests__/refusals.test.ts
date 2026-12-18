/**
 * @jest-environment node
 *
 * Toda recusa que o servidor pode responder tem um texto próprio no cliente (DEC-138). Lê o código do servidor: uma
 * recusa nova sem texto reprova aqui, em vez de virar "Algo deu errado" na tela do jogador.
 */
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { ERROR_MESSAGES } from '../view-model';

const SERVER = join(__dirname, '..', '..', '..', '..', 'server', 'src');

const INTERNAL = new Set([
  // processos internos e linha de comando do operador
  'ELECTION_NOT_ENDED', 'WAR_NOT_ENDED', 'INVALID_OPERATOR',
  // `reason` do livro-razão de moedas, não recusa
  'BUY', 'SELL', 'FEE', 'CLAN', 'CITY_FOUND', 'DEV_GRANT', 'LAND_CLAIM', 'LAND_TAX', 'MAYOR_FEE', 'PVP_LOOT', 'LAND_BID', 'LAND_REFUND', 'CONTRACT', 'QUEST',
  // motivo de ação cancelada: o texto é do diário
  'WORLD_REGENERATED',
]);

function serverFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? serverFiles(join(dir, e.name)) : e.name.endsWith('.ts') ? [join(dir, e.name)] : []));
}

function refusalCodes(): string[] {
  const codes = new Set<string>();
  for (const file of serverFiles(SERVER)) {
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(/(?:reason:\s*|error:\s*|fail\()'([A-Z_]{3,})'/g)) codes.add(m[1]!);
    for (const union of text.matchAll(/type \w*Rejection\s*=([^;]+);/g)) for (const m of union[1]!.matchAll(/'([A-Z_]{3,})'/g)) codes.add(m[1]!);
  }
  return [...codes].filter((c) => !INTERNAL.has(c)).sort();
}

it('toda recusa do servidor tem texto no cliente', () => {
  const codes = refusalCodes();
  expect(codes.length).toBeGreaterThan(100);
  expect(codes.filter((code) => !(code in ERROR_MESSAGES))).toEqual([]);
});
