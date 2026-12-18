/**
 * O formulário do construtor de missões (spec 078; Manifesto V 2.3): o rascunho em texto, como os campos guardam, e a
 * missão que o servidor recebe. Aqui só se confere o que o formulário pode errar (números, vazios); o resto é do servidor.
 */
import type { Built } from './editor';
import type { QuestCondition, QuestDefData, QuestEditData, QuestObjective } from './protocol-quests';

export type ObjectiveKind = QuestObjective['kind'];

export interface ObjectiveDraft {
  readonly kind: ObjectiveKind;
  /** Item, criatura ou Relicário, conforme o tipo. */
  readonly ref: string;
  /** Quantidade, vitórias ou raio. */
  readonly amount: string;
  readonly q: string;
  readonly r: string;
  readonly text: string;
}

export interface ConditionDraft {
  readonly kind: QuestCondition['kind'];
  readonly ref: string;
  /** Pontos de skill, como a tela mostra (50,0). */
  readonly amount: string;
}

export interface QuestDraft {
  readonly id: string;
  readonly title: string;
  readonly intro: string;
  readonly active: boolean;
  readonly triggerKind: 'TALK' | 'AREA';
  readonly triggerRef: string;
  readonly triggerQ: string;
  readonly triggerR: string;
  readonly triggerRadius: string;
  readonly conditions: readonly ConditionDraft[];
  readonly objectives: readonly ObjectiveDraft[];
  readonly coins: string;
  readonly items: readonly { readonly itemId: string; readonly quantity: string }[];
  readonly skillId: string;
  readonly skillPoints: string;
  /** Horas para repetir; vazio, uma vez só. */
  readonly repeatHours: string;
  /** Janela de datas no formato do campo `datetime-local`; vazias, sempre. */
  readonly from: string;
  readonly to: string;
}

export const emptyObjective = (kind: ObjectiveKind = 'FETCH'): ObjectiveDraft => ({ kind, ref: '', amount: kind === 'TALK' ? '' : '1', q: '0', r: '0', text: '' });

export const EMPTY_QUEST: QuestDraft = {
  id: '', title: '', intro: '', active: true, triggerKind: 'TALK', triggerRef: '', triggerQ: '0', triggerR: '0', triggerRadius: '3',
  conditions: [], objectives: [emptyObjective()], coins: '0', items: [], skillId: '', skillPoints: '', repeatHours: '', from: '', to: '',
};

const str = (n: number | undefined) => (n === undefined ? '' : String(n));
const local = (ms: number | undefined) => (ms === undefined ? '' : new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 16));

function objectiveDraft(o: QuestObjective): ObjectiveDraft {
  const base = { ...emptyObjective(o.kind), text: o.text ?? '' };
  switch (o.kind) {
    case 'FETCH': return { ...base, ref: o.itemId, amount: str(o.quantity) };
    case 'KILL': return { ...base, ref: o.creatureId, amount: str(o.count) };
    case 'REACH': return { ...base, q: str(o.at.q), r: str(o.at.r), amount: str(o.radius) };
    case 'TALK': return { ...base, ref: o.merchantId };
  }
}

/** A missão gravada, pronta para o formulário. */
export function questDraft(q: QuestDefData): QuestDraft {
  const t = q.trigger;
  return {
    ...EMPTY_QUEST, id: q.id, title: q.title, intro: q.intro, active: q.active,
    triggerKind: t.kind, triggerRef: t.kind === 'TALK' ? t.merchantId : '', triggerQ: t.kind === 'AREA' ? str(t.at.q) : '0', triggerR: t.kind === 'AREA' ? str(t.at.r) : '0', triggerRadius: t.kind === 'AREA' ? str(t.radius) : '3',
    conditions: q.conditions.map((c) => (c.kind === 'SKILL' ? { kind: 'SKILL', ref: c.skillId, amount: str(c.min / 10) } : { kind: 'QUEST', ref: c.questId, amount: '' })),
    objectives: q.objectives.map(objectiveDraft),
    coins: str(q.rewards.coins ?? 0), items: (q.rewards.items ?? []).map((i) => ({ itemId: i.itemId, quantity: str(i.quantity) })),
    skillId: q.rewards.skill?.skillId ?? '', skillPoints: q.rewards.skill ? str(q.rewards.skill.gain / 10) : '',
    repeatHours: q.repeatMs === undefined ? '' : str(q.repeatMs / 3_600_000), from: local(q.window?.from), to: local(q.window?.to),
  };
}

/** Número inteiro ≥ 0 do campo; null se não é. */
const int = (s: string): number | null => (/^\s*\d+\s*$/.test(s) ? Number(s) : null);
const signed = (s: string): number | null => (/^\s*-?\d+\s*$/.test(s) ? Number(s) : null);
/** Pontos com uma casa ("50,5") para o valor armazenado (505). */
const tenths = (s: string): number | null => (/^\s*\d+([.,]\d)?\s*$/.test(s) ? Math.round(Number(s.replace(',', '.')) * 10) : null);

