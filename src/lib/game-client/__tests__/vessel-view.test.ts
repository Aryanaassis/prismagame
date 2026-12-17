import { readFileSync } from 'fs';
import { join } from 'path';
import { buildOptions } from '../build-view';
import { journalEntry, jobLabel } from '../journal';
import type { Catalog, CharacterState, GameEvent, Tile, VesselData } from '../protocol';
import { hullStructure, vesselInReach, vesselText, yardEntries } from '../vessel-view';
import { regrowText, tileActions } from '../view-model';

const content = JSON.parse(readFileSync(join(__dirname, '../../../../server/content/alpha.json'), 'utf8'));
const catalog = { ...content, items: content.items.map((i: { id: string }) => ({ toolTag: null, ...i })), resources: [], recipes: [] } as unknown as Catalog;
const boat = (over: Partial<VesselData> = {}): VesselData => ({ id: 'b1', kind: 'RAFT', at: { q: 1, r: 0 }, refits: {}, ...over });
const person = (over: Partial<CharacterState> = {}): CharacterState =>
  ({ id: 'c1', name: 'A', position: { q: 0, r: 0 }, level: 0, isOnline: true, skills: [], inventory: { 'stone-hammer': 1, wood: 12, 'fine-silk': 6, hardwood: 2 }, inventoryWeightCurrent: 0, inventoryWeightMax: 30_000, activeJob: null, ...over }) as CharacterState;
const water = (q: number, object: string | null = null): Tile => ({ coord: { q, r: 0 }, terrain: 'WATER', object, resources: {} }) as Tile;
const move = (tile: Tile, who: CharacterState) => tileActions(tile, who, catalog).find((a) => a.kind === 'move');

describe('embarcações no cliente (spec 070)', () => {
  it('em terra, só se embarca no próprio barco; a bordo, navega-se pela água livre', () => {
    expect(move(water(1), person())).toMatchObject({ enabled: false, hint: expect.stringContaining('barco seu') });
    expect(move(water(1, 'RAFT'), person({ vessels: [boat()] }))).toMatchObject({ target: 'Embarcar', enabled: true });
    const aboard = person({ vessels: [boat({ at: null })] });
    expect(move(water(3), aboard)).toMatchObject({ target: 'Navegar para cá', enabled: true });
    expect(move(water(3, 'RAFT'), aboard)).toMatchObject({ enabled: false, hint: 'Já há algo neste hexágono.' });
    expect(move(water(3, 'FISH_SHOAL'), aboard)).toMatchObject({ target: 'Navegar para cá', enabled: true });
    const busy = { type: 'CRAFT' } as CharacterState['activeJob'];
    expect(move(water(3), { ...aboard, activeJob: busy })).toMatchObject({ enabled: false, hint: 'Seu personagem já está ocupado.' });
  });

  it('o estaleiro oferece cascos na água livre e melhorias no próprio barco, com o material do nível', () => {
    expect(buildOptions(water(1), person(), catalog).map((o) => [o.label, o.enabled])).toEqual([['Construir Jangada', true], ['Construir Barco a remo', false], ['Construir Veleiro', false]]);
    const fleet = Array.from({ length: 5 }, (_, i) => boat({ id: `b${i}`, at: { q: 9, r: i } }));
    expect(buildOptions(water(1), person({ vessels: fleet }), catalog)[0]).toMatchObject({ enabled: false, hint: expect.stringContaining('5 barcos') });
    const sail = person({ vessels: [boat({ kind: 'SAILBOAT', refits: { 'vessel-sail': 1, 'vessel-hold': 3 } })] });
    const options = buildOptions(water(1, 'SAILBOAT'), sail, catalog);
    expect(options.map((o) => [o.label, o.materials, o.enabled])).toEqual([
      ['Velas melhores (nível 2)', '6 Seda Fina, 2 Madeira de Lei', true],
      ['Porão maior (nível 3)', '3 Madeira de Lei, 1 Lingote de Ferro', false],
    ]);
    // barco alheio, o próprio lugar e a terra firme não têm estaleiro
    expect(yardEntries(water(1, 'RAFT'), person(), catalog)).toEqual([]);
    expect(yardEntries(water(0), person(), catalog)).toEqual([]);
    const land = { coord: { q: 1, r: 0 }, terrain: 'PLAINS', object: null, resources: {} } as unknown as Tile;
    expect(buildOptions(land, person(), catalog).some((o) => o.structureId === 'raft')).toBe(false);
  });

  it('diz quanto o barco anda e carrega, e acha o porão ao alcance', () => {
    expect(vesselText(boat(), catalog)).toBe('4,6 km/h · porão de 60 kg');
    expect(vesselText(boat({ kind: 'SAILBOAT', refits: { 'vessel-sail': 3, 'vessel-hold': 1 } }), catalog)).toBe('12,6 km/h · porão de 600 kg');
    const mine = boat();
    expect(vesselInReach(water(1, 'RAFT'), person({ vessels: [mine] }))).toBe(mine);
    expect(vesselInReach(water(2), person({ vessels: [mine] }))).toBeNull();
    expect(vesselInReach(water(1, 'RAFT'), person({ vessels: [mine], level: -1 }))).toBeNull();
    const aboard = boat({ at: null });
    expect(vesselInReach(water(0), person({ vessels: [aboard] }))).toBe(aboard);
    expect([hullStructure(mine, catalog)?.id, hullStructure(boat({ kind: 'GONE' }), catalog)]).toEqual(['raft', null]);
    expect(regrowText({ ...water(1, 'RAFT'), regrowsAt: 30 * 86_400_000 } as Tile, 0)).toBe('Sem uso, apodrece em ~30 dias');
  });

  it('o diário conta a melhoria, a viagem longa e onde ela parou (spec 071)', () => {
    const event = (type: string, payload: object) => ({ eventId: 1, type, characterId: 'c1', jobId: 'j', occurredAt: 1, payload }) as unknown as GameEvent;
    expect(journalEntry(event('ACTION_COMPLETED', { structureId: 'vessel-sail' }), catalog)?.text).toBe('Melhorou o barco: Velas melhores');
    const halted = journalEntry(event('ACTION_COMPLETED', { to: { q: 9, r: 0 }, halted: true, goal: { q: 70, r: 0 } }), catalog);
    expect(halted).toMatchObject({ tone: 'warning', text: expect.stringContaining('o caminho fechou') });
    expect(jobLabel({ type: 'MOVE', target: { q: 1, r: 0 }, destination: { q: 20, r: 0, level: 0 }, goal: { q: 70, r: 0, level: 0 } } as never, catalog)).toBe('Viajando para Q 70, R 0');
  });
});
