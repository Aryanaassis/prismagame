/**
 * Caso de uso: resolver um job vencido (Manifesto Cap. II Art. 2 — Resolução e Notificação).
 * Idempotente: a reivindicação condicional PENDING→RESOLVING garante um único vencedor.
 */
import type { ActionJob, CraftJobData, GatherNext, HuntJobData } from '../domain/action-job';
import { resolveHunt } from '../domain/combat';
import { countKill } from './quests';
import { resolveCraft } from '../domain/craft';
import { type GatherContext, resolveGather } from '../domain/gather';
import { type Rng, seedFrom, seededRng } from '../domain/random';
import { type ObjectBook, type TileObjectState, afterTaking, reclaimed } from '../domain/object-life';
import type { CharacterRecord, Clock, GameStore, IdGenerator, JobScheduler, UnitOfWork } from './ports';
import { type ChainDeps, type Follow, continueGather, gatherAt } from './gather-chain';
import { cancelJob } from './cancel-job';
import { type NaturalWorld, completeBuild } from './complete-build';
import { territoryProblem } from './start-build';
import { type PortalWorld, completeExplore } from './explore';
import { completeProspect } from './prospect';
import { completeTerraform } from './terraform';
import { completeTrade } from './trade';
import type { EconomyRules } from '../domain/trade';
import type { TransportSpec } from '../domain/transport';
import { completeEnterDungeon, completeLeaveDungeon } from './dungeon';
import type { DungeonRules } from '../domain/dungeon';
import type { Terraform } from '../domain/terraform';
import type { ProspectRules } from '../domain/prospect';
import { scheduleSafely } from './scheduling';
import { objectsAround } from './start-craft';
import { capacityFor } from './carry';
import type { SiteContent } from './start-build';
import { type StepRules, completeStep } from './complete-step';
import type { VesselBook } from '../domain/vessel';
import { chestDismantleProblem } from './chest';

export interface ResolveJobDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly rng: Rng;
  /** Sorteio da criação, semeado pelo job (spec 005 FR-004): resolver de novo sorteia igual. Injetável nos testes. */
  readonly craftRng?: (jobId: string) => Rng;
  /** Sorteio da caçada, semeado pelo job (spec 006 FR-003). Injetável nos testes. */
  readonly huntRng?: (jobId: string) => Rng;
  /** Para ver se o passo da caminhada ainda é passável (spec 009 FR-005); sem ele, só se o hexágono existe. */
  readonly walk?: StepRules;
  /** Agenda o passo seguinte da caminhada rearmada (FR-004); sem ele, o reconciliador cobre. */
  readonly scheduler?: JobScheduler;
  /** Ciclo de vida dos objetos (spec 010 FR-002); sem ele, o objeto esgotado sai, como na spec 008. */
  readonly objects?: ObjectBook;
  /** Para conferir o lugar da construção na conclusão (spec 011 FR-004); sem ele, a construção é devolvida. */
  readonly build?: SiteContent;
  /** Portais vagantes (spec 014 FR-006); sem eles, nenhum portal existe e a exploração é cancelada. */
  readonly portals?: PortalWorld;
  /** Prospecção (spec 015); sem ela, a prospecção é cancelada. */
  readonly prospecting?: ProspectRules;
  /** Sorteio da prospecção, semeado pelo job. Injetável nos testes. */
  readonly prospectRng?: (jobId: string) => Rng;
  /** Transições da terraformação (spec 017). */
  readonly terraforming?: readonly Terraform[];
  /** Masmorras (spec 018). */
  readonly dungeons?: DungeonRules;
  /** Mercadores (spec 020); sem eles, a negociação é cancelada. */
  readonly economy?: EconomyRules;
  /** Montarias e veículos (spec 027). */
  readonly transports?: ReadonlyMap<string, TransportSpec>;
  /** O hexágono como o mundo o gerou (spec 064 FR-002). */
  readonly natural?: NaturalWorld;
  /** Objetos postos por jogadores (spec 068 FR-003). */
  readonly made?: ReadonlySet<string>;
  /** Embarcações (spec 070); sem elas, a obra do estaleiro é devolvida. */
  readonly vessels?: VesselBook;
  /** Para a coleta automática encadear o próximo job (spec 079); sem ele, a coleta para a cada golpe. */
  readonly ids?: IdGenerator;
}

