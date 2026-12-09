/**
 * Editor de Receitas (spec 005 FR-015, FR-016): só admin, validação do FR-001, alcançabilidade, auditoria com antes e
 * depois, e o mundo vivo (criação em andamento termina com a receita do início; o editor de itens não torna a entrega impossível).
 */
import { editItem, editRecipe, readAudit, type Actor, type RecipeEdit, type ReachStart } from '../../src/application/admin';
import { resolveJob } from '../../src/application/resolve-job';
import { startCraft } from '../../src/application/start-craft';
import { fixedRng } from '../../src/domain/random';
import { buildWorld, characterSeed, ROUGH_AXE } from '../support/world';

const ADMIN: Actor = { playerId: 'adm', role: 'admin' };
const PLAYER: Actor = { playerId: 'p', role: 'player' };
const ITEMS = {
  'primitive-axe': { weightGrams: 2000, toolTag: 'axe' },
  'stone-hammer': { weightGrams: 1500, toolTag: 'hammer' },
  wood: { weightGrams: 1000 },
};
/** O personagem novo nasce com machado e martelo e coleta madeira: a receita de teste é alcançável. */
const START: ReachStart = { skills: [{ skillId: 'woodcutting', value: 0, isLocked: false }], startingItems: { 'primitive-axe': 1, 'stone-hammer': 1 }, healthMax: 100 };
const { id: _id, ...ROUGH_EDIT } = ROUGH_AXE;
const edit = (patch: Partial<RecipeEdit> = {}): RecipeEdit => ({ ...ROUGH_EDIT, ...patch });

function world(inventory: Record<string, number> = { 'stone-hammer': 1, wood: 3 }) {
  const w = buildWorld({ characters: [characterSeed('c1', { inventory })], items: ITEMS, recipes: [ROUGH_AXE] });
  return { ...w, admin: { admin: w.uow, clock: w.clock } };
}

describe('Editor de Receitas (FR-015)', () => {
  it('admin cria e edita; a auditoria guarda antes e depois', async () => {
    const w = world();
    expect(await editRecipe(w.admin, ADMIN, START, 'axe-2', edit({ name: '  Machado Duplo ', inputs: { wood: 4 } }))).toEqual({ ok: true, activeCrafts: 0 });
    expect(await editRecipe(w.admin, ADMIN, START, 'rough-axe', edit({ baseTimeMs: 4_000 }))).toEqual({ ok: true, activeCrafts: 0 });

    const snap = w.uow.snapshot();
    expect(snap.recipes['axe-2']).toMatchObject({ id: 'axe-2', name: 'Machado Duplo', inputs: { wood: 4 } });
    expect(snap.recipes['rough-axe']?.baseTimeMs).toBe(4_000);
    const audit = await readAudit(w.admin, ADMIN, 10);
    expect(audit.ok && audit.entries.map((e) => [e.action, e.target])).toEqual([
      ['RECIPE_UPSERT', 'rough-axe'],
      ['RECIPE_UPSERT', 'axe-2'],
    ]);
    expect(audit.ok && audit.entries[0]).toMatchObject({ before: ROUGH_AXE, after: { ...ROUGH_AXE, baseTimeMs: 4_000 } });
    expect(audit.ok && audit.entries[1]).toMatchObject({ before: null, after: { id: 'axe-2' } });
  });

  it('jogador comum é barrado', async () => {
    expect(await editRecipe(world().admin, PLAYER, START, 'rough-axe', edit())).toEqual({ ok: false, reason: 'FORBIDDEN' });
  });

  it('recusa, sem gravar nem auditar, o que o carregador recusaria (FR-001)', async () => {
    const w = world();
    const result = await editRecipe(w.admin, ADMIN, START, 'rough-axe', edit({ name: ' ', skillId: 'alquimia', inputs: { ouro: 1, wood: 0 }, requiredToolTag: 'serra' }));
    expect(result).toEqual({
      ok: false,
      reason: 'INVALID_EDIT',
      details: [
        'receita rough-axe: sem nome',
        'receita rough-axe: skill inexistente alquimia',
        'receita rough-axe: insumo inexistente ouro',
        'receita rough-axe: quantidade inválida de wood',
        'receita rough-axe: nenhuma ferramenta com etiqueta serra',
      ],
    });
    expect(w.uow.snapshot().recipes['rough-axe']).toEqual(ROUGH_AXE);
    expect(await readAudit(w.admin, ADMIN, 10)).toEqual({ ok: true, entries: [] });
  });

  it('recusa a edição que deixa uma receita inalcançável a partir do personagem novo (FR-016)', async () => {
    const w = world();
    // ninguém nasce com Artesania 50: a receita exigindo 5,0 só seria possível subindo a skill, e nada sobe sem ela
    const result = await editRecipe(w.admin, ADMIN, START, 'rough-axe', edit({ minSkill: 50 }));
    expect(result).toEqual({ ok: false, reason: 'INVALID_EDIT', details: ['receita rough-axe: inalcançável a partir do personagem novo'] });
    expect(w.uow.snapshot().recipes['rough-axe']).toEqual(ROUGH_AXE);
  });

  it('mundo vivo: a criação em andamento termina com a receita do início, e a resposta avisa quantas são', async () => {
    const w = world();
    await startCraft(w.deps, { playerId: 'player-of-c1', characterId: 'c1', recipeId: 'rough-axe' });
    expect(await editRecipe(w.admin, ADMIN, START, 'rough-axe', edit({ outputQuantity: 3 }))).toEqual({ ok: true, activeCrafts: 1 });

    w.clock.advance(8_000);
    await resolveJob({ ...w.deps, craftRng: () => fixedRng([0, 0.99, 0.99]) }, 'job-1');
    expect(w.uow.snapshot().inventories.c1).toEqual({ 'primitive-axe': 1, 'stone-hammer': 1, wood: 1 });
  });
});

describe('Editor de Itens × criação em andamento (risco anotado no incremento 4)', () => {
  it('recusa o peso que tornaria a entrega impossível; aceita quando cabe', async () => {
    // 1500 (martelo) + 1000 (madeira que sobrou) após retirar 2 madeiras; o machado a entregar pesa 2000
    const w = world();
    await startCraft(w.deps, { playerId: 'player-of-c1', characterId: 'c1', recipeId: 'rough-axe' });
    expect(await editItem(w.admin, ADMIN, 'primitive-axe', { name: 'Machado', type: 'TOOL', weightGrams: 28_000, toolTag: 'axe' })).toEqual({ ok: false, reason: 'WEIGHT_OVERFLOW' });
    expect(await editItem(w.admin, ADMIN, 'primitive-axe', { name: 'Machado', type: 'TOOL', weightGrams: 27_500, toolTag: 'axe' })).toEqual({ ok: true });
  });

  it('conta também a devolução dos insumos, se ela pesa mais que o produto', async () => {
    // insumos guardados: 2 madeiras; com madeira a 10 kg, devolver dá 1500 + 10000 (a que sobrou) + 20000 > 30000
    const w = world();
    await startCraft(w.deps, { playerId: 'player-of-c1', characterId: 'c1', recipeId: 'rough-axe' });
    expect(await editItem(w.admin, ADMIN, 'wood', { name: 'Madeira', type: 'RESOURCE', weightGrams: 10_000 })).toEqual({ ok: false, reason: 'WEIGHT_OVERFLOW' });
    expect(await editItem(w.admin, ADMIN, 'wood', { name: 'Madeira', type: 'RESOURCE', weightGrams: 9_000 })).toEqual({ ok: true });
  });
});
