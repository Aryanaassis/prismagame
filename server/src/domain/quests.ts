/**
 * O Tear do Destino (Manifesto V 2.3; spec 078; DEC-163): a missão como dado. Gatilho, condições, objetivos em ordem e
 * recompensas; tudo validado aqui, para o Guardião criar sem código e o servidor nunca aceitar uma missão quebrada.
 */
import { type Axial, hexDistance } from './hex';
import { type CharacterSkill, findSkill } from './skills';

export const QUEST = {
  titleMax: 60,
  textMax: 1000,
  maxObjectives: 8,
  maxCoins: 1000,
  maxRewardItems: 5,
  maxItemQuantity: 100,
  /** Em valor armazenado (×10): 5,0 pontos. */
  maxSkillGain: 50,
  minRepeatMs: 24 * 3_600_000,
  maxRadius: 1000,
  maxCount: 1000,
} as const;

/** Onde a missão começa: ao lado de um Relicário (o NPC) ou dentro de uma área da superfície. */
export type QuestTrigger = { readonly kind: 'TALK'; readonly merchantId: string } | { readonly kind: 'AREA'; readonly at: Axial; readonly radius: number };

export type QuestCondition = { readonly kind: 'SKILL'; readonly skillId: string; readonly min: number } | { readonly kind: 'QUEST'; readonly questId: string };

export type QuestObjective =
  | { readonly kind: 'FETCH'; readonly itemId: string; readonly quantity: number; readonly text?: string }
  | { readonly kind: 'KILL'; readonly creatureId: string; readonly count: number; readonly text?: string }
  | { readonly kind: 'REACH'; readonly at: Axial; readonly radius: number; readonly text?: string }
  | { readonly kind: 'TALK'; readonly merchantId: string; readonly text?: string };

export interface QuestRewards {
  readonly coins?: number;
  readonly items?: readonly { readonly itemId: string; readonly quantity: number }[];
  /** Ganho em valor armazenado (×10). */
  readonly skill?: { readonly skillId: string; readonly gain: number };
}

export interface QuestDef {
  readonly id: string;
  readonly title: string;
  /** A fala do NPC ao oferecer a missão. */
  readonly intro: string;
  readonly active: boolean;
  readonly trigger: QuestTrigger;
  readonly conditions: readonly QuestCondition[];
  readonly objectives: readonly QuestObjective[];
  readonly rewards: QuestRewards;
  /** Ausente: uma vez só. Presente: pode repetir depois deste intervalo. */
  readonly repeatMs?: number;
  /** Data/hora: só se aceita dentro da janela. */
  readonly window?: { readonly from: number; readonly to: number };
}

export interface QuestProgress {
  readonly questId: string;
  /** Objetivo atual (0…); igual ao total, concluída. */
  readonly step: number;
  /** Vitórias contadas no objetivo `KILL` atual. */
  readonly count: number;
  readonly startedAt: number;
  readonly completedAt: number | null;
  readonly timesDone: number;
}

/** O que o mundo diz do personagem, para conferir gatilho, condições e objetivos. */
export interface QuestWorld {
  readonly position: Axial;
  readonly level: number;
  readonly skills: readonly CharacterSkill[];
  readonly inventory: Readonly<Record<string, number>>;
  /** Onde fica cada Relicário. */
  readonly merchants: ReadonlyMap<string, Axial>;
  readonly progress: readonly QuestProgress[];
  readonly now: number;
}

export interface QuestRefs {
  readonly items: ReadonlySet<string>;
  readonly creatures: ReadonlySet<string>;
  readonly skills: ReadonlySet<string>;
  readonly merchants: ReadonlySet<string>;
  readonly quests: ReadonlySet<string>;
}

const surface = (w: QuestWorld) => w.level === 0;
const near = (w: QuestWorld, at: Axial | undefined, radius: number) => at !== undefined && surface(w) && hexDistance(w.position, at) <= radius;

export function triggerMet(trigger: QuestTrigger, w: QuestWorld): boolean {
  return trigger.kind === 'TALK' ? near(w, w.merchants.get(trigger.merchantId), 1) : near(w, trigger.at, trigger.radius);
}

/** A primeira condição que falta, ou null. */
export function missingCondition(def: QuestDef, w: QuestWorld): QuestCondition | null {
  const done = (id: string) => w.progress.some((p) => p.questId === id && p.timesDone > 0);
  return def.conditions.find((c) => (c.kind === 'SKILL' ? (findSkill(w.skills, c.skillId)?.value ?? 0) < c.min : !done(c.questId))) ?? null;
}

export type StartBlock = 'INACTIVE' | 'OUT_OF_WINDOW' | 'IN_PROGRESS' | 'ALREADY_DONE' | 'TOO_SOON' | 'CONDITION' | 'NOT_AT_TRIGGER';

/** Por que não se pode aceitar agora; null se pode. */
export function startBlock(def: QuestDef, w: QuestWorld): StartBlock | null {
  if (!def.active) return 'INACTIVE';
  if (def.window && (w.now < def.window.from || w.now >= def.window.to)) return 'OUT_OF_WINDOW';
  const mine = w.progress.find((p) => p.questId === def.id);
  if (mine && mine.completedAt === null) return 'IN_PROGRESS';
  if (mine?.completedAt != null && def.repeatMs === undefined) return 'ALREADY_DONE';
  if (mine?.completedAt != null && w.now < mine.completedAt + (def.repeatMs ?? 0)) return 'TOO_SOON';
  if (missingCondition(def, w)) return 'CONDITION';
  return triggerMet(def.trigger, w) ? null : 'NOT_AT_TRIGGER';
}

