/**
 * Diário da sessão e notificações (Manifesto Cap. III 1.4: feedback imediato; spec 004 FR-011). Puro: evento do
 * WebSocket + catálogo → texto. O estado continua vindo do servidor; o diário só narra o que aconteceu.
 */
import { CLAN_CHANGE_TEXT } from './clan-view';
import { AUTO_STOP_TEXT } from './gather-mode';
import { errorMessage } from './view-model';
import type { ActiveJob, Axial, Catalog, GameEvent } from './protocol';
import { qualityLabel } from './craft-view';
import { creatureName, huntCompletedText } from './hunt-view';
import { pastTense } from './objects';
import { portalName } from './portals';
import { formatCoord, skillLabel } from './view-model';

/** Entradas guardadas na sessão. PROVISÓRIO (spec 004 Q3). */
export const JOURNAL_MAX = 50;
/** Tempo de vida da notificação. PROVISÓRIO (spec 004 Q3). */
export const NOTIFY_MS = 4_000;

export type JournalTone = 'success' | 'info' | 'warning';

export interface JournalEntry {
  readonly id: number;
  readonly at: number;
  readonly tone: JournalTone;
  readonly text: string;
  /** Vira notificação (conclusão e cancelamento); o início de ação fica só no diário. */
  readonly notify: boolean;
}

const CANCEL_REASONS: Readonly<Record<string, string>> = {
  TARGET_GONE: 'o alvo não existe mais',
  OFFLINE: 'o personagem saiu do jogo',
  MOVED: 'você foi andar',
  MODERATION: 'um Guardião interveio',
  PATH_BLOCKED: 'algo sólido surgiu no caminho',
  TARGET_BLOCKED: 'o lugar deixou de servir',
  NO_PORTAL: 'o portal se foi',
  MISSING_INPUTS: 'faltaram materiais',
  DUNGEON_CLOSED: 'a masmorra se desfez',
  WORLD_REGENERATED: 'o mundo foi regenerado',
  MISSING_ITEMS: 'faltaram os itens',
  NOT_ENOUGH_COINS: 'faltaram moedas',
  OUT_OF_STOCK: 'o mercador esgotou',
  OVERWEIGHT: 'o inventário ficou pesado demais',
  TOO_MANY_VESSELS: 'você já tem 5 barcos',
  NOT_YOUR_VESSEL: 'o barco não é seu',
  REFIT_MAX: 'a melhoria já está no máximo',
  HOLD_NOT_EMPTY: 'o porão não está vazio',
  PVP_INTERRUPTED: 'interrompido por um ataque PvP (50% dos insumos perdidos)',
};

const coordText = formatCoord;
const isAxial = (v: unknown): v is Axial => typeof v === 'object' && v !== null && typeof (v as Axial).q === 'number' && typeof (v as Axial).r === 'number';

function itemName(itemId: string, catalog: Catalog | null): string {
  return catalog?.items.find((i) => i.id === itemId)?.name ?? itemId;
}

function resourceInfo(resourceId: unknown, catalog: Catalog | null) {
  const resource = catalog?.resources.find((r) => r.id === resourceId);
  return { item: resource ? itemName(resource.itemId, catalog) : null, skill: resource?.requiredSkillId ?? null };
}

/** " · Lenhador +0,1": skillGain vem em décimos, como o valor armazenado (formatSkill: 100 → 10,0). */
function gainText(skillGain: unknown, skill: string | null): string {
  if (typeof skillGain !== 'number' || skillGain <= 0 || !skill) return '';
  return ` · ${skillLabel(skill)} +${(skillGain / 10).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}`;
}

/** O objeto coletado, se o catálogo lhe dá um verbo (spec 010 FR-008). */
function objectWithVerb(objectId: unknown, catalog: Catalog | null): { readonly name: string; readonly verb: string } | null {
  const object = catalog?.objects?.find((o) => o.id === objectId);
  return object?.verb ? { name: object.name, verb: object.verb } : null;
}

