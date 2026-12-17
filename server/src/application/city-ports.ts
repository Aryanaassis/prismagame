/** Porta de persistência de Cidades, Eleições e Políticas do Prefeito (spec 032; Manifesto IV 4.2). */
import type { CityPolicy, CityRecord } from '../domain/city';
import type { Axial } from '../domain/hex';

export interface CityBoard extends CityRecord {
  readonly mayorName: string | null;
  readonly candidates: readonly { readonly characterId: string; readonly name: string }[];
}

export interface CityStore {
  insertCity(city: CityRecord): Promise<'OK' | 'NAME_TAKEN'>;
  lockCity(cityId: string): Promise<CityRecord | null>;
  listCities(): Promise<CityRecord[]>;
  /** As cidades com o nome do Prefeito e os candidatos da eleição em curso, por nome (o que o jogador precisa para votar). */
  listCityBoards(): Promise<CityBoard[]>;
  /** Verifica se o personagem (ou seu clã, ou qualquer personagem da conta) possui ao menos 1 hex no raio da cidade. */
  hasPropertyInCity(who: { readonly characterId?: string; readonly playerId?: string }, center: Axial, radius: number): Promise<boolean>;
  addCandidate(cityId: string, cycle: number, characterId: string, at: number): Promise<'OK' | 'ALREADY_CANDIDATE'>;
  isCandidate(cityId: string, cycle: number, characterId: string): Promise<boolean>;
  /** 1 voto por conta Player (Manifesto IV 4.2). */
  castVote(cityId: string, cycle: number, playerId: string, candidateId: string, at: number): Promise<'OK' | 'ALREADY_VOTED'>;
  tallyVotes(cityId: string, cycle: number): Promise<{ readonly candidateId: string; readonly votes: number }[]>;
  setPolicy(cityId: string, policy: CityPolicy, center: Axial, radius: number): Promise<void>;
  /** Cidades cuja eleição já venceu (spec 058 FR-001). */
  listCitiesDueElection(now: number, limit: number): Promise<string[]>;
  advanceElection(cityId: string, mayor: { readonly mayorId: string | null; readonly elected: boolean }, nextCycle: number, nextEndsAt: number): Promise<void>;
}
