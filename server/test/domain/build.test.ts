import { type BuildSite, type StructureContent, dismantleRefund, placementProblem, resolveBuild, structureErrors, validateBuildStart, validateDismantleStart, workbenchDuration } from '../../src/domain/build';
import { seededRng } from '../../src/domain/random';

const WALL: StructureContent = {
  id: 'wooden-wall', name: 'Parede de madeira', places: { object: 'WALL_WOOD' }, inputs: { wood: 3 }, requiredToolTag: 'hammer',
  skillId: 'crafting', baseTimeMs: 6000, gainChance: 1, gainAmount: 1,
};
const FLOOR: StructureContent = { ...WALL, id: 'wood-floor', name: 'Piso de madeira', places: { floor: 'FLOOR_WOOD' }, inputs: { wood: 2 } };
const BENCH: StructureContent = { ...WALL, id: 'workbench', name: 'Bancada', places: { object: 'WORKBENCH' } };
const PASSAGE: StructureContent = {
  ...WALL, id: 'passage', name: 'Passagem', places: { object: 'PASSAGE' }, bothLevels: true, clears: ['ROCK', 'VEIN'], requiredToolTag: 'pickaxe', skillId: 'mining',
};
const rules = {
  traversal: (terrain: string) => (terrain === 'WATER' ? ('WATER' as const) : terrain === 'NOWHERE' ? undefined : ('LAND' as const)),
  blocks: (object: string) => ['WALL_WOOD', 'ROCK', 'TREE'].includes(object),
};
const land = (over: Partial<BuildSite> = {}): BuildSite => ({ here: { terrain: 'PLAINS', object: null }, occupied: false, ...over });

describe('onde se constrói (spec 011 FR-003)', () => {
  it('terra vazia serve para tudo', () => {
    for (const s of [WALL, FLOOR, BENCH]) expect(placementProblem(s, land(), rules)).toBeNull();
  });

  it.each([
    ['hexágono inexistente', WALL, { here: null }, 'NOT_AT_LOCATION'],
    ['água', WALL, { here: { terrain: 'WATER', object: null } }, 'UNBUILDABLE'],
    ['chão desconhecido', WALL, { here: { terrain: 'NOWHERE', object: null } }, 'UNBUILDABLE'],
    ['sem chão', WALL, { here: { object: null } }, 'UNBUILDABLE'],
    ['já tem objeto', BENCH, { here: { terrain: 'PLAINS', object: 'BUSH' } }, 'TILE_TAKEN'],
    ['parede sobre alguém', WALL, { occupied: true }, 'TILE_OCCUPIED'],
    ['piso igual ao chão', FLOOR, { here: { terrain: 'FLOOR_WOOD', object: null } }, 'TILE_TAKEN'],
    ['passagem sem o outro nível', PASSAGE, { other: null }, 'UNBUILDABLE'],
    ['passagem sobre objeto que não se cava', PASSAGE, { other: { terrain: 'CAVE_STONE', object: 'ENTRANCE' } }, 'TILE_TAKEN'],
    ['passagem sem lista do que limpa', (({ clears: _c, ...rest }) => rest)(PASSAGE) as StructureContent, { other: { terrain: 'CAVE_STONE', object: 'ROCK' } }, 'TILE_TAKEN'],
  ] as const)('%s', (_name, structure, over, reason) => {
    expect(placementProblem(structure, land(over as Partial<BuildSite>), rules)).toBe(reason);
  });

  it('bancada e piso vão onde há alguém (não bloqueiam); passagem cava a rocha de baixo', () => {
    expect(placementProblem(BENCH, land({ occupied: true }), rules)).toBeNull();
    expect(placementProblem(FLOOR, land({ occupied: true }), rules)).toBeNull();
    expect(placementProblem(PASSAGE, land({ other: { terrain: 'CAVE_STONE', object: 'ROCK' } }), rules)).toBeNull();
    expect(placementProblem(PASSAGE, land({ other: { terrain: 'CAVE_STONE', object: null } }), rules)).toBeNull();
  });
});

