/**
 * Um passo da caminhada ou da navegação (specs 009 FR-004 e FR-005, 070 e 071): entra no hexágono do passo e, se ainda
 * há caminho ou outro trecho, rearma o mesmo job para o seguinte (devolve a nova hora); senão, conclui. Passo que sumiu
 * ou deixou de ser passável para a caminhada onde o personagem está.
 */
import type { ActionJob, WalkJobData } from '../domain/action-job';
import type { MoverKey } from '../domain/gate';
import type { TileState } from '../domain/gather';
import { sameHex } from '../domain/hex';
import { arrivalOf } from '../domain/movement';
import { type VitalSnapshot, payRun, runStepMs, vitalsOf } from '../domain/vitals';
import type { Place, WalkStep } from '../domain/walk';
import { cancelJob } from './cancel-job';
import { moverKeyOf } from './keys';
import type { CharacterRecord, GameStore } from './ports';
import { type WalkRules, closedEdgesOfTile, enterMs, isWater } from './route';
import { crossShore } from './sailing';
import { type VoyageLeg, nextLeg, pacedRules, walkerOf } from './voyage';

export type StepRules = Omit<WalkRules, 'climbTimeMs'> & Partial<Pick<WalkRules, 'climbTimeMs'>>;

interface StepInput {
  readonly job: ActionJob;
  readonly character: CharacterRecord;
  readonly now: number;
  readonly rules?: StepRules | undefined;
}

export async function completeStep(store: GameStore, input: StepInput): Promise<'RESOLVED' | 'CANCELLED' | number> {
  const { job, character, now } = input;
  const level = job.walk?.level ?? 0;
  // a parede pode ter sido erguida depois do plano, na face de saída daqui ou na de entrada de lá (spec 049 FR-001):
  // no mesmo nível, os dois hexágonos vêm numa ida e volta só; subir ou descer no mesmo (q, r) não cruza face
  const sameLevel = character.level === level;
  const [tile, here] = sameLevel ? await store.lockTilePair(job.target, character.position, level) : [await store.lockTile(job.target, level), null];
  if (!tile) return cancelJob(store, job, now, 'TARGET_GONE');
  if (!(await stepIn(store, input, tile, here))) return cancelJob(store, job, now, 'PATH_BLOCKED');
  const next = job.walk?.rest[0];
  const paid = next ? payStep(input, next) : null;
  await store.moveCharacter(job.characterId, job.target, level, paid ?? undefined);
  const at: Place = { q: job.target.q, r: job.target.r, level };
  if (!job.walk || !next) return arriveOrContinue(store, input, at);
  return advance(store, input, at, { ...paced(job.walk, next, paid), level: next.level, rest: job.walk.rest.slice(1) }, next);
}

/** Correndo, o passo seguinte é pago agora; o do barco não (spec 073; estudo 38). */
function payStep({ job, character, now }: StepInput, next: WalkStep): VitalSnapshot | null {
  return (job.walk?.run ?? 0) > 0 && !next.afloat ? payRun(vitalsOf(character).stamina, now, character.meal?.fedUntil) : null;
}

/** A caminhada com o vigor que sobra; no barco, a corrida espera a terra; sem vigor para o passo, volta a andar. */
function paced(walk: WalkJobData, next: WalkStep, paid: VitalSnapshot | null): WalkJobData {
  if (paid) return { ...walk, run: paid.current };
  if (next.afloat && walk.run !== undefined) return walk;
  const { run: _run, ...rest } = walk;
  return rest;
}

/** O passo ainda vale? Se cruza a margem, embarca ou atraca (spec 070). */
async function stepIn(store: GameStore, { job, character, now, rules }: StepInput, tile: TileState, here: TileState | null): Promise<boolean> {
  if (!rules) return true;
  // o portão fecha como parede para quem não tem a chave (spec 052 FR-003); sem portão, nada a mais é lido
  let mover: Promise<MoverKey> | undefined;
  const moverOf = () => (mover ??= moverKeyOf(store, character.id));
  const from = here ? { ...here, wallMask: await closedEdgesOfTile(store, here, moverOf), q: character.position.q, r: character.position.r } : null;
  const entering = { ...tile, wallMask: await closedEdgesOfTile(store, tile, moverOf), q: job.target.q, r: job.target.r };
  // o plano já conferiu o barco; aqui basta o que os hexágonos dizem, e o embarque é conferido em `crossShore`
  if (enterMs(rules, entering, from, { stepMs: 1, boardAt: job.target }) === null) return false;
  const toWater = isWater(rules, tile);
  if (!rules.vessels || !here || toWater === isWater(rules, here)) return true;
  return crossShore(store, rules.vessels, character, { to: job.target, toWater, now });
}

/** Rearma o job para o passo seguinte. A hora conta de agora: depois de um atraso (reinício), a caminhada retoma, não salta. */
async function advance(store: GameStore, { job, now }: StepInput, at: Place, walk: WalkJobData, next: WalkStep): Promise<number> {
  const durationMs = walk.run === undefined || next.afloat ? next.durationMs : runStepMs(next.durationMs);
  const completesAt = now + durationMs;
  await store.rearmJob(job.id, { target: { q: next.q, r: next.r }, completesAt, walk });
  const payload = { at, next: { ...next, durationMs }, completesAt, arrivesAt: arrivalOf(completesAt, walk), to: walk.destination };
  await store.appendEvent({ type: 'ACTION_PROGRESS', characterId: job.characterId, jobId: job.id, occurredAt: now, payload });
  return completesAt;
}

/** Fim do caminho: numa viagem longa, o próximo trecho (spec 071); sem trecho que aproxime, ela para ali. */
async function arriveOrContinue(store: GameStore, input: StepInput, at: Place): Promise<'RESOLVED' | number> {
  const { job, now } = input;
  const goal = job.walk?.goal;
  const pending = goal !== undefined && !sameHex(at, goal);
  if (pending) {
    const leg = await continueTo(store, input, at, goal);
    const [next, ...rest] = leg?.path ?? [];
    const end = leg?.path.at(-1);
    if (leg && next && end) {
      const paid = payStep(input, next);
      if (paid) await store.setVitals(job.characterId, { stamina: paid });
      const { run } = job.walk ?? {};
      return advance(store, input, at, paced({ level: next.level, rest, destination: { q: end.q, r: end.r, level: end.level }, goal, course: leg.course, ...(run === undefined ? {} : { run }) }, next, paid), next);
    }
  }
  await store.finishJob(job.id, 'DONE');
  await store.setCharacterBusy(job.characterId, null);
  await store.appendEvent({ type: 'ACTION_COMPLETED', characterId: job.characterId, jobId: job.id, occurredAt: now, payload: { to: at, ...(pending ? { halted: true, goal } : {}) } });
  return 'RESOLVED';
}

async function continueTo(store: GameStore, { job, character, rules }: StepInput, at: Place, goal: Place): Promise<VoyageLeg | null> {
  if (!rules) return null;
  const base: WalkRules = { climbTimeMs: 0, ...rules };
  const trip = { from: at, goal, course: job.walk?.course ?? [] };
  return nextLeg(store, await pacedRules(store, base, character), trip, walkerOf(store, base, character.id, { from: at, to: goal }));
}