function buildObjective(o: ObjectiveDraft, i: number, errors: string[]): QuestObjective {
  const tag = `Objetivo ${i + 1}`;
  const text = o.text.trim() ? { text: o.text.trim() } : {};
  const need = (n: number | null, what: string) => { if (n === null) errors.push(`${tag}: ${what} deve ser um número inteiro.`); return n ?? 0; };
  if (o.kind !== 'REACH' && !o.ref) errors.push(`${tag}: escolha ${o.kind === 'TALK' ? 'o Relicário' : o.kind === 'KILL' ? 'a criatura' : 'o item'}.`);
  switch (o.kind) {
    case 'FETCH': return { kind: 'FETCH', itemId: o.ref, quantity: need(int(o.amount), 'a quantidade'), ...text };
    case 'KILL': return { kind: 'KILL', creatureId: o.ref, count: need(int(o.amount), 'o número de vitórias'), ...text };
    case 'REACH': return { kind: 'REACH', at: { q: need(signed(o.q), 'q'), r: need(signed(o.r), 'r') }, radius: need(int(o.amount), 'o raio'), ...text };
    case 'TALK': return { kind: 'TALK', merchantId: o.ref, ...text };
  }
}

function buildCondition(c: ConditionDraft, errors: string[]): QuestCondition {
  if (!c.ref) errors.push('Condição: escolha a skill ou a missão.');
  if (c.kind === 'QUEST') return { kind: 'QUEST', questId: c.ref };
  const min = tenths(c.amount);
  if (min === null) errors.push('Condição: pontos de skill como 50,0.');
  return { kind: 'SKILL', skillId: c.ref, min: min ?? 0 };
}

function buildRewards(d: QuestDraft, errors: string[]): QuestEditData['rewards'] {
  const coins = int(d.coins || '0');
  if (coins === null) errors.push('Moedas: número inteiro.');
  const items = d.items.filter((i) => i.itemId).map((i) => ({ itemId: i.itemId, quantity: int(i.quantity) ?? (errors.push(`Recompensa ${i.itemId}: quantidade inteira.`), 0) }));
  const gain = d.skillId ? tenths(d.skillPoints) : null;
  if (d.skillId && gain === null) errors.push('Skill da recompensa: pontos como 1,0.');
  return { ...(coins ? { coins } : {}), ...(items.length > 0 ? { items } : {}), ...(d.skillId && gain ? { skill: { skillId: d.skillId, gain } } : {}) };
}

function buildTiming(d: QuestDraft, errors: string[]): Pick<QuestEditData, 'repeatMs' | 'window'> {
  const hours = d.repeatHours.trim() ? int(d.repeatHours) : undefined;
  if (hours === null) errors.push('Repetir: horas inteiras.');
  const from = d.from ? Date.parse(d.from) : NaN;
  const to = d.to ? Date.parse(d.to) : NaN;
  if ((d.from || d.to) && (Number.isNaN(from) || Number.isNaN(to))) errors.push('Janela: preencha as duas datas.');
  return { ...(hours ? { repeatMs: hours * 3_600_000 } : {}), ...(!Number.isNaN(from) && !Number.isNaN(to) ? { window: { from, to } } : {}) };
}

export function buildQuestEdit(d: QuestDraft): Built<{ id: string; edit: QuestEditData }> {
  const errors: string[] = [];
  const id = d.id.trim();
  if (!/^[a-z0-9-]{3,40}$/.test(id)) errors.push('Id: 3 a 40 letras minúsculas, números ou hífen.');
  if (!d.title.trim()) errors.push('Título: obrigatório.');
  const radius = int(d.triggerRadius);
  const trigger = d.triggerKind === 'TALK'
    ? { kind: 'TALK' as const, merchantId: d.triggerRef }
    : { kind: 'AREA' as const, at: { q: signed(d.triggerQ) ?? 0, r: signed(d.triggerR) ?? 0 }, radius: radius ?? 0 };
  if (d.triggerKind === 'TALK' && !d.triggerRef) errors.push('Gatilho: escolha o Relicário.');
  if (d.triggerKind === 'AREA' && (radius === null || signed(d.triggerQ) === null || signed(d.triggerR) === null)) errors.push('Gatilho: área com números inteiros.');
  if (d.objectives.length === 0) errors.push('Pelo menos um objetivo.');
  const edit: QuestEditData = {
    title: d.title.trim(), intro: d.intro.trim(), active: d.active, trigger,
    conditions: d.conditions.map((c) => buildCondition(c, errors)),
    objectives: d.objectives.map((o, i) => buildObjective(o, i, errors)),
    rewards: buildRewards(d, errors),
    ...buildTiming(d, errors),
  };
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: { id, edit } };
}
