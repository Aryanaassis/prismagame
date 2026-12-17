import { pointerAction, standBeside } from '../pointer-action';
import type { Catalog, CharacterState, Tile } from '../protocol';
import { toggleRun, wantsRun } from '../vitals-view';
import { rideOf, slotFor, toolsInUse, wornItems } from '../worn';
import { runBlocked } from '../vitals-view';

const catalog = {
  items: [
    { id: 'stone-axe', name: 'Machado de Pedra', type: 'TOOL', weightGrams: 2000, toolTag: 'axe', toolSpeed: 1 },
    { id: 'iron-axe', name: 'Machado de Ferro', type: 'TOOL', weightGrams: 2000, toolTag: 'axe', toolSpeed: 1.5 },
    { id: 'stone-pickaxe', name: 'Picareta', type: 'TOOL', weightGrams: 2000, toolTag: 'pickaxe' },
    { id: 'wood', name: 'Madeira', type: 'RESOURCE', weightGrams: 1000, toolTag: null },
    { id: 'spear', name: 'Lança', type: 'WEAPON', weightGrams: 1000, toolTag: null, weaponDamage: 8 },
    { id: 'dagger', name: 'Adaga', type: 'WEAPON', weightGrams: 500, toolTag: null, weaponDamage: 5 },
    { id: 'coat', name: 'Gibão', type: 'ARMOR', weightGrams: 3000, toolTag: null, armorValue: 6 },
  ],
  resources: [{ id: 'wood', itemId: 'wood', requiredSkillId: 'woodcutting', requiredToolTag: 'axe' }],
  biomes: [{ id: 'PLAINS', name: 'Planície', traversal: 'LAND', moveCost: 1 }, { id: 'WATER', name: 'Água', traversal: 'WATER', moveCost: 1 }],
  objects: [
    { id: 'TREE', name: 'Árvore', blocks: true, verb: 'Cortar' },
    { id: 'ROCK', name: 'Rocha', blocks: true, verb: 'Minerar' },
    { id: 'WORKBENCH', name: 'Bancada', blocks: true },
    { id: 'CHEST_WOOD', name: 'Baú', blocks: true },
    { id: 'ENTRANCE', name: 'Entrada', blocks: false, linksLevels: true },
  ],
  transports: [{ id: 'pack-mule', kind: 'MOUNT', speedFactor: 0.9, carryBonusGrams: 50_000 }, { id: 'wooden-cart', kind: 'VEHICLE', speedFactor: 0.85, carryBonusGrams: 120_000 }],
  gearQuality: { COMMON: 1, EXCELLENT: 1.15, MASTERWORK: 1.3 },
  moveTimeMs: 1000,
} as unknown as Catalog;
const hero = (over: Partial<CharacterState> = {}): CharacterState => ({ id: 'c1', name: 'Ana', position: { q: 0, r: 0 }, level: 0, isOnline: true, skills: [{ skillId: 'woodcutting', value: 0, isLocked: false }], inventory: { 'stone-axe': 1 }, inventoryWeightCurrent: 0, inventoryWeightMax: 30_000, activeJob: null, ...over }) as CharacterState;
const tile = (q: number, r: number, over: Partial<Tile> = {}): Tile => ({ coord: { q, r }, terrain: 'PLAINS', resources: {}, ...over });
const act = (t: Tile, over: Partial<Parameters<typeof pointerAction>[0]> = {}, who = hero()) => pointerAction({ tile: t, character: who, catalog, ...over });

