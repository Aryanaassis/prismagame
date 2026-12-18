/** Missões como o servidor as manda (spec 078; Manifesto V 2.3). */
import type { Axial } from './protocol';

export type QuestTrigger = { readonly kind: 'TALK'; readonly merchantId: string } | { readonly kind: 'AREA'; readonly at: Axial; readonly radius: number };
export type QuestCondition = { readonly kind: 'SKILL'; readonly skillId: string; readonly min: number } | { readonly kind: 'QUEST'; readonly questId: string };
export type QuestObjective =
  | { readonly kind: 'FETCH'; readonly itemId: string; readonly quantity: number; readonly text?: string }
  | { readonly kind: 'KILL'; readonly creatureId: string; readonly count: number; readonly text?: string }
  | { readonly kind: 'REACH'; readonly at: Axial; readonly radius: number; readonly text?: string }
  | { readonly kind: 'TALK'; readonly merchantId: string; readonly text?: string };

export interface QuestRewards {
  readonly coins?: number;
  readonly items?: readonly { readonly itemId: string; readonly quantity: number }[];
  /** Ganho em valor armazenado (×10). */
  readonly skill?: { readonly skillId: string; readonly gain: number };
}

export interface QuestDefData {
  readonly id: string;
  readonly title: string;
  readonly intro: string;
  readonly active: boolean;
  readonly trigger: QuestTrigger;
  readonly conditions: readonly QuestCondition[];
  readonly objectives: readonly QuestObjective[];
  readonly rewards: QuestRewards;
  readonly repeatMs?: number;
  readonly window?: { readonly from: number; readonly to: number };
}

export type QuestEditData = Omit<QuestDefData, 'id'>;

export type QuestBlock = 'INACTIVE' | 'OUT_OF_WINDOW' | 'IN_PROGRESS' | 'ALREADY_DONE' | 'TOO_SOON' | 'CONDITION' | 'NOT_AT_TRIGGER';

export interface QuestViewData {
  readonly quest: QuestDefData;
  readonly block?: QuestBlock | null;
  readonly step?: number;
  readonly count?: number;
  readonly ready?: boolean;
}

export interface QuestBoardData {
  readonly available: readonly QuestViewData[];
  readonly active: readonly QuestViewData[];
  readonly done: readonly { readonly id: string; readonly title: string }[];
}
