/**
 * Crédito de moedas só para desenvolvimento/testes via CLI do operador (DEC-88).
 * Passa pelo livro-razão (`DEV_GRANT`) e pela trilha de auditoria: a conservação da moeda continua fechando.
 */
import { characterNameKey, normalizeCharacterName } from '../domain/identity';
import type { Clock, IdGenerator, UnitOfWork } from './ports';

export interface DevCoinsDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

export type DevCoinsResult =
  | { readonly ok: true; readonly characterId: string; readonly coins: number }
  | { readonly ok: false; readonly reason: 'INVALID_AMOUNT' | 'INVALID_OPERATOR' | 'CHARACTER_NOT_FOUND' };

const MAX_DEV_GRANT = 1_000_000;

export async function grantDevCoins(deps: DevCoinsDeps, input: { characterName: string; amount: number; operator: string }): Promise<DevCoinsResult> {
  if (!Number.isInteger(input.amount) || input.amount <= 0 || input.amount > MAX_DEV_GRANT) return { ok: false, reason: 'INVALID_AMOUNT' };
  const operator = input.operator.trim();
  if (operator.length === 0 || operator.length > 40) return { ok: false, reason: 'INVALID_OPERATOR' };
  const key = characterNameKey(normalizeCharacterName(input.characterName.trim()));
  return deps.uow.run(async (store) => {
    const id = await store.characterIdByNameKey(key);
    if (!id) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    const character = await store.lockCharacter(id);
    if (!character) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    const now = deps.clock.now();
    await store.postLedger(id, [{ delta: input.amount, source: `dev:${operator}`, sink: 'character', reason: 'DEV_GRANT' }], deps.ids.newId(), now);
    await store.appendAudit({
      actorPlayerId: character.playerId,
      action: 'DEV_GRANT',
      target: id,
      before: { coins: character.coins },
      after: { coins: character.coins + input.amount, amount: input.amount, operator },
      occurredAt: now,
    });
    return { ok: true, characterId: id, coins: character.coins + input.amount };
  });
}
