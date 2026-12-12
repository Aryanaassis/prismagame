/** Adaptador PostgreSQL do Sistema de Magias (spec 046; migração 042_magic_system.sql). */
import type { ActiveStatDrain, MagicProfile, MagicStore } from '../../application/magic-ports';
import type { DrainStat } from '../../domain/magic';
import type { SqlDatabase, SqlTx } from './sql';

async function readProfile(tx: SqlTx, characterId: string, now: number): Promise<MagicProfile> {
  const g = await tx.query<{ grimoire_id: string }>('SELECT grimoire_id FROM character_grimoires WHERE character_id = $1 ORDER BY grimoire_id', [characterId]);
  const t = await tx.query<{ tome_id: string }>('SELECT tome_id FROM character_tomes WHERE character_id = $1 ORDER BY tome_id', [characterId]);
  const s = await tx.query<{ spell_id: string; skill_value: number }>('SELECT spell_id, skill_value FROM character_spells WHERE character_id = $1 ORDER BY spell_id', [characterId]);
  const d = await tx.query<{ id: string; stat: DrainStat; amount: number; expires_at: string | null }>(
    'SELECT id, stat, amount, expires_at FROM character_stat_drains WHERE character_id = $1 AND (expires_at IS NULL OR expires_at > $2) ORDER BY created_at',
    [characterId, now],
  );
  const spellSkills: Record<string, number> = {};
  for (const r of s.rows) spellSkills[r.spell_id] = Number(r.skill_value);
  return {
    grimoires: g.rows.map((r) => r.grimoire_id),
    tomes: t.rows.map((r) => r.tome_id),
    spells: s.rows.map((r) => r.spell_id),
    spellSkills,
    drains: d.rows.map((r) => ({ id: r.id, stat: r.stat, amount: Number(r.amount), expiresAt: r.expires_at === null ? null : Number(r.expires_at) })),
  };
}

async function insertSpells(tx: SqlTx, characterId: string, spellIds: readonly string[], now: number): Promise<void> {
  for (const sid of spellIds) {
    await tx.query('INSERT INTO character_spells (character_id, spell_id, unlocked_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [characterId, sid, now]);
  }
}

export function createPgMagicStore(db: SqlDatabase): MagicStore {
  return {
    getProfile: (characterId, now) => db.transaction((tx) => readProfile(tx, characterId, now)),
    unlockGrimoire: (characterId, grimoireId, spellIds, now) =>
      db.transaction(async (tx) => {
        await tx.query('INSERT INTO character_grimoires (character_id, grimoire_id, unlocked_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [characterId, grimoireId, now]);
        await insertSpells(tx, characterId, spellIds, now);
      }),
    unlockTome: (characterId, tomeId, spellIds, now) =>
      db.transaction(async (tx) => {
        await tx.query('INSERT INTO character_tomes (character_id, tome_id, unlocked_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [characterId, tomeId, now]);
        await insertSpells(tx, characterId, spellIds, now);
      }),
    unlockSpells: (characterId, spellIds, now) => db.transaction((tx) => insertSpells(tx, characterId, spellIds, now)),
    setSpellSkill: (characterId, spellId, value) =>
      db.transaction(async (tx) => {
        await tx.query('UPDATE character_spells SET skill_value = $3 WHERE character_id = $1 AND spell_id = $2', [characterId, spellId, value]);
      }),
    addStatDrain: (characterId, drain: ActiveStatDrain, now) =>
      db.transaction(async (tx) => {
        await tx.query(
          'INSERT INTO character_stat_drains (id, character_id, stat, amount, expires_at, created_at) VALUES ($1, $2, $3, $4, $5, $6)',
          [drain.id, characterId, drain.stat, drain.amount, drain.expiresAt, now],
        );
      }),
  };
}
