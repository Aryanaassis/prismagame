import { type ObjectBook, afterTaking, objectBook, placed, regrowthErrors } from '../../src/domain/object-life';

const HOUR = 3_600_000;
const OBJECTS = [
  { id: 'TREE', name: 'Árvore', blocks: true, stock: { wood: 5 }, verb: 'Cortar', depletedInto: 'STUMP' },
  { id: 'STUMP', name: 'Toco', blocks: false, stock: {}, regrowth: { into: 'TREE', afterMs: 24 * HOUR } },
  { id: 'BUSH', name: 'Arbusto', blocks: false, stock: { fruit: 3 }, verb: 'Colher', depletedInto: 'BUSH_BARE' },
  { id: 'BUSH_BARE', name: 'Arbusto colhido', blocks: false, stock: {}, regrowth: { into: 'BUSH', afterMs: 8 * HOUR } },
  { id: 'ROCK', name: 'Rocha', blocks: true, stock: { stone: 3 }, verb: 'Minerar' },
];
const book: ObjectBook = objectBook(OBJECTS);

describe('objeto depois da coleta (spec 010 FR-002)', () => {
  it('com estoque sobrando, só o estoque cai', () => {
    expect(afterTaking({ object: 'TREE', resources: { wood: 5 } }, { resourceId: 'wood', quantity: 2 }, book, 1000)).toEqual({
      object: 'TREE',
      resources: { wood: 3 },
      regrowsAt: null,
    });
  });

  it('a árvore esgotada vira toco, com a hora de rebrota do toco', () => {
    expect(afterTaking({ object: 'TREE', resources: { wood: 1 } }, { resourceId: 'wood', quantity: 1 }, book, 1000)).toEqual({
      object: 'STUMP',
      resources: {},
      regrowsAt: 1000 + 24 * HOUR,
    });
  });

  it('a rocha esgotada sai do hexágono e não volta (DEC-31)', () => {
    expect(afterTaking({ object: 'ROCK', resources: { stone: 1 } }, { resourceId: 'stone', quantity: 1 }, book, 1000)).toEqual({ object: null, resources: {}, regrowsAt: null });
  });

  it('objeto fora do livro (conteúdo antigo) esgotado sai, como na spec 008', () => {
    expect(afterTaking({ object: 'GHOST', resources: { wood: 1 } }, { resourceId: 'wood', quantity: 1 }, book, 1000)).toEqual({ object: null, resources: {}, regrowsAt: null });
  });

  it('sem objeto, o estoque do chão (mundos de teste) só cai e nada some', () => {
    expect(afterTaking({ object: null, resources: { wood: 1 } }, { resourceId: 'wood', quantity: 1 }, book, 1000)).toEqual({ object: null, resources: { wood: 0 }, regrowsAt: null });
  });

  it('coleta de zero (rendimento nulo) não esgota um objeto com outro recurso', () => {
    const tile = { object: 'TREE', resources: { wood: 2, fruit: 0 } };
    expect(afterTaking(tile, { resourceId: 'fruit', quantity: 0 }, book, 1000).object).toBe('TREE');
  });

  it('tirar mais do que há é erro de programação', () => {
    expect(() => afterTaking({ object: 'TREE', resources: { wood: 1 } }, { resourceId: 'wood', quantity: 2 }, book, 1000)).toThrow(/negativo/);
  });
});

describe('objeto colocado num hexágono (renascimento e editor, FR-003, FR-007)', () => {
  it('vem com o estoque inicial e, se renasce, com a hora', () => {
    expect(placed('TREE', book, 50)).toEqual({ object: 'TREE', resources: { wood: 5 }, regrowsAt: null });
    expect(placed('BUSH_BARE', book, 50)).toEqual({ object: 'BUSH_BARE', resources: {}, regrowsAt: 50 + 8 * HOUR });
    expect(placed(null, book, 50)).toEqual({ object: null, resources: {}, regrowsAt: null });
  });
});

describe('validação do ciclo de vida (FR-006)', () => {
  it('conteúdo coerente não tem erro', () => {
    expect(regrowthErrors(OBJECTS)).toEqual([]);
  });

  it.each([
    ['depletedInto inexistente', [{ ...OBJECTS[0]!, depletedInto: 'NADA' }], /TREE: depletedInto inexistente NADA/],
    ['regrowth.into inexistente', [{ ...OBJECTS[1]!, regrowth: { into: 'NADA', afterMs: 1 } }], /STUMP: regrowth.into inexistente NADA/],
    ['afterMs não positivo', [{ ...OBJECTS[1]!, regrowth: { into: 'TREE', afterMs: 0 } }], /STUMP: regrowth.afterMs deve ser inteiro > 0/],
    ['verbo vazio', [{ ...OBJECTS[0]!, verb: ' ' }], /TREE: verbo vazio/],
    ['esgota em si mesmo', [{ ...OBJECTS[0]!, depletedInto: 'TREE' }], /TREE: esgotamento em ciclo/],
    ['ciclo de esgotamento', [{ ...OBJECTS[0]!, depletedInto: 'BUSH' }, { ...OBJECTS[2]!, depletedInto: 'TREE' }], /esgotamento em ciclo/],
  ])('%s', (_name, replaced, message) => {
    const ids = new Set(replaced.map((o) => o.id));
    const objects = [...OBJECTS.filter((o) => !ids.has(o.id)), ...replaced];
    expect(regrowthErrors(objects).join('; ')).toMatch(message);
  });
});
