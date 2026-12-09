import { validateItemEdit, validateTileEdit } from '../../src/domain/admin-edits';

describe('validação do Editor Cartográfico', () => {
  const known = new Set(['wood', 'stone']);
  it('aceita terreno e estoques válidos', () => {
    expect(validateTileEdit({ terrain: 'FOREST', resources: { wood: 10, stone: 0 } }, known)).toEqual([]);
  });
  it.each([
    [{ terrain: '', resources: {} }, /terreno/],
    [{ terrain: 'floresta densa!', resources: {} }, /terreno/],
    [{ terrain: 'FOREST', resources: { ouro: 1 } }, /recurso desconhecido: ouro/],
    [{ terrain: 'FOREST', resources: { wood: -1 } }, /estoque inválido/],
    [{ terrain: 'FOREST', resources: { wood: 1.5 } }, /estoque inválido/],
    [{ terrain: 'FOREST', resources: { wood: 10_000_001 } }, /estoque inválido/],
  ])('recusa %j', (edit, message) => {
    expect(validateTileEdit(edit, known).join('\n')).toMatch(message);
  });
});

describe('validação do Editor de Itens', () => {
  it('aceita item e ferramenta válidos', () => {
    expect(validateItemEdit({ name: 'Machado de Ferro', type: 'TOOL', weightGrams: 2500, toolTag: 'axe' })).toEqual([]);
    expect(validateItemEdit({ name: 'Pedra', type: 'RESOURCE', weightGrams: 1500 })).toEqual([]);
    expect(validateItemEdit({ name: 'Machado de Pedra', type: 'TOOL', weightGrams: 2500, toolTag: 'axe', toolSpeed: 1.15 })).toEqual([]);
    // arma e armadura (spec 006 FR-009), com os tipos do conteúdo
    expect(validateItemEdit({ name: 'Lança de Pedra', type: 'WEAPON', weightGrams: 2000, weaponDamage: 8, weaponAttribute: 'dexterity' })).toEqual([]);
    expect(validateItemEdit({ name: 'Gibão de Couro', type: 'ARMOR', weightGrams: 3000, armorValue: 60 })).toEqual([]);
  });
  it.each([
    [{ name: '', type: 'TOOL', weightGrams: 1 }, /nome/],
    [{ name: 'x'.repeat(101), type: 'TOOL', weightGrams: 1 }, /nome/],
    [{ name: 'Ok', type: 'ARMA', weightGrams: 1 }, /tipo/],
    [{ name: 'Ok', type: 'TOOL', weightGrams: -1 }, /peso/],
    [{ name: 'Ok', type: 'TOOL', weightGrams: 1_000_001 }, /peso/],
    [{ name: 'Ok', type: 'TOOL', weightGrams: 1, toolTag: 'Machado!' }, /etiqueta/],
    [{ name: 'Ok', type: 'TOOL', weightGrams: 1, toolTag: 'axe', toolSpeed: 0.4 }, /velocidade/],
    [{ name: 'Ok', type: 'RESOURCE', weightGrams: 1, toolSpeed: 1.2 }, /velocidade de ferramenta exige etiqueta/],
    [{ name: 'Ok', type: 'WEAPON', weightGrams: 1, weaponDamage: 8 }, /arma exige dano > 0 e um atributo/],
    [{ name: 'Ok', type: 'WEAPON', weightGrams: 1, weaponAttribute: 'dexterity' }, /arma exige dano/],
    [{ name: 'Ok', type: 'WEAPON', weightGrams: 1, weaponDamage: 8, weaponAttribute: 'sorte' }, /atributo/],
    [{ name: 'Ok', type: 'WEAPON', weightGrams: 1, weaponDamage: 0, weaponAttribute: 'strength' }, /arma exige dano/],
    [{ name: 'Ok', type: 'WEAPON', weightGrams: 1, weaponDamage: 10_001, weaponAttribute: 'strength' }, /dano até 10.000/],
    [{ name: 'Ok', type: 'ARMOR', weightGrams: 1, armorValue: 0 }, /armadura deve ser > 0/],
    [{ name: 'Ok', type: 'ARMOR', weightGrams: 1, armorValue: 100_001 }, /armadura até 100.000/],
    [{ name: 'Ok', type: 'WEAPON', weightGrams: 1, weaponDamage: 8, weaponAttribute: 'strength', armorValue: 5 }, /arma e armadura ao mesmo tempo/],
  ])('recusa %j', (edit, message) => {
    expect(validateItemEdit(edit).join('\n')).toMatch(message);
  });
});
