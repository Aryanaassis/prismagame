import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { CitiesPanel } from '../CitiesPanel';
import { P2pMarketPanel } from '../P2pMarketPanel';
import { RankingPanel } from '../RankingPanel';
import { SocialScreen } from '../SocialScreen';
import { WarPanel } from '../WarPanel';
import type { CityData, ClanWarData, MarketOrderData } from '@/lib/game-client/protocol';

const CITY: CityData = { id: 'ct1', name: 'Vila Alta', center: { q: 0, r: 0 }, radius: 10, mayorId: 'c1', landTaxPct: 2, marketTaxPct: 5, sanctuary: false, electionCycle: 1, electionEndsAt: 1, foundedAt: 0, mayorName: 'Ana', candidates: [{ characterId: 'c9', name: 'Bia' }] };
const ORDER = (id: string, sellerId: string): MarketOrderData => ({ id, cityId: 'ct1', sellerId, itemId: 'wood', quality: 'COMMON', quantity: 3, remaining: 3, unitPrice: 10, status: 'OPEN', createdAt: 0 });
const WAR: ClanWarData = { id: 'w1', attackerClanId: 'k1', defenderClanId: 'k2', declaredAt: 0, startsAt: 1, endsAt: 2, scoreAttacker: 3, scoreDefender: 1, status: 'ACTIVE', winnerClanId: null, truceUntil: 0 };
const done = () => jest.fn(async () => undefined);

function cities(me: string) {
  const props = { me, load: jest.fn(async () => [CITY]), found: done(), run: done(), vote: done(), setPolicy: done() };
  render(<CitiesPanel {...props} />);
  return props;
}

describe('CitiesPanel', () => {
  it('lista, funda, candidata e vota', async () => {
    const p = cities('c2');
    expect(await screen.findByText('Vila Alta')).toBeInTheDocument();
    expect(screen.queryByLabelText('Política de Vila Alta')).toBeNull();
    fireEvent.change(screen.getByLabelText('Nome da cidade'), { target: { value: 'Nova Orla' } });
    fireEvent.click(screen.getByRole('button', { name: /Fundar/ }));
    await waitFor(() => expect(p.found).toHaveBeenCalledWith('Nova Orla'));
    fireEvent.click(screen.getByRole('button', { name: /Candidatar-se/ }));
    await waitFor(() => expect(p.run).toHaveBeenCalledWith('ct1'));
    expect(screen.getByText(/Prefeito Ana/)).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Bia' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Candidato em Vila Alta'), { target: { value: 'c9' } });
    fireEvent.click(screen.getByRole('button', { name: 'Votar' }));
    await waitFor(() => expect(p.vote).toHaveBeenCalledWith('ct1', 'c9'));
  });

  it('só o Prefeito ajusta a política', async () => {
    const p = cities('c1');
    await screen.findByLabelText('Política de Vila Alta');
    fireEvent.change(screen.getByLabelText('Taxa de mercado'), { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText('Imposto de importação'), { target: { value: '12' } });
    fireEvent.click(screen.getByLabelText('Santuário'));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar política' }));
    await waitFor(() => expect(p.setPolicy).toHaveBeenCalledWith('ct1', { landTaxPct: 2, marketTaxPct: 10, importTaxPct: 12, sanctuary: true }));
  });
});

describe('ritos da cidade e da guerra (spec 066)', () => {
  it('o fundador ainda não eleito não liga o Santuário; o voto diz onde é', async () => {
    const p = { me: 'c1', load: async () => [{ ...CITY, mayorElected: false }], found: done(), run: done(), vote: done(), setPolicy: done() };
    render(<CitiesPanel {...p} />);
    expect(await screen.findByLabelText('Santuário')).toBeDisabled();
    expect(screen.getByText('Vota-se na Câmara Municipal, no centro da cidade.')).toBeInTheDocument();
  });

  it('a guerra diz onde se declara', async () => {
    render(<WarPanel load={async () => []} declare={done()} buildTower={done()} />);
    expect(await screen.findByText(/declara na Câmara Municipal/)).toBeInTheDocument();
  });
});

describe('P2pMarketPanel', () => {
  it('lista ordens, compra a dos outros, cancela a própria e vende', async () => {
    const p = { me: 'c1', loadCities: jest.fn(async () => [CITY]), loadOrders: jest.fn(async () => [ORDER('o1', 'c2'), ORDER('o2', 'c1')]), post: done(), buy: done(), cancel: done() };
    render(<P2pMarketPanel {...p} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Comprar' }));
    await waitFor(() => expect(p.buy).toHaveBeenCalledWith('ct1', 'o1', 3));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(p.cancel).toHaveBeenCalledWith('ct1', 'o2'));
    fireEvent.change(screen.getByLabelText('Item'), { target: { value: 'wood' } });
    fireEvent.change(screen.getByLabelText('Quantidade'), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Preço unitário'), { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Vender' }));
    await waitFor(() => expect(p.post).toHaveBeenCalledWith('ct1', { itemId: 'wood', quality: 'COMMON', quantity: 2, unitPrice: 7 }));
  });

  it('escolhe o que vender pelo desenho, com a qualidade da pilha (spec 075)', async () => {
    const p = { me: 'c1', loadCities: jest.fn(async () => [CITY]), loadOrders: jest.fn(async () => [ORDER('o1', 'c2')]), post: done(), buy: done(), cancel: done() };
    const stacks = [{ itemId: 'wood', quality: 'COMMON' as const, quantity: 3, key: 'wood' }, { itemId: 'wood', quality: 'EXCELLENT' as const, quantity: 1, key: 'wood#EXCELLENT' }];
    render(<P2pMarketPanel {...p} inventory={{ wood: 4 }} stacks={stacks} />);
    const picker = await screen.findByRole('list', { name: 'Item' });
    fireEvent.click(within(picker).getByRole('button', { name: 'wood Excelente ×1' }));
    fireEvent.change(screen.getByLabelText('Preço unitário'), { target: { value: '9' } });
    fireEvent.click(screen.getByRole('button', { name: 'Vender' }));
    await waitFor(() => expect(p.post).toHaveBeenCalledWith('ct1', { itemId: 'wood', quality: 'EXCELLENT', quantity: 1, unitPrice: 9 }));
  });
});

