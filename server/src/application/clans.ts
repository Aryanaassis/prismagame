/**
 * Casos de uso dos clãs (spec 021 FR-003; spec 022). Comandos sociais, instantâneos, fora do Action Flow: cada um é
 * uma transação que confere as permissões do rank e a hierarquia pelo domínio, muda o clã, grava a trilha e avisa os afetados com um evento
 * CLAN_CHANGED (o id do comando faz as vezes do job).
 */
import {
  APPLICATION_MAX,
  CIRCULAR_MAX,
  type ClanRejection,
  type ClanRules,
  DEFAULT_CLAN_RULES,
  DEFAULT_RANKS,
  FOUNDER_RANK,
  type MemberAction,
  type RankInput,
  clanIdentity,
  clanText,
  hasPermission,
  leaveOutcome,
  mayManage,
  planRanks,
} from '../domain/clan';
import { characterNameKey, normalizeCharacterName } from '../domain/identity';
import type { AuditAction } from './admin-ports';
import type { ClanTexts, LockedClan } from './clan-ports';
import type { Clock, GameStore, IdGenerator, UnitOfWork } from './ports';

export interface ClanDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly clanRules?: ClanRules;
}

export interface ClanActor {
  readonly playerId: string;
  readonly characterId: string;
}

export type ClanResult = { ok: true; clanId: string | null } | { ok: false; reason: ClanRejection | 'FORBIDDEN' | 'CHARACTER_NOT_FOUND' };
type Failure = Extract<ClanResult, { ok: false }>;

const fail = (reason: Failure['reason']): Failure => ({ ok: false, reason });

/** O contexto de um comando: a hora, o id do comando e o autor já conferido. */
interface Command {
  readonly store: GameStore;
  readonly now: number;
  readonly commandId: string;
  readonly actor: ClanActor;
  readonly coins: number;
}

async function run(deps: ClanDeps, actor: ClanActor, work: (cmd: Command) => Promise<ClanResult>): Promise<ClanResult> {
  return deps.uow.run(async (store) => {
    const character = await store.lockCharacter(actor.characterId);
    if (!character) return fail('CHARACTER_NOT_FOUND');
    if (character.playerId !== actor.playerId) return fail('FORBIDDEN');
    return work({ store, now: deps.clock.now(), commandId: deps.ids.newId(), actor, coins: character.coins });
  });
}

/** Avisa cada afetado (uma vez) e grava a trilha. */
async function record(cmd: Command, clanId: string, change: string, who: readonly string[], audit: { action: AuditAction; after: unknown } | null): Promise<void> {
  for (const characterId of new Set(who)) {
    await cmd.store.appendEvent({ type: 'CLAN_CHANGED', characterId, jobId: cmd.commandId, occurredAt: cmd.now, payload: { clanId, change } });
  }
  if (audit) await cmd.store.appendAudit({ actorPlayerId: cmd.actor.playerId, action: audit.action, target: clanId, before: null, after: audit.after, occurredAt: cmd.now });
}

const memberIds = (clan: LockedClan) => clan.members.map((m) => m.characterId);

/** O clã do autor, travado, com o rank dele; ou o motivo de não ter. */
async function ownClan(cmd: Command): Promise<{ clan: LockedClan; rankId: number } | Failure> {
  const membership = await cmd.store.membershipOf(cmd.actor.characterId);
  const clan = membership ? await cmd.store.lockClan(membership.clanId) : null;
  if (!membership || !clan) return fail('NOT_IN_CLAN');
  return { clan, rankId: membership.rankId };
}

export function foundClan(deps: ClanDeps, input: ClanActor & { name: string; tag: string }): Promise<ClanResult> {
  const rules = deps.clanRules ?? DEFAULT_CLAN_RULES;
  return run(deps, input, async (cmd) => {
    if (await cmd.store.membershipOf(cmd.actor.characterId)) return fail('ALREADY_IN_CLAN');
    const identity = clanIdentity(input.name, input.tag);
    if (typeof identity === 'string') return fail(identity);
    if (cmd.coins < rules.foundCost) return fail('NOT_ENOUGH_COINS');
    const clanId = deps.ids.newId();
    const inserted = await cmd.store.insertClan({ ...identity, id: clanId, founderId: cmd.actor.characterId, createdAt: cmd.now, ranks: DEFAULT_RANKS });
    if (inserted !== 'OK') return fail(inserted);
    await cmd.store.putMember(clanId, { characterId: cmd.actor.characterId, rankId: FOUNDER_RANK, joinedAt: cmd.now });
    await cmd.store.dropInvitesOf(cmd.actor.characterId);
    await cmd.store.dropApplicationOf(cmd.actor.characterId);
    await cmd.store.postLedger(cmd.actor.characterId, [{ delta: -rules.foundCost, source: 'character', sink: `clan:${clanId}`, reason: 'CLAN' }], cmd.commandId, cmd.now);
    await record(cmd, clanId, 'FOUNDED', [cmd.actor.characterId], { action: 'CLAN_FOUND', after: { name: identity.name, tag: identity.tag, cost: rules.foundCost } });
    return { ok: true, clanId };
  });
}

