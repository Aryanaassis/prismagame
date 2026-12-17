import { NOURISHMENT, foodErrors, haveMeal, laborMs } from '../../src/domain/nourishment';
import { afterTaking, madeObjects, objectBook, placed, regrowthErrors } from '../../src/domain/object-life';
import { ALPHA } from '../support/alpha';

const NOW = 1_000_000_000;
const BREAD = { heals: 12, fedMs: 4 * 3_600_000 };

describe('alimentação (spec 069)', () => {
  it('cura sem passar do máximo e soma tempo até o teto', () => {
    expect(haveMeal(BREAD, { health: 95, healthMax: 100 }, NOW)).toEqual({ ok: true, health: 100, meal: { fedUntil: NOW + BREAD.fedMs, lastMealAt: NOW } });
    const fed = { health: 100, healthMax: 100, fedUntil: NOW + NOURISHMENT.maxFedMs - 60_000, lastMealAt: 1 };
    expect(haveMeal(BREAD, fed, NOW)).toMatchObject({ ok: true, meal: { fedUntil: NOW + NOURISHMENT.maxFedMs } });
  });

  it('recusas: não é comida, acabou de comer, satisfeito', () => {
    expect(haveMeal(undefined, { health: 1, healthMax: 100 }, NOW)).toEqual({ ok: false, reason: 'NOT_FOOD' });
    expect(haveMeal(BREAD, { health: 1, healthMax: 100, lastMealAt: NOW - 59_999 }, NOW)).toEqual({ ok: false, reason: 'JUST_ATE' });
    expect(haveMeal(BREAD, { health: 100, healthMax: 100, fedUntil: NOW + NOURISHMENT.maxFedMs, lastMealAt: 1 }, NOW)).toEqual({ ok: false, reason: 'NOT_HUNGRY' });
    expect(haveMeal({ heals: 5, fedMs: 0 }, { health: 100, healthMax: 100 }, NOW)).toEqual({ ok: false, reason: 'NOT_HUNGRY' });
  });

  it('o trabalho só acelera enquanto o efeito dura', () => {
    expect([laborMs(1100, undefined, NOW), laborMs(1100, NOW, NOW), laborMs(1100, NOW + 1, NOW)]).toEqual([1100, 1100, 1000]);
  });

  it('comida inválida no conteúdo é recusada', () => {
    expect(foodErrors([{ id: 'a', food: { heals: 0, fedMs: 0 } }, { id: 'b', food: { heals: -1, fedMs: 5 } }, { id: 'c', food: BREAD }, { id: 'd' }])).toEqual(['item a: comida inválida', 'item b: comida inválida']);
  });
});

describe('a lavoura da Alfa (spec 068)', () => {
  const book = objectBook(ALPHA.objects);
  const crops = ALPHA.structures!.filter((s) => s.soil);

  it('cada cultura brota, amadurece, rende mais do que se planta e passa do ponto em 7 dias', () => {
    expect(crops.map((s) => s.id)).toEqual(['plant-wheat', 'plant-potato', 'plant-rice']);
    for (const s of crops) {
      const sprout = book.get('object' in s.places ? s.places.object : '')!;
      const ripe = book.get(sprout.regrowth!.into!)!;
      const [crop, sown] = Object.entries(s.inputs)[0]!;
      expect([sprout.clearable, sprout.blocks, ripe.blocks, Object.keys(sprout.stock)]).toEqual([true, false, false, []]);
      expect(ripe.stock[crop]!).toBeGreaterThan(sown);
      expect(ripe.regrowth).toEqual({ afterMs: 7 * 86_400_000 });
      expect(ALPHA.recipes.some((r) => r.inputs[crop] && ALPHA.items.find((i) => i.id === r.outputItemId)?.food)).toBe(true);
    }
  });

  it('o que se cozinha alimenta, e a enxada e a primeira semente estão ao alcance', () => {
    const cooked = ALPHA.recipes.filter((r) => r.station === 'FIREPIT').map((r) => r.outputItemId);
    expect(cooked.filter((id) => !ALPHA.items.find((i) => i.id === id)?.food)).toEqual([]);
    const loot = new Set(ALPHA.creatures.flatMap((c) => c.loot.map((l) => l.itemId)));
    const sold = new Set(ALPHA.economy!.merchants.flatMap((m) => m.sells.map((o) => o.itemId)));
    for (const s of crops) expect(Object.keys(s.inputs).every((id) => loot.has(id) || sold.has(id))).toBe(true);
    expect(ALPHA.recipes.some((r) => r.outputItemId === 'stone-hoe')).toBe(true);
  });

  it('é do jogador a obra e tudo em que ela se transforma; a árvore não', () => {
    const made = madeObjects(ALPHA.structures!, book);
    expect(['WHEAT_SPROUT', 'WHEAT_RIPE', 'WORKBENCH', 'CHEST_WOOD'].every((id) => made.has(id))).toBe(true);
    expect(['TREE', 'STUMP', 'STONE'].some((id) => made.has(id))).toBe(false);
  });

  it('colhida pela metade, o prazo recomeça; renascimento sem destino é válido', () => {
    const ripe = placed('WHEAT_RIPE', book, NOW);
    const left = afterTaking({ object: 'WHEAT_RIPE', resources: ripe.resources }, { resourceId: 'wheat', quantity: 3 }, book, NOW + 5);
    expect(left).toEqual({ object: 'WHEAT_RIPE', resources: { wheat: 2 }, regrowsAt: NOW + 5 + 7 * 86_400_000 });
    expect(regrowthErrors([{ id: 'A', blocks: false, stock: {}, regrowth: { afterMs: 5 } }, { id: 'B', blocks: false, stock: {}, regrowth: { into: 'C', afterMs: 5 } }])).toEqual(['objeto B: regrowth.into inexistente C']);
  });
});
