import { buildRecipeEdit, describeRecipe, recipeDraft, type RecipeDraft } from '../recipe-draft';
import type { Catalog, CatalogRecipe } from '../protocol';

const AXE: CatalogRecipe = {
  id: 'stone-axe',
  name: 'Machado de Pedra',
  skillId: 'crafting',
  difficulty: 50,
  minSkill: 0,
  inputs: { wood: 2, stone: 3 },
  outputItemId: 'stone-axe',
  outputQuantity: 1,
  baseTimeMs: 10_000,
  requiredToolTag: 'hammer',
  gainChance: 0.3,
  gainAmount: 1,
};
const CATALOG = {
  items: [
    { id: 'wood', name: 'Madeira', type: 'RESOURCE', weightGrams: 1000, toolTag: null },
    { id: 'stone', name: 'Pedra', type: 'RESOURCE', weightGrams: 2000, toolTag: null },
    { id: 'stone-axe', name: 'Machado de Pedra', type: 'TOOL', weightGrams: 2000, toolTag: 'axe' },
  ],
  resources: [],
  biomes: [],
  moveTimeMs: 3000,
} as Catalog;

describe('rascunho da receita (spec 005 FR-015)', () => {
  it('mostra a receita nas unidades do designer: pontos de skill, segundos e porcentagem', () => {
    expect(recipeDraft(AXE)).toEqual({
      id: 'stone-axe',
      name: 'Machado de Pedra',
      skillId: 'crafting',
      difficulty: '5,0',
      minSkill: '0,0',
      inputs: [
        { itemId: 'wood', quantity: '2' },
        { itemId: 'stone', quantity: '3' },
      ],
      outputItemId: 'stone-axe',
      outputQuantity: '1',
      baseTimeSeconds: '10',
      requiredToolTag: 'hammer',
      gainChancePercent: '30',
      gainAmount: '0,1',
      station: '',
    });
  });

  it('receita nova parte de Artesania, um insumo vazio e valores neutros', () => {
    expect(recipeDraft(null)).toMatchObject({ id: '', skillId: 'crafting', inputs: [{ itemId: '', quantity: '1' }], requiredToolTag: '', gainChancePercent: '30' });
  });

  it('ida e volta: o rascunho de uma receita reconstrói a mesma receita', () => {
    const { id, ...edit } = AXE;
    expect(buildRecipeEdit(recipeDraft(AXE))).toEqual({ ok: true, value: { id, edit } });
  });

  it('aceita vírgula ou ponto; ferramenta vazia vira null; linhas de insumo vazias são ignoradas', () => {
    const draft: RecipeDraft = { ...recipeDraft(AXE), difficulty: '12.5', baseTimeSeconds: '7,5', requiredToolTag: ' ', gainChancePercent: '12,5', inputs: [{ itemId: 'wood', quantity: '4' }, { itemId: '', quantity: '' }] };
    const built = buildRecipeEdit(draft);
    expect(built.ok && built.value.edit).toMatchObject({ difficulty: 125, baseTimeMs: 7_500, requiredToolTag: null, gainChance: 0.125, inputs: { wood: 4 } });
  });

  it('recusa o óbvio perto do campo; as regras de verdade (referências, alcançabilidade) são do servidor', () => {
    const bad: RecipeDraft = {
      ...recipeDraft(AXE),
      id: 'Machado!',
      name: ' ',
      difficulty: '5,25',
      minSkill: '800',
      inputs: [
        { itemId: 'wood', quantity: '0' },
        { itemId: 'wood', quantity: '1' },
      ],
      outputQuantity: '1,5',
      baseTimeSeconds: '0',
      gainChancePercent: '101',
      gainAmount: '-1',
    };
    expect(buildRecipeEdit(bad)).toEqual({
      ok: false,
      errors: [
        'Id: letras minúsculas, dígitos e hífen, começando por letra (até 50).',
        'Nome: 1 a 100 caracteres.',
        'Dificuldade: de 0 a 700, com até uma casa decimal.',
        'Skill mínima: de 0 a 700, com até uma casa decimal.',
        'Quantidade de wood: inteiro positivo.',
        'Insumo repetido: wood.',
        'Quantidade produzida: inteiro positivo.',
        'Tempo: de 0,1 a 86.400 segundos.',
        'Chance de ganho: de 0 a 100%.',
        'Ganho de skill: de 0 a 700, com até uma casa decimal.',
      ],
    });
    expect(buildRecipeEdit({ ...recipeDraft(AXE), skillId: ' ', inputs: [{ itemId: '', quantity: '1' }], outputItemId: '', requiredToolTag: 'Martelo' })).toEqual({
      ok: false,
      errors: ['Escolha a skill.', 'Pelo menos um insumo.', 'Escolha o produto.', 'Ferramenta: minúsculas, dígitos e hífen (ex.: hammer).'],
    });
  });

  it('estação (spec 054 FR-002): vai e volta pelo rascunho; vazia some; formato inválido é recusado', () => {
    const forged = { ...AXE, station: 'FORGE' };
    expect(recipeDraft(forged).station).toBe('FORGE');
    const built = buildRecipeEdit(recipeDraft(forged));
    expect(built.ok && built.value.edit.station).toBe('FORGE');
    const plain = buildRecipeEdit(recipeDraft(AXE));
    expect(plain.ok && 'station' in plain.value.edit).toBe(false);
    expect(buildRecipeEdit({ ...recipeDraft(AXE), station: 'forja!' })).toMatchObject({ ok: false });
  });

  it('resume a receita com os nomes do catálogo (id desconhecido aparece cru)', () => {
    expect(describeRecipe(AXE, CATALOG)).toBe('2 Madeira + 3 Pedra → 1 Machado de Pedra');
    expect(describeRecipe({ ...AXE, inputs: { ouro: 1 } }, CATALOG)).toBe('1 ouro → 1 Machado de Pedra');
  });
});