export function inviteToClan(deps: ClanDeps, input: ClanActor & { targetName: string }): Promise<ClanResult> {
  const rules = deps.clanRules ?? DEFAULT_CLAN_RULES;
  return run(deps, input, async (cmd) => {
    const own = await ownClan(cmd);
    if (!('clan' in own)) return own;
    if (!hasPermission(own.clan.ranks, own.rankId, 'INVITE')) return fail('NOT_ALLOWED');
    if (own.clan.arrears > 0) return fail('CLAN_IN_ARREARS');
    const target = await cmd.store.characterIdByNameKey(characterNameKey(normalizeCharacterName(input.targetName.trim())));
    if (!target) return fail('TARGET_NOT_FOUND');
    if (await cmd.store.membershipOf(target)) return fail('TARGET_IN_CLAN');
    if (own.clan.pendingInvites >= rules.maxInvites) return fail('TOO_MANY_INVITES');
    const put = await cmd.store.putInvite({ clanId: own.clan.id, characterId: target, invitedBy: cmd.actor.characterId, at: cmd.now });
    if (put !== 'OK') return fail(put);
    await record(cmd, own.clan.id, 'INVITED', [...memberIds(own.clan), target], null);
    return { ok: true, clanId: own.clan.id };
  });
}

export function cancelInvite(deps: ClanDeps, input: ClanActor & { targetCharacterId: string }): Promise<ClanResult> {
  return run(deps, input, async (cmd) => {
    const own = await ownClan(cmd);
    if (!('clan' in own)) return own;
    if (!hasPermission(own.clan.ranks, own.rankId, 'INVITE')) return fail('NOT_ALLOWED');
    if (!(await cmd.store.takeInvite(own.clan.id, input.targetCharacterId))) return fail('NO_INVITE');
    await record(cmd, own.clan.id, 'INVITE_CANCELLED', [...memberIds(own.clan), input.targetCharacterId], null);
    return { ok: true, clanId: own.clan.id };
  });
}

/** Aceitar ou recusar o convite de um clã. Aceitar entra no rank padrão e apaga os outros convites. */
export function answerInvite(deps: ClanDeps, input: ClanActor & { clanId: string; accept: boolean }): Promise<ClanResult> {
  return run(deps, input, async (cmd) => {
    if (input.accept && (await cmd.store.membershipOf(cmd.actor.characterId))) return fail('ALREADY_IN_CLAN');
    const clan = await cmd.store.lockClan(input.clanId);
    if (!clan || !(await cmd.store.takeInvite(clan.id, cmd.actor.characterId))) return fail('NO_INVITE');
    if (!input.accept) {
      await record(cmd, clan.id, 'INVITE_DECLINED', [...memberIds(clan), cmd.actor.characterId], null);
      return { ok: true, clanId: clan.id };
    }
    await cmd.store.putMember(clan.id, { characterId: cmd.actor.characterId, rankId: clan.ranks.defaultRank, joinedAt: cmd.now });
    await cmd.store.dropInvitesOf(cmd.actor.characterId);
    await cmd.store.dropApplicationOf(cmd.actor.characterId);
    await record(cmd, clan.id, 'JOINED', [...memberIds(clan), cmd.actor.characterId], { action: 'CLAN_JOIN', after: { characterId: cmd.actor.characterId } });
    return { ok: true, clanId: clan.id };
  });
}

/** Spec 022 I2: candidatar-se a um clã aberto. Uma candidatura por personagem; o texto é um recado curto. */
export function applyToClan(deps: ClanDeps, input: ClanActor & { clanId: string; message: string }): Promise<ClanResult> {
  return run(deps, input, async (cmd) => {
    if (await cmd.store.membershipOf(cmd.actor.characterId)) return fail('ALREADY_IN_CLAN');
    const clan = await cmd.store.lockClan(input.clanId);
    if (!clan) return fail('CLAN_NOT_FOUND');
    if (!clan.recruiting) return fail('RECRUITMENT_CLOSED');
    const message = clanText(input.message, APPLICATION_MAX);
    if (message === null || message === '') return fail('INVALID_TEXT');
    const put = await cmd.store.putApplication({ clanId: clan.id, characterId: cmd.actor.characterId, message, at: cmd.now });
    if (put !== 'OK') return fail(put);
    await record(cmd, clan.id, 'APPLIED', [...memberIds(clan), cmd.actor.characterId], null);
    return { ok: true, clanId: clan.id };
  });
}

