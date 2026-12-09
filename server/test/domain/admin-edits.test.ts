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
  ])('recusa %j', (edit, message) => {
    expect(validateItemEdit(edit).join('\n')).toMatch(message);
  });
});
