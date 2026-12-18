/** Adaptador em memória da moderação (spec 083). */
import type { ModerationStore, Place, ReportRecord } from '../../application/moderation-ports';
import { type SanctionKind, type Sanctions, untilField } from '../../domain/moderation';
import type { MemoryState } from './memory-state';

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

export interface ModerationState {
  sanctions: Record<string, Mutable<Sanctions> & { jailFrom?: Place }>;
  reports: Array<{ id: number; reporterId: string; targetId: string; reason: string; createdAt: number; closedAt?: number }>;
  nextReportId: number;
}

export const emptyModerationState = (): ModerationState => ({ sanctions: {}, reports: [], nextReportId: 1 });

const DAY = 24 * 3_600_000;
const TRADES = new Set(['SELL', 'BUY', 'P2P_TRADE']);

function flows(state: MemoryState, since: number) {
  const by = new Map<string, { in: number; out: number }>();
  for (const l of state.ledger) {
    if (l.at < since) continue;
    const f = by.get(l.reason) ?? { in: 0, out: 0 };
    if (l.delta > 0) f.in += l.delta;
    else f.out -= l.delta;
    by.set(l.reason, f);
  }
  return [...by].map(([reason, f]) => ({ reason, ...f })).sort((a, b) => a.reason.localeCompare(b.reason));
}

function unledgered(state: MemoryState) {
  const sums = new Map<string, number>();
  for (const l of state.ledger) sums.set(l.characterId, (sums.get(l.characterId) ?? 0) + l.delta);
  return Object.values(state.characters).filter((c) => c.coins !== (sums.get(c.id) ?? 0)).map((c) => ({ characterName: c.name, coins: c.coins, ledger: sums.get(c.id) ?? 0 }));
}

export function createMemoryModerationStore(state: MemoryState): ModerationStore {
  const m = () => state.moderation;
  const nameOf = (id: string) => state.characters[id]?.name ?? id;
  const brief = (id: string) => {
    const c = state.characters[id];
    return c ? { id: c.id, name: c.name, playerId: c.playerId, level: c.level, position: { ...c.position }, coins: c.coins, online: c.isOnline } : null;
  };
  return {
    async activeSanctions(now) {
      return Object.entries(m().sanctions).filter(([, s]) => Object.values(untilField).some((f) => (s[f] ?? 0) > now)).map(([characterId, s]) => ({ characterId, ...pick(s) }));
    },
    async sanctionsOf(id) { return pick(m().sanctions[id] ?? {}); },
    async setSanction(id, kind: SanctionKind, until) {
      const s = (m().sanctions[id] ??= {});
      if (until === null) delete s[untilField[kind]];
      else s[untilField[kind]] = until;
    },
    async setJailFrom(id, from) {
      const s = (m().sanctions[id] ??= {});
      if (from) s.jailFrom = { ...from };
      else delete s.jailFrom;
    },
    async jailFrom(id) { const f = m().sanctions[id]?.jailFrom; return f ? { ...f } : null; },
    async dueReleases(now, limit) {
      return Object.entries(m().sanctions).filter(([, s]) => s.jailedUntil !== undefined && s.jailedUntil <= now).slice(0, limit).map(([characterId, s]) => ({ characterId, from: s.jailFrom ? { ...s.jailFrom } : null }));
    },
    async findCharacters(prefix, limit) {
      const p = prefix.trim().toLocaleLowerCase('pt-BR');
      return Object.values(state.characters).filter((c) => c.name.toLocaleLowerCase('pt-BR').startsWith(p)).sort((a, b) => a.name.localeCompare(b.name)).slice(0, limit).map((c) => brief(c.id)!);
    },
    async character(id) { return brief(id); },
    async addReport(r) { m().reports.push({ id: m().nextReportId++, ...r, createdAt: r.at }); },
    async lastReport(reporterId, targetId) {
      const mine = m().reports.filter((r) => r.reporterId === reporterId && r.targetId === targetId);
      return mine.length > 0 ? Math.max(...mine.map((r) => r.createdAt)) : null;
    },
    async openReports(limit): Promise<ReportRecord[]> {
      return m().reports.filter((r) => r.closedAt === undefined).sort((a, b) => b.id - a.id).slice(0, limit).map((r) => ({ id: r.id, reporterId: r.reporterId, reporterName: nameOf(r.reporterId), targetId: r.targetId, targetName: nameOf(r.targetId), reason: r.reason, createdAt: r.createdAt }));
    },
    async closeReport(id, _by, at) {
      const r = m().reports.find((x) => x.id === id && x.closedAt === undefined);
      if (r) r.closedAt = at;
      return r !== undefined;
    },
    async metrics(now, bigDelta) {
      const since = now - DAY;
      const day = state.ledger.filter((l) => l.at >= since);
      const trades = day.filter((l) => TRADES.has(l.reason) && l.delta > 0);
      const chars = Object.values(state.characters);
      return {
        charactersOnline: chars.filter((c) => c.isOnline).length,
        registrations24h: 0,
        activeCharacters24h: new Set(state.events.filter((e) => e.occurredAt >= since).map((e) => e.characterId)).size,
        moneySupply: chars.reduce((n, c) => n + c.coins, 0) + Object.values(state.clans).reduce((n, c) => n + c.treasury, 0),
        trades24h: { count: trades.length, volume: trades.reduce((n, l) => n + l.delta, 0) },
        flows24h: flows(state, since),
        bigEntries24h: day.filter((l) => Math.abs(l.delta) >= bigDelta).map((l) => ({ characterName: nameOf(l.characterId), delta: l.delta, reason: l.reason, at: l.at })),
        unledgered: unledgered(state),
        openReports: m().reports.filter((r) => r.closedAt === undefined).length,
      };
    },
    async recentEvents(id, limit) {
      return state.events.filter((e) => e.characterId === id).slice(-limit).reverse().map((e) => ({ type: e.type, at: e.occurredAt, payload: { ...e.payload } }));
    },
  };
}

function pick(s: Sanctions): Sanctions {
  return { ...(s.mutedUntil !== undefined ? { mutedUntil: s.mutedUntil } : {}), ...(s.frozenUntil !== undefined ? { frozenUntil: s.frozenUntil } : {}), ...(s.jailedUntil !== undefined ? { jailedUntil: s.jailedUntil } : {}) };
}