/** Retirar a própria candidatura (para tentar outro clã). */
export function withdrawApplication(deps: ClanDeps, input: ClanActor): Promise<ClanResult> {
  return run(deps, input, async (cmd) => {
    const clanId = await cmd.store.dropApplicationOf(cmd.actor.characterId);
    if (!clanId) return fail('NO_APPLICATION');
    const clan = await cmd.store.lockClan(clanId);
    await record(cmd, clanId, 'APPLICATION_WITHDRAWN', [...(clan ? memberIds(clan) : []), cmd.actor.characterId], null);
    return { ok: true, clanId };
  });
}

/** Aceitar ou recusar uma candidatura: quem tem "aceitar candidaturas". Aceita, entra no rank padrão. */
export function answerApplication(deps: ClanDeps, input: ClanActor & { targetCharacterId: string; accept: boolean }): Promise<ClanResult> {
  return run(deps, input, async (cmd) => {
    const own = await ownClan(cmd);
    if (!('clan' in own)) return own;
    if (!hasPermission(own.clan.ranks, own.rankId, 'ACCEPT_APPLICATIONS')) return fail('NOT_ALLOWED');
    if (input.accept && own.clan.arrears > 0) return fail('CLAN_IN_ARREARS');
    if (input.accept && (await cmd.store.membershipOf(input.targetCharacterId))) return fail('TARGET_IN_CLAN');
    if (!(await cmd.store.takeApplication(own.clan.id, input.targetCharacterId))) return fail('NO_APPLICATION');
    const who = [...memberIds(own.clan), input.targetCharacterId];
    if (!input.accept) {
      await record(cmd, own.clan.id, 'APPLICATION_DECLINED', who, null);
      return { ok: true, clanId: own.clan.id };
    }
    await cmd.store.putMember(own.clan.id, { characterId: input.targetCharacterId, rankId: own.clan.ranks.defaultRank, joinedAt: cmd.now });
    await cmd.store.dropInvitesOf(input.targetCharacterId);
    await record(cmd, own.clan.id, 'JOINED', who, { action: 'CLAN_JOIN', after: { characterId: input.targetCharacterId, via: 'APPLICATION' } });
    return { ok: true, clanId: own.clan.id };
  });
}

/** Abrir ou fechar o clã para candidaturas: quem tem "editar textos" (decisão provisória, DEC-87). */
export function setRecruitment(deps: ClanDeps, input: ClanActor & { open: boolean }): Promise<ClanResult> {
  return run(deps, input, async (cmd) => {
    const own = await ownClan(cmd);
    if (!('clan' in own)) return own;
    if (!hasPermission(own.clan.ranks, own.rankId, 'EDIT_TEXTS')) return fail('NOT_ALLOWED');
    await cmd.store.setRecruiting(own.clan.id, input.open);
    await record(cmd, own.clan.id, input.open ? 'RECRUITING_OPEN' : 'RECRUITING_CLOSED', memberIds(own.clan), null);
    return { ok: true, clanId: own.clan.id };
  });
}

export function leaveClan(deps: ClanDeps, input: ClanActor): Promise<ClanResult> {
  return run(deps, input, async (cmd) => {
    const own = await ownClan(cmd);
    if (!('clan' in own)) return own;
    const outcome = leaveOutcome(own.rankId, own.clan.members.length);
    if (outcome === 'LEADER_MUST_TRANSFER') return fail(outcome);
    if (outcome === 'DISSOLVE') {
      await cmd.store.deleteClan(own.clan.id);
      await record(cmd, own.clan.id, 'DISSOLVED', memberIds(own.clan), { action: 'CLAN_DISSOLVE', after: { name: own.clan.name, tag: own.clan.tag } });
      return { ok: true, clanId: null };
    }
    await cmd.store.removeMember(cmd.actor.characterId);
    await record(cmd, own.clan.id, 'LEFT', memberIds(own.clan), { action: 'CLAN_LEAVE', after: { characterId: cmd.actor.characterId } });
    return { ok: true, clanId: null };
  });
}

/** FR-003 (spec 022): expulsar, dar um rank e passar a liderança, pelas permissões e pela hierarquia. */
export function manageMember(deps: ClanDeps, input: ClanActor & { action: MemberAction; targetCharacterId: string; rankId?: number }): Promise<ClanResult> {
  return run(deps, input, async (cmd) => {
    const own = await ownClan(cmd);
    if (!('clan' in own)) return own;
    const target = own.clan.members.find((m) => m.characterId === input.targetCharacterId);
    if (!target || target.characterId === cmd.actor.characterId) return fail('TARGET_NOT_FOUND');
    if (!mayManage(own.clan.ranks, own.rankId, input.action, target.rankId, input.rankId ?? null)) return fail('NOT_ALLOWED');
    await applyMemberAction(cmd, own.clan.id, input.action, target, input.rankId ?? target.rankId);
    const audit = AUDIT_OF[input.action];
    await record(cmd, own.clan.id, input.action, memberIds(own.clan), { action: audit, after: { characterId: target.characterId, ...(input.action === 'SET_RANK' ? { rankId: input.rankId } : {}) } });
    return { ok: true, clanId: own.clan.id };
  });
}