describe('resto que a obra limpa (spec 063 FR-002)', () => {
  const withRubble = { ...rules, clearable: (object: string) => object === 'STONE_SPENT' };

  it('o cascalho não ocupa o lugar, nem no outro nível da passagem; os outros restos ocupam', () => {
    const on = (object: string) => land({ here: { terrain: 'PLAINS', object } });
    for (const s of [WALL, FLOOR, BENCH]) expect(placementProblem(s, on('STONE_SPENT'), withRubble)).toBeNull();
    expect(placementProblem(WALL, on('STUMP'), withRubble)).toBe('TILE_TAKEN');
    expect(placementProblem(PASSAGE, land({ other: { terrain: 'PLAINS', object: 'STONE_SPENT' } }), withRubble)).toBeNull();
  });
});

describe('início da construção (FR-002)', () => {
  const character = {
    busyJobId: null,
    skills: [{ skillId: 'crafting', value: 100, isLocked: false }],
    tools: [{ tag: 'hammer', quality: 'COMMON' as const }],
    inventory: [{ itemId: 'wood', quality: 'COMMON' as const, quantity: 5 }],
  };
  const start = (over: Partial<Parameters<typeof validateBuildStart>[0]> = {}) => validateBuildStart({ character, structure: WALL, distance: 1, site: land(), rules, ...over });

  it('retira os materiais e dura base / (1 + skill × 0,01)', () => {
    expect(start()).toEqual({ ok: true, durationMs: Math.round(6000 / 1.1), consumed: [{ itemId: 'wood', quality: 'COMMON', quantity: 3 }] });
  });

  it.each([
    ['ocupado', { character: { ...character, busyJobId: 'j' } }, 'BUSY'],
    ['longe', { distance: 2 }, 'NOT_AT_LOCATION'],
    ['sem martelo', { character: { ...character, tools: [] } }, 'MISSING_TOOL'],
    ['sem madeira', { character: { ...character, inventory: [] } }, 'MISSING_INPUTS'],
    ['lugar ruim', { site: land({ occupied: true }) }, 'TILE_OCCUPIED'],
  ] as const)('recusa %s', (_n, over, reason) => {
    expect(start(over as never)).toEqual({ ok: false, reason });
  });
});

describe('conclusão e bancada (FR-004, FR-005)', () => {
  it('a skill sobe com gainChance', () => {
    const out = resolveBuild({ skills: [{ skillId: 'crafting', value: 100, isLocked: false }], structure: WALL }, seededRng(1));
    expect(out.skillGain).toBe(1);
    expect(out.skills).toEqual([{ skillId: 'crafting', value: 101, isLocked: false }]);
    expect(resolveBuild({ skills: [], structure: { ...WALL, gainChance: 0 } }, seededRng(1)).skillGain).toBe(0);
  });

  it('a bancada divide o tempo da criação', () => {
    expect(workbenchDuration(10_000, true, 1.25)).toBe(8000);
    expect(workbenchDuration(10_000, false, 1.25)).toBe(10_000);
  });
});

