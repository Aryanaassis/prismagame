/**
 * Tela de Clã (spec 021; Manifesto III 2.4): textos e botões de cada linha de membro. A tabela de permissões é a do
 * servidor (domain/clan.ts mayAct); aqui é só dica para mostrar os botões certos, o servidor confere.
 */
import type { ClanMemberView, ClanRank } from './protocol';

export const RANK_LABEL: Readonly<Record<ClanRank, string>> = { LEADER: 'Líder', OFFICER: 'Oficial', MEMBER: 'Membro' };

export type MemberAction = 'PROMOTE' | 'DEMOTE' | 'KICK' | 'TRANSFER';

export const ACTION_LABEL: Readonly<Record<MemberAction, string>> = { PROMOTE: 'Promover', DEMOTE: 'Rebaixar', KICK: 'Expulsar', TRANSFER: 'Passar liderança' };

/** Os botões ao lado de um membro, conforme o rank de quem vê; ninguém age sobre si mesmo. */
export function memberActions(viewer: ClanRank | null, me: string, member: ClanMemberView): MemberAction[] {
  if (member.characterId === me || member.rank === 'LEADER') return [];
  if (viewer === 'OFFICER') return member.rank === 'MEMBER' ? ['KICK'] : [];
  if (viewer !== 'LEADER') return [];
  return [member.rank === 'MEMBER' ? 'PROMOTE' : 'DEMOTE', 'KICK', 'TRANSFER'];
}

/** Online, Ocupado (numa ação) ou Offline. */
export function memberStatus(member: ClanMemberView): string {
  if (!member.isOnline) return 'Offline';
  return member.busy ? 'Ocupado' : 'Online';
}

export function joinedText(at: number): string {
  return new Date(at).toLocaleDateString('pt-BR', { timeZone: 'UTC' });
}

export const canInvite = (rank: ClanRank | null) => rank === 'LEADER' || rank === 'OFFICER';
export const canEditMotd = canInvite;
export const canEditDescription = (rank: ClanRank | null) => rank === 'LEADER';

/** O diário (spec 021): uma linha por mudança no clã. */
export const CLAN_CHANGE_TEXT: Readonly<Record<string, string>> = {
  FOUNDED: 'Você fundou um clã',
  INVITED: 'Clã: novo convite',
  INVITE_CANCELLED: 'Clã: convite cancelado',
  INVITE_DECLINED: 'Clã: convite recusado',
  JOINED: 'Clã: novo membro',
  LEFT: 'Clã: alguém saiu',
  KICK: 'Clã: um membro foi expulso',
  PROMOTE: 'Clã: um membro virou Oficial',
  DEMOTE: 'Clã: um Oficial virou Membro',
  TRANSFER: 'Clã: nova liderança',
  TEXTS: 'Clã: mensagem atualizada',
  DISSOLVED: 'O clã se desfez',
};
