/**
 * Caso de uso: renascimento dos objetos (spec 010 FR-003, FR-004; DEC-48 regra 3, mundo vivo). Roda periodicamente no
 * servidor: troca os objetos vencidos pelo `into` do conteúdo, cheio, numa transação por lote.
 */
import type { Axial } from '../domain/hex';
import { type ObjectBook, type TileObjectState, placed, reclaimed, renewOne } from '../domain/object-life';
import type { VesselBook } from '../domain/vessel';
import type { Level } from '../domain/walk';
import type { NaturalWorld } from './complete-build';
import type { Clock, DueRegrowth, GameStore, UnitOfWork } from './ports';

export interface RegrowDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly objects: ObjectBook;
  /** O hexágono como o mundo o gerou (spec 064); sem ele, o campo abandonado fica vazio. */
  readonly natural?: NaturalWorld;
  /** Embarcações (spec 070): a que apodrece leva o registro e o porão. */
  readonly vessels?: VesselBook;
  /** Adiamento quando o objeto que volta bloquearia um personagem no hexágono (DEC-68 Q5). */
  readonly retryMs?: number;
  /** Hexágonos por lote (DEC-68 Q6). */
  readonly batchSize?: number;
}

export const REGROW_RETRY_MS = 60_000;
export const REGROW_BATCH = 500;
/** Lotes por passada: sem isto, o teto era de 50 renascimentos por segundo e o atraso só crescia (estudo 26 §8). */
export const REGROW_MAX_BATCHES = 20;

/** Esvazia o que venceu, lote a lote, cada um na sua transação; lote incompleto quer dizer que acabou. */
export async function regrowDue(deps: RegrowDeps, maxBatches = REGROW_MAX_BATCHES): Promise<{ regrown: number; postponed: number }> {
  const total = { regrown: 0, postponed: 0 };
  for (let i = 0; i < maxBatches; i++) {
    const { regrown, postponed } = await regrowObjects(deps);
    total.regrown += regrown;
    total.postponed += postponed;
    if (regrown + postponed < (deps.batchSize ?? REGROW_BATCH)) break;
  }
  return total;
}

export async function regrowObjects(deps: RegrowDeps): Promise<{ regrown: number; postponed: number }> {
  return deps.uow.run(async (store) => {
    const now = deps.clock.now();
    const due = await store.lockDueRegrowths(now, deps.batchSize ?? REGROW_BATCH);
    const writes: { coord: Axial; level: Level; state: TileObjectState; outcome: 'regrown' | 'postponed' | 'cleared' }[] = [];
    for (const d of due) writes.push({ coord: d.coord, level: d.level, ...(fades(d, deps) ? await faded(store, d, deps, now) : nextState(d, deps, now)) });
    await store.writeTileObjects(writes.map(({ coord, level, state }) => ({ coord, level, state })));
    return { regrown: writes.filter((w) => w.outcome === 'regrown').length, postponed: writes.filter((w) => w.outcome === 'postponed').length };
  });
}

/** O objeto passou do prazo e não vira nada: a lavoura que ninguém colheu (spec 068 FR-004). */
const fades = (due: DueRegrowth, deps: RegrowDeps): boolean => {
  const life = due.object === null ? undefined : deps.objects.get(due.object);
  return life?.regrowth !== undefined && life.regrowth.into === undefined;
};

/** A natureza retoma o chão da lavoura abandonada; raro, por isso a leitura do hexágono só aqui. */
async function faded(store: GameStore, due: DueRegrowth, deps: RegrowDeps, now: number): Promise<{ state: TileObjectState; outcome: 'regrown' }> {
  if (due.object !== null && deps.vessels?.kinds.has(due.object)) await store.vessels.deleteMooredAt(due.coord);
  const tile = await store.lockTile(due.coord, due.level);
  return { state: reclaimed(deps.natural?.(due.coord, due.level), tile?.terrain, deps.objects, now) ?? placed(null, deps.objects, now), outcome: 'regrown' };
}

/** O que acontece com um hexágono vencido: renasce, é adiado (alguém ficaria preso) ou só perde a hora. */
function nextState(due: DueRegrowth, deps: RegrowDeps, now: number): { state: TileObjectState; outcome: 'regrown' | 'postponed' | 'cleared' } {
  // renovação parcial (spec 016 FR-004): uma unidade de cada recurso abaixo do cheio, remarcando
  const renewed = renewOne(due, deps.objects, now);
  if (renewed) return { state: renewed, outcome: 'regrown' };
  const into = (due.object === null ? undefined : deps.objects.get(due.object))?.regrowth?.into;
  // o conteúdo mudou e o objeto não renasce mais: só perde a hora (efeito declarado, DEC-48 regra 3)
  if (into === undefined) return { state: { ...placed(due.object, deps.objects, now), regrowsAt: null }, outcome: 'cleared' };
  if (due.occupied && deps.objects.get(into)?.blocks) {
    return { state: { ...placed(due.object, deps.objects, now), regrowsAt: now + (deps.retryMs ?? REGROW_RETRY_MS) }, outcome: 'postponed' };
  }
  return { state: placed(into, deps.objects, now), outcome: 'regrown' };
}
