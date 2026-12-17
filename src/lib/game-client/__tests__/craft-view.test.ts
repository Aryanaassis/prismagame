import { craftDuration, craftRows, formatChance, objectsNear, qualityLabel, successEstimate } from '../craft-view';
import type { Catalog, CatalogRecipe, CharacterState } from '../protocol';

const HAMMER: CatalogRecipe = {
  id: 'stone-hammer',
  name: 'Martelo de Pedra',
  skillId: 'crafting',
  difficulty: 0,
  minSkill: 0,
  inputs: { wood: 1, stone: 2 },
  outputItemId: 'stone-hammer',
  outputQuantity: 1,
  baseTimeMs: 8000,
  requiredToolTag: null,
  gainChance: 0.3,
  gainAmount: 1,
};
const AXE: CatalogRecipe = { ...HAMMER, id: 'stone-axe', name: 'Machado de Pedra', difficulty: 50, inputs: { wood: 2, stone: 3 }, outputItemId: 'stone-axe', baseTimeMs: 10_000, requiredToolTag: 'hammer' };

const RULES = { successChance: { base: 0.5, perPoint: 0.025, min: 0.05, max: 0.99 } };
const catalog = {
  items: [
    { id: 'wood', name: 'Madeira', type: 'RESOURCE', weightGrams: 1000, toolTag: null },
    { id: 'stone', name: 'Pedra', type: 'RESOURCE', weightGrams: 1500, toolTag: null },
    { id: 'stone-hammer', name: 'Martelo de Pedra', type: 'TOOL', weightGrams: 1500, toolTag: 'hammer' },
    { id: 'stone-axe', name: 'Machado de Pedra', type: 'TOOL', weightGrams: 2500, toolTag: 'axe' },
  ],
  resources: [],
  biomes: [],
  moveTimeMs: 3000,
  recipes: [AXE, HAMMER],
  craftRules: RULES,
} as unknown as Catalog;

const hero = (over: Partial<CharacterState> = {}): CharacterState => ({
  id: 'c1',
  name: 'Ana',
  position: { q: 0, r: 0 },
  isOnline: true,
  skills: [{ skillId: 'crafting', value: 0, isLocked: false }],
  inventory: { wood: 3, stone: 5 },
  inventoryWeightCurrent: 10_500,
  inventoryWeightMax: 30_000,
  activeJob: null,
  ...over,
});

