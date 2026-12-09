import { createCharacter, toggleSkillLock } from '../../src/application/characters';
import type { CharacterTemplate } from '../../src/domain/content';
import { buildWorld } from '../support/world';

const TEMPLATE: CharacterTemplate = {
  spawn: { q: 0, r: 0 },
  skills: [
    { skillId: 'woodcutting', value: 100, isLocked: false },
    { skillId: 'mining', value: 100, isLocked: false },
  ],
  startingItems: { 'primitive-axe': 1 },
  inventoryWeightMax: 30_000,
  healthMax: 90,
};

function world() {
  const w = buildWorld();
  return { ...w, charDeps: { uow: w.uow, ids: w.ids, template: TEMPLATE } };
}

describe('criação de personagem (Cap. II 1.2; Cap. VI: ferramenta inicial)', () => {
  it('cria no ponto de nascimento, com skills, ferramenta inicial e peso calculado', async () => {
    const w = world();
    expect(await createCharacter(w.charDeps, { playerId: 'p1', name: 'Aethelred' })).toEqual({ ok: true, characterId: 'job-1' });
    const c = await w.uow.run((s) => s.lockCharacter('job-1'));
    expect(c).toMatchObject({ playerId: 'p1', position: { q: 0, r: 0 }, busyJobId: null, tools: [{ tag: 'axe', quality: 'COMMON' }], inventoryWeightCurrent: 2000, inventoryWeightMax: 30_000, health: { current: 90, max: 90 } });
    expect(c?.skills).toEqual(TEMPLATE.skills);
  });

  it('nasce online se o jogador já está conectado (senão a 1ª ação seria cancelada)', async () => {
    const w = world();
    await createCharacter({ ...w.charDeps, isPlayerOnline: (p) => p === 'p1' }, { playerId: 'p1', name: 'Conectado' });
    await createCharacter(w.charDeps, { playerId: 'p2', name: 'Desconectado' });
    const rows = Object.values(w.uow.snapshot().characters);
    expect(rows.find((r) => r.name === 'Conectado')?.isOnline).toBe(true);
    expect(rows.find((r) => r.name === 'Desconectado')?.isOnline).toBe(false);
  });

  it('nome inválido é rejeitado antes de tocar o banco', async () => {
    expect(await createCharacter(world().charDeps, { playerId: 'p1', name: '<b>x</b>' })).toEqual({ ok: false, reason: 'INVALID_NAME' });
  });

  it('nome é único no universo', async () => {
    const w = world();
    await createCharacter(w.charDeps, { playerId: 'p1', name: 'Aethelred' });
    expect(await createCharacter(w.charDeps, { playerId: 'p2', name: 'Aethelred' })).toEqual({ ok: false, reason: 'NAME_TAKEN' });
  });

  it('rito RT03 S-12: nome único sem distinção de caixa; NFD gravado como NFC', async () => {
    const w = world();
    await createCharacter(w.charDeps, { playerId: 'p1', name: 'Nome Disputado' });
    expect(await createCharacter(w.charDeps, { playerId: 'p2', name: 'NOME DISPUTADO' })).toEqual({ ok: false, reason: 'NAME_TAKEN' });
    expect(await createCharacter(w.charDeps, { playerId: 'p2', name: 'Nome Disputadо' })).toEqual({ ok: false, reason: 'INVALID_NAME' });
    const r = await createCharacter(w.charDeps, { playerId: 'p3', name: 'José' });
    expect(r.ok).toBe(true);
    expect(Object.values(w.uow.snapshot().characters).map((c) => c.name)).toContain('José');
  });

  it('até 3 personagens por conta (DEC-44; rito RT02 S-04)', async () => {
    const w = world();
    for (const name of ['Primeiro', 'Segundo', 'Terceiro']) expect((await createCharacter(w.charDeps, { playerId: 'p9', name })).ok).toBe(true);
    expect(await createCharacter(w.charDeps, { playerId: 'p9', name: 'Quatro' })).toEqual({ ok: false, reason: 'CHARACTER_LIMIT' });
    expect((await createCharacter(w.charDeps, { playerId: 'p8', name: 'Quatro' })).ok).toBe(true);
  });
});

describe('trava de skill (Cap. II 1.3)', () => {
  const input = { playerId: 'player-of-c1', characterId: 'c1', skillId: 'woodcutting', isLocked: true };

  it('o dono trava a skill e ela para de ganhar', async () => {
    const w = world();
    expect(await toggleSkillLock({ uow: w.uow }, input)).toEqual({ ok: true });
    expect((await w.uow.run((s) => s.lockCharacter('c1')))?.skills).toEqual([{ skillId: 'woodcutting', value: 100, isLocked: true }]);
  });

  it.each([
    [{ ...input, playerId: 'intruso' }, 'FORBIDDEN'],
    [{ ...input, characterId: 'x' }, 'CHARACTER_NOT_FOUND'],
    [{ ...input, skillId: 'alchemy' }, 'UNKNOWN_SKILL'],
  ])('rejeita %j', async (bad, reason) => {
    expect(await toggleSkillLock({ uow: world().uow }, bad)).toEqual({ ok: false, reason });
  });
});