const NO_OBJECTS: ObjectBook = new Map();

const jobSeededRng = (jobId: string): Rng => seededRng(seedFrom(jobId));

export type ResolveOutcome = 'RESOLVED' | 'CANCELLED' | 'SKIPPED';

/** O que a coleta automática encadeia (spec 079): os mesmos dados de quem começa uma coleta. */
function chainDeps(deps: ResolveJobDeps): ChainDeps | null {
  if (!deps.ids) return null;
  const { clock, ids, transports, made, walk } = deps;
  return { clock, ids, objects: deps.objects ?? NO_OBJECTS, ...(transports ? { transports } : {}), ...(made ? { made } : {}), ...(walk ? { walk } : {}) };
}

export async function resolveJob(deps: ResolveJobDeps, jobId: string): Promise<ResolveOutcome> {
  let rearmedAt: number | null = null;
  let follow: Follow = null;
  const outcome = await deps.uow.run(async (store): Promise<ResolveOutcome> => {
    rearmedAt = null;
    follow = null;
    const chain = chainDeps(deps);
    const now = deps.clock.now();
    const job = await store.claimDueJob(jobId, now);
    if (!job) return 'SKIPPED';
    const character = await store.lockCharacter(job.characterId);
    if (!character || !character.isOnline) return cancelJob(store, job, now, 'OFFLINE');
    if (job.type === 'MOVE') {
      const step = await completeStep(store, { job, character, now, rules: deps.walk });
      if (typeof step === 'number') rearmedAt = step;
      // a caminhada itinerante chegou: retoma a coleta ali (spec 079)
      if (step === 'RESOLVED' && job.walk?.then && chain) follow = await arriveAndGather(store, chain, job.characterId, job.walk.then);
      return typeof step === 'number' ? 'RESOLVED' : step;
    }
    if (job.type === 'CRAFT') return completeCraft(store, { job, character, now, rng: (deps.craftRng ?? jobSeededRng)(job.id) });
    if (job.type === 'BUILD') return completeBuild(store, { job, character, now, rng: deps.rng, book: deps.objects ?? NO_OBJECTS, ...(deps.build ? { site: deps.build } : {}), ...(deps.natural ? { natural: deps.natural } : {}), ...(deps.vessels ? { vessels: deps.vessels } : {}) });
    if (job.type === 'ENTER_DUNGEON' || job.type === 'LEAVE_DUNGEON') return completeDungeonJob(store, job, character, now, deps);
    if (job.type === 'TRADE') return completeTrade(store, { job, character, now, ...(deps.economy ? { rules: deps.economy } : {}), ...(deps.transports ? { transports: deps.transports } : {}) });
    if (job.type === 'TERRAFORM') return completeTerraform(store, { job, character, now, rng: jobSeededRng(job.id), ...(deps.terraforming ? { list: deps.terraforming } : {}) });
    if (job.type === 'PROSPECT') return completeProspect(store, { job, character, now, rng: (deps.prospectRng ?? jobSeededRng)(job.id), book: deps.objects ?? NO_OBJECTS, ...(deps.prospecting ? { rules: deps.prospecting } : {}) });
    if (job.type === 'EXPLORE') return completeExplore(store, { job, character, now, rng: jobSeededRng(job.id), ...(deps.portals ? { portals: deps.portals } : {}) });
    if (job.type === 'HUNT') return completeHunt(store, { job, character, now, rng: (deps.huntRng ?? jobSeededRng)(job.id) });
    const done = await complete(store, { job, character, now, rng: deps.rng }, deps.objects ?? NO_OBJECTS, deps);
    if (done === 'RESOLVED' && chain) follow = await continueGather(store, chain, job);
    return done;
  });
  if (rearmedAt !== null && deps.scheduler) await scheduleSafely(deps.scheduler, jobId, rearmedAt);
  const next = follow as Follow;
  if (next && deps.scheduler) await scheduleSafely(deps.scheduler, next.jobId, next.at);
  return outcome;
}

