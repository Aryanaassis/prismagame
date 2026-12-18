/** Adaptador em memória das missões (spec 078). */
import type { QuestStore } from '../../application/quest-ports';
import type { QuestDef, QuestProgress } from '../../domain/quests';

export interface QuestState {
  defs: Record<string, QuestDef>;
  progress: Record<string, Record<string, QuestProgress>>;
}

export const emptyQuestState = (defs: readonly QuestDef[] = []): QuestState => ({ defs: Object.fromEntries(defs.map((d) => [d.id, structuredClone(d)])), progress: {} });

export function createMemoryQuestStore(holder: { quests: QuestState; characters: Record<string, unknown> }): QuestStore {
  const s = () => holder.quests;
  return {
    async list() { return Object.values(s().defs).map((d) => structuredClone(d)).sort((a, b) => a.id.localeCompare(b.id)); },
    async get(id) { const d = s().defs[id]; return d ? structuredClone(d) : null; },
    async put(def) { s().defs[def.id] = structuredClone(def); },
    async progressOf(id) { return Object.values(s().progress[id] ?? {}).map((p) => ({ ...p })).sort((a, b) => a.questId.localeCompare(b.questId)); },
    async lockProgress(id, questId) { const p = s().progress[id]?.[questId]; return p ? { ...p } : null; },
    async putProgress(id, p) {
      if (!holder.characters[id]) throw new Error(`personagem inexistente: ${id}`);
      if (!s().defs[p.questId]) throw new Error(`missão inexistente: ${p.questId}`);
      (s().progress[id] ??= {})[p.questId] = { ...p };
    },
    async dropProgress(id, questId) { delete s().progress[id]?.[questId]; },
    async countInProgress(questId) { return Object.values(s().progress).filter((m) => m[questId] && m[questId]!.completedAt === null).length; },
  };
}
