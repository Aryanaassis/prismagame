/** Adaptador PostgreSQL das missões (spec 078). */
import type { QuestStore } from '../../application/quest-ports';
import type { QuestDef, QuestProgress } from '../../domain/quests';
import type { SqlTx } from './sql';

interface ProgressRow { quest_id: string; step: number; kills: number; started_at: string; completed_at: string | null; times_done: number }

const toProgress = (r: ProgressRow): QuestProgress => ({ questId: r.quest_id, step: r.step, count: r.kills, startedAt: Number(r.started_at), completedAt: r.completed_at === null ? null : Number(r.completed_at), timesDone: r.times_done });

/** Grava a missão do conteúdo só se ela ainda não existe: a edição do Guardião nunca é sobrescrita (spec 078 FR-005). */
export async function seedQuestRow(tx: SqlTx, def: QuestDef): Promise<void> {
  await tx.query('INSERT INTO quests (id, def) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING', [def.id, JSON.stringify(def)]);
}

export function createPgQuestStore(tx: SqlTx): QuestStore {
  return {
    async list() {
      const { rows } = await tx.query<{ def: QuestDef }>('SELECT def FROM quests ORDER BY id');
      return rows.map((r) => r.def);
    },
    async get(id) {
      const { rows } = await tx.query<{ def: QuestDef }>('SELECT def FROM quests WHERE id = $1 FOR UPDATE', [id]);
      return rows[0]?.def ?? null;
    },
    async put(def, at) {
      await tx.query('INSERT INTO quests (id, def, updated_at) VALUES ($1, $2, $3) ON CONFLICT (id) DO UPDATE SET def = EXCLUDED.def, updated_at = EXCLUDED.updated_at', [def.id, JSON.stringify(def), at]);
    },
    async progressOf(id) {
      const { rows } = await tx.query<ProgressRow>('SELECT * FROM character_quests WHERE character_id = $1 ORDER BY quest_id', [id]);
      return rows.map(toProgress);
    },
    async lockProgress(id, questId) {
      const { rows } = await tx.query<ProgressRow>('SELECT * FROM character_quests WHERE character_id = $1 AND quest_id = $2 FOR UPDATE', [id, questId]);
      return rows[0] ? toProgress(rows[0]) : null;
    },
    async putProgress(id, p) {
      await tx.query(
        `INSERT INTO character_quests (character_id, quest_id, step, kills, started_at, completed_at, times_done) VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (character_id, quest_id) DO UPDATE SET step = EXCLUDED.step, kills = EXCLUDED.kills, started_at = EXCLUDED.started_at, completed_at = EXCLUDED.completed_at, times_done = EXCLUDED.times_done`,
        [id, p.questId, p.step, p.count, p.startedAt, p.completedAt, p.timesDone],
      );
    },
    async dropProgress(id, questId) { await tx.query('DELETE FROM character_quests WHERE character_id = $1 AND quest_id = $2', [id, questId]); },
    async countInProgress(questId) {
      const { rows } = await tx.query<{ n: string }>('SELECT count(*) AS n FROM character_quests WHERE quest_id = $1 AND completed_at IS NULL', [questId]);
      return Number(rows[0]!.n);
    },
  };
}
