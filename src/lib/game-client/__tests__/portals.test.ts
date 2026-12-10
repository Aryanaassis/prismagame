import { exploreOption, nextPortalMove, portalName, portalOn } from '../portals';
import type { Catalog, CharacterState, Portal } from '../protocol';

const CATALOG: Catalog = {
  items: [],
  resources: [],
  biomes: [],
  moveTimeMs: 3000,
  portals: { exploreMs: 5000, kinds: [{ id: 'HIDEOUT', name: 'Esconderijo' }] },
};
const HERO: CharacterState = {
  id: 'c', name: 'Ana', position: { q: 0, r: 0 }, isOnline: true, skills: [], inventory: {}, inventoryWeightCurrent: 0, inventoryWeightMax: 30000, activeJob: null,
};
const PORTALS: Portal[] = [
  { id: 'P0.0', kind: 'HIDEOUT', coord: { q: 1, r: 0 }, movesAt: 9000 },
  { id: 'P1.0', kind: 'RUIN', coord: { q: 7, r: 0 }, movesAt: 4000 },
];

describe('portais vagantes no cliente (spec 014 FR-007)', () => {
  it('acha o portal do hexágono e o nome do tipo; tipo sem nome no catálogo usa o id', () => {
    expect(portalOn(PORTALS, { q: 1, r: 0 })?.id).toBe('P0.0');
    expect(portalOn(PORTALS, { q: 2, r: 0 })).toBeNull();
    expect(portalOn(undefined, { q: 1, r: 0 })).toBeNull();
    expect(portalName('HIDEOUT', CATALOG)).toBe('Esconderijo');
    expect(portalName('RUIN', CATALOG)).toBe('RUIN');
    expect(portalName('RUIN', null)).toBe('RUIN');
  });

  it('Explorar: ao lado, pronta com o tempo; longe ou ocupado, desabilitada com o motivo; na caverna ou sem portal, nada', () => {
    expect(exploreOption({ q: 1, r: 0 }, HERO, PORTALS, CATALOG)).toEqual({ portalId: 'P0.0', label: 'Explorar Esconderijo', target: 'Esconderijo', time: '5,0 s', enabled: true });
    expect(exploreOption({ q: 7, r: 0 }, HERO, PORTALS, CATALOG)).toMatchObject({ enabled: false, hint: 'Você precisa estar neste hexágono ou ao lado dele.' });
    const busy = { ...HERO, activeJob: { jobId: 'j', type: 'GATHER', resourceId: 'wood', target: { q: 0, r: 0 }, completesAt: 1 } };
    expect(exploreOption({ q: 1, r: 0 }, busy, PORTALS, CATALOG)).toMatchObject({ enabled: false, hint: 'Seu personagem já está ocupado.' });
    expect(exploreOption({ q: 1, r: 0 }, { ...HERO, level: -1 }, PORTALS, CATALOG)).toBeNull();
    expect(exploreOption({ q: 3, r: 0 }, HERO, PORTALS, CATALOG)).toBeNull();
    expect(exploreOption({ q: 1, r: 0 }, HERO, PORTALS, { ...CATALOG, portals: undefined })).toMatchObject({ label: 'Explorar HIDEOUT', time: '0,0 s' });
  });

  it('a próxima mudança é a do portal que anda primeiro', () => {
    expect(nextPortalMove(PORTALS)).toBe(4000);
    expect(nextPortalMove([])).toBeNull();
    expect(nextPortalMove(undefined)).toBeNull();
  });
});
