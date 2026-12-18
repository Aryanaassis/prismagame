/** Porta das missões (spec 078): definições do Guardião e progresso de cada personagem, na mesma transação. */
import type { DialogDef } from '../domain/dialogs';
import type { QuestDef, QuestProgress } from '../domain/quests';

export interface QuestStore {
  list(): Promise<QuestDef[]>;
  /** Lê e trava a definição. */
  get(questId: string): Promise<QuestDef | null>;
  put(def: QuestDef, at: number): Promise<void>;
  progressOf(characterId: string): Promise<QuestProgress[]>;
  /** Lê e trava o progresso de uma missão. */
  lockProgress(characterId: string, questId: string): Promise<QuestProgress | null>;
  putProgress(characterId: string, progress: QuestProgress): Promise<void>;
  dropProgress(characterId: string, questId: string): Promise<void>;
  /** Missões em curso desta definição, para o editor avisar. */
  countInProgress(questId: string): Promise<number>;
  /** Diálogos (spec 082): definições do Guardião. */
  listDialogs(): Promise<DialogDef[]>;
  getDialog(dialogId: string): Promise<DialogDef | null>;
  putDialog(def: DialogDef, at: number): Promise<void>;
  /** O presente da resposta já foi dado a este personagem? (o personagem travado serializa a conversa) */
  hasGift(characterId: string, dialogId: string, key: string): Promise<boolean>;
  /** Marca o presente como dado (spec 082 FR-003). */
  markGift(characterId: string, dialogId: string, key: string, at: number): Promise<void>;
}