describe('tela de criação (spec 005 FR-013)', () => {
  it('cada receita mostra insumos (tenho / preciso), tempo e chance; possíveis primeiro', () => {
    const rows = craftRows(hero(), catalog);
    expect(rows.map((r) => r.id)).toEqual(['stone-hammer', 'stone-axe']);
    expect(rows[0]).toEqual({
      id: 'stone-hammer',
      name: 'Martelo de Pedra',
      outputItemId: 'stone-hammer',
      outputName: 'Martelo de Pedra',
      outputQuantity: 1,
      skillId: 'crafting',
      inputs: [
        { itemId: 'wood', name: 'Madeira', have: 3, need: 1 },
        { itemId: 'stone', name: 'Pedra', have: 5, need: 2 },
      ],
      toolTag: null,
      durationMs: 8000,
      chance: 0.5,
      blocked: null,
      stationName: null,
    });
    // o machado exige martelo, que ele ainda não tem
    // dificuldade 5,0 com skill 0,0: Δ = −5, chance 50% − 12,5%
    expect(rows[1]).toMatchObject({ blocked: 'MISSING_TOOL', chance: 0.375, toolTag: 'hammer' });
  });

  it('motivo de impossibilidade na ordem do servidor: ocupado, skill, ferramenta, insumos, peso', () => {
    const busy = hero({ activeJob: { jobId: 'j', type: 'GATHER', resourceId: 'wood', target: { q: 0, r: 0 }, completesAt: 1 } });
    expect(craftRows(busy, catalog).map((r) => r.blocked)).toEqual(['BUSY', 'BUSY']);
    const strict = { ...catalog, recipes: [{ ...HAMMER, minSkill: 10 }] } as Catalog;
    expect(craftRows(hero(), strict)[0]?.blocked).toBe('SKILL_TOO_LOW');
    expect(craftRows(hero({ inventory: { wood: 3, stone: 1 } }), catalog).find((r) => r.id === 'stone-hammer')?.blocked).toBe('MISSING_INPUTS');
    // tira 4 kg de insumos e põe 1,5 kg: 29 kg + 1,5 − 4 = 26,5 kg cabe; com o máximo em 26 kg, não
    expect(craftRows(hero({ inventoryWeightCurrent: 29_000 }), catalog)[0]?.blocked).toBeNull();
    expect(craftRows(hero({ inventoryWeightCurrent: 29_000, inventoryWeightMax: 26_000 }), catalog).find((r) => r.id === 'stone-hammer')?.blocked).toBe('OVERWEIGHT');
  });

  it('com o martelo, o machado fica possível; a skill encurta o tempo (IMM-004) e sobe a chance', () => {
    const artisan = hero({ inventory: { wood: 3, stone: 5, 'stone-hammer': 1 }, skills: [{ skillId: 'crafting', value: 300, isLocked: false }] });
    const axe = craftRows(artisan, catalog).find((r) => r.id === 'stone-axe');
    // Δ = 30 − 5 = 25 pontos: 50% + 62,5% passa do teto de 99%
    expect(axe).toMatchObject({ blocked: null, durationMs: Math.round(10_000 / 1.3), chance: 0.99 });
  });

  it('skill que o personagem ainda não tem conta como 0,0 (ela nasce no primeiro ganho, FR-009)', () => {
    expect(craftRows(hero({ skills: [] }), catalog)[0]).toMatchObject({ blocked: null, chance: 0.5, durationMs: 8000 });
  });

  it('servidor sem Forja: nenhuma receita; sem regras publicadas: chance desconhecida (null), nunca inventada', () => {
    expect(craftRows(hero(), { ...catalog, recipes: undefined } as Catalog)).toEqual([]);
    expect(craftRows(hero(), null)).toEqual([]);
    expect(craftRows(hero(), { ...catalog, craftRules: undefined } as Catalog)[0]?.chance).toBeNull();
    expect(successEstimate(0, 0, undefined)).toBeNull();
  });

  it('chance limitada a [mín, máx]; item fora do catálogo usa o id', () => {
    expect(successEstimate(7000, 0, RULES)).toBe(0.99);
    expect(successEstimate(0, 7000, RULES)).toBe(0.05);
    const odd = { ...catalog, recipes: [{ ...HAMMER, inputs: { gema: 1 } }] } as Catalog;
    expect(craftRows(hero(), odd)[0]?.inputs).toEqual([{ itemId: 'gema', name: 'gema', have: 0, need: 1 }]);
  });

  it('textos: chance em porcentagem inteira; qualidade em português; qualidade nova aparece crua', () => {
    expect([formatChance(0.5), formatChance(0.987), formatChance(null)]).toEqual(['50%', '99%', '—']);
    expect(['COMMON', 'EXCELLENT', 'MASTERWORK', 'LENDARIA'].map(qualityLabel)).toEqual(['Comum', 'Excelente', 'Obra-Prima', 'LENDARIA']);
    expect(craftDuration(8000, 1000)).toBe(4000);
  });

  it('estação (spec 054 FR-006): sem a forja ao lado, NEEDS_STATION com o nome; com ela, livre', () => {
    const SMELT: CatalogRecipe = { ...HAMMER, id: 'copper-ingot', name: 'Lingote de Cobre', inputs: { wood: 1 }, outputItemId: 'wood', station: 'FORGE' };
    const withForge = { ...catalog, recipes: [SMELT], objects: [{ id: 'FORGE', name: 'Forja', blocks: false }] } as Catalog;
    const smith = hero({ inventory: { wood: 1 } });
    const far = craftRows(smith, withForge)[0];
    expect([far?.blocked, far?.stationName]).toEqual(['NEEDS_STATION', 'Forja']);
    expect(craftRows(smith, withForge, new Set(['FORGE']))[0]?.blocked).toBeNull();
    // sem insumos, o motivo é o da ordem do servidor: a estação vem por último
    expect(craftRows(hero({ inventory: {} }), withForge)[0]?.blocked).toBe('MISSING_INPUTS');
  });

  it('objetos a até 1 hexágono da posição, sem os vazios', () => {
    const tile = (q: number, r: number, object?: string) => ({ coord: { q, r }, terrain: 'PLAINS', resources: {}, ...(object ? { object } : {}) });
    expect([...objectsNear([tile(0, 0, 'TREE'), tile(1, 0, 'FORGE'), tile(2, 0, 'FIREPIT'), tile(0, 1)], { q: 0, r: 0 })]).toEqual(['TREE', 'FORGE']);
  });
});
