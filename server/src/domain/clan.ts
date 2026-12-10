/**
 * Clãs básicos (spec 021; Manifesto II 1.6, III 2.4, VI Fase II): nome e tag únicos, um clã por personagem, três ranks
 * e a tabela de quem pode o quê. Regras puras; os casos de uso só leem o banco e aplicam.
 */
import { characterNameKey, characterNameSkeleton, normalizeCharacterName, validateCharacterName } from './identity';

export type ClanRank = 'LEADER' | 'OFFICER' | 'MEMBER';

export interface ClanRules {
  /** Taxa de fundação: sumidouro de moeda (DEC-82). */
  readonly foundCost: number;
  readonly maxInvites: number;
  /** Tamanho máximo da descrição pública e da Mensagem do Dia. */
  readonly textMax: number;
}

export const DEFAULT_CLAN_RULES: ClanRules = { foundCost: 100, maxInvites: 20, textMax: 500 };

export type ClanRejection =
  | 'ALREADY_IN_CLAN'
  | 'NOT_IN_CLAN'
  | 'INVALID_NAME'
  | 'INVALID_TAG'
  | 'INVALID_TEXT'
  | 'NAME_TAKEN'
  | 'TAG_TAKEN'
  | 'NOT_ENOUGH_COINS'
  | 'NOT_ALLOWED'
  | 'TARGET_NOT_FOUND'
  | 'TARGET_IN_CLAN'
  | 'ALREADY_INVITED'
  | 'TOO_MANY_INVITES'
  | 'NO_INVITE'
  | 'LEADER_MUST_TRANSFER';

export interface ClanIdentity {
  readonly name: string;
  readonly nameKey: string;
  readonly nameSkeleton: string;
  readonly tag: string;
}

const TAG = /^[A-Z0-9]{2,5}$/;

/** Nome com as regras do nome de personagem; tag de 2 a 5 caracteres A–Z e 0–9, guardada em maiúsculas. */
export function clanIdentity(rawName: string, rawTag: string): ClanIdentity | 'INVALID_NAME' | 'INVALID_TAG' {
  const name = normalizeCharacterName(rawName.trim());
  if (!validateCharacterName(name)) return 'INVALID_NAME';
  const tag = rawTag.trim().toUpperCase();
  if (!TAG.test(tag)) return 'INVALID_TAG';
  return { name, nameKey: characterNameKey(name), nameSkeleton: characterNameSkeleton(name), tag };
}

/** Texto livre (descrição, Mensagem do Dia): aparado, até `max` caracteres; vazio vale (apaga). */
export function clanText(raw: string, max: number): string | null {
  const text = raw.trim();
  return [...text].length <= max ? text : null;
}

export type ClanAction = 'INVITE' | 'KICK' | 'PROMOTE' | 'DEMOTE' | 'TRANSFER' | 'EDIT_DESCRIPTION' | 'EDIT_MOTD';

/**
 * FR-001: quem pode o quê. `target` é o rank do alvo (só nas ações sobre um membro); ninguém age sobre si mesmo.
 * Líder: tudo. Oficial: convida, expulsa Membros e edita a Mensagem do Dia. Membro: nada.
 */
export function mayAct(action: ClanAction, actor: ClanRank, target: ClanRank | null = null): boolean {
  switch (action) {
    case 'INVITE':
    case 'EDIT_MOTD':
      return actor !== 'MEMBER';
    case 'EDIT_DESCRIPTION':
      return actor === 'LEADER';
    case 'KICK':
      return (actor === 'LEADER' && target !== null && target !== 'LEADER') || (actor === 'OFFICER' && target === 'MEMBER');
    case 'PROMOTE':
      return actor === 'LEADER' && target === 'MEMBER';
    case 'DEMOTE':
      return actor === 'LEADER' && target === 'OFFICER';
    case 'TRANSFER':
      return actor === 'LEADER' && target !== null && target !== 'LEADER';
  }
}

/** Sair: qualquer um, menos o Líder com outros membros (passa a liderança antes). O último a sair desfaz o clã. */
export function leaveOutcome(rank: ClanRank, members: number): 'LEAVE' | 'DISSOLVE' | 'LEADER_MUST_TRANSFER' {
  if (members <= 1) return 'DISSOLVE';
  return rank === 'LEADER' ? 'LEADER_MUST_TRANSFER' : 'LEAVE';
}
