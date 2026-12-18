/**
 * O Cetro da Justiça e o Painel do Guardião (Manifesto V 1.1 e 1.3; spec 083; DEC-168). Só o Guardião (papel admin)
 * sanciona, e cada sanção pede o nome do personagem digitado (a confirmação dupla) e um motivo; tudo vai para o Livro
 * dos Atos. Prender e convocar levam o personagem na hora (a única viagem instantânea do jogo, e é do Guardião).
 */
import { MODERATION, type SanctionKind, type Sanctions, confirms, untilField, validMinutes, validReason } from '../domain/moderation';
import type { Actor, AdminDeps } from './admin';
import { cancelJob } from './cancel-job';
import type { IdentityUnitOfWork } from './identity-ports';
import type { CharacterBrief, ModerationStore, Place, ReportRecord, WorldMetrics } from './moderation-ports';
import type { GameStore, IdGenerator, UnitOfWork } from './ports';

/** O que só o processo sabe: carga, latência e recusas por IP (Manifesto V 1.1). */
export interface RuntimeStats {
  readonly connections: number;
  readonly cpuPercent: number;
  readonly rssMb: number;
  readonly heapMb: number;
  readonly loopDelayMs: number;
  readonly latency: { readonly avgMs: number; readonly p95Ms: number; readonly requests: number };
  /** IPs com recusas de validação acima do limite na janela. */
  readonly noisyIps: readonly { readonly ip: string; readonly failures: number }[];
}

export interface ModerationDeps extends AdminDeps {
  readonly uow: UnitOfWork;
  readonly ids: IdGenerator;
  readonly identity: IdentityUnitOfWork;
  /** A prisão: coordenada do conteúdo (spec 083 FR-004). */
  readonly jail: Place;
  readonly runtime?: () => RuntimeStats;
  /** Avisa os processos: as sanções mudaram (cada um relê o mapa). */
  readonly onSanctions?: () => void;
  /** Encerra o WebSocket e o cache de sessão do jogador em todos os processos. */
  readonly onPlayerEnded?: (playerId: string) => void;
}

type Forbidden = { ok: false; reason: 'FORBIDDEN' };
const FORBIDDEN: Forbidden = { ok: false, reason: 'FORBIDDEN' };
type Refusal = { ok: false; reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'NOT_CONFIRMED' | 'INVALID_SANCTION' | 'NOT_SANCTIONED' | 'GUARDIAN_NOT_FOUND' | 'NO_SUCH_PLAYER' };
type Done = { ok: true } | Refusal;

export interface Alert {
  readonly level: 'red' | 'amber';
  readonly text: string;
}

export interface Dashboard {
  readonly world: WorldMetrics;
  readonly runtime: RuntimeStats | null;
  readonly alerts: readonly Alert[];
  readonly reports: readonly ReportRecord[];
}

function alertsOf(world: WorldMetrics, runtime: RuntimeStats | null): Alert[] {
  const alerts: Alert[] = world.unledgered.map((u) => ({ level: 'red' as const, text: `Moedas sem lançamento: ${u.characterName} tem ${u.coins}, o livro-razão soma ${u.ledger}.` }));
  for (const b of world.bigEntries24h) alerts.push({ level: 'amber', text: `Transação alta: ${b.characterName} ${b.delta > 0 ? '+' : ''}${b.delta} (${b.reason}).` });
  for (const ip of runtime?.noisyIps ?? []) alerts.push({ level: 'amber', text: `IP ${ip.ip}: ${ip.failures} recusas de validação em 10 min.` });
  if (world.openReports > 0) alerts.push({ level: 'amber', text: `${world.openReports} denúncia${world.openReports === 1 ? '' : 's'} aberta${world.openReports === 1 ? '' : 's'}.` });
  return alerts;
}

export async function dashboard(deps: ModerationDeps, actor: Actor): Promise<({ ok: true } & Dashboard) | Forbidden> {
  if (actor.role !== 'admin') return FORBIDDEN;
  const now = deps.clock.now();
  const { world, reports } = await deps.admin.runAdmin(async (store) => ({ world: await store.moderation.metrics(now, MODERATION.bigLedgerDelta), reports: await store.moderation.openReports(50) }));
  const runtime = deps.runtime?.() ?? null;
  return { ok: true, world, runtime, alerts: alertsOf(world, runtime), reports };
}

export async function searchCharacters(deps: ModerationDeps, actor: Actor, prefix: string): Promise<{ ok: true; characters: CharacterBrief[] } | Forbidden> {
  if (actor.role !== 'admin') return FORBIDDEN;
  return { ok: true, characters: await deps.admin.runAdmin((store) => store.moderation.findCharacters(prefix, 20)) };
}

export interface Inspection {
  readonly character: CharacterBrief;
  readonly sanctions: Sanctions;
  readonly events: readonly { type: string; at: number; payload: Record<string, unknown> }[];
  readonly acts: readonly { action: string; at: number; after: unknown }[];
}