const structureOf = (structureId: unknown, catalog: Catalog | null) => catalog?.structures?.find((s) => s.id === structureId);
const structureName = (structureId: unknown, catalog: Catalog | null) => structureOf(structureId, catalog)?.name ?? String(structureId);

const recipeOf = (recipeId: unknown, catalog: Catalog | null) => catalog?.recipes?.find((r) => r.id === recipeId);

/** Prospecção concluída (spec 015 FR-005): achou o veio ou nada; a skill sobe nos dois casos. */
function prospectedText(payload: GameEvent['payload']): Pick<JournalEntry, 'tone' | 'text'> {
  const gain = gainText(payload.skillGain, typeof payload.skillId === 'string' ? payload.skillId : null);
  return payload.found === true ? { tone: 'success', text: `Achou um Veio!${gain}` } : { tone: 'info', text: `Prospectou: nada achado${gain}` };
}

/** Masmorra (spec 018 FR-007): entrou, saiu, ou o prazo venceu e ela se desfez. */
function dungeonText(payload: GameEvent['payload']): Pick<JournalEntry, 'tone' | 'text'> {
  if (payload.dungeon === 'entered') return { tone: 'success', text: 'Entrou na masmorra: ela se desfaz em 2 h ou quando você sair' };
  if (payload.dungeon === 'left') return { tone: 'success', text: 'Saiu da masmorra; ela se desfez' };
  return { tone: 'warning', text: 'A masmorra se desfez: você voltou à entrada' };
}

/** Passo de terraformação (spec 017 FR-005): o progresso do hexágono, ou o bioma novo no último passo. */
function terraformedText(payload: GameEvent['payload'], catalog: Catalog | null): Pick<JournalEntry, 'tone' | 'text'> {
  const gain = gainText(payload.skillGain, typeof payload.skillId === 'string' ? payload.skillId : null);
  const name = catalog?.terraforming?.find((t) => t.id === payload.terraform)?.name ?? String(payload.terraform);
  if (payload.done === true) return { tone: 'success', text: `O hexágono virou ${catalog?.biomes.find((b) => b.id === payload.to)?.name ?? String(payload.to)}!${gain}` };
  return { tone: 'success', text: `${name}: ${String(payload.progress)}/${String(payload.steps)}${gain}` };
}

/** Exploração concluída (spec 014 FR-006): o que se trouxe do portal, ou que estava vazio. */
function exploredText(payload: GameEvent['payload'], catalog: Catalog | null): Pick<JournalEntry, 'tone' | 'text'> {
  const where = portalName(String(payload.kind), catalog);
  const loot = Array.isArray(payload.loot) ? (payload.loot as { itemId: string; quantity: number }[]) : [];
  if (loot.length === 0) return { tone: 'info', text: `Explorou ${where}: nada encontrado` };
  return { tone: 'success', text: `Explorou ${where}: ${loot.map((l) => `+${l.quantity} ${itemName(l.itemId, catalog)}`).join(', ')}` };
}

/** Criação concluída (spec 005 FR-011): o item com a qualidade, ou o aviso de falha; a skill sobe nos dois casos. */
function craftedText(payload: GameEvent['payload'], catalog: Catalog | null): Pick<JournalEntry, 'tone' | 'text'> {
  const name = itemName(String(payload.itemId), catalog);
  const gain = gainText(payload.skillGain, recipeOf(payload.recipeId, catalog)?.skillId ?? null);
  if (payload.success !== true) return { tone: 'warning', text: `A criação de ${name} falhou${gain}` };
  return { tone: 'success', text: `+${String(payload.quantity)} ${name} (${qualityLabel(String(payload.quality))})${gain}` };
}

interface TradePayload {
  readonly side: string;
  readonly itemId: string;
  readonly quantity: number;
  readonly gross: number;
  readonly fee: number;
}

const isTrade = (v: unknown): v is TradePayload => typeof v === 'object' && v !== null && typeof (v as TradePayload).itemId === 'string' && typeof (v as TradePayload).gross === 'number';

