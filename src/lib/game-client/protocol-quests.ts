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

/** Diálogos (spec 082; Manifesto V 2.3): a conversa com o Relicário como dado. */
export type DialogAction = { readonly kind: 'START_QUEST'; readonly questId: string } | { readonly kind: 'GIVE_ITEM'; readonly itemId: string; readonly quantity: number };
export interface DialogOptionData {
  readonly text: string;
  readonly next?: string;
  readonly check?: { readonly skillId: string; readonly min: number };
  readonly failNext?: string;
  readonly action?: DialogAction;
}
export interface DialogNodeData {
  readonly id: string;
  readonly text: string;
  readonly options: readonly DialogOptionData[];
}
export interface DialogDefData {
  readonly id: string;
  readonly merchantId: string;
  readonly title: string;
  readonly active: boolean;
  readonly root: string;
  readonly nodes: readonly DialogNodeData[];
}
export type DialogEditData = Omit<DialogDefData, 'id'>;
export interface DialogSummaryData {
  readonly id: string;
  readonly title: string;
  readonly merchantId: string;
}
/** A fala da vez, como o servidor a mostra ao jogador. */
export interface TalkNodeData {
  readonly dialogId: string;
  readonly nodeId: string;
  readonly text: string;
  readonly options: readonly { readonly text: string; readonly enabled: boolean; readonly need?: { readonly skillId: string; readonly min: number }; readonly goesOn: boolean }[];
}
export interface TalkResultData {
  readonly node: TalkNodeData | null;
  readonly gave?: { readonly itemId: string; readonly quantity: number };
  readonly started?: string;
  readonly failed?: true;
}
