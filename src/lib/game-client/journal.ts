/**
 * Diário da sessão e notificações (Manifesto Cap. III 1.4: feedback imediato; spec 004 FR-011). Puro: evento do
 * WebSocket + catálogo → texto. O estado continua vindo do servidor; o diário só narra o que aconteceu.
 */
import type { ActiveJob, Axial, Catalog, GameEvent } from './protocol';
import { skillLabel } from './view-model';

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
};

const minus = (v: number) => (v < 0 ? `−${-v}` : String(v));
const coordText = ({ q, r }: Axial) => `Q ${minus(q)}, R ${minus(r)}`;
const isAxial = (v: unknown): v is Axial => typeof v === 'object' && v !== null && typeof (v as Axial).q === 'number' && typeof (v as Axial).r === 'number';

function itemName(itemId: string, catalog: Catalog | null): string {
  return catalog?.items.find((i) => i.id === itemId)?.name ?? itemId;
}

function resourceInfo(resourceId: unknown, catalog: Catalog | null) {
  const resource = catalog?.resources.find((r) => r.id === resourceId);
  return { item: resource ? itemName(resource.itemId, catalog) : null, skill: resource?.requiredSkillId ?? null };
}

function completedText(payload: GameEvent['payload'], catalog: Catalog | null): Pick<JournalEntry, 'tone' | 'text'> | null {
  if (isAxial(payload.to)) return { tone: 'success', text: `Chegou a ${coordText(payload.to)}` };
  if (typeof payload.itemId !== 'string' || typeof payload.quantity !== 'number') return null;
  const name = itemName(payload.itemId, catalog);
  if (payload.quantity === 0) return { tone: 'info', text: `A coleta de ${name} não rendeu nada` };
  const { skill } = resourceInfo(payload.resourceId, catalog);
  // skillGain vem em décimos, como o valor armazenado (formatSkill: 100 → 10,0).
  const gain = typeof payload.skillGain === 'number' && payload.skillGain > 0 && skill ? ` · ${skillLabel(skill)} +${(payload.skillGain / 10).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}` : '';
  return { tone: 'success', text: `+${payload.quantity} ${name}${gain}` };
}

function startedText(payload: GameEvent['payload'], catalog: Catalog | null): string | null {
  if (isAxial(payload.to)) return `Começou: viagem para ${coordText(payload.to)}`;
  if (typeof payload.resourceId !== 'string') return null;
  return `Começou: coletar ${resourceInfo(payload.resourceId, catalog).item ?? payload.resourceId}`;
}

export function journalEntry(event: GameEvent, catalog: Catalog | null): JournalEntry | null {
  const base = { id: event.eventId, at: event.occurredAt };
  if (event.type === 'ACTION_CANCELLED') {
    const reason = typeof event.payload.reason === 'string' ? CANCEL_REASONS[event.payload.reason] : undefined;
    return { ...base, tone: 'warning', text: reason ? `Ação cancelada: ${reason}` : 'Ação cancelada', notify: true };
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
  if (list.some((e) => e.eventId === event.eventId)) return list as GameEvent[];
  return [event, ...list].slice(0, JOURNAL_MAX);
}

/** Rótulo da ação ativa no painel de Ações Ativas. */
export function jobLabel(job: ActiveJob, catalog: Catalog | null): string {
  if (job.type === 'MOVE') return `Viajando para ${coordText(job.target)}`;
  const { item } = resourceInfo(job.resourceId, catalog);
  return item ? `Coletando ${item}` : 'Coletando';
}
