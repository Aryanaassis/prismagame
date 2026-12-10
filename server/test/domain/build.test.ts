import { type BuildSite, type StructureContent, placementProblem, resolveBuild, structureErrors, validateBuildStart, workbenchDuration } from '../../src/domain/build';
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
  ] as const)('%s', (_n, structure, message) => {
    expect(structureErrors([structure as StructureContent], ctx).join('; ')).toMatch(message);
  });

  it('id duplicado', () => {
    expect(structureErrors([WALL, WALL], ctx)).toContain('construção duplicada: wooden-wall');
  });
});
