import { attackCharacter, type AttackCharacterDeps } from '../../src/application/pvp';
import { answerInvite, foundClan, inviteToClan } from '../../src/application/clans';
import { acceptRelation, proposeRelation } from '../../src/application/clan-diplomacy';
import type { CombatContent } from '../../src/domain/game-content';
import { seededRng } from '../../src/domain/random';
import { buildWorld, characterSeed } from '../support/world';

const COMBAT_CFG: CombatContent = { attackSkillId: 'combat', defenseSkillId: 'defense' };
const SPAWN = { q: 0, r: 0 };
const as = (id: string) => ({ playerId: `player-of-${id}`, characterId: id });

function world(opts: {
  c1Skill?: number;
  c2Skill?: number;
  c2Health?: number;
  c2Coins?: number;
  sanctuary?: boolean;
} = {}) {
  const w = buildWorld({
    tiles: [
      { coord: SPAWN, level: 0, terrain: 'FOREST', object: null, resources: {} },
      { coord: { q: 10, r: 0 }, level: 0, terrain: 'PLAINS', object: null, resources: {}, ...(opts.sanctuary ? { sanctuary: true } : {}) },
      { coord: { q: 11, r: 0 }, level: 0, terrain: 'PLAINS', object: null, resources: {} },
    ],
    items: {
      spear: { name: 'Lança', weightGrams: 1000, weaponDamage: 20, weaponAttribute: 'strength' },
      wood: { name: 'Madeira', weightGrams: 500 },
    },
    characters: [
      characterSeed('c1', {
        position: { q: 10, r: 0 },
        skills: [{ skillId: 'combat', value: opts.c1Skill ?? 600, isLocked: false }],
        coins: 200,
        inventory: { spear: 1 },
      }),
      characterSeed('c2', {
        position: { q: 11, r: 0 },
        skills: [{ skillId: 'defense', value: opts.c2Skill ?? 600, isLocked: false }],
        health: { current: opts.c2Health ?? 100, max: 100, updatedAt: 10_000 },
        coins: opts.c2Coins ?? 200,
      }),
    ],
  });
  let now = 10_000;
  let seq = 0;
  const pvpDeps: AttackCharacterDeps = {
    uow: w.uow,
    clock: { now: () => now },
    ids: { newId: () => `pvp-${++seq}` },
    rng: { next: () => 0.01 },
    combat: COMBAT_CFG,
    spawn: SPAWN,
  };
  return { ...w, pvpDeps, setNow: (t: number) => { now = t; } };
}