async function arriveAndGather(store: GameStore, chain: ChainDeps, characterId: string, next: GatherNext): Promise<Follow> {
  const character = await store.lockCharacter(characterId);
  return character ? gatherAt(store, chain, character, next) : null;
}

interface CompletionInput {
  readonly job: ActionJob;
  readonly character: CharacterRecord;
  readonly now: number;
  readonly rng: Rng;
}

async function complete(store: GameStore, { job, character, now, rng }: CompletionInput, objects: ObjectBook, { transports, natural, made }: Pick<ResolveJobDeps, 'transports' | 'natural' | 'made'>): Promise<ResolveOutcome> {
  const found = await loadContext(store, job, character);
  if (!found) return cancelJob(store, job, now, 'TARGET_GONE');
  // a capacidade efetiva só é lida quando a base não comporta o que há no hexágono (spec 055 FR-002; DEC-80)
  const need = (found.tile.resources[found.resource.id] ?? 0) * found.resource.itemWeightGrams;
  const loaded = { ...found, character: { ...found.character, inventoryWeightMax: await capacityFor(store, { ...found.character, id: character.id }, need, transports) } };
  // guardaram itens ou mudou o dono durante o desmonte do baú (spec 053 FR-005): nada some
  const chest = await chestDismantleProblem(store, character.id, loaded.tile, { ...job.target, level: character.level });
  if (chest) return cancelJob(store, job, now, chest);
  if (loaded.tile.object && made?.has(loaded.tile.object) && (await territoryProblem(store, character.id, [loaded.tile]))) return cancelJob(store, job, now, 'TERRITORY_PROTECTED');
  // a capacidade é o estoque cheio do objeto no conteúdo (spec 016 FR-005)
  const capacity = loaded.tile.object ? objects.get(loaded.tile.object)?.stock[loaded.resource.id] : undefined;
  const context = capacity === undefined ? loaded : { ...loaded, capacity };
  const outcome = resolveGather(context, rng);
  await store.applyGather({
    characterId: character.id,
    tile: job.target,
    level: character.level,
    after: withNature(context.tile, afterTaking(context.tile, { resourceId: context.resource.id, quantity: outcome.quantity }, objects, now), () => reclaimed(natural?.(job.target, character.level), context.tile.terrain, objects, now)),
    resource: context.resource,
    quantity: outcome.quantity,
    weightAddedGrams: outcome.weightAddedGrams,
    skills: outcome.skills,
  });
  await store.finishJob(job.id, 'DONE');
  await store.setCharacterBusy(character.id, null);
  await store.appendEvent({
    type: 'ACTION_COMPLETED',
    characterId: character.id,
    jobId: job.id,
    occurredAt: now,
    payload: {
      resourceId: context.resource.id,
      objectId: context.tile.object ?? null,
      itemId: context.resource.itemId,
      quantity: outcome.quantity,
      skillGain: outcome.skillGain,
    },
  });
  return 'RESOLVED';
}

/** O objeto saiu e não há obra no hexágono: a natureza retoma o chão, se há o que retomar (spec 064 FR-002). */
function withNature(tile: GatherContext['tile'], after: TileObjectState, back: () => TileObjectState | null): TileObjectState {
  const built = (tile.floorMask ?? 0) | (tile.wallMask ?? 0) | (tile.gateMask ?? 0);
  return after.object === null && built === 0 ? (back() ?? after) : after;
}

async function loadContext(store: GameStore, job: ActionJob, character: CharacterRecord): Promise<GatherContext | null> {
  const resource = job.resourceId === null ? null : await store.getResource(job.resourceId);
  const tile = await store.lockTile(job.target, character.level);
  if (!resource || !tile) return null;
  return { character, tile, resource, target: job.target };
}

function craftOf(job: ActionJob): CraftJobData {
  // o banco garante (action_jobs_resource_check): todo CRAFT tem receita
  if (!job.craft) throw new Error(`job CRAFT sem receita: ${job.id}`);
  return job.craft;
}

/**
 * Entrega (no sucesso), skill e evento no mesmo commit (IMM-007). A receita é a guardada no job (FR-015).
 * Obra-Prima entra na trilha de auditoria (Cap. V 1.2, FR-012).
 */