describe('validação das construções (FR-001)', () => {
  const ctx = {
    objects: new Set(['WALL_WOOD', 'WORKBENCH', 'PASSAGE', 'ROCK', 'VEIN']),
    builtFloors: new Set(['FLOOR_WOOD']),
    items: new Set(['wood', 'stone']),
    skills: new Set(['crafting', 'mining']),
    toolTags: new Set(['hammer', 'pickaxe']),
  };

  it('conteúdo coerente não tem erro', () => {
    expect(structureErrors([WALL, FLOOR, BENCH, PASSAGE], ctx)).toEqual([]);
  });

  it.each([
    ['objeto inexistente', { ...WALL, places: { object: 'NADA' } }, /wooden-wall: objeto inexistente NADA/],
    ['chão que não é piso', { ...FLOOR, places: { floor: 'PLAINS' } }, /wood-floor: chão PLAINS não é bioma de camada BUILT/],
    ['item inexistente', { ...WALL, inputs: { ouro: 1 } }, /wooden-wall: insumo inexistente ouro/],
    ['quantidade inválida', { ...WALL, inputs: { wood: 0 } }, /wooden-wall: quantidade inválida de wood/],
    ['sem insumos', { ...WALL, inputs: {} }, /wooden-wall: sem insumos/],
    ['skill inexistente', { ...WALL, skillId: 'magia' }, /wooden-wall: skill inexistente magia/],
    ['ferramenta inexistente', { ...WALL, requiredToolTag: 'serra' }, /wooden-wall: ferramenta inexistente serra/],
    ['tempo inválido', { ...WALL, baseTimeMs: 0 }, /wooden-wall: baseTimeMs deve ser inteiro > 0/],
    ['chance inválida', { ...WALL, gainChance: 2 }, /wooden-wall: gainChance fora de \[0, 1\]/],
    ['cava objeto inexistente', { ...PASSAGE, clears: ['NADA'] }, /passage: clears inexistente NADA/],
    ['piso em dois níveis', { ...FLOOR, bothLevels: true }, /wood-floor: só objeto vai nos dois níveis/],
    ['sem nome', { ...WALL, name: ' ' }, /wooden-wall: sem nome/],
    ['ganho inválido', { ...WALL, gainAmount: -1 }, /gainAmount deve ser inteiro >= 0/],
    ['ganho fracionário', { ...WALL, gainAmount: 0.5 }, /gainAmount deve ser inteiro >= 0/],
  ] as const)('%s', (_n, structure, message) => {
    expect(structureErrors([structure as StructureContent], ctx).join('; ')).toMatch(message);
  });

  it('id duplicado', () => {
    expect(structureErrors([WALL, WALL], ctx)).toContain('construção duplicada: wooden-wall');
  });
});

describe('obra modular: as mesmas regras de lugar da obra inteira (spec 049 FR-004)', () => {
  const at = (here: Partial<NonNullable<BuildSite['here']>>, occupied = false): BuildSite => ({ here: { terrain: 'PLAINS', object: null, ...here }, occupied });

  it.each([
    ['parede parcial sobre árvore', WALL, at({ object: 'TREE' }), 0b000011, 'TILE_TAKEN'],
    ['piso parcial sobre arbusto', FLOOR, at({ object: 'BUSH' }), 0b000111, 'TILE_TAKEN'],
    ['parede parcial sobre a parede inteira antiga', WALL, at({ object: 'WALL_WOOD' }), 0b000001, 'TILE_TAKEN'],
    ['fechar as 6 faces com alguém dentro', WALL, at({}, true), 0b111111, 'TILE_OCCUPIED'],
    ['completar as 6 faces com alguém dentro', WALL, at({ wallType: 'WALL_WOOD', wallMask: 0b000111 }, true), 0b111000, 'TILE_OCCUPIED'],
    ['máscara em estrutura que não é modular', BENCH, at({}), 0b000111, 'UNBUILDABLE'],
    ['máscara na passagem', PASSAGE, { ...at({}), other: { terrain: 'CAVE_STONE', object: null } }, 0b000001, 'UNBUILDABLE'],
    ['parede de outro tipo no hexágono', WALL, at({ wallType: 'WALL_STONE', wallMask: 0b000001 }), 0b000010, 'TILE_TAKEN'],
    ['piso de outro tipo no hexágono', FLOOR, at({ floorType: 'FLOOR_STONE', floorMask: 0b000001 }), 0b000010, 'TILE_TAKEN'],
    ['piso inteiro sobre piso inteiro do mesmo tipo', FLOOR, at({ floorType: 'FLOOR_WOOD', floorMask: 63 }), undefined, 'TILE_TAKEN'],
  ] as const)('%s', (_n, structure, site, mask, reason) => {
    expect(placementProblem(structure, site, rules, mask)).toBe(reason);
  });

  it('parede parcial em hexágono com alguém serve, desde que não feche as 6 faces', () => {
    expect(placementProblem(WALL, at({}, true), rules, 0b011111)).toBeNull();
    expect(placementProblem(FLOOR, at({}, true), rules, 0b111111)).toBeNull();
  });
});

