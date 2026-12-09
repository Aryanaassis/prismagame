import { filterRows, inventoryRows, itemTypeLabel, sortRows, typesPresent } from '../inventory-view';
import type { Catalog } from '../protocol';

const catalog = {
  items: [
    { id: 'axe', name: 'Machado Primitivo', type: 'TOOL', weightGrams: 2000, toolTag: 'axe' },
    { id: 'wood', name: 'Madeira', type: 'RESOURCE', weightGrams: 1000, toolTag: null },
    { id: 'stone', name: 'Pedra', type: 'RESOURCE', weightGrams: 1500, toolTag: null },
  ],
  resources: [],
  biomes: [],
  moveTimeMs: 3000,
} as unknown as Catalog;

describe('tela de Inventário (spec 004 FR-014; Manifesto Cap. III 2.2)', () => {
  const rows = inventoryRows({ axe: 1, wood: 3, stone: 1, gema: 2, vazio: 0 }, catalog);

  it('linhas com nome, tipo, quantidade e peso; item fora do catálogo usa o id e tipo desconhecido; quantidade 0 some', () => {
    expect(rows.find((r) => r.id === 'wood')).toEqual({ id: 'wood', itemId: 'wood', quality: 'COMMON', name: 'Madeira', type: 'RESOURCE', quantity: 3, unitGrams: 1000, totalGrams: 3000, toolTag: null, toolSpeed: null });
    expect(rows.find((r) => r.id === 'gema')).toEqual({ id: 'gema', itemId: 'gema', quality: 'COMMON', name: 'gema', type: 'UNKNOWN', quantity: 2, unitGrams: null, totalGrams: null, toolTag: null, toolSpeed: null });
    expect(rows.map((r) => r.id)).not.toContain('vazio');
    expect(inventoryRows({ wood: 1 }, null)[0]).toMatchObject({ name: 'wood', type: 'UNKNOWN' });
  });

  it('arma e armadura em português (spec 007 FR-007: nada de WEAPON cru na tela)', () => {
    expect(['WEAPON', 'ARMOR'].map(itemTypeLabel)).toEqual(['Arma', 'Armadura']);
  });

  it('rótulos de tipo em português; tipo novo aparece cru', () => {
    expect(['TOOL', 'RESOURCE', 'CONSUMABLE', 'EQUIPMENT', 'UNKNOWN', 'RUNA'].map(itemTypeLabel)).toEqual([
      'Ferramenta',
      'Recurso',
      'Consumível',
      'Equipamento',
      'Desconhecido',
      'RUNA',
    ]);
  });

  it('ordena por nome (A→Z), por peso (mais pesado primeiro; sem peso no fim) e por tipo (depois nome)', () => {
    expect(sortRows(rows, 'name').map((r) => r.name)).toEqual(['gema', 'Machado Primitivo', 'Madeira', 'Pedra']);
    expect(sortRows(rows, 'weight').map((r) => r.id)).toEqual(['wood', 'axe', 'stone', 'gema']);
    expect(sortRows(rows, 'type').map((r) => r.id)).toEqual(['gema', 'axe', 'wood', 'stone']);
    // não altera a lista original
    expect(rows[0].id).toBe('axe');
  });

  it('pilhas por qualidade (spec 005 FR-007, FR-014): uma linha por pilha, que não se misturam', () => {
    const stacks = [
      { itemId: 'axe', quality: 'COMMON' as const, quantity: 1 },
      { itemId: 'axe', quality: 'MASTERWORK' as const, quantity: 1 },
      { itemId: 'wood', quality: 'COMMON' as const, quantity: 3 },
    ];
    const byStack = inventoryRows({ axe: 2, wood: 3 }, catalog, stacks);
    expect(byStack.map((r) => [r.id, r.itemId, r.quality, r.quantity])).toEqual([
      ['axe', 'axe', 'COMMON', 1],
      ['axe#MASTERWORK', 'axe', 'MASTERWORK', 1],
      ['wood', 'wood', 'COMMON', 3],
    ]);
    expect(byStack[1]).toMatchObject({ name: 'Machado Primitivo', totalGrams: 2000 });
  });

  it('filtra por tipo; "ALL" mostra tudo; os tipos presentes viram os botões de filtro', () => {
    expect(filterRows(rows, 'RESOURCE').map((r) => r.id)).toEqual(['wood', 'stone']);
    expect(filterRows(rows, 'ALL')).toHaveLength(4);
    expect(typesPresent(rows)).toEqual(['UNKNOWN', 'TOOL', 'RESOURCE']);
  });
});
