import { itemFacts, itemName, itemTypeLabel } from '../inventory-view';
import { setNourishment } from '../nourishment';
import type { Catalog } from '../protocol';

const catalog = {
  items: [
    { id: 'axe', name: 'Machado Primitivo', type: 'TOOL', weightGrams: 2000, toolTag: 'axe', toolSpeed: 1.15 },
    { id: 'spear', name: 'Lança', type: 'WEAPON', weightGrams: 1500, toolTag: null, weaponDamage: 10, weaponAttribute: 'strength' },
    { id: 'coat', name: 'Gibão', type: 'ARMOR', weightGrams: 3000, toolTag: null, armorValue: 6 },
    { id: 'pack-mule', name: 'Mula', type: 'EQUIPMENT', weightGrams: 0, toolTag: null },
    { id: 'riding-horse', name: 'Cavalo', type: 'EQUIPMENT', weightGrams: 0, toolTag: null },
    { id: 'bread', name: 'Pão', type: 'RESOURCE', weightGrams: 350, toolTag: null },
  ],
  resources: [], biomes: [], moveTimeMs: 3000,
  gearQuality: { COMMON: 1, EXCELLENT: 1.15, MASTERWORK: 1.3 },
  transports: [
    { id: 'pack-mule', kind: 'MOUNT', speedFactor: 1, carryBonusGrams: 50_000 },
    { id: 'riding-horse', kind: 'MOUNT', speedFactor: 0.6, carryBonusGrams: 20_000 },
  ],
  nourishment: { speed: 1.1, foods: { bread: { heals: 12, fedMs: 4 * 3_600_000 } } },
} as unknown as Catalog;

const facts = (itemId: string, quality: 'COMMON' | 'EXCELLENT' | 'MASTERWORK' = 'COMMON', quantity = 1) => Object.fromEntries(itemFacts({ itemId, quality, quantity }, catalog));

describe('ficha do item (spec 075 FR-004)', () => {
  beforeAll(() => setNourishment(catalog));
  afterAll(() => setNourishment(null));

  it('tipo, qualidade e peso; a pilha mostra o peso de cada e o total', () => {
    expect(facts('axe', 'COMMON', 3)).toMatchObject({ Tipo: 'Ferramenta', Qualidade: 'Comum', Peso: '2,0 kg cada · 6,0 kg no total', 'Serve como': 'Machado', 'Velocidade da ferramenta': '×1,15' });
    expect(facts('axe').Peso).toBe('2,0 kg');
  });

  it('arma e armadura com a qualidade aplicada, como na luta', () => {
    expect(facts('spear', 'MASTERWORK').Dano).toBe('13 (força)');
    expect(facts('coat', 'EXCELLENT').Armadura).toBe('6,9');
  });

  it('montaria: carga e passo; comida: o que faz', () => {
    expect(facts('pack-mule')).toMatchObject({ Carga: '+50,0 kg' });
    expect(facts('pack-mule').Passo).toBeUndefined();
    expect(facts('riding-horse')).toMatchObject({ Passo: '67% mais rápido' });
    expect(facts('bread')['Ao comer']).toBe('+12 de vida · bem alimentado por 4 h');
  });

  it('item fora do catálogo: o id, tipo desconhecido e peso sem número', () => {
    expect(itemName('gema', catalog)).toBe('gema');
    expect(facts('gema')).toEqual({ Tipo: 'Desconhecido', Qualidade: 'Comum', Peso: '—' });
    expect(['WEAPON', 'ARMOR', 'RUNA'].map(itemTypeLabel)).toEqual(['Arma', 'Armadura', 'RUNA']);
  });
});