/** A "inspeção divina" (V 1.3): a ficha, as sanções, os últimos eventos e os atos do Livro sobre ele. */
export async function inspect(deps: ModerationDeps, actor: Actor, characterId: string): Promise<({ ok: true } & Inspection) | Refusal> {
  if (actor.role !== 'admin') return FORBIDDEN;
  return deps.admin.runAdmin(async (store) => {
    const character = await store.moderation.character(characterId);
    if (!character) return { ok: false, reason: 'CHARACTER_NOT_FOUND' } as const;
    const acts = (await store.listAudit(500)).filter((a) => a.target === characterId).slice(0, 30).map((a) => ({ action: a.action, at: a.occurredAt, after: a.after }));
    return { ok: true, character, sanctions: await store.moderation.sanctionsOf(characterId), events: await store.moderation.recentEvents(characterId, 30), acts } as const;
  });
}

/** Cancela o que o personagem fazia e o leva a `to` (prender, convocar, soltar). */
async function relocate(deps: ModerationDeps, characterId: string, to: Place): Promise<Place | null> {
  return deps.uow.run(async (store: GameStore) => {
    const me = await store.lockCharacter(characterId);
    if (!me) return null;
    const now = deps.clock.now();
    const job = me.busyJobId ? await store.findJob(me.busyJobId) : null;
    if (job && (job.status === 'PENDING' || job.status === 'RESOLVING')) await cancelJob(store, job, now, 'MODERATION');
    await store.moveCharacter(characterId, { q: to.q, r: to.r }, to.level);
    return { q: me.position.q, r: me.position.r, level: me.level };
  });
}

interface SanctionInput {
  readonly kind: SanctionKind;
  readonly minutes: number;
  readonly reason: string;
  readonly confirm: string;
}

async function target(store: { moderation: ModerationStore }, characterId: string, confirm: string): Promise<CharacterBrief | Refusal> {
  const who = await store.moderation.character(characterId);
  if (!who) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
  return confirms(confirm, who.name) ? who : { ok: false, reason: 'NOT_CONFIRMED' };
}
const refused = (x: CharacterBrief | Refusal): x is Refusal => 'ok' in x;

/** MUTE, FREEZE ou JAIL por um tempo; FREEZE e JAIL cancelam a ação em curso; JAIL leva à prisão. */
export async function sanction(deps: ModerationDeps, actor: Actor, characterId: string, input: SanctionInput): Promise<Done> {
  if (actor.role !== 'admin') return FORBIDDEN;
  if (!validMinutes(input.minutes) || !validReason(input.reason)) return { ok: false, reason: 'INVALID_SANCTION' };
  const now = deps.clock.now();
  const until = now + input.minutes * 60_000;
  const who = await deps.admin.runAdmin((store) => target(store, characterId, input.confirm));
  if (refused(who)) return who;
  const from = input.kind === 'MUTE' ? null : await relocate(deps, characterId, input.kind === 'JAIL' ? deps.jail : { ...who.position, level: who.level });
  await deps.admin.runAdmin(async (store) => {
    // preso de novo, o lugar de volta continua o primeiro
    if (input.kind === 'JAIL' && !(await store.moderation.jailFrom(characterId))) await store.moderation.setJailFrom(characterId, from);
    await store.moderation.setSanction(characterId, input.kind, until);
    await store.appendAudit({ actorPlayerId: actor.playerId, action: 'SANCTION', target: characterId, before: null, after: { kind: input.kind, until, reason: input.reason.trim(), name: who.name }, occurredAt: now });
  });
  deps.onSanctions?.();
  return { ok: true };
}

/** Tirar a sanção antes do prazo; tirar a prisão devolve ao lugar de onde saiu. */
export async function lift(deps: ModerationDeps, actor: Actor, characterId: string, kind: SanctionKind): Promise<Done> {
  if (actor.role !== 'admin') return FORBIDDEN;
  const now = deps.clock.now();
  const result = await deps.admin.runAdmin(async (store): Promise<Done | { ok: true; back: Place | null }> => {
    const s = await store.moderation.sanctionsOf(characterId);
    if ((s[untilField[kind]] ?? 0) <= now) return { ok: false, reason: 'NOT_SANCTIONED' };
    await store.moderation.setSanction(characterId, kind, null);
    const back = kind === 'JAIL' ? await store.moderation.jailFrom(characterId) : null;
    if (kind === 'JAIL') await store.moderation.setJailFrom(characterId, null);
    await store.appendAudit({ actorPlayerId: actor.playerId, action: 'SANCTION_LIFT', target: characterId, before: { kind, until: s[untilField[kind]] }, after: null, occurredAt: now });
    return { ok: true, back };
  });
  if (result.ok && 'back' in result && result.back) await relocate(deps, characterId, result.back);
  deps.onSanctions?.();
  return result.ok ? { ok: true } : result;
}

