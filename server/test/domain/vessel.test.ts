import { validateContent } from '../../src/domain/game-content';
import { refitWork, vesselBook, vesselErrors, vesselHoldGrams, vesselStepMs } from '../../src/domain/vessel';
import { ALPHA } from '../support/alpha';

const book = vesselBook(ALPHA);
const boat = (kind: string, refits = {}) => ({ kind, refits });

describe('embarcações (spec 070)', () => {
  it('cada casco tem o seu passo e o seu porão, e as melhorias somam por nível', () => {
    expect([vesselStepMs(1000, boat('RAFT'), book), vesselStepMs(1000, boat('ROWBOAT'), book), vesselStepMs(1000, boat('SAILBOAT'), book)]).toEqual([1100, 800, 550]);
    expect(vesselStepMs(1000, boat('SAILBOAT', { 'vessel-sail': 3 }), book)).toBe(401);
    expect([vesselHoldGrams(boat('SAILBOAT'), book), vesselHoldGrams(boat('SAILBOAT', { 'vessel-hold': 2 }), book)]).toEqual([500_000, 700_000]);
    // melhoria ou casco que saiu do conteúdo não quebra nada; o piso é o dos transportes (DEC-84)
    expect([vesselStepMs(1000, boat('GONE', { gone: 2 }), book), vesselHoldGrams(boat('GONE', { gone: 2 }), book)]).toEqual([1000, 0]);
    expect(vesselStepMs(1000, boat('SAILBOAT', { 'vessel-sail': 50 }), book)).toBe(250);
  });

  it('o material da melhoria cresce com o nível', () => {
    const sail = ALPHA.structures.find((s) => s.id === 'vessel-sail')!;
    expect(refitWork(sail, { refits: {} }).inputs).toEqual({ 'fine-silk': 3, hardwood: 1 });
    expect(refitWork(sail, { refits: { 'vessel-sail': 2 } }).inputs).toEqual({ 'fine-silk': 9, hardwood: 3 });
  });

  it('o pacote da Alfa é válido e os erros de conteúdo são ditos', () => {
    expect(validateContent(ALPHA)).toEqual([]);
    expect(vesselErrors({ biomes: [], objects: [] })).toEqual([]);
    const raft = ALPHA.structures.find((s) => s.id === 'raft')!;
    const sail = ALPHA.structures.find((s) => s.id === 'vessel-sail')!;
    const errors = vesselErrors({
      ...ALPHA,
      vessels: [{ id: 'GHOST', stepFactor: 9, holdGrams: -1 }, { id: 'TREE', stepFactor: 1, holdGrams: 0 }],
      structures: [raft, { ...sail, places: { object: 'TREE' }, afloat: undefined as never, refit: { kinds: ['NOPE'], maxLevel: 0, stepFactor: 3 } }],
    });
    expect(errors).toEqual([
      'embarcação GHOST: objeto inexistente',
      'embarcação GHOST: stepFactor fora de [0.25, 2]',
      'embarcação GHOST: holdGrams deve ser inteiro >= 0',
      'embarcação GHOST: nenhuma obra a constrói',
      'embarcação TREE: o objeto não bloqueia, não tem estoque e apodrece (regrowth sem into)',
      'embarcação TREE: nenhuma obra a constrói',
      'construção raft: afloat sem casco',
      'melhoria vessel-sail: melhoria exige afloat',
      'melhoria vessel-sail: casco inexistente',
      'melhoria vessel-sail: maxLevel deve ser inteiro > 0',
      'melhoria vessel-sail: efeito inválido',
    ]);
  });
});
