/**
 * Tela de Clã (specs 021 e 022; Manifesto III 2.4): textos e ações de cada membro. As regras espelham o servidor
 * (domain/clan.ts: permissões em bits e hierarquia pela ordem dos ranks); aqui é só para mostrar as ações certas, o
 * servidor confere.
 */
import type { ClanMemberView, ClanRankDef } from './protocol';

/** A mesma ordem de bits do servidor (domain/clan.ts CLAN_PERMISSIONS). */
export const CLAN_PERMISSIONS = ['INVITE', 'ACCEPT_APPLICATIONS', 'KICK', 'EDIT_MOTD', 'EDIT_TEXTS', 'CIRCULAR', 'DIPLOMACY', 'MANAGE_RANKS', 'TREASURY'] as const;
export type ClanPermission = (typeof CLAN_PERMISSIONS)[number];
export const permissionBit = (p: ClanPermission): number => 1 << CLAN_PERMISSIONS.indexOf(p);

export const PERMISSION_LABEL: Readonly<Record<ClanPermission, string>> = {
  INVITE: 'Convidar',
  ACCEPT_APPLICATIONS: 'Aceitar candidaturas',
  KICK: 'Expulsar',
  EDIT_MOTD: 'Mensagem do Dia',
  EDIT_TEXTS: 'Editar descrição',
  CIRCULAR: 'Mandar circular',
  DIPLOMACY: 'Diplomacia',
  MANAGE_RANKS: 'Gerir ranks',
  TREASURY: 'Sacar da tesouraria',
};

export const FOUNDER_RANK = 0;
export const MAX_RANKS = 10;

/** A hierarquia do clã e o rank de quem vê (null fora do clã). */
export interface RankContext {
  readonly ranks: readonly ClanRankDef[];
  readonly viewer: number | null;
}

export const rankPosition = (ranks: readonly ClanRankDef[], id: number): number => {
  const at = ranks.findIndex((r) => r.id === id);
  return at < 0 ? ranks.length : at;
};

export const rankName = (ranks: readonly ClanRankDef[], id: number): string => ranks.find((r) => r.id === id)?.name ?? '—';

/** O Fundador tem tudo; o resto, os bits do rank. */
export function can(ctx: RankContext, p: ClanPermission): boolean {
  if (ctx.viewer === null) return false;
  if (ctx.viewer === FOUNDER_RANK) return true;
  return ((ctx.ranks.find((r) => r.id === ctx.viewer)?.perms ?? 0) & permissionBit(p)) !== 0;
}

const above = (ctx: RankContext, target: number) => ctx.viewer !== null && rankPosition(ctx.ranks, ctx.viewer) < rankPosition(ctx.ranks, target);

/** Uma linha do menu de um membro: expulsar, passar a liderança ou dar um dos ranks permitidos. */
export type MemberMenuItem = { readonly action: 'KICK' | 'TRANSFER'; readonly label: string } | { readonly action: 'SET_RANK'; readonly rankId: number; readonly label: string };

/** As ações sobre um membro, conforme as permissões e a hierarquia de quem vê; ninguém age sobre si mesmo. */
export function memberMenu(ctx: RankContext, me: string, member: ClanMemberView): MemberMenuItem[] {
  if (member.characterId === me || ctx.viewer === null) return [];
  const items: MemberMenuItem[] = [];
  if (can(ctx, 'MANAGE_RANKS') && above(ctx, member.rankId)) {
    for (const r of ctx.ranks) if (r.id !== FOUNDER_RANK && r.id !== member.rankId && above(ctx, r.id)) items.push({ action: 'SET_RANK', rankId: r.id, label: `Tornar ${r.name}` });
  }
  if (can(ctx, 'KICK') && above(ctx, member.rankId)) items.push({ action: 'KICK', label: 'Expulsar' });
  if (ctx.viewer === FOUNDER_RANK) items.push({ action: 'TRANSFER', label: 'Passar liderança' });
  return items;
}

/** Os ranks que quem vê pode editar: os abaixo do seu (e só com "gerir ranks"). */
export function editableRanks(ctx: RankContext): ClanRankDef[] {
  if (ctx.viewer === null || !can(ctx, 'MANAGE_RANKS')) return [];
  return ctx.ranks.slice(rankPosition(ctx.ranks, ctx.viewer) + 1);
}

/** As permissões que quem vê pode dar (as que ele tem). */
export const grantable = (ctx: RankContext): ClanPermission[] => CLAN_PERMISSIONS.filter((p) => can(ctx, p));

/** Online, Ocupado (numa ação) ou Offline. */
export function memberStatus(member: ClanMemberView): string {
  if (!member.isOnline) return 'Offline';
  return member.busy ? 'Ocupado' : 'Online';
}

export function joinedText(at: number): string {
  return new Date(at).toLocaleDateString('pt-BR', { timeZone: 'UTC' });
}

/** O diário (specs 021 e 022): uma linha por mudança no clã. */
export const CLAN_CHANGE_TEXT: Readonly<Record<string, string>> = {
  FOUNDED: 'Você fundou um clã',
  INVITED: 'Clã: novo convite',
  INVITE_CANCELLED: 'Clã: convite cancelado',
  INVITE_DECLINED: 'Clã: convite recusado',
  JOINED: 'Clã: novo membro',
  LEFT: 'Clã: alguém saiu',
  KICK: 'Clã: um membro foi expulso',
  SET_RANK: 'Clã: um membro mudou de rank',
  TRANSFER: 'Clã: nova liderança',
  RANKS: 'Clã: os ranks mudaram',
  TEXTS: 'Clã: mensagem atualizada',
  APPLIED: 'Clã: nova candidatura',
  APPLICATION_WITHDRAWN: 'Clã: candidatura retirada',
  APPLICATION_DECLINED: 'Clã: candidatura recusada',
  RECRUITING_OPEN: 'Clã: aberto a candidaturas',
  RECRUITING_CLOSED: 'Clã: fechado a candidaturas',
  CIRCULAR: 'Clã: nova circular',
  TREASURY_DEPOSIT: 'Clã: depósito na tesouraria',
  TREASURY_WITHDRAW: 'Clã: saque da tesouraria',
  UPKEEP_PAID: 'Clã: manutenção semanal paga',
  UPKEEP_ARREARS: 'Clã: manutenção em atraso',
  DIPLOMACY: 'Clã: diplomacia atualizada',
  DISSOLVED: 'O clã se desfez',
};