/** SUMMON: leva o personagem para o lado do personagem do Guardião. */
export async function summon(deps: ModerationDeps, actor: Actor, characterId: string, input: { to: string; confirm: string }): Promise<Done> {
  if (actor.role !== 'admin') return FORBIDDEN;
  const found = await deps.admin.runAdmin(async (store) => ({ who: await target(store, characterId, input.confirm), guardian: await store.moderation.character(input.to) }));
  if (refused(found.who)) return found.who;
  const guardian = found.guardian;
  if (!guardian || guardian.playerId !== actor.playerId) return { ok: false, reason: 'GUARDIAN_NOT_FOUND' };
  const from = await relocate(deps, characterId, { ...guardian.position, level: guardian.level });
  await deps.admin.runAdmin((store) => store.appendAudit({ actorPlayerId: actor.playerId, action: 'SUMMON', target: characterId, before: from, after: { to: guardian.position, by: guardian.name }, occurredAt: deps.clock.now() }));
  return { ok: true };
}

/** FORCE_DISCONNECT e BAN: a conta inteira; o jogador sai do jogo em todos os processos. */
export async function endPlayer(deps: ModerationDeps, actor: Actor, characterId: string, input: { action: 'KICK' | 'BAN' | 'UNBAN'; confirm: string; reason?: string }): Promise<Done> {
  if (actor.role !== 'admin') return FORBIDDEN;
  if (input.action === 'BAN' && !validReason(input.reason ?? '')) return { ok: false, reason: 'INVALID_SANCTION' };
  const who = await deps.admin.runAdmin((store) => target(store, characterId, input.confirm));
  if (refused(who)) return who;
  const now = deps.clock.now();
  const done = await deps.identity.run(async (ids) => {
    if (input.action === 'KICK') return ids.endSessions(who.playerId, now).then(() => 'OK' as const);
    return ids.setBanned(who.playerId, input.action === 'BAN', now);
  });
  if (done === 'NOT_FOUND') return { ok: false, reason: 'NO_SUCH_PLAYER' };
  await deps.admin.runAdmin((store) => store.appendAudit({ actorPlayerId: actor.playerId, action: input.action, target: characterId, before: null, after: { name: who.name, ...(input.reason ? { reason: input.reason.trim() } : {}) }, occurredAt: now }));
  if (input.action !== 'UNBAN') deps.onPlayerEnded?.(who.playerId);
  return { ok: true };
}

export async function closeReport(deps: ModerationDeps, actor: Actor, reportId: number): Promise<{ ok: true } | Forbidden | { ok: false; reason: 'REPORT_NOT_FOUND' }> {
  if (actor.role !== 'admin') return FORBIDDEN;
  const now = deps.clock.now();
  return deps.admin.runAdmin(async (store) => {
    if (!(await store.moderation.closeReport(reportId, actor.playerId, now))) return { ok: false, reason: 'REPORT_NOT_FOUND' } as const;
    await store.appendAudit({ actorPlayerId: actor.playerId, action: 'REPORT_CLOSE', target: String(reportId), before: null, after: null, occurredAt: now });
    return { ok: true } as const;
  });
}

/** O fim da pena: quem tinha prisão vencida volta para onde estava (processo do servidor). */
export async function releaseDue(deps: ModerationDeps): Promise<{ released: number }> {
  const now = deps.clock.now();
  const due = await deps.admin.runAdmin(async (store) => {
    const list = await store.moderation.dueReleases(now, 50);
    for (const d of list) {
      await store.moderation.setSanction(d.characterId, 'JAIL', null);
      await store.moderation.setJailFrom(d.characterId, null);
    }
    return list;
  });
  for (const d of due) if (d.from) await relocate(deps, d.characterId, d.from);
  if (due.length > 0) deps.onSanctions?.();
  return { released: due.length };
}

export type ReportResult = { ok: true } | { ok: false; reason: 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' | 'RECIPIENT_NOT_FOUND' | 'INVALID_MESSAGE' | 'REPORT_COOLDOWN' };

/** Denunciar (Manifesto V 1.1: contas sinalizadas por jogadores): uma por alvo a cada 24 h, com motivo. */
export function reportPlayer(deps: Pick<ModerationDeps, 'admin' | 'clock'>, input: { playerId: string; characterId: string; targetName: string; reason: string }): Promise<ReportResult> {
  const now = deps.clock.now();
  return deps.admin.runAdmin(async (store): Promise<ReportResult> => {
    const me = await store.moderation.character(input.characterId);
    if (!me) return { ok: false, reason: 'CHARACTER_NOT_FOUND' };
    if (me.playerId !== input.playerId) return { ok: false, reason: 'FORBIDDEN' };
    if (!validReason(input.reason, MODERATION.reportReasonMax)) return { ok: false, reason: 'INVALID_MESSAGE' };
    const target = (await store.moderation.findCharacters(input.targetName, 20)).find((c) => confirms(input.targetName, c.name));
    if (!target || target.id === me.id) return { ok: false, reason: 'RECIPIENT_NOT_FOUND' };
    const last = await store.moderation.lastReport(me.id, target.id);
    if (last !== null && now - last < MODERATION.reportEveryMs) return { ok: false, reason: 'REPORT_COOLDOWN' };
    await store.moderation.addReport({ reporterId: me.id, targetId: target.id, reason: input.reason.trim(), at: now });
    return { ok: true };
  });
}