async function completeCraft(store: GameStore, { job, character, now, rng }: CompletionInput): Promise<ResolveOutcome> {
  const { recipe } = craftOf(job);
  // a estação pode ter sido desmontada no meio (spec 054 FR-004): sem ela, os insumos voltam
  if (recipe.station && !(await objectsAround(store, character)).has(recipe.station)) return cancelJob(store, job, now, 'NEEDS_STATION');
  const outcome = resolveCraft({ character, recipe }, rng);
  if (outcome.quality !== null) {
    await store.changeInventory(character.id, { remove: [], add: [{ itemId: recipe.outputItemId, quality: outcome.quality, quantity: outcome.quantity }] });
  }
  if (outcome.skillGain > 0) await store.saveSkills(character.id, outcome.skills.filter((s) => s.skillId === recipe.skillId));
  await store.finishJob(job.id, 'DONE');
  await store.setCharacterBusy(character.id, null);
  const result = { recipeId: recipe.id, itemId: recipe.outputItemId, success: outcome.success, quality: outcome.quality, quantity: outcome.quantity, skillGain: outcome.skillGain };
  await store.appendEvent({ type: 'ACTION_COMPLETED', characterId: character.id, jobId: job.id, occurredAt: now, payload: result });
  if (outcome.quality === 'MASTERWORK') {
    await store.appendAudit({ actorPlayerId: character.playerId, action: 'CRAFT_MASTERWORK', target: character.id, before: null, after: { jobId: job.id, ...result }, occurredAt: now });
  }
  return 'RESOLVED';
}

function huntOf(job: ActionJob): HuntJobData {
  // o banco garante (action_jobs_resource_check): todo HUNT tem o retrato da caçada
  if (!job.hunt) throw new Error(`job HUNT sem caçada: ${job.id}`);
  return job.hunt;
}

/**
 * Loot (só na vitória, Comum), skills, vida e evento no mesmo commit (IMM-007). Criatura e caçador são os guardados no
 * job (FR-014); as skills que sobem partem das de agora. A vida gravada recomeça a regenerar a partir do fim.
 */
async function completeHunt(store: GameStore, { job, character, now, rng }: CompletionInput): Promise<ResolveOutcome> {
  const { creature, hunter, skillIds } = huntOf(job);
  const outcome = resolveHunt({ hunter, creature, skills: character.skills, skillIds }, rng);
  if (outcome.loot.length > 0) await store.changeInventory(character.id, { remove: [], add: outcome.loot.map((l) => ({ ...l, quality: 'COMMON' as const })) });
  const raised = new Set<string>();
  if (outcome.gains.attack > 0) raised.add(skillIds.attack);
  if (outcome.gains.defense > 0) raised.add(skillIds.defense);
  if (raised.size > 0) await store.saveSkills(character.id, outcome.skills.filter((s) => raised.has(s.skillId)));
  await store.setHealth(character.id, outcome.report.health, now);
  // a vitória conta nas missões que pedem esta criatura (spec 078)
  if (outcome.report.result === 'VICTORY') await countKill(store, character.id, creature.id);
  await store.finishJob(job.id, 'DONE');
  await store.setCharacterBusy(character.id, null);
  await store.appendEvent({
    type: 'ACTION_COMPLETED',
    characterId: character.id,
    jobId: job.id,
    occurredAt: now,
    payload: { creatureId: creature.id, ...outcome.report, loot: outcome.loot, gains: outcome.gains },
  });
  return 'RESOLVED';
}

/** Entrar ou sair de uma masmorra (spec 018 FR-003, FR-004). */
function completeDungeonJob(store: GameStore, job: ActionJob, character: CharacterRecord, now: number, deps: ResolveJobDeps): Promise<'RESOLVED' | 'CANCELLED'> {
  const input = { job, character, now, book: deps.objects ?? NO_OBJECTS, ...(deps.portals ? { portals: deps.portals } : {}), ...(deps.dungeons ? { rules: deps.dungeons } : {}) };
  return job.type === 'ENTER_DUNGEON' ? completeEnterDungeon(store, input) : completeLeaveDungeon(store, input);
}