describe('o clique esquerdo (spec 074 FR-002)', () => {
  it('chão livre: pezinhos; correndo: raio; o próprio hexágono vazio: nada', () => {
    expect(act(tile(2, 0))).toMatchObject({ cursor: 'walk', label: 'Ir para cá', intent: { kind: 'move' }, near: false });
    if (!wantsRun()) toggleRun();
    expect(act(tile(2, 0))?.cursor).toBe('run');
    toggleRun();
    expect(act(tile(0, 0))).toBeNull();
  });

  it('árvore: machado e coleta; sem a ferramenta, bloqueado com o motivo', () => {
    const tree = tile(3, 0, { object: 'TREE', resources: { wood: 4 } });
    expect(act(tree)).toMatchObject({ cursor: 'chop', label: 'Cortar Árvore', intent: { kind: 'gather', resourceId: 'wood' }, near: true });
    expect(act(tree, {}, hero({ inventory: {} }))).toMatchObject({ cursor: 'blocked', intent: null });
    expect(act(tile(1, 0, { object: 'ROCK' }))?.cursor).toBe('blocked');
  });

  it('criatura e inimigo: espada; aliado não', () => {
    const fauna = [{ entityId: 'f', speciesId: 'wolf', name: 'Lobo', tier: 1, behavior: 'AGGRESSIVE', coord: { q: 2, r: 0 } }] as never;
    expect(act(tile(2, 0), { fauna })).toMatchObject({ cursor: 'attack', label: 'Caçar Lobo', intent: { kind: 'hunt', creatureId: 'wolf' } });
    const foe = { characterId: 'c2', name: 'Bia', position: { q: 2, r: 0 }, relation: 'HOSTILE' } as never;
    expect(act(tile(2, 0), { characters: [foe] })).toMatchObject({ cursor: 'attack', intent: { kind: 'attack', characterId: 'c2' } });
    expect(act(tile(2, 0), { characters: [{ ...(foe as object), relation: 'ALLY' } as never] })?.cursor).toBe('walk');
  });

  it('baú abre, bancada leva ao Criar, entrada desce; nunca desmonta no clique', () => {
    expect(act(tile(1, 0, { object: 'CHEST_WOOD' }))).toMatchObject({ cursor: 'open', intent: { kind: 'chest' } });
    expect(act(tile(1, 0, { object: 'WORKBENCH' }))).toMatchObject({ cursor: 'craft', intent: { kind: 'craft' } });
    expect(act(tile(1, 0, { object: 'ENTRANCE' }))).toMatchObject({ cursor: 'climb', intent: { kind: 'move', level: -1 } });
  });

  it('água: sem barco, bloqueado; o próprio barco embarca; a bordo, navega', () => {
    const water = tile(1, 0, { terrain: 'WATER' });
    expect(act(water)?.cursor).toBe('blocked');
    const moored = hero({ vessels: [{ id: 'b', kind: 'RAFT', at: { q: 1, r: 0 }, refits: {} }] });
    expect(act({ ...water, object: 'RAFT' }, {}, moored)).toMatchObject({ cursor: 'board', intent: { kind: 'move' } });
    const aboard = hero({ vessels: [{ id: 'b', kind: 'RAFT', at: null, refits: {} }] });
    expect(act(tile(2, 0, { terrain: 'WATER' }), {}, aboard)).toMatchObject({ cursor: 'sail', label: 'Navegar para cá' });
  });

  it('ocupado em outra ação, espera; andando, muda de ideia', () => {
    const job = (type: string) => ({ jobId: 'j', type, resourceId: null, target: { q: 1, r: 0 }, completesAt: 1 });
    expect(act(tile(2, 0), {}, hero({ activeJob: job('GATHER') as never }))).toMatchObject({ cursor: 'wait', intent: null });
    expect(act(tile(2, 0), {}, hero({ activeJob: job('MOVE') as never }))?.cursor).toBe('walk');
  });

  it('onde ficar: o vizinho livre mais perto de quem anda', () => {
    const tiles = [tile(0, 0), tile(1, 0), tile(2, 0, { object: 'TREE' }), tile(3, 0), tile(2, -1, { terrain: 'WATER' })];
    expect(standBeside({ q: 2, r: 0 }, hero(), tiles, catalog)).toEqual({ q: 1, r: 0 });
    expect(standBeside({ q: 9, r: 9 }, hero(), tiles, catalog)).toBeNull();
  });
});

describe('o que está em uso (spec 075 FR-003)', () => {
  const owner = hero({ inventory: { spear: 1, dagger: 1, coat: 1, 'stone-axe': 1, 'iron-axe': 1, 'pack-mule': 1, 'wooden-cart': 1 } });

  it('automático: o melhor; escolhido: ele; vazio: nada', () => {
    expect(wornItems(owner, catalog)).toMatchObject({ weapon: { itemId: 'spear', auto: true }, armor: { itemId: 'coat' }, mount: { itemId: 'pack-mule' }, vehicle: { itemId: 'wooden-cart' } });
    const chosen = { ...owner, loadout: { weapon: { itemId: 'dagger', quality: 'COMMON' as const }, armor: null } };
    expect(wornItems(chosen, catalog)).toMatchObject({ weapon: { itemId: 'dagger', auto: false }, armor: null });
    expect([slotFor('coat', catalog), slotFor('wooden-cart', catalog), slotFor('wood', catalog)]).toEqual(['armor', 'vehicle', null]);
  });

  it('ferramentas: a mais rápida de cada tipo; a que falta aparece vazia', () => {
    expect(toolsInUse(owner, catalog).map((t) => [t.tag, t.item?.itemId ?? null])).toEqual([['axe', 'iron-axe'], ['pickaxe', null]]);
  });

  it('o transporte em uso dá o nome da barra e decide se dá para correr, como no servidor', () => {
    const named = { ...catalog, items: [...catalog.items, { id: 'pack-mule', name: 'Mula de Carga', type: 'EQUIPMENT', weightGrams: 0, toolTag: null }, { id: 'wooden-cart', name: 'Carroça de Madeira', type: 'EQUIPMENT', weightGrams: 0, toolTag: null }] } as Catalog;
    expect(rideOf(owner, named)).toEqual({ label: 'Mula + Carroça', paced: true });
    expect(rideOf({ ...owner, loadout: { vehicle: null } }, catalog)).toEqual({ label: 'pack-mule', paced: true });
    expect(rideOf({ ...owner, loadout: { mount: null, vehicle: null } }, catalog)).toEqual({ label: null, paced: false });
    expect(rideOf(owner, null)).toEqual({ label: null, paced: false });
    expect(runBlocked(owner, catalog)).toContain('desmonte');
    // desmontado, corre mesmo carregando a mula (spec 075)
    expect(runBlocked({ ...owner, loadout: { mount: null, vehicle: null } }, catalog)).toBeNull();
  });
});
