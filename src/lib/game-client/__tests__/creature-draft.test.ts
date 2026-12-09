import { buildCreatureEdit, creatureDraft, describeCreature } from '../creature-draft';
import type { Catalog, CatalogCreature } from '../protocol';

const BOAR: CatalogCreature = {
  id: 'wild-boar',
  name: 'Javali Selvagem',
  biomes: ['FOREST', 'PLAINS'],
  skill: 50,
  health: 40,
  damage: 6,
  attribute: 10,
  armor: 0,
  huntTimeMs: 12_000,
  loot: [
    { itemId: 'boar-hide', chance: 1, quantity: 1 },
    { itemId: 'raw-meat', chance: 0.5, quantity: 2 },
  ],
  gainChance: 0.5,
  gainAmount: 1,
};
const CATALOG: Catalog = {
  items: [{ id: 'boar-hide', name: 'Couro de Javali', type: 'RESOURCE', weightGrams: 800, toolTag: null }],
  resources: [],
  biomes: [{ id: 'FOREST', name: 'Floresta', traversal: 'LAND', moveCost: 1 }],
  moveTimeMs: 3000,
  creatures: [BOAR],
};

describe('rascunho da criatura (spec 006 FR-014)', () => {
  it('mostra a criatura nas unidades do designer: pontos de skill, segundos e porcentagem', () => {
    expect(creatureDraft(BOAR)).toEqual({
      id: 'wild-boar',
      name: 'Javali Selvagem',
      biomes: ['FOREST', 'PLAINS'],
      skill: '5,0',
      health: '40',
      damage: '6',
      attribute: '10',
      armor: '0',
      huntTimeSeconds: '12',
      loot: [
        { itemId: 'boar-hide', chancePercent: '100', quantity: '1' },
        { itemId: 'raw-meat', chancePercent: '50', quantity: '2' },
      ],
      gainChancePercent: '50',
      gainAmount: '0,1',
    });
  });

  it('criatura nova parte de valores neutros, sem bioma e com uma linha de loot vazia', () => {
    expect(creatureDraft(null)).toMatchObject({ id: '', biomes: [], skill: '0,0', health: '10', loot: [{ itemId: '', chancePercent: '100', quantity: '1' }] });
  });

  it('ida e volta: o rascunho de uma criatura reconstrói a mesma criatura; linhas de loot vazias são ignoradas', () => {
    const { id, ...edit } = BOAR;
    expect(buildCreatureEdit(creatureDraft(BOAR))).toEqual({ ok: true, value: { id, edit } });
    const draft = { ...creatureDraft(BOAR), damage: ' 6,5 ', loot: [...creatureDraft(BOAR).loot, { itemId: '', chancePercent: '', quantity: '' }] };
    expect(buildCreatureEdit(draft)).toMatchObject({ ok: true, value: { edit: { damage: 6.5, loot: edit.loot } } });
  });

  it('recusa o óbvio perto do campo; referências, biomas de terra e alcançabilidade são do servidor', () => {
    const bad = {
      ...creatureDraft(BOAR),
      id: 'Javali!',
      name: ' ',
      biomes: [],
      skill: '800',
      health: '0',
      damage: 'x',
      attribute: '-1',
      armor: '',
      huntTimeSeconds: '0',
      loot: [
        { itemId: 'boar-hide', chancePercent: '0', quantity: '0' },
        { itemId: 'boar-hide', chancePercent: '50', quantity: '1' },
      ],
      gainChancePercent: '101',
      gainAmount: 'a',
    };
    expect(buildCreatureEdit(bad)).toEqual({
      ok: false,
      errors: [
        'Id: letras minúsculas, dígitos e hífen, começando por letra (até 50).',
        'Nome: 1 a 100 caracteres.',
        'Escolha pelo menos um bioma.',
        'Skill: de 0 a 700, com até uma casa decimal.',
        'Vida: inteiro positivo.',
        'Dano: número maior que 0.',
        'Atributo: número de 0 em diante.',
        'Armadura: número de 0 em diante.',
        'Tempo: de 0,1 a 86.400 segundos.',
        'Chance de boar-hide: de 0,1 a 100%.',
        'Quantidade de boar-hide: inteiro positivo.',
        'Loot repetido: boar-hide.',
        'Chance de ganho: de 0 a 100%.',
        'Ganho de skill: de 0 a 700, com até uma casa decimal.',
      ],
    });
  });

  it('resume a criatura com os nomes do catálogo (id desconhecido aparece cru)', () => {
    expect(describeCreature(BOAR, CATALOG)).toBe('Floresta, PLAINS · vida 40 · dano 6 · 1 Couro de Javali (100%), 2 raw-meat (50%)');
    expect(describeCreature({ ...BOAR, loot: [] }, CATALOG)).toBe('Floresta, PLAINS · vida 40 · dano 6 · sem loot');
  });
});
