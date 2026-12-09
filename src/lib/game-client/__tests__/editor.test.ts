import { buildItemEdit, buildTileEdit, describeAudit, itemDraft, regionCells, tileDraft } from '../editor';
import type { Tile } from '../protocol';

const FOREST: Tile = { coord: { q: 0, r: 0 }, terrain: 'FOREST', resources: { wood: 5 } };

describe('regionCells', () => {
  it('cobre o hexágono de raio N (1 + 3N(N+1) casas), marcando as vazias', () => {
    const cells = regionCells({ q: 0, r: 0 }, 1, [FOREST]);
    expect(cells).toHaveLength(7);
    expect(cells.filter((c) => c.tile !== null)).toEqual([{ coord: { q: 0, r: 0 }, tile: FOREST }]);
    expect(regionCells({ q: 5, r: -2 }, 2, [])).toHaveLength(19);
    expect(regionCells({ q: 5, r: -2 }, 0, [])).toEqual([{ coord: { q: 5, r: -2 }, tile: null }]);
  });
});

describe('rascunho e corpo do hexágono', () => {
  it('parte do estado do servidor, ou do terreno padrão para um hex novo', () => {
    expect(tileDraft(FOREST, ['wood', 'stone'], 'PLAINS')).toEqual({ terrain: 'FOREST', object: '', stocks: { wood: '5', stone: '0' } });
    expect(tileDraft(null, ['wood'], 'PLAINS')).toEqual({ terrain: 'PLAINS', object: '', stocks: { wood: '0' } });
    // spec 008 FR-009: o objeto entra no rascunho e não se perde ao editar o terreno
    expect(tileDraft({ ...FOREST, object: 'TREE' }, ['wood'], 'PLAINS')).toMatchObject({ object: 'TREE' });
  });

  it('omite estoque vazio ou zero e recusa texto que não é inteiro', () => {
    expect(buildTileEdit({ terrain: 'FOREST', object: '', stocks: { wood: ' 12 ', stone: '0', fruit: '' } })).toEqual({ ok: true, value: { terrain: 'FOREST', object: null, resources: { wood: 12 } } });
    expect(buildTileEdit({ terrain: 'FOREST', object: 'TREE', stocks: { wood: '5' } })).toEqual({ ok: true, value: { terrain: 'FOREST', object: 'TREE', resources: { wood: 5 } } });
    expect(buildTileEdit({ terrain: 'FOREST', object: '', stocks: { wood: '-1', stone: '1.5' } })).toEqual({
      ok: false,
      errors: ['Estoque de wood deve ser um inteiro não negativo.', 'Estoque de stone deve ser um inteiro não negativo.'],
    });
    expect(buildTileEdit({ terrain: '', object: '', stocks: {} })).toEqual({ ok: false, errors: ['Escolha um terreno.'] });
  });
});

