/**
 * Portão (spec 052; DEC-120, DEC-121): faces que bloqueiam como parede, menos para quem tem a chave do hexágono.
 * A chave é do dono: o personagem dono, o clã dono e, quando o dono é um personagem, o clã dele. Sem dono, o portão
 * fica aberto. A fauna nunca tem chave (`mover` ausente).
 */

/** Quem o portão deixa passar; o clã já vem resolvido (o clã dono, ou o clã do personagem dono). */
export interface GateKeys {
  readonly characterId: string | null;
  readonly clanId: string | null;
}

/** Quem está andando. */
export interface MoverKey {
  readonly characterId: string;
  readonly clanId: string | null;
}

export function admits(keys: GateKeys | undefined, mover: MoverKey | undefined): boolean {
  if (!keys || (!keys.characterId && !keys.clanId)) return true;
  if (!mover) return false;
  return keys.characterId === mover.characterId || (keys.clanId !== null && keys.clanId === mover.clanId);
}

/** As faces fechadas para este caminhante: a parede, mais o portão quando ele não tem a chave. */
export function closedEdges(tile: { readonly wallMask?: number; readonly gateMask?: number; readonly gateKeys?: GateKeys }, mover: MoverKey | undefined): number {
  const gate = tile.gateMask ?? 0;
  return (tile.wallMask ?? 0) | (gate !== 0 && !admits(tile.gateKeys, mover) ? gate : 0);
}