const AUDIT_OF: Readonly<Record<MemberAction, AuditAction>> = { KICK: 'CLAN_KICK', SET_RANK: 'CLAN_RANK', TRANSFER: 'CLAN_TRANSFER' };

async function applyMemberAction(cmd: Command, clanId: string, action: MemberAction, target: { characterId: string; rankId: number; joinedAt: number }, rankId: number): Promise<void> {
  if (action === 'KICK') return cmd.store.removeMember(target.characterId);
  if (action === 'TRANSFER') {
    // trocam de lugar; o Fundador antigo desce primeiro: o índice de um Fundador por clã nunca vê dois
    await cmd.store.putMember(clanId, { characterId: cmd.actor.characterId, rankId: target.rankId, joinedAt: cmd.now });
    return cmd.store.putMember(clanId, { ...target, rankId: FOUNDER_RANK });
  }
  return cmd.store.putMember(clanId, { ...target, rankId });
}

/** Spec 022: editar a lista de ranks abaixo do seu (nomes, permissões, ordem, novos e apagados). */
export function editRanks(deps: ClanDeps, input: ClanActor & { ranks: readonly RankInput[] }): Promise<ClanResult> {
  return run(deps, input, async (cmd) => {
    const own = await ownClan(cmd);
    if (!('clan' in own)) return own;
    const plan = planRanks(own.clan.ranks, own.rankId, input.ranks);
    if (typeof plan === 'string') return fail(plan);
    await cmd.store.setRanks(own.clan.id, plan.ranks, plan.removed);
    await record(cmd, own.clan.id, 'RANKS', memberIds(own.clan), { action: 'CLAN_RANKS', after: { ranks: plan.ranks.ranks, removed: plan.removed } });
    return { ok: true, clanId: own.clan.id };
  });
}

function parseTexts(input: ClanTexts, max: number): ClanTexts | null {
  const out: { description?: string; motd?: string; internalText?: string } = {};
  for (const key of ['description', 'motd', 'internalText'] as const) {
    const raw = input[key];
    if (raw === undefined) continue;
    const clean = clanText(raw, max);
    if (clean === null) return null;
    out[key] = clean;
  }
  return out;
}

/** Descrição e texto interno: quem tem "editar textos"; Mensagem do Dia: quem tem "Mensagem do Dia". */
export function editClanTexts(deps: ClanDeps, input: ClanActor & ClanTexts): Promise<ClanResult> {
  const max = (deps.clanRules ?? DEFAULT_CLAN_RULES).textMax;
  return run(deps, input, async (cmd) => {
    const own = await ownClan(cmd);
    if (!('clan' in own)) return own;
    if ((input.description !== undefined || input.internalText !== undefined) && !hasPermission(own.clan.ranks, own.rankId, 'EDIT_TEXTS')) return fail('NOT_ALLOWED');
    if (input.motd !== undefined && !hasPermission(own.clan.ranks, own.rankId, 'EDIT_MOTD')) return fail('NOT_ALLOWED');
    const texts = parseTexts(input, max);
    if (!texts) return fail('INVALID_TEXT');
    await cmd.store.setClanTexts(own.clan.id, texts);
    await record(cmd, own.clan.id, 'TEXTS', memberIds(own.clan), null);
    return { ok: true, clanId: own.clan.id };
  });
}

/** Spec 022 I3: envia uma circular a todos os membros (permissão CIRCULAR); aparece no diário e na caixa (50 últimas). */
export function sendCircular(deps: ClanDeps, input: ClanActor & { body: string }): Promise<ClanResult> {
  return run(deps, input, async (cmd) => {
    const own = await ownClan(cmd);
    if (!('clan' in own)) return own;
    if (!hasPermission(own.clan.ranks, own.rankId, 'CIRCULAR')) return fail('NOT_ALLOWED');
    const body = clanText(input.body, CIRCULAR_MAX);
    if (body === null || body === '') return fail('INVALID_TEXT');
    await cmd.store.addCircular({ clanId: own.clan.id, authorId: cmd.actor.characterId, body, at: cmd.now });
    await record(cmd, own.clan.id, 'CIRCULAR', memberIds(own.clan), null);
    return { ok: true, clanId: own.clan.id };
  });
}