/** O objetivo atual está cumprido? (FETCH olha o que se carrega; KILL, a contagem.) */
export function objectiveMet(objective: QuestObjective, count: number, w: QuestWorld): boolean {
  switch (objective.kind) {
    case 'FETCH': return (w.inventory[objective.itemId] ?? 0) >= objective.quantity;
    case 'KILL': return count >= objective.count;
    case 'REACH': return near(w, objective.at, objective.radius);
    case 'TALK': return near(w, w.merchants.get(objective.merchantId), 1);
  }
}

const isCount = (n: number, max: number) => Number.isInteger(n) && n >= 1 && n <= max;
const isAxial = (a: Axial) => Number.isInteger(a?.q) && Number.isInteger(a?.r);

function objectiveErrors(o: QuestObjective, i: number, refs: QuestRefs): string[] {
  const tag = `objetivo ${i + 1}`;
  const errors: string[] = o.text && o.text.length > QUEST.textMax ? [`${tag}: texto longo demais`] : [];
  if (o.kind === 'FETCH' && !refs.items.has(o.itemId)) errors.push(`${tag}: item inexistente ${o.itemId}`);
  if (o.kind === 'FETCH' && !isCount(o.quantity, QUEST.maxCount)) errors.push(`${tag}: quantidade de 1 a ${QUEST.maxCount}`);
  if (o.kind === 'KILL' && !refs.creatures.has(o.creatureId)) errors.push(`${tag}: criatura inexistente ${o.creatureId}`);
  if (o.kind === 'KILL' && !isCount(o.count, QUEST.maxCount)) errors.push(`${tag}: vitórias de 1 a ${QUEST.maxCount}`);
  if (o.kind === 'REACH' && (!isAxial(o.at) || !(Number.isInteger(o.radius) && o.radius >= 0 && o.radius <= QUEST.maxRadius))) errors.push(`${tag}: ponto ou raio inválido`);
  if (o.kind === 'TALK' && !refs.merchants.has(o.merchantId)) errors.push(`${tag}: Relicário inexistente ${o.merchantId}`);
  return errors;
}

function rewardErrors(r: QuestRewards, refs: QuestRefs): string[] {
  const errors: string[] = [];
  if (r.coins !== undefined && !(Number.isInteger(r.coins) && r.coins >= 0 && r.coins <= QUEST.maxCoins)) errors.push(`recompensa: moedas de 0 a ${QUEST.maxCoins}`);
  if ((r.items?.length ?? 0) > QUEST.maxRewardItems) errors.push(`recompensa: até ${QUEST.maxRewardItems} itens`);
  for (const it of r.items ?? []) {
    if (!refs.items.has(it.itemId)) errors.push(`recompensa: item inexistente ${it.itemId}`);
    if (!isCount(it.quantity, QUEST.maxItemQuantity)) errors.push(`recompensa: quantidade de ${it.itemId} de 1 a ${QUEST.maxItemQuantity}`);
  }
  if (r.skill && (!refs.skills.has(r.skill.skillId) || !isCount(r.skill.gain, QUEST.maxSkillGain))) errors.push(`recompensa: skill inválida ou ganho acima de ${QUEST.maxSkillGain / 10}`);
  return errors;
}

function headErrors(q: QuestDef, refs: QuestRefs): string[] {
  const errors: string[] = [];
  if (!/^[a-z0-9-]{3,40}$/.test(q.id)) errors.push('id: 3 a 40 letras minúsculas, números ou hífen');
  if (!(q.title.trim().length >= 1 && q.title.length <= QUEST.titleMax)) errors.push(`título: 1 a ${QUEST.titleMax} caracteres`);
  if (q.intro.length > QUEST.textMax) errors.push('abertura longa demais');
  if (q.trigger.kind === 'TALK' && !refs.merchants.has(q.trigger.merchantId)) errors.push(`gatilho: Relicário inexistente ${q.trigger.merchantId}`);
  if (q.trigger.kind === 'AREA' && (!isAxial(q.trigger.at) || !(Number.isInteger(q.trigger.radius) && q.trigger.radius >= 0 && q.trigger.radius <= QUEST.maxRadius))) errors.push('gatilho: área inválida');
  if (q.repeatMs !== undefined && !(Number.isInteger(q.repeatMs) && q.repeatMs >= QUEST.minRepeatMs)) errors.push('repetição: intervalo de pelo menos 24 h');
  if (q.window && !(Number.isInteger(q.window.from) && Number.isInteger(q.window.to) && q.window.from < q.window.to)) errors.push('janela: início antes do fim');
  return errors;
}

/** Tudo o que impede gravar a missão; vazio se ela é válida. */
export function questErrors(q: QuestDef, refs: QuestRefs): string[] {
  const errors = headErrors(q, refs);
  for (const c of q.conditions) {
    if (c.kind === 'SKILL' && (!refs.skills.has(c.skillId) || !(Number.isInteger(c.min) && c.min >= 0 && c.min <= 7000))) errors.push(`condição: skill inválida ${c.skillId}`);
    if (c.kind === 'QUEST' && (c.questId === q.id || !refs.quests.has(c.questId))) errors.push(`condição: missão inexistente ${c.questId}`);
  }
  if (!(q.objectives.length >= 1 && q.objectives.length <= QUEST.maxObjectives)) errors.push(`objetivos: de 1 a ${QUEST.maxObjectives}`);
  q.objectives.forEach((o, i) => errors.push(...objectiveErrors(o, i, refs)));
  return [...errors, ...rewardErrors(q.rewards, refs)];
}