describe('RankingPanel (spec 022 FR-007)', () => {
  const CLAN = { rank: 1, clanId: 'k1', name: 'Lobos', tag: 'LOB', memberCount: 2, points: 1234 };
  const props = () => ({
    loadClans: jest.fn(async (page: number) => ({ entries: [{ ...CLAN, rank: page * 20 + 1 }], total: 21 })),
    loadCharacters: jest.fn(async () => ({ entries: [{ rank: 1, characterId: 'c9', name: 'Bia', clanTag: 'LOB', points: 1 }], total: 1 })),
    loadClan: jest.fn(async () => ({ id: 'k1', name: 'Lobos', tag: 'LOB', description: 'Caçamos juntos', recruiting: true, memberCount: 2, leader: 'Bia', createdAt: 0 })),
  });

  it('pagina os clãs, abre a página pública e volta', async () => {
    const p = props();
    render(<RankingPanel {...p} />);
    expect(await screen.findByText('1º')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Próxima' }));
    expect(await screen.findByText('21º')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Próxima' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Ver clã Lobos' }));
    expect(await screen.findByText('Caçamos juntos')).toBeInTheDocument();
    expect(screen.getByText('Líder: Bia · 2 membros · fundado em 01/01/1970')).toBeInTheDocument();
    expect(p.loadClan).toHaveBeenCalledWith('k1');
    fireEvent.click(screen.getByRole('button', { name: '← Ranking' }));
    expect(await screen.findByRole('tab', { name: 'Personagens' })).toBeInTheDocument();
  });

  it('a aba Ranking da tela Social mostra os personagens com a tag do clã', async () => {
    render(<SocialScreen load={async () => []} send={async () => true} ranking={props()} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Ranking' }));
    fireEvent.click(await screen.findByRole('tab', { name: 'Personagens' }));
    expect(await screen.findByText('[LOB] Bia')).toBeInTheDocument();
    expect(screen.getByText('1 ponto')).toBeInTheDocument();
  });
});

describe('incoerências do mercado e da guerra (DEC-141)', () => {
  it('fora da cidade, o mercado diz para onde ir, sem pedir ordens que o servidor recusaria', async () => {
    const p = { me: 'c1', loadCities: jest.fn(async () => [CITY]), loadOrders: jest.fn(async () => [ORDER('o1', 'c2')]), post: done(), buy: done(), cancel: done() };
    const { rerender } = render(<P2pMarketPanel {...p} at={{ position: { q: 30, r: 0 }, level: 0 }} />);
    expect(await screen.findByText(/vá até Vila Alta \(centro 0, 0\)/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Vender' })).toBeNull();
    rerender(<P2pMarketPanel {...p} at={{ position: { q: 3, r: 0 }, level: 0 }} />);
    expect(await screen.findByRole('button', { name: 'Comprar' })).toBeInTheDocument();
    expect(screen.getByText('Quem vende paga 5% à cidade.')).toBeInTheDocument();
  });

  it('guerra: prazo à vista, nome do clã fora da lista e o próprio clã não é alvo', async () => {
    const clan = (id: string, tag: string) => ({ id, name: `Clã ${tag}`, tag, description: '', recruiting: false, memberCount: 1, leader: 'Ana', createdAt: 0 });
    const loadClan = jest.fn(async (id: string) => clan(id, 'DEF'));
    render(<WarPanel load={async () => [{ ...WAR, status: 'WARMUP' }]} declare={done()} buildTower={done()} browseClans={async () => ({ clans: [clan('k1', 'ATK'), clan('k3', 'OUT')], total: 2 })} loadClan={loadClan} myClanId="k1" />);
    expect(await screen.findByText(/\[ATK\] Clã ATK 3 × 1 \[DEF\] Clã DEF/)).toBeInTheDocument();
    expect(screen.getByText(/começa em/)).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /ATK/ })).toBeNull();
    expect(screen.getByRole('option', { name: '[OUT] Clã OUT' })).toBeInTheDocument();
  });
});

describe('WarPanel', () => {
  it('lista guerras, declara e ergue torre', async () => {
    const clan = (id: string, tag: string) => ({ id, name: tag, tag, description: '', recruiting: false, memberCount: 1, leader: 'Ana', createdAt: 0 });
    const p = { load: jest.fn(async () => [WAR]), declare: done(), buildTower: done(), browseClans: async () => ({ clans: [clan('k1', 'ATK'), clan('k3', 'OUT')], total: 2 }) };
    render(<WarPanel {...p} />);
    expect(await screen.findByText('Em guerra')).toBeInTheDocument();
    expect(await screen.findByText('[ATK] ATK 3 × 1 Clã desconhecido')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Clã alvo'), { target: { value: 'k3' } });
    fireEvent.click(screen.getByRole('button', { name: /Declarar/ }));
    await waitFor(() => expect(p.declare).toHaveBeenCalledWith('k3'));
    fireEvent.click(screen.getByRole('button', { name: /Torre de Controle/ }));
    await waitFor(() => expect(p.buildTower).toHaveBeenCalled());
  });
});
