import { fireEvent, render, screen } from '@testing-library/react';
import { TileMenu } from '../SidePanels';
import type { Catalog, CharacterState, Tile } from '@/lib/game-client/protocol';

const CATALOG = {
  items: [{ id: 'stone-pickaxe', name: 'Picareta de Pedra', type: 'TOOL', weightGrams: 2500, toolTag: 'pickaxe' }],
  resources: [], biomes: [], structures: [], moveTimeMs: 1000,
} as unknown as Catalog;
const HERO = { id: 'c1', name: 'Herói', position: { q: 0, r: 0 }, level: 0, inventory: { 'stone-pickaxe': 1 }, activeJob: null, skills: [] } as unknown as CharacterState;
const FORT: Tile = { coord: { q: 1, r: 0 }, terrain: 'PLAINS', resources: {}, wallType: 'WALL_WOOD', wallMask: 0b001000, wallDamage: 20, owner: { characterId: null, clanId: 'k2', name: '[SER]' } };

describe('menu do hexágono: cerco (spec 057 FR-005)', () => {
  it('mostra o grupo Cerco com a vida da parede e manda a face voltada para o personagem', () => {
    const onSiege = jest.fn();
    render(<TileMenu tile={FORT} character={HERO} catalog={CATALOG} onGather={() => undefined} onMove={() => undefined} viewTiles={[FORT]} onSiege={onSiege} />);
    fireEvent.click(screen.getByRole('button', { name: /Golpear parede \(80\/100\)/ }));
    expect(onSiege).toHaveBeenCalledWith({ kind: 'strike', label: 'Golpear parede (80/100)', target: { q: 1, r: 0 }, layer: 'wall', edge: 3 });
  });

  it('sem parede entre os dois, nenhum grupo Cerco', () => {
    render(<TileMenu tile={{ ...FORT, wallMask: 0b000001 }} character={HERO} catalog={CATALOG} onGather={() => undefined} onMove={() => undefined} viewTiles={[]} />);
    expect(screen.queryByText('Cerco')).toBeNull();
  });

  it('mostra de quem é a terra', () => {
    render(<TileMenu tile={FORT} character={HERO} catalog={CATALOG} onGather={() => undefined} onMove={() => undefined} viewTiles={[FORT]} viewerClanId="k1" />);
    expect(screen.getByText('Terra de [SER]')).toBeInTheDocument();
  });

  it('território: reivindicar só a terra livre; abandonar só a sua ou a do clã; nada na terra de outros', () => {
    const here = { ...FORT, coord: { q: 0, r: 0 } };
    const onClaim = jest.fn();
    const menu = (tile: Tile) => render(<TileMenu tile={tile} character={HERO} catalog={CATALOG} onGather={() => undefined} onMove={() => undefined} viewerClanId="k1" onClaim={onClaim} onAbandon={() => undefined} />);
    const { unmount } = menu({ ...here, owner: undefined });
    expect(screen.getByRole('button', { name: /Reivindicar terra/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Abandonar terra/ })).toBeNull();
    // a Torre de Controle exige terra do clã (spec 060)
    fireEvent.click(screen.getByRole('button', { name: /Reivindicar para o clã/ }));
    expect(onClaim).toHaveBeenCalledWith(true);
    unmount();
    const second = menu({ ...here, owner: { characterId: null, clanId: 'k1', name: '[ORL]' } });
    expect(screen.queryByRole('button', { name: /Reivindicar terra/ })).toBeNull();
    expect(screen.getByRole('button', { name: /Abandonar terra/ })).toBeInTheDocument();
    second.unmount();
    menu(here);
    expect(screen.queryByText('Território')).toBeNull();
  });

  it('Torre de Controle inimiga ao lado: o menu mostra a vida e dispara o ataque (spec 031; DEC-130)', () => {
    const onAttackTower = jest.fn();
    const tile: Tile = { ...FORT, wallMask: 0, tower: { clanId: 'k2', health: 420, maxHealth: 500 } };
    render(<TileMenu tile={tile} character={HERO} catalog={CATALOG} onGather={() => undefined} onMove={() => undefined} viewerClanId="k1" onAttackTower={onAttackTower} />);
    expect(screen.getByText('Terra de [SER] · Torre de Controle 420/500')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Atacar Torre de Controle \(420\/500\)/ }));
    expect(onAttackTower).toHaveBeenCalledTimes(1);
  });
});
