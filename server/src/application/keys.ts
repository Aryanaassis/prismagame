/**
 * Chaves do dono de um hexágono (spec 052 FR-001; spec 053): quem passa pelo portão e quem abre o baú. São o
 * personagem dono, o clã dono e, quando o dono é um personagem, o clã dele.
 */
import type { GateKeys, MoverKey } from '../domain/gate';
import type { TileOwner } from '../domain/territory';
import type { GameStore } from './ports';

/** Quem age, com o clã. */
export async function moverKeyOf(store: Pick<GameStore, 'membershipOf'>, characterId: string): Promise<MoverKey> {
  return { characterId, clanId: (await store.membershipOf(characterId))?.clanId ?? null };
}

/** As chaves de um hexágono pelo dono; sem dono, nenhuma (o que tem chave fica aberto). */
export async function ownerKeysOf(store: Pick<GameStore, 'membershipOf'>, owner: TileOwner | undefined): Promise<GateKeys | undefined> {
  if (!owner || (!owner.characterId && !owner.clanId)) return undefined;
  const clanId = owner.clanId ?? (owner.characterId ? (await store.membershipOf(owner.characterId))?.clanId ?? null : null);
  return { characterId: owner.characterId ?? null, clanId };
}