describe('rascunho e corpo do item', () => {
  it('novo item e item existente', () => {
    expect(itemDraft(null)).toEqual({ id: '', name: '', type: 'RESOURCE', weightGrams: '0', toolTag: '', toolSpeed: '', weaponDamage: '', weaponAttribute: '', armorValue: '' });
    expect(itemDraft({ id: 'axe', name: 'Machado', type: 'TOOL', weightGrams: 2000, toolTag: 'axe' })).toEqual({ id: 'axe', name: 'Machado', type: 'TOOL', weightGrams: '2000', toolTag: 'axe', toolSpeed: '', weaponDamage: '', weaponAttribute: '', armorValue: '' });
    // arma e armadura (spec 006 FR-009)
    expect(itemDraft({ id: 'spear', name: 'Lança', type: 'WEAPON', weightGrams: 2000, toolTag: null, weaponDamage: 8.5, weaponAttribute: 'dexterity', armorValue: null })).toMatchObject({ weaponDamage: '8,5', weaponAttribute: 'dexterity', armorValue: '' });
    expect(itemDraft({ id: 'jerkin', name: 'Gibão', type: 'ARMOR', weightGrams: 3000, toolTag: null, armorValue: 60 })).toMatchObject({ weaponDamage: '', armorValue: '60' });
    expect(itemDraft({ id: 'axe', name: 'Machado', type: 'TOOL', weightGrams: 2000, toolTag: 'axe', toolSpeed: 1.15 }).toolSpeed).toBe('1,15');
    expect(itemDraft({ id: 'wood', name: 'Madeira', type: 'RESOURCE', weightGrams: 1000, toolTag: null }).toolTag).toBe('');
  });

  it('monta o corpo, sem etiqueta quando vazia', () => {
    const blank = { weaponDamage: '', weaponAttribute: '', armorValue: '' };
    expect(buildItemEdit({ id: 'spear', name: 'Lança', type: 'WEAPON', weightGrams: '2000', toolTag: '', toolSpeed: '', ...blank, weaponDamage: '8,5', weaponAttribute: 'dexterity' })).toEqual({
      ok: true,
      value: { id: 'spear', edit: { name: 'Lança', type: 'WEAPON', weightGrams: 2000, weaponDamage: 8.5, weaponAttribute: 'dexterity' } },
    });
    expect(buildItemEdit({ id: 'jerkin', name: 'Gibão', type: 'ARMOR', weightGrams: '3000', toolTag: '', toolSpeed: '', ...blank, armorValue: '60' })).toMatchObject({ ok: true, value: { edit: { armorValue: 60 } } });
    expect(buildItemEdit({ id: 'iron-axe', name: 'Machado', type: 'TOOL', weightGrams: '2500', toolTag: 'axe', toolSpeed: ' 1,3 ', ...blank })).toMatchObject({ ok: true, value: { edit: { toolSpeed: 1.3 } } });
    expect(buildItemEdit({ id: ' iron-axe ', name: ' Machado de Ferro ', type: 'TOOL', weightGrams: '2500', toolTag: 'axe', toolSpeed: '', ...blank })).toEqual({
      ok: true,
      value: { id: 'iron-axe', edit: { name: 'Machado de Ferro', type: 'TOOL', weightGrams: 2500, toolTag: 'axe' } },
    });
    expect(buildItemEdit({ id: 'stone', name: 'Pedra', type: 'RESOURCE', weightGrams: '0', toolTag: '', toolSpeed: '', ...blank })).toEqual({
      ok: true,
      value: { id: 'stone', edit: { name: 'Pedra', type: 'RESOURCE', weightGrams: 0 } },
    });
  });

  it('acusa cada campo inválido', () => {
    const blank = { weaponDamage: '', weaponAttribute: '', armorValue: '' };
    const built = buildItemEdit({ id: 'Ferro!', name: '', type: 'MAGIA', weightGrams: '2000000', toolTag: 'Axe', toolSpeed: '4', ...blank });
    expect(built.ok).toBe(false);
    expect(built.ok ? [] : built.errors).toHaveLength(6);
    expect(buildItemEdit({ id: 'pedra', name: 'Pedra', type: 'RESOURCE', weightGrams: '1', toolTag: '', toolSpeed: '1,2', ...blank })).toEqual({
      ok: false,
      errors: ['Velocidade da ferramenta: entre 0,5 e 3, e só com etiqueta.'],
    });
    const base = { id: 'x', name: 'X', type: 'WEAPON', weightGrams: '1', toolTag: '', toolSpeed: '', ...blank };
    expect(buildItemEdit({ ...base, weaponDamage: '8' })).toEqual({ ok: false, errors: ['Arma: dano maior que 0 e um atributo.'] });
    expect(buildItemEdit({ ...base, weaponAttribute: 'strength' })).toEqual({ ok: false, errors: ['Arma: dano maior que 0 e um atributo.'] });
    expect(buildItemEdit({ ...base, weaponDamage: '0', weaponAttribute: 'strength' })).toEqual({ ok: false, errors: ['Arma: dano maior que 0 e um atributo.'] });
    expect(buildItemEdit({ ...base, armorValue: 'muito' })).toEqual({ ok: false, errors: ['Armadura: número maior que 0.'] });
    expect(buildItemEdit({ ...base, weaponDamage: '8', weaponAttribute: 'strength', armorValue: '5' })).toEqual({ ok: false, errors: ['Um item é arma ou armadura, não os dois.'] });
  });
});

describe('describeAudit', () => {
  it('rotula a ação e cai no código bruto quando desconhecida', () => {
    const entry = { id: 3, actorPlayerId: 'a', action: 'TILE_UPSERT', target: '1,0', before: null, after: {}, occurredAt: 0, hash: 'h' };
    expect(describeAudit(entry)).toMatch(/^#3 · .+ · hexágono gravado · 1,0$/);
    expect(describeAudit({ ...entry, action: 'RECIPE_UPSERT', target: 'stone-axe' })).toMatch(/ · receita gravada · stone-axe$/);
    expect(describeAudit({ ...entry, action: 'CREATURE_UPSERT', target: 'wild-boar' })).toMatch(/ · criatura gravada · wild-boar$/);
    expect(describeAudit({ ...entry, action: 'CRAFT_MASTERWORK', target: 'c1' })).toMatch(/ · Obra-Prima criada · c1$/);
    expect(describeAudit({ ...entry, action: 'OUTRA' })).toMatch(/ · OUTRA · /);
  });
});
