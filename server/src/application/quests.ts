/**
 * Missões do jogador (spec 078; Manifesto V 2.3; DEC-163): aceitar onde o gatilho manda, cumprir os objetivos em ordem
 * pelo botão "Avançar" (só a caçada conta sozinha) e receber a recompensa, com a mesma regra de carga do resto do jogo.
 */
import { pickInputs } from '../domain/craft';
import { type QuestDef, type QuestProgress, type QuestWorld, type StartBlock, objectiveMet, startBlock } from '../domain/quests';
import { gainOrCreateSkill } from '../domain/skills';
import type { TransportSpec } from '../domain/transport';
import type { EconomyRules } from '../domain/trade';
import { carryCapacity } from './carry';
import type { CharacterRecord, Clock, GameStore, IdGenerator, UnitOfWork } from './ports';

export interface QuestDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly economy?: EconomyRules;
  readonly transports?: ReadonlyMap<string, TransportSpec>;
}

type Mine = { readonly playerId: string; readonly characterId: string };
type Owned = { ok: true; me: CharacterRecord } | { ok: false; reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' };

export async function own(store: GameStore, input: Mine): Promise<Owned> {
  const me = await store.lockCharacter(input.characterId);
  if (!me) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
  return me.playerId === input.playerId ? { ok: true, me } : { ok: false, reason: 'FORBIDDEN' };
}

async function worldOf(store: GameStore, deps: QuestDeps, me: CharacterRecord): Promise<QuestWorld> {
  const inventory: Record<string, number> = {};
  for (const s of await store.inventoryOf(me.id)) inventory[s.itemId] = (inventory[s.itemId] ?? 0) + s.quantity;
  const merchants = new Map((deps.economy?.merchants ?? []).map((m) => [m.id, m.at]));
  return { position: me.position, level: me.level, skills: me.skills, inventory, merchants, progress: await store.quests.progressOf(me.id), now: deps.clock.now() };
}

export interface QuestView {
  readonly quest: QuestDef;
  /** Disponível: por que ainda não se aceita (null, pode). */
  readonly block?: StartBlock | null;
  /** Em curso: o objetivo atual, as vitórias contadas e se já dá para avançar. */
  readonly step?: number;
  readonly count?: number;
  readonly ready?: boolean;
}

export interface QuestBoard {
  readonly available: readonly QuestView[];
  readonly active: readonly QuestView[];
  readonly done: readonly { readonly id: string; readonly title: string }[];
}

const SHOWN: ReadonlySet<StartBlock | null> = new Set([null, 'NOT_AT_TRIGGER', 'CONDITION']);

function board(defs: readonly QuestDef[], w: QuestWorld): QuestBoard {
  const progress = new Map(w.progress.map((p) => [p.questId, p]));
  const available: QuestView[] = [];
  const active: QuestView[] = [];
  const done: { id: string; title: string }[] = [];
  for (const quest of defs) {
    const p = progress.get(quest.id);
    if (p && p.completedAt === null) {
      const objective = quest.objectives[p.step];
      active.push({ quest, step: p.step, count: p.count, ready: !objective || objectiveMet(objective, p.count, w) });
      continue;
    }
    if (p && p.timesDone > 0) done.push({ id: quest.id, title: quest.title });
    const block = startBlock(quest, w);
    if (SHOWN.has(block)) available.push({ quest, block });
  }
  return { available, active, done };
}

export function questBoard(deps: QuestDeps, input: Mine): Promise<({ ok: true } & QuestBoard) | { ok: false; reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' }> {
  return deps.uow.run(async (store) => {
    const owned = await own(store, input);
    if (!owned.ok) return owned;
    return { ok: true, ...board(await store.quests.list(), await worldOf(store, deps, owned.me)) };
  });
}

export type AcceptResult = { ok: true } | { ok: false; reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'QUEST_NOT_FOUND' | 'BUSY' | StartBlock };

export function acceptQuest(deps: QuestDeps, input: Mine & { questId: string }): Promise<AcceptResult> {
  return deps.uow.run(async (store): Promise<AcceptResult> => {
    const owned = await own(store, input);
    if (!owned.ok) return owned;
    return startQuestIn(store, deps, owned.me, input.questId);
  });
}

/** Aceitar dentro de uma transação aberta (o diálogo também começa missões, spec 082). */
export async function startQuestIn(store: GameStore, deps: QuestDeps, me: CharacterRecord, questId: string): Promise<AcceptResult> {
  const def = await store.quests.get(questId);
  if (!def) return { ok: false, reason: 'QUEST_NOT_FOUND' };
  const block = startBlock(def, await worldOf(store, deps, me));
  if (block) return { ok: false, reason: block };
  const before = await store.quests.lockProgress(me.id, def.id);
  await store.quests.putProgress(me.id, { questId: def.id, step: 0, count: 0, startedAt: deps.clock.now(), completedAt: null, timesDone: before?.timesDone ?? 0 });
  return { ok: true };
}

export type AdvanceResult =
  | { ok: true; completed: boolean; step: number }
  | { ok: false; reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'BUSY' | 'NOT_IN_PROGRESS' | 'QUEST_CLOSED' | 'OBJECTIVE_PENDING' | 'OVERWEIGHT' };

export function advanceQuest(deps: QuestDeps, input: Mine & { questId: string }): Promise<AdvanceResult> {
  return deps.uow.run(async (store): Promise<AdvanceResult> => {
    const owned = await own(store, input);
    if (!owned.ok) return owned;
    if (owned.me.busyJobId !== null) return { ok: false, reason: 'BUSY' };
    const p = await store.quests.lockProgress(owned.me.id, input.questId);
    if (!p || p.completedAt !== null) return { ok: false, reason: 'NOT_IN_PROGRESS' };
    const def = await store.quests.get(input.questId);
    if (!def?.active) return { ok: false, reason: 'QUEST_CLOSED' };
    const w = await worldOf(store, deps, owned.me);
    const objective = def.objectives[p.step];
    if (objective && !objectiveMet(objective, p.count, w)) return { ok: false, reason: 'OBJECTIVE_PENDING' };
    const fetched = objective?.kind === 'FETCH' ? pickInputs(await store.inventoryOf(owned.me.id), { [objective.itemId]: objective.quantity }) ?? [] : [];
    const last = p.step + 1 >= def.objectives.length;
    if (last && (await overweight(store, deps, owned.me, def, fetched))) return { ok: false, reason: 'OVERWEIGHT' };
    if (fetched.length > 0) await store.changeInventory(owned.me.id, { remove: fetched, add: [] });
    if (!last) {
      await store.quests.putProgress(owned.me.id, { ...p, step: p.step + 1, count: 0 });
      return { ok: true, completed: false, step: p.step + 1 };
    }
    await reward(store, deps, owned.me, def, p);
    return { ok: true, completed: true, step: def.objectives.length };
  });
}

/** Os itens da recompensa cabem, contando o que a última entrega leva embora? */
export async function overweight(store: GameStore, deps: QuestDeps, me: CharacterRecord, def: QuestDef, fetched: readonly { itemId: string; quantity: number }[]): Promise<boolean> {
  const items = def.rewards.items ?? [];
  if (items.length === 0) return false;
  const weights = await store.itemWeights([...new Set([...items, ...fetched].map((i) => i.itemId))]);
  const grams = (list: readonly { itemId: string; quantity: number }[]) => list.reduce((n, i) => n + (weights[i.itemId] ?? 0) * i.quantity, 0);
  return me.inventoryWeightCurrent - grams(fetched) + grams(items) > (await carryCapacity(store, me, deps.transports));
}

async function reward(store: GameStore, deps: QuestDeps, me: CharacterRecord, def: QuestDef, p: QuestProgress): Promise<void> {
  const now = deps.clock.now();
  const { coins, items, skill } = def.rewards;
  if (coins) await store.postLedger(me.id, [{ delta: coins, source: `quest:${def.id}`, sink: 'character', reason: 'QUEST' }], deps.ids.newId(), now);
  if (items && items.length > 0) await store.changeInventory(me.id, { remove: [], add: items.map((i) => ({ ...i, quality: 'COMMON' as const })) });
  if (skill) {
    const { skills, gained } = gainOrCreateSkill(me.skills, skill.skillId, skill.gain);
    if (gained > 0) await store.saveSkills(me.id, skills.filter((s) => s.skillId === skill.skillId));
  }
  await store.quests.putProgress(me.id, { ...p, step: def.objectives.length, count: 0, completedAt: now, timesDone: p.timesDone + 1 });
  await store.appendEvent({ type: 'QUEST_CHANGED', characterId: me.id, jobId: deps.ids.newId(), occurredAt: now, payload: { questId: def.id, title: def.title, change: 'COMPLETED' } });
}

/** Desistir: a primeira vez apaga; uma repetição conta como feita agora, para a espera recomeçar. */
export function abandonQuest(deps: QuestDeps, input: Mine & { questId: string }): Promise<{ ok: true } | { ok: false; reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'NOT_IN_PROGRESS' }> {
  return deps.uow.run(async (store) => {
    const owned = await own(store, input);
    if (!owned.ok) return owned;
    const p = await store.quests.lockProgress(owned.me.id, input.questId);
    if (!p || p.completedAt !== null) return { ok: false, reason: 'NOT_IN_PROGRESS' };
    if (p.timesDone === 0) await store.quests.dropProgress(owned.me.id, input.questId);
    else await store.quests.putProgress(owned.me.id, { ...p, completedAt: deps.clock.now() });
    return { ok: true };
  });
}

/** A caçada vencida conta no objetivo `KILL` atual de cada missão em curso (chamada na conclusão da caçada). */
export async function countKill(store: GameStore, characterId: string, creatureId: string): Promise<void> {
  for (const p of await store.quests.progressOf(characterId)) {
    if (p.completedAt !== null) continue;
    const objective = (await store.quests.get(p.questId))?.objectives[p.step];
    if (objective?.kind === 'KILL' && objective.creatureId === creatureId && p.count < objective.count) await store.quests.putProgress(characterId, { ...p, count: p.count + 1 });
  }
}