/** Negociação concluída (spec 020): o que saiu ou entrou e o efeito no saldo, com a taxa. */
function tradedText(trade: TradePayload, coins: unknown, catalog: Catalog | null): Pick<JournalEntry, 'tone' | 'text'> {
  const item = `${trade.quantity} ${itemName(trade.itemId, catalog)}`;
  const balance = typeof coins === 'number' ? ` · saldo ${coins}` : '';
  if (trade.side === 'sell') return { tone: 'success', text: `Vendeu ${item}: +${trade.gross - trade.fee} moedas (taxa ${trade.fee})${balance}` };
  return { tone: 'success', text: `Comprou ${item}: −${trade.gross + trade.fee} moedas (taxa ${trade.fee})${balance}` };
}

/** Desmonte concluído (spec 049 FR-002): o que voltou ao inventário, se voltou algo. */
function dismantledText(payload: GameEvent['payload'], catalog: Catalog | null): Pick<JournalEntry, 'tone' | 'text'> {
  const back = Array.isArray(payload.refunded) ? (payload.refunded as Array<{ itemId: string; quantity: number }>) : [];
  const items = back.map((r) => `+${r.quantity} ${itemName(r.itemId, catalog)}`).join(', ');
  return { tone: 'success', text: `Desmontou ${structureName(payload.structureId, catalog)}${items ? `: ${items}` : ''}` };
}

/** Chegou; ou a viagem longa parou antes, porque nada mais aproximava do destino (spec 071 FR-003). */
function arrivedText(to: Axial, payload: GameEvent['payload']): Pick<JournalEntry, 'tone' | 'text'> {
  if (payload.halted === true && isAxial(payload.goal)) return { tone: 'warning', text: `A viagem parou em ${coordText(to)}: o caminho fechou. Contorne o obstáculo e siga para ${coordText(payload.goal)}` };
  return { tone: 'success', text: `Chegou a ${coordText(to)}` };
}

/** O que se fez no hexágono: plantar, melhorar o barco (spec 070) ou construir. */
function buildVerb(structureId: unknown, catalog: Catalog | null): { readonly past: string; readonly doing: string; readonly infinitive: string } {
  const structure = structureOf(structureId, catalog);
  if (structure?.soil) return { past: 'Plantou', doing: 'Plantando', infinitive: 'plantar' };
  if (structure?.refit) return { past: 'Melhorou o barco:', doing: 'Melhorando o barco:', infinitive: 'melhorar o barco:' };
  return { past: 'Construiu', doing: 'Construindo', infinitive: 'construir' };
}

function completedText(payload: GameEvent['payload'], catalog: Catalog | null): Pick<JournalEntry, 'tone' | 'text'> | null {
  if (isTrade(payload.trade)) return tradedText(payload.trade, payload.coins, catalog);
  // antes da chegada: a saída da masmorra também diz para onde (`to`)
  if (typeof payload.dungeon === 'string') return dungeonText(payload);
  if (isAxial(payload.to)) return arrivedText(payload.to, payload);
  if (typeof payload.creatureId === 'string') return huntCompletedText(payload, catalog);
  if (typeof payload.portalId === 'string') return exploredText(payload, catalog);
  if (payload.prospect === true) return prospectedText(payload);
  if (typeof payload.terraform === 'string') return terraformedText(payload, catalog);
  if (typeof payload.structureId === 'string' && typeof payload.dismantled === 'number') return dismantledText(payload, catalog);
  if (typeof payload.structureId === 'string') {
    const gain = gainText(payload.skillGain, structureOf(payload.structureId, catalog)?.skillId ?? null);
    return { tone: 'success', text: `${buildVerb(payload.structureId, catalog).past} ${structureName(payload.structureId, catalog)}${gain}` };
  }
  if (typeof payload.itemId !== 'string' || typeof payload.quantity !== 'number') return null;
  if (typeof payload.recipeId === 'string') return craftedText(payload, catalog);
  const name = itemName(payload.itemId, catalog);
  if (payload.quantity === 0) return { tone: 'info', text: `A coleta de ${name} não rendeu nada` };
  const object = objectWithVerb(payload.objectId, catalog);
  const done = object ? `${pastTense(object.verb)} ${object.name}: ` : '';
  return { tone: 'success', text: `${done}+${payload.quantity} ${name}${gainText(payload.skillGain, resourceInfo(payload.resourceId, catalog).skill)}` };
}

