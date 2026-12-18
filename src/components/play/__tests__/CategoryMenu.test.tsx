import { fireEvent, render, screen, within } from '@testing-library/react';
import { TileMenu } from '../SidePanels';
import { buildKind, lastBuild, rememberBuild, smartBuilds, type BuildOption } from '@/lib/game-client/build-view';
import type { Catalog, CharacterState, Tile } from '@/lib/game-client/protocol';

const STRUCTURES = [
  { id: 'wooden-wall', name: 'Parede de madeira', places: { object: 'WALL_WOOD' }, inputs: { wood: 3 }, requiredToolTag: null, skillId: 'crafting', baseTimeMs: 8000 },
  { id: 'workbench', name: 'Bancada', places: { object: 'WORKBENCH' }, inputs: { wood: 20 }, requiredToolTag: null, skillId: 'crafting', baseTimeMs: 8000 },
  { id: 'wood-floor', name: 'Piso de madeira', places: { floor: 'FLOOR_WOOD' }, inputs: { wood: 2 }, requiredToolTag: null, skillId: 'crafting', baseTimeMs: 8000 },
];
const CATALOG = {
  items: [{ id: 'wood', name: 'Madeira', type: 'RESOURCE', weightGrams: 1000, toolTag: null }, { id: 'axe', name: 'Machado', type: 'TOOL', weightGrams: 1000, toolTag: 'axe' }],
  resources: [{ id: 'wood', itemId: 'wood', requiredSkillId: 'woodcutting', requiredToolTag: 'axe' }],
  biomes: [{ id: 'PLAINS', name: 'Planície', traversal: 'LAND', moveCost: 1 }, { id: 'FOREST', name: 'Floresta', traversal: 'LAND', moveCost: 1 }],
  objects: [{ id: 'WALL_WOOD', name: 'Parede de madeira', blocks: true }, { id: 'WORKBENCH', name: 'Bancada', blocks: true }],
  structures: STRUCTURES, moveTimeMs: 1000,
} as unknown as Catalog;
const HERO = { id: 'c1', name: 'Ana', position: { q: 0, r: 0 }, level: 0, isOnline: true, skills: [{ skillId: 'woodcutting', value: 100, isLocked: false }], inventory: { axe: 1, wood: 5 }, inventoryWeightCurrent: 0, inventoryWeightMax: 30_000, activeJob: null } as unknown as CharacterState;
const FOREST: Tile = { coord: { q: 0, r: 0 }, terrain: 'FOREST', resources: { wood: 5 } };
const PLAIN: Tile = { coord: { q: 1, r: 0 }, terrain: 'PLAINS', resources: {} };

describe('menu por categoria (spec 080)', () => {
  beforeEach(() => localStorage.clear());

  it('uma categoria por vez: abre na mais útil e troca pelos ícones', () => {
    render(<TileMenu tile={FOREST} character={HERO} catalog={CATALOG} onGather={jest.fn()} onMove={jest.fn()} />);
    const tabs = screen.getAllByRole('tab').map((t) => t.getAttribute('aria-label'));
    expect(tabs).toEqual(['Coletar', 'Construir']);
    expect(screen.getByRole('button', { name: 'Coletar Madeira' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Construir / })).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Construir' }));
    expect(screen.queryByRole('button', { name: 'Coletar Madeira' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Construir' })).toHaveAttribute('aria-selected', 'true');
  });

  it('Construir: subgrupos por tipo, o que dá primeiro, o que falta dito por item, a última obra no topo', () => {
    const onBuild = jest.fn();
    render(<TileMenu tile={PLAIN} character={HERO} catalog={CATALOG} onGather={jest.fn()} onMove={jest.fn()} onBuild={onBuild} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Construir' }));
    const kinds = screen.getByRole('tablist', { name: 'Tipos de obra' });
    expect(within(kinds).getAllByRole('tab').map((t) => t.textContent)).toEqual(['Muros e portões', 'Pisos', 'Oficinas e baús']);
    expect(within(kinds).getByRole('tab', { name: 'Muros e portões' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(within(kinds).getByRole('tab', { name: 'Oficinas e baús' }));
    expect(screen.getByRole('button', { name: 'Construir Bancada' })).toBeDisabled();
    expect(screen.getByText('Faltam: 15 Madeira.')).toBeInTheDocument();
    fireEvent.click(within(kinds).getByRole('tab', { name: 'Pisos' }));
    fireEvent.click(screen.getByRole('button', { name: 'Construir Piso de madeira' }));
    expect(onBuild.mock.calls[0]?.[0]).toBe('wood-floor');
    expect(lastBuild()).toBe('wood-floor');
  });

  it('a ordem: última obra, as possíveis e o resto; obra modular completa some', () => {
    const o = (structureId: string, enabled: boolean, extra: Partial<BuildOption> = {}): BuildOption => ({ structureId, label: structureId, target: structureId, materials: '', time: '', enabled, ...extra });
    const list = [o('a', false), o('b', true), o('c', true), o('full', false, { modular: 'wall', currentMask: 63, hint: 'Já há algo neste hexágono.' })];
    expect(smartBuilds(list, null).map((x) => x.structureId)).toEqual(['b', 'c', 'a']);
    rememberBuild('a');
    expect(smartBuilds(list, lastBuild()).map((x) => x.structureId)).toEqual(['a', 'b', 'c']);
    expect([buildKind(o('x', true, { crop: true }), CATALOG), buildKind(o('wood-floor', true, { modular: 'floor' }), CATALOG), buildKind(o('workbench', true), CATALOG)]).toEqual(['crop', 'floor', 'station']);
  });
});
