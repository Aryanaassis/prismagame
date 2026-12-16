/** Sessão de jogo falsa e dados mínimos para os testes de tela do /play. */
import type { GameSession } from '@/hooks/useGame';
import type { Catalog, CharacterState, Viewport } from '@/lib/game-client/protocol';

export const ORIGIN = { q: 0, r: 0 };
export const EAST = { q: 1, r: 0 };
export const CATALOG: Catalog = {
  items: [
    { id: 'primitive-axe', name: 'Machado Primitivo', type: 'TOOL', weightGrams: 2000, toolTag: 'axe' },
    { id: 'wood', name: 'Madeira', type: 'RESOURCE', weightGrams: 1000, toolTag: null },
  ],
  resources: [{ id: 'wood', itemId: 'wood', requiredSkillId: 'woodcutting', requiredToolTag: 'axe' }],
  biomes: [{ id: 'PLAINS', name: 'Planície', traversal: 'LAND', moveCost: 1 }],
  moveTimeMs: 3000,
};
export const HERO: CharacterState = {
  id: 'c1',
  name: 'Ana',
  position: { q: 0, r: 0 },
  isOnline: true,
  skills: [{ skillId: 'woodcutting', value: 105, isLocked: false }],
  inventory: { 'primitive-axe': 1, wood: 2 },
  inventoryWeightCurrent: 4000,
  inventoryWeightMax: 30000,
  activeJob: null,
};
export const VIEW: Viewport = {
  center: { q: 0, r: 0 },
  radius: 1,
  tiles: [
    { coord: { q: 0, r: 0 }, terrain: 'FOREST', resources: { wood: 5 } },
    { coord: { q: 1, r: 0 }, terrain: 'PLAINS', resources: {} },
    { coord: { q: 3, r: 0 }, terrain: 'DESCONHECIDO', resources: {} },
  ],
};

export function session(overrides: Partial<GameSession> = {}): GameSession {
  return {
    phase: 'playing',
    characters: [],
    catalog: CATALOG,
    character: HERO,
    viewport: VIEW,
    error: null,
    connected: true,
    lastEvent: null,
    events: [],
    hunts: null,
    signIn: jest.fn(async () => undefined),
    signOut: jest.fn(async () => undefined),
    select: jest.fn(async () => undefined),
    createCharacter: jest.fn(async () => undefined),
    gather: jest.fn(async () => undefined),
    build: jest.fn(async () => undefined),
    dismantle: jest.fn(async () => undefined),
    loadChest: jest.fn(async () => ({ items: [], usedGrams: 0, capacityGrams: 100_000 })),
    chestDeposit: jest.fn(async () => undefined),
    chestWithdraw: jest.fn(async () => undefined),
    loadMap: jest.fn(async () => null),
    loadChat: jest.fn(async () => []),
    sendChat: jest.fn(async () => true),
    loadCities: jest.fn(async () => []),
    foundCity: jest.fn(async () => undefined),
    runForMayor: jest.fn(async () => undefined),
    voteMayor: jest.fn(async () => undefined),
    setCityPolicy: jest.fn(async () => undefined),
    loadCityOrders: jest.fn(async () => []),
    postSellOrder: jest.fn(async () => undefined),
    buyOrder: jest.fn(async () => undefined),
    cancelOrder: jest.fn(async () => undefined),
    loadWars: jest.fn(async () => []),
    declareWar: jest.fn(async () => undefined),
    buildControlTower: jest.fn(async () => undefined),
    craft: jest.fn(async () => undefined),
    move: jest.fn(async () => undefined),
    hunt: jest.fn(async () => undefined),
    pvpAttack: jest.fn(async () => undefined),
    claimHex: jest.fn(async () => undefined),
    abandonHex: jest.fn(async () => undefined),
    explore: jest.fn(async () => undefined),
    prospect: jest.fn(async () => undefined),
    terraform: jest.fn(async () => undefined),
    trade: jest.fn(async () => undefined),
    loadClan: jest.fn(async () => ({ clan: null, rankId: null, invitations: [], application: null })),
    browseClans: jest.fn(async () => ({ clans: [], total: 0 })),
    clanAction: jest.fn(async () => undefined),
    enterDungeon: jest.fn(async () => undefined),
    leaveDungeon: jest.fn(async () => undefined),
    loadMagic: jest.fn(async () => null),
    assembleGrimoire: jest.fn(async () => false),
    bindTome: jest.fn(async () => false),
    awakenSupreme: jest.fn(async () => false),
    castSpell: jest.fn(async () => null),
    toggleLock: jest.fn(async () => undefined),
    deleteAccount: jest.fn(async () => undefined),
    dismissError: jest.fn(),
    ...overrides,
  };
}