function startedText(payload: GameEvent['payload'], catalog: Catalog | null): string | null {
  if (isTrade(payload.trade)) return `Começou: ${payload.trade.side === 'sell' ? 'vender' : 'comprar'} ${payload.trade.quantity} ${itemName(payload.trade.itemId, catalog)}`;
  if (isAxial(payload.to)) return `Começou: viagem para ${coordText(payload.to)}`;
  if (typeof payload.creatureId === 'string') return `Começou: caçar ${creatureName(payload.creatureId, catalog)}`;
  if (payload.prospect === true) return 'Começou: prospectar a rocha';
  if (payload.dungeon === 'enter') return 'Começou: entrar na masmorra';
  if (payload.dungeon === 'leave') return 'Começou: sair da masmorra';
  if (typeof payload.terraform === 'string') return `Começou: ${(catalog?.terraforming?.find((t) => t.id === payload.terraform)?.name ?? payload.terraform).toLowerCase()}`;
  if (typeof payload.portalId === 'string') return `Começou: explorar ${portalName(String(payload.kind), catalog)}`;
  if (typeof payload.structureId === 'string') return `Começou: ${payload.dismantle === true ? 'desmontar' : buildVerb(payload.structureId, catalog).infinitive} ${structureName(payload.structureId, catalog)}`;
  if (typeof payload.recipeId === 'string') return `Começou: criar ${itemName(String(payload.itemId), catalog)}`;
  if (typeof payload.resourceId !== 'string') return null;
  const object = objectWithVerb(payload.objectId, catalog);
  if (object) return `Começou: ${object.verb.toLowerCase()} ${object.name}`;
  return `Começou: coletar ${resourceInfo(payload.resourceId, catalog).item ?? payload.resourceId}`;
}

function pvpText(payload: GameEvent['payload'], characterId: string): Pick<JournalEntry, 'tone' | 'text'> {
  const isAttacker = payload.attackerId === characterId;
  if (payload.hit !== true) return { tone: 'info', text: isAttacker ? 'PvP: seu golpe errou o alvo' : 'PvP: você esquivou de um golpe' };
  const dmg = Number(payload.damage ?? 0);
  const loot = Number(payload.coinLoot ?? 0);
  if (payload.defeated === true) {
    const coins = loot > 0 ? ` (${loot} moedas)` : '';
    return isAttacker
      ? { tone: 'success', text: `PvP: você derrotou o adversário com ${dmg} de dano${coins}` }
      : { tone: 'warning', text: `PvP: você foi derrotado (${dmg} de dano)${coins} e voltou ao nascimento` };
  }
  return isAttacker
    ? { tone: 'success', text: `PvP: golpe acertou causando ${dmg} de dano` }
    : { tone: 'warning', text: `PvP: você sofreu ${dmg} de dano` };
}

/** Carta nova, pedido e aceite de amizade (spec 076). */
function socialText(payload: Record<string, unknown>): string {
  const from = String(payload.from ?? 'Alguém');
  if (payload.change === 'FRIEND_REQUEST') return `${from} quer ser seu amigo`;
  if (payload.change === 'FRIEND_ACCEPTED') return `${from} aceitou sua amizade`;
  return `Carta de ${from}`;
}

