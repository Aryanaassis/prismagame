/** O Painel do Guardião e o Cetro da Justiça como o servidor os manda (spec 083; Manifesto V 1.1 e 1.3). */
import type { Axial } from './protocol';

export type SanctionKind = 'MUTE' | 'FREEZE' | 'JAIL';

export interface SanctionsData {
  readonly mutedUntil?: number;
  readonly frozenUntil?: number;
  readonly jailedUntil?: number;
}

export interface CharacterBriefData {
  readonly id: string;
  readonly name: string;
  readonly playerId: string;
  readonly level: number;
  readonly position: Axial;
  readonly coins: number;
  readonly online: boolean;
}

export interface ReportData {
  readonly id: number;
  readonly reporterName: string;
  readonly targetId: string;
  readonly targetName: string;
  readonly reason: string;
  readonly createdAt: number;
}

export interface DashboardData {
  readonly world: {
    readonly charactersOnline: number;
    readonly registrations24h: number;
    readonly activeCharacters24h: number;
    readonly moneySupply: number;
    readonly trades24h: { readonly count: number; readonly volume: number };
    readonly flows24h: readonly { readonly reason: string; readonly in: number; readonly out: number }[];
    readonly openReports: number;
  };
  readonly runtime: {
    readonly connections: number;
    readonly cpuPercent: number;
    readonly rssMb: number;
    readonly heapMb: number;
    readonly loopDelayMs: number;
    readonly latency: { readonly avgMs: number; readonly p95Ms: number; readonly requests: number };
  } | null;
  readonly alerts: readonly { readonly level: 'red' | 'amber'; readonly text: string }[];
  readonly reports: readonly ReportData[];
}

export interface InspectionData {
  readonly character: CharacterBriefData;
  readonly sanctions: SanctionsData;
  readonly events: readonly { readonly type: string; readonly at: number }[];
  readonly acts: readonly { readonly action: string; readonly at: number }[];
}

/** Uma intervenção do Cetro: o nome digitado é a segunda confirmação. */
export type Intervention =
  | { readonly kind: 'sanction'; readonly sanction: SanctionKind; readonly minutes: number; readonly reason: string; readonly confirm: string }
  | { readonly kind: 'lift'; readonly sanction: SanctionKind }
  | { readonly kind: 'summon'; readonly to: string; readonly confirm: string }
  | { readonly kind: 'kick' | 'ban' | 'unban'; readonly confirm: string; readonly reason?: string };