describe('desmontar obra modular (spec 049 FR-002)', () => {
  const character = {
    busyJobId: null,
    skills: [{ skillId: 'crafting', value: 0, isLocked: false }],
    tools: [{ tag: 'hammer', quality: 'COMMON' as const }],
    inventory: [],
  };
  const walled = { terrain: 'PLAINS', object: null, wallType: 'WALL_WOOD', wallMask: 0b111111 };
  const go = (over: Partial<Parameters<typeof validateDismantleStart>[0]> = {}) =>
    validateDismantleStart({ character, structure: WALL, distance: 1, here: walled, mask: 0b111111, ...over });

  it('devolve 2/3 do material dos bits removidos, arredondado para baixo, e leva metade do tempo', () => {
    expect(go()).toEqual({ ok: true, durationMs: 3000, removedMask: 0b111111, refund: [{ itemId: 'wood', quality: 'COMMON', quantity: 2 }] });
    expect(go({ mask: 0b000111 })).toEqual({ ok: true, durationMs: 1500, removedMask: 0b000111, refund: [{ itemId: 'wood', quality: 'COMMON', quantity: 1 }] });
    expect(go({ mask: 0b000001 })).toEqual({ ok: true, durationMs: 500, removedMask: 0b000001, refund: [] });
  });

  it('só remove o que existe: bits pedidos fora do hexágono não contam', () => {
    expect(go({ here: { ...walled, wallMask: 0b000011 }, mask: 0b000111 })).toMatchObject({ ok: true, removedMask: 0b000011 });
  });

  it('nunca devolve mais do que custou, em qualquer ordem de construir e desmontar', () => {
    for (let qty = 1; qty <= 12; qty++) {
      const cheapest = Math.ceil((qty * 6) / 6);
      let refundOneByOne = 0;
      for (let b = 0; b < 6; b++) refundOneByOne += dismantleRefund({ wood: qty }, 1).reduce((s, x) => s + x.quantity, 0);
      const refundAll = dismantleRefund({ wood: qty }, 6).reduce((s, x) => s + x.quantity, 0);
      expect(Math.max(refundOneByOne, refundAll)).toBeLessThanOrEqual(cheapest);
    }
  });

  it.each([
    ['ocupado', { character: { ...character, busyJobId: 'j' } }, 'BUSY'],
    ['longe', { distance: 2 }, 'NOT_AT_LOCATION'],
    ['sem martelo', { character: { ...character, tools: [] } }, 'MISSING_TOOL'],
    ['sem hexágono', { here: null }, 'NOT_AT_LOCATION'],
    ['nada a desmontar', { here: { terrain: 'PLAINS', object: null } }, 'NOTHING_TO_DISMANTLE'],
    ['parede de outro tipo', { here: { ...walled, wallType: 'WALL_STONE' } }, 'NOTHING_TO_DISMANTLE'],
    ['estrutura que não é modular', { structure: BENCH }, 'UNBUILDABLE'],
    ['máscara inválida', { mask: 0 }, 'UNBUILDABLE'],
  ] as const)('recusa: %s', (_n, over, reason) => {
    expect(go(over as never)).toEqual({ ok: false, reason });
  });

  it('o piso desmonta pelos setores', () => {
    const floored = { terrain: 'PLAINS', object: null, floorType: 'FLOOR_WOOD', floorMask: 0b111111 };
    expect(go({ structure: FLOOR, here: floored, mask: 0b111111 })).toMatchObject({ ok: true, removedMask: 63, refund: [{ itemId: 'wood', quality: 'COMMON', quantity: 1 }] });
  });
});