export function journalEntry(event: GameEvent, catalog: Catalog | null): JournalEntry | null {
  // cada passo da caminhada (spec 009 FR-007) só atualiza o mapa; o diário conta a partida e a chegada
  if (event.type === 'ACTION_PROGRESS') return null;
  const base = { id: event.eventId, at: event.occurredAt };
  if (event.type === 'PVP_HIT') return { ...base, ...pvpText(event.payload, event.characterId), notify: true };
  if (event.type === 'AUTO_STOPPED') return { ...base, tone: 'info', text: `Coleta automática parou: ${AUTO_STOP_TEXT[String(event.payload.reason)] ?? errorMessage(String(event.payload.reason)).toLowerCase()}`, notify: true };
  if (event.type === 'QUEST_CHANGED') return { ...base, tone: 'success', text: `Missão concluída: ${String(event.payload.title ?? event.payload.questId ?? '')}`, notify: true };
  if (event.type === 'SOCIAL_CHANGED') return { ...base, tone: 'info', text: socialText(event.payload), notify: true };
  if (event.type === 'CLAN_CHANGED') return { ...base, tone: 'info', text: CLAN_CHANGE_TEXT[String(event.payload.change)] ?? 'Clã: mudança', notify: event.payload.change === 'INVITED' };
  if (event.type === 'ACTION_CANCELLED') {
    const reason = typeof event.payload.reason === 'string' ? CANCEL_REASONS[event.payload.reason] : undefined;
    const refunded = Array.isArray(event.payload.refunded) && event.payload.refunded.length > 0 ? ' · insumos devolvidos' : '';
    return { ...base, tone: 'warning', text: `${reason ? `Ação cancelada: ${reason}` : 'Ação cancelada'}${refunded}`, notify: true };
  }
  if (event.type === 'ACTION_STARTED') {
    const text = startedText(event.payload, catalog);
    return text ? { ...base, tone: 'info', text, notify: false } : null;
  }
  const done = completedText(event.payload, catalog);
  return done ? { ...base, ...done, notify: true } : null;
}

/** Guarda o evento no topo (mais novo primeiro), sem repetir `eventId`, limitado a JOURNAL_MAX. */
export function appendEvent(list: readonly GameEvent[], event: GameEvent): GameEvent[] {
  // os passos da caminhada não ocupam o diário (spec 009 FR-007)
  if (event.type === 'ACTION_PROGRESS' || list.some((e) => e.eventId === event.eventId)) return list as GameEvent[];
  return [event, ...list].slice(0, JOURNAL_MAX);
}

/** Rótulo da ação ativa no painel de Ações Ativas. */
/** Ações sem alvo para nomear: o rótulo fixo (as specs 015, 017, 018 e 020 caíam em "Coletando"). */
const FIXED_LABELS: Readonly<Record<string, string>> = {
  PROSPECT: 'Prospectando',
  TERRAFORM: 'Terraformando',
  ENTER_DUNGEON: 'Entrando na masmorra',
  LEAVE_DUNGEON: 'Saindo da masmorra',
  TRADE: 'Negociando',
};

export function jobLabel(job: ActiveJob, catalog: Catalog | null): string {
  const fixed = FIXED_LABELS[job.type];
  if (fixed) return fixed;
  if (job.type === 'MOVE' && job.goal) return `Viajando para ${coordText(job.goal)}`;
  if (job.type === 'MOVE') return `Viajando para ${coordText(job.destination ?? job.target)}${job.destination?.level === -1 ? ' (caverna)' : ''}`;
  if (job.type === 'HUNT') return job.creatureId ? `Caçando ${creatureName(job.creatureId, catalog)}` : 'Caçando';
  if (job.type === 'EXPLORE') return job.portalKind ? `Explorando ${portalName(job.portalKind, catalog)}` : 'Explorando';
  if (job.type === 'BUILD') {
    const verb = job.dismantle ? 'Desmontando' : buildVerb(job.structureId, catalog).doing;
    return job.structureId ? `${verb} ${structureName(job.structureId, catalog)}` : verb;
  }
  if (job.type === 'CRAFT') return `Criando ${recipeOf(job.recipeId, catalog)?.name ?? job.recipeId ?? ''}`.trim();
  const { item } = resourceInfo(job.resourceId, catalog);
  return item ? `Coletando ${item}` : 'Coletando';
}
