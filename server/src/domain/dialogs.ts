/**
 * O Editor de Diálogo do Tear do Destino (Manifesto V 2.3; spec 082; DEC-167): a conversa com o NPC como dado. Cada nó
 * é uma fala; cada opção é uma resposta do jogador que leva a outro nó, ou encerra. Opções especiais acionam eventos:
 * CHECK_SKILL (a resposta só vale com a skill; sem ela, vai ao nó de falha), GIVE_ITEM (o NPC dá, uma vez por
 * personagem) e START_QUEST (aceita a missão, pelas regras dela). Tudo validado aqui, no editor e na carga do conteúdo.
 */
import { type CharacterSkill, findSkill } from './skills';

export const DIALOG = {
  titleMax: 60,
  textMax: 600,
  optionMax: 120,
  maxNodes: 40,
  maxOptions: 6,
  maxGive: 5,
} as const;

export type DialogAction = { readonly kind: 'START_QUEST'; readonly questId: string } | { readonly kind: 'GIVE_ITEM'; readonly itemId: string; readonly quantity: number };

export interface DialogOption {
  readonly text: string;
  /** O nó seguinte; ausente, a conversa acaba. */
  readonly next?: string;
  /** CHECK_SKILL: a resposta só vale com a skill (valor ×10, como no resto do jogo). */
  readonly check?: { readonly skillId: string; readonly min: number };
  /** Sem a skill, vai para cá; ausente, a resposta aparece mas não se escolhe. */
  readonly failNext?: string;
  readonly action?: DialogAction;
}

export interface DialogNode {
  readonly id: string;
  /** A fala do NPC. */
  readonly text: string;
  readonly options: readonly DialogOption[];
}

export interface DialogDef {
  readonly id: string;
  /** O NPC que fala: um Relicário (DEC-112). */
  readonly merchantId: string;
  readonly title: string;
  readonly active: boolean;
  readonly root: string;
  readonly nodes: readonly DialogNode[];
}

export interface DialogRefs {
  readonly items: ReadonlySet<string>;
  readonly skills: ReadonlySet<string>;
  readonly merchants: ReadonlySet<string>;
  readonly quests: ReadonlySet<string>;
}

/** A chave do presente: o mesmo item da mesma resposta não sai duas vezes para o mesmo personagem. */
export const giftKey = (nodeId: string, option: number): string => `${nodeId}#${option}`;

/** A opção passa no teste de skill? (sem teste, passa) */
export const passes = (option: DialogOption, skills: readonly CharacterSkill[]): boolean => !option.check || (findSkill(skills, option.check.skillId)?.value ?? 0) >= option.check.min;

export type Choice = { readonly ok: true; readonly next: string | null; readonly passed: boolean } | { readonly ok: false; readonly reason: 'NO_SUCH_NODE' | 'NO_SUCH_OPTION' | 'CHECK_FAILED' };

/** Escolher a opção `index` do nó: para onde vai, e se o teste de skill passou. */
export function choose(def: DialogDef, nodeId: string, index: number, skills: readonly CharacterSkill[]): Choice {
  const node = def.nodes.find((n) => n.id === nodeId);
  if (!node) return { ok: false, reason: 'NO_SUCH_NODE' };
  const option = node.options[index];
  if (!option) return { ok: false, reason: 'NO_SUCH_OPTION' };
  if (passes(option, skills)) return { ok: true, next: option.next ?? null, passed: true };
  return option.failNext ? { ok: true, next: option.failNext, passed: false } : { ok: false, reason: 'CHECK_FAILED' };
}

const isId = (id: string) => /^[a-z0-9-]{1,40}$/.test(id);

function optionErrors(o: DialogOption, tag: string, ids: ReadonlySet<string>, refs: DialogRefs): string[] {
  const errors: string[] = [];
  if (!(o.text.trim().length >= 1 && o.text.length <= DIALOG.optionMax)) errors.push(`${tag}: resposta de 1 a ${DIALOG.optionMax} caracteres`);
  if (o.next !== undefined && !ids.has(o.next)) errors.push(`${tag}: leva a um nó inexistente ${o.next}`);
  if (o.failNext !== undefined && (!o.check || !ids.has(o.failNext))) errors.push(`${tag}: falha sem teste ou nó inexistente`);
  if (o.check && (!refs.skills.has(o.check.skillId) || !(Number.isInteger(o.check.min) && o.check.min >= 0 && o.check.min <= 7000))) errors.push(`${tag}: teste de skill inválido`);
  const a = o.action;
  if (a?.kind === 'START_QUEST' && !refs.quests.has(a.questId)) errors.push(`${tag}: missão inexistente ${a.questId}`);
  if (a?.kind === 'GIVE_ITEM' && (!refs.items.has(a.itemId) || !(Number.isInteger(a.quantity) && a.quantity >= 1 && a.quantity <= DIALOG.maxGive))) errors.push(`${tag}: presente inválido (item do conteúdo, 1 a ${DIALOG.maxGive})`);
  return errors;
}

/** Os nós alcançáveis a partir da raiz (pelas respostas e pelas falhas). */
function reachable(def: DialogDef): Set<string> {
  const byId = new Map(def.nodes.map((n) => [n.id, n]));
  const seen = new Set<string>();
  const queue = [def.root];
  while (queue.length > 0) {
    const id = queue.pop()!;
    if (seen.has(id) || !byId.has(id)) continue;
    seen.add(id);
    for (const o of byId.get(id)!.options) queue.push(...[o.next, o.failNext].filter((x): x is string => x !== undefined));
  }
  return seen;
}

function headErrors(def: DialogDef, refs: DialogRefs): string[] {
  const errors: string[] = [];
  if (!/^[a-z0-9-]{3,40}$/.test(def.id)) errors.push('id: 3 a 40 letras minúsculas, números ou hífen');
  if (!(def.title.trim().length >= 1 && def.title.length <= DIALOG.titleMax)) errors.push(`título: 1 a ${DIALOG.titleMax} caracteres`);
  if (!refs.merchants.has(def.merchantId)) errors.push(`quem fala: Relicário inexistente ${def.merchantId}`);
  if (!(def.nodes.length >= 1 && def.nodes.length <= DIALOG.maxNodes)) errors.push(`falas: de 1 a ${DIALOG.maxNodes}`);
  return errors;
}

/** Tudo o que impede gravar o diálogo; vazio se ele é válido. */
export function dialogErrors(def: DialogDef, refs: DialogRefs): string[] {
  const errors = headErrors(def, refs);
  const ids = new Set(def.nodes.map((n) => n.id));
  if (ids.size !== def.nodes.length) errors.push('falas: ids repetidos');
  if (!ids.has(def.root)) errors.push(`início: nó inexistente ${def.root}`);
  for (const n of def.nodes) {
    const tag = `fala ${n.id}`;
    if (!isId(n.id)) errors.push(`${tag}: id de 1 a 40 letras minúsculas, números ou hífen`);
    if (!(n.text.trim().length >= 1 && n.text.length <= DIALOG.textMax)) errors.push(`${tag}: texto de 1 a ${DIALOG.textMax} caracteres`);
    if (!(n.options.length >= 1 && n.options.length <= DIALOG.maxOptions)) errors.push(`${tag}: de 1 a ${DIALOG.maxOptions} respostas`);
    n.options.forEach((o, i) => errors.push(...optionErrors(o, `${tag}, resposta ${i + 1}`, ids, refs)));
  }
  const seen = ids.has(def.root) ? reachable(def) : ids;
  for (const n of def.nodes) if (!seen.has(n.id)) errors.push(`fala ${n.id}: nenhuma resposta leva até ela`);
  return errors;
}
