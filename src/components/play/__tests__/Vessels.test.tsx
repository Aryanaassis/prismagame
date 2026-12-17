import { act, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'fs';
import { join } from 'path';
import { ActiveActions } from '../ActivityPanels';
import { DesktopTopBar } from '../DesktopHud';
import { HexMap } from '../HexMap';
import { TravelMenu } from '../OverviewMap';
import { TileMenu } from '../SidePanels';
import type { Catalog, CharacterState, Tile } from '@/lib/game-client/protocol';

const content = JSON.parse(readFileSync(join(__dirname, '../../../../server/content/alpha.json'), 'utf8'));
const catalog = { ...content, items: content.items.map((i: { id: string }) => ({ toolTag: null, ...i })), resources: [], recipes: [] } as unknown as Catalog;
const me = (over: Partial<CharacterState> = {}): CharacterState =>
  ({ id: 'c1', name: 'Marujo', position: { q: 0, r: 0 }, level: 0, isOnline: true, skills: [], inventory: { 'stone-hammer': 1, wood: 12 }, inventoryWeightCurrent: 2000, inventoryWeightMax: 150_000, activeJob: null, ...over }) as CharacterState;
const raftTile = { coord: { q: 1, r: 0 }, terrain: 'WATER', object: 'RAFT', resources: {} } as unknown as Tile;
const moored = { id: 'b1', kind: 'RAFT', at: { q: 1, r: 0 }, refits: {} };

describe('embarcações na tela (spec 070 FR-007)', () => {
  it('o menu do próprio barco: embarcar, porão e desmanchar', async () => {
    const onMove = jest.fn();
    const onDismantle = jest.fn();
    const chest = { load: jest.fn(async () => ({ items: [], usedGrams: 0, capacityGrams: 60_000 })), deposit: jest.fn(async () => undefined), withdraw: jest.fn(async () => undefined) };
    const hold = jest.fn(() => chest);
    render(<TileMenu tile={raftTile} character={me({ vessels: [moored] })} catalog={catalog} onGather={jest.fn()} onMove={onMove} onDismantle={onDismantle} hold={hold} />);
    expect(screen.getByText('4,6 km/h · porão de 60 kg')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Embarcar/ }));
    expect(onMove).toHaveBeenCalledWith(raftTile, undefined);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Abrir porão' })); });
    expect(hold).toHaveBeenCalledWith('b1');
    expect(screen.getByText('0 de 60 kg')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Desmanchar Jangada' }));
    expect(onDismantle).toHaveBeenCalledWith('raft', 63);
  });

  it('na água livre ao lado, o estaleiro', () => {
    const onBuild = jest.fn();
    render(<TileMenu tile={{ ...raftTile, object: null }} character={me()} catalog={catalog} onGather={jest.fn()} onMove={jest.fn()} onBuild={onBuild} />);
    fireEvent.click(screen.getByRole('button', { name: 'Estaleiro (3)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Construir Jangada' }));
    expect(onBuild.mock.calls[0]?.[0]).toBe('raft');
  });

  it('a barra de cima mostra a capacidade do servidor, sem somar a carroça de novo, e o barco em que se está', () => {
    const bar = (character: CharacterState) => <DesktopTopBar character={character} location="" connected health={null} progress={null} now={0} screen="map" onToggle={jest.fn()} onOpenHelp={jest.fn()} />;
    const { rerender } = render(bar(me({ inventory: { 'wooden-cart': 1 } })));
    expect(screen.getByText('2,0 / 150 kg')).toBeInTheDocument();
    expect(screen.getByText('Carroça')).toBeInTheDocument();
    rerender(bar(me({ inventory: { 'wooden-cart': 1 }, vessels: [{ ...moored, at: null }] })));
    expect(screen.getByTitle('A bordo: Jangada')).toBeInTheDocument();
    const job = { jobId: 'j', type: 'MOVE', resourceId: null, target: { q: 500, r: 0 }, completesAt: 500, goal: { q: 3000, r: 0, level: 0 } };
    rerender(bar(me({ vessels: [{ ...moored, at: null }], activeJob: job as never })));
    expect(screen.getByText('Navegando')).toBeInTheDocument();
    expect(screen.getByText('2,5 km')).toBeInTheDocument();
  });
});

describe('vigor e mana na tela (spec 073 FR-005)', () => {
  it('a barra de cima mostra as três barras e diz quando se corre', () => {
    const vital = (current: number) => ({ current, max: 100, fullAt: null });
    const job = { jobId: 'j', type: 'MOVE', resourceId: null, target: { q: 1, r: 0 }, completesAt: 500, running: true };
    render(<DesktopTopBar character={me({ vitals: { stamina: vital(40), mana: vital(70) }, activeJob: job as never })} location="" connected health={{ short: 'Vida 90/100', long: 'Vida 90/100', current: 90, max: 100 }} progress={null} now={0} screen="map" onToggle={jest.fn()} onOpenHelp={jest.fn()} />);
    expect(screen.getAllByRole('meter').map((m) => m.getAttribute('aria-label'))).toEqual(['Vida 90/100', 'Vigor 40/100', 'Mana 70/100']);
    expect(screen.getByText('Correndo')).toBeInTheDocument();
  });

  it('o botão do mapa liga a corrida e diz por que não adianta', () => {
    const map = (blocked: string | null) => <HexMap tiles={[]} position={{ q: 0, r: 0 }} selected={null} onSelect={jest.fn()} runBlocked={blocked} />;
    const { rerender } = render(map(null));
    const run = screen.getByRole('button', { name: 'Correr' });
    expect(run).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(run);
    expect(run).toHaveAttribute('aria-pressed', 'true');
    rerender(map('No barco não se corre.'));
    expect(run).toHaveAttribute('title', 'No barco não se corre.');
    fireEvent.click(run);
  });
});

describe('viagem longa na tela (spec 071 FR-004)', () => {
  it('o menu do mapa afastado diz a distância e manda viajar', () => {
    const onTravel = jest.fn();
    const menu = (afloat: boolean) => <TravelMenu from={{ q: 0, r: 0 }} to={{ q: 3000, r: 0 }} afloat={afloat} onTravel={onTravel} />;
    const { rerender } = render(menu(false));
    expect(screen.getByText('Q 3000, R 0 · 3,0 km em linha reta')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Viajar para cá' }));
    expect(onTravel).toHaveBeenCalledWith({ q: 3000, r: 0 });
    rerender(menu(true));
    expect(screen.getByRole('button', { name: 'Navegar para cá' })).toBeInTheDocument();
  });

  it('em curso, mostra a distância que falta, não o relógio do trecho', () => {
    const job = { jobId: 'j', type: 'MOVE', resourceId: null, target: { q: 500, r: 0 }, startedAt: 0, completesAt: 500, destination: { q: 520, r: 0, level: 0 }, arrivesAt: 9000, goal: { q: 3000, r: 0, level: 0 } };
    render(<ActiveActions character={me({ activeJob: job as never })} catalog={catalog} now={0} />);
    expect(screen.getByText('faltam 2,5 km')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });
});