describe('attackCharacter (spec 029; Manifesto IV Art. 1)', () => {
  it('aplica golpe, impõe recarga de 2 s e emite PVP_HIT para ambos os jogadores', async () => {
    const w = world();
    const res = await attackCharacter(w.pvpDeps, { ...as('c1'), targetCharacterId: 'c2' });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.hit).toBe(true);
    expect(res.damage).toBe(21); // 20 * (1 + 10/200) = 21
    expect(res.defenderHealthAfter).toBe(79);
    expect(res.interrupted).toBe(false);

    // Recarga de 2.000 ms (Manifesto IV 1.2)
    w.setNow(11_500);
    expect(await attackCharacter(w.pvpDeps, { ...as('c1'), targetCharacterId: 'c2' })).toEqual({ ok: false, reason: 'PVP_COOLDOWN' });

    const events = w.uow.snapshot().events.filter((e) => e.type === 'PVP_HIT');
    expect(events.map((e) => e.characterId)).toEqual(['c1', 'c2']);
  });

  it('Manifesto IV 1.4 Regras 1 e 2: interrompe ação CRAFT ativa e devolve apenas 50% dos insumos', async () => {
    const w = world();
    const jobId = 'job-craft-1';
    await w.uow.run(async (s) => {
      await s.insertJob({
        id: jobId,
        characterId: 'c2',
        type: 'CRAFT',
        resourceId: null,
        target: { q: 11, r: 0 },
        status: 'PENDING',
        createdAt: 9_000,
        completesAt: 20_000,
        craft: {
          recipe: { id: 'r1', name: 'Teste', skillId: 'crafting', difficulty: 0, minSkill: 0, outputItemId: 'spear', outputQuantity: 1, baseTimeMs: 5000, inputs: {}, requiredToolTag: null, gainChance: 0, gainAmount: 0 },
          consumed: [{ itemId: 'wood', quality: 'COMMON', quantity: 5 }],
        },
      });
      await s.setCharacterBusy('c2', jobId);
    });

    const res = await attackCharacter(w.pvpDeps, { ...as('c1'), targetCharacterId: 'c2' });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.interrupted).toBe(true);

    const snap = w.uow.snapshot();
    expect(snap.characters.c2?.busyJobId).toBeNull();
    expect(snap.jobs[jobId]?.status).toBe('CANCELLED');
    // Devolve floor(5 / 2) = 2 madeiras
    expect(snap.inventories.c2?.wood).toBe(2);
    expect(snap.events.some((e) => e.type === 'ACTION_CANCELLED' && e.characterId === 'c2' && e.payload.reason === 'PVP_INTERRUPTED')).toBe(true);
  });

  it('derrota em PvP realoca ao spawn com vida 1 e transfere 10% das moedas pelo livro-razão (conservação)', async () => {
    const w = world({ c2Health: 15, c2Coins: 75 });
    const res = await attackCharacter(w.pvpDeps, { ...as('c1'), targetCharacterId: 'c2' });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.defeated).toBe(true);
    expect(res.defenderHealthAfter).toBe(1);
    expect(res.coinLoot).toBe(7); // floor(75 * 0.1)

    const snap = w.uow.snapshot();
    expect(snap.characters.c2?.position).toEqual(SPAWN);
    expect(snap.characters.c2?.health.current).toBe(1);
    expect(snap.characters.c2?.coins).toBe(68);
    expect(snap.characters.c1?.coins).toBe(207);
    const pvpLedger = snap.ledger.filter((l) => l.reason === 'PVP_LOOT');
    expect(pvpLedger.reduce((sum, l) => sum + l.delta, 0)).toBe(0);
  });

  it('bloqueia Santuário, novato, mesmo clã, clã Aliado, auto-ataque e dono errado', async () => {
    const sanc = world({ sanctuary: true });
    expect(await attackCharacter(sanc.pvpDeps, { ...as('c1'), targetCharacterId: 'c2' })).toEqual({ ok: false, reason: 'IN_SANCTUARY' });

    const novice = world({ c2Skill: 100 });
    expect(await attackCharacter(novice.pvpDeps, { ...as('c1'), targetCharacterId: 'c2' })).toEqual({ ok: false, reason: 'NOVICE_PROTECTED' });

    const normal = world();
    expect(await attackCharacter(normal.pvpDeps, { ...as('c1'), targetCharacterId: 'c1' })).toEqual({ ok: false, reason: 'CANNOT_ATTACK_SELF' });
    expect(await attackCharacter(normal.pvpDeps, { playerId: 'player-of-c2', characterId: 'c1', targetCharacterId: 'c2' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await attackCharacter(normal.pvpDeps, { ...as('c1'), targetCharacterId: 'missing' })).toEqual({ ok: false, reason: 'TARGET_NOT_FOUND' });

    // Mesmo clã bloqueado
    const founded = await foundClan(normal.deps, { ...as('c1'), name: 'Orla', tag: 'ORL' });
    if (!founded.ok || !founded.clanId) throw new Error('expected clan');
    await inviteToClan(normal.deps, { ...as('c1'), targetName: 'C2' });
    await answerInvite(normal.deps, { ...as('c2'), clanId: founded.clanId, accept: true });
    expect(await attackCharacter(normal.pvpDeps, { ...as('c1'), targetCharacterId: 'c2' })).toEqual({ ok: false, reason: 'SAME_CLAN' });

    // Clã Aliado bloqueado
    const allied = world();
    const k1 = await foundClan(allied.deps, { ...as('c1'), name: 'Orla', tag: 'ORL' });
    const k2 = await foundClan(allied.deps, { ...as('c2'), name: 'Serra', tag: 'SER' });
    if (!k1.ok || !k1.clanId || !k2.ok || !k2.clanId) throw new Error('expected clans');
    await proposeRelation(allied.deps, { ...as('c1'), targetClanId: k2.clanId, kind: 'ALLY' });
    await acceptRelation(allied.deps, { ...as('c2'), targetClanId: k1.clanId });
    expect(await attackCharacter(allied.pvpDeps, { ...as('c1'), targetCharacterId: 'c2' })).toEqual({ ok: false, reason: 'ALLY_PROTECTED' });
  });

  it('SC-002: ataques simultâneos mútuos completam sem deadlock', async () => {
    const w = world();
    const depsWithRng = { ...w.pvpDeps, rng: seededRng(42) };
    const [r1, r2] = await Promise.all([
      attackCharacter(depsWithRng, { ...as('c1'), targetCharacterId: 'c2' }),
      attackCharacter(depsWithRng, { ...as('c2'), targetCharacterId: 'c1' }),
    ]);
    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
  });
});

