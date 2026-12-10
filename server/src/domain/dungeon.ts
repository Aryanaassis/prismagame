/**
 * Masmorras instanciáveis (spec 018, DEC-77): cada entrada abre um nível próprio do mundo, gerado por uma semente, que
 * some inteiro quando a instância fecha. O terreno lá dentro não se edita; o que se constrói é temporário.
 */
import { type Axial, hexDistance, hexNeighbors, hexesInRadius } from './hex';
import { type Rng, seededRng } from './random';

export interface DungeonRules {
  /** Tipos de portal (spec 014) que levam a uma masmorra. */
  readonly kinds: readonly string[];
  readonly enterMs: number;
  /** Prazo da instância. */
  readonly ttlMs: number;
  readonly radius: number;
  readonly biome: string;
  readonly wallObject: string;
  readonly chestObject: string;
  readonly exitObject: string;
  readonly chests: number;
  readonly pillarChance: number;
}

/** Os níveis de masmorra começam aqui e descem (FR-003); 0 é a superfície e −1, a caverna. */
export const DUNGEON_LEVEL_BASE = -100;
export const DUNGEON_LEVELS = 30_000;
/** Contador do mundo com as instâncias já abertas (spec 015). */
export const DUNGEONS_OPENED = 'dungeons-opened';

export const isDungeonLevel = (level: number): boolean => level <= DUNGEON_LEVEL_BASE;
export const dungeonLevel = (opened: number): number => DUNGEON_LEVEL_BASE - (opened % DUNGEON_LEVELS);

export interface DungeonInstance {
  readonly level: number;
  readonly characterId: string;
  readonly portalId: string;
  /** Onde se entrou, na superfície; a saída fica no mesmo (q, r) do nível da masmorra. */
  readonly anchor: Axial;
  /** Raio do disco gerado: os hexágonos a apagar no fechamento. */
  readonly radius: number;
  readonly openedAt: number;
  readonly expiresAt: number;
}

export interface DungeonTile {
  readonly coord: Axial;
  readonly terrain: string;
  readonly object: string | null;
}

/** FR-002: disco com a borda de parede, pilares por dentro, a saída na âncora e os baús entre os alcançáveis. */
export function generateDungeon(seed: number, anchor: Axial, rules: DungeonRules): DungeonTile[] {
  const rng = seededRng(seed);
  const solid = new Set<string>();
  const key = (c: Axial) => `${c.q},${c.r}`;
  const disc = hexesInRadius(anchor, rules.radius);
  for (const c of disc) {
    const d = hexDistance(c, anchor);
    if (d === rules.radius || (d >= 2 && rng.next() < rules.pillarChance)) solid.add(key(c));
  }
  const chests = pickChests(reachable(anchor, rules.radius, solid), anchor, rules, rng);
  return disc.map((c) => {
    const k = key(c);
    const object = solid.has(k) ? rules.wallObject : chests.has(k) ? rules.chestObject : k === key(anchor) ? rules.exitObject : null;
    return { coord: c, terrain: rules.biome, object };
  });
}

/** Os hexágonos abertos alcançáveis da âncora, em ordem de busca (determinística). */
function reachable(anchor: Axial, radius: number, solid: ReadonlySet<string>): Axial[] {
  const seen = new Set([`${anchor.q},${anchor.r}`]);
  const order: Axial[] = [anchor];
  for (let i = 0; i < order.length; i++) {
    for (const n of hexNeighbors(order[i]!)) {
      const k = `${n.q},${n.r}`;
      if (seen.has(k) || solid.has(k) || hexDistance(n, anchor) > radius) continue;
      seen.add(k);
      order.push(n);
    }
  }
  return order;
}

function pickChests(open: readonly Axial[], anchor: Axial, rules: DungeonRules, rng: Rng): Set<string> {
  const far = open.filter((c) => hexDistance(c, anchor) >= rules.radius / 2);
  const picked = new Set<string>();
  while (picked.size < Math.min(rules.chests, far.length)) {
    const c = far[Math.floor(rng.next() * far.length)]!;
    picked.add(`${c.q},${c.r}`);
  }
  return picked;
}

export type EnterRejection = 'BUSY' | 'NO_PORTAL' | 'NOT_A_DUNGEON';
export type LeaveRejection = 'BUSY' | 'NOT_IN_DUNGEON' | 'NOT_AT_EXIT';

/** FR-004: só no hexágono de saída da própria instância, livre. */
export function validateLeave(input: { busyJobId: string | null; level: number; position: Axial; instance: DungeonInstance | null; characterId: string }): LeaveRejection | null {
  if (input.busyJobId !== null) return 'BUSY';
  if (!isDungeonLevel(input.level) || !input.instance || input.instance.characterId !== input.characterId) return 'NOT_IN_DUNGEON';
  return input.position.q === input.instance.anchor.q && input.position.r === input.instance.anchor.r ? null : 'NOT_AT_EXIT';
}

/** FR-001: referências e números. */
export function dungeonErrors(rules: DungeonRules, refs: { kinds: ReadonlySet<string>; biomes: ReadonlySet<string>; objects: ReadonlyMap<string, { stock: Readonly<Record<string, number>> }> }): string[] {
  const errors = rules.kinds.filter((k) => !refs.kinds.has(k)).map((k) => `masmorras: tipo de portal inexistente ${k}`);
  if (!refs.biomes.has(rules.biome)) errors.push(`masmorras: bioma inexistente ${rules.biome}`);
  for (const id of [rules.wallObject, rules.chestObject, rules.exitObject]) if (!refs.objects.has(id)) errors.push(`masmorras: objeto inexistente ${id}`);
  for (const id of [rules.wallObject, rules.exitObject]) {
    if (Object.keys(refs.objects.get(id)?.stock ?? {}).length > 0) errors.push(`masmorras: ${id} não pode ter estoque (não editável)`);
  }
  const whole = [rules.enterMs, rules.ttlMs, rules.radius, rules.chests].every((n) => Number.isInteger(n) && n > 0);
  if (!whole || rules.radius < 3 || !(rules.pillarChance >= 0 && rules.pillarChance < 0.5)) errors.push('masmorras: enterMs, ttlMs, radius (≥ 3), chests ou pillarChance inválido');
  return errors;
}