describe('PvP: casos de borda (spec 029)', () => {
  it('personagem e alvo inexistentes, dono errado; atacar de trás para frente trava na mesma ordem', async () => {
    const w = world();
    expect(await attackCharacter(w.pvpDeps, { playerId: 'x', characterId: 'ninguem', targetCharacterId: 'c2' })).toEqual({ ok: false, reason: 'CHARACTER_NOT_FOUND' });
    expect(await attackCharacter(w.pvpDeps, { playerId: 'player-of-c2', characterId: 'c1', targetCharacterId: 'c2' })).toEqual({ ok: false, reason: 'FORBIDDEN' });
    expect(await attackCharacter(w.pvpDeps, { ...as('c1'), targetCharacterId: 'ninguem' })).toEqual({ ok: false, reason: 'TARGET_NOT_FOUND' });
    // c2 ataca c1: o alvo vem antes na ordem das coordenadas
    expect(await attackCharacter(w.pvpDeps, { ...as('c2'), targetCharacterId: 'c1' })).toMatchObject({ ok: true });
  });

  it('no mesmo hexágono o Santuário vale para os dois; alvo sem moedas cai sem saque', async () => {
    const w = world({ c2Health: 1, c2Coins: 0 });
    await w.uow.run((s) => s.moveCharacter('c2', { q: 10, r: 0 }, 0));
    const res = await attackCharacter(w.pvpDeps, { ...as('c1'), targetCharacterId: 'c2' });
    expect(res).toMatchObject({ ok: true, defeated: true, coinLoot: 0 });
    expect(w.uow.snapshot().characters.c2?.position).toEqual(SPAWN);
    const safe = world({ sanctuary: true });
    await safe.uow.run((s) => s.moveCharacter('c2', { q: 10, r: 0 }, 0));
    expect(await attackCharacter(safe.pvpDeps, { ...as('c1'), targetCharacterId: 'c2' })).toMatchObject({ ok: false });
  });

  it('o job do alvo que já acabou não é interrompido', async () => {
    const w = world();
    await w.uow.run(async (s) => {
      await s.insertJob({ id: 'jx', characterId: 'c2', type: 'GATHER', resourceId: 'wood', target: { q: 11, r: 0 }, status: 'DONE', createdAt: 0, completesAt: 1 });
      await s.setCharacterBusy('c2', 'jx');
    });
    expect(await attackCharacter(w.pvpDeps, { ...as('c1'), targetCharacterId: 'c2' })).toMatchObject({ ok: true, interrupted: false });
  });
});
