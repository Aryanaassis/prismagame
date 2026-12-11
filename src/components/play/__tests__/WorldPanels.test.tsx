import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CitiesPanel } from '../CitiesPanel';
import { P2pMarketPanel } from '../P2pMarketPanel';
import { WarPanel } from '../WarPanel';
import type { CityData, ClanWarData, MarketOrderData } from '@/lib/game-client/protocol';

const CITY: CityData = { id: 'ct1', name: 'Vila Alta', center: { q: 0, r: 0 }, radius: 10, mayorId: 'c1', landTaxPct: 2, marketTaxPct: 5, sanctuary: false, electionCycle: 1, electionEndsAt: 1, foundedAt: 0 };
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
    fireEvent.change(screen.getByLabelText('Candidato em Vila Alta'), { target: { value: 'c9' } });
    fireEvent.click(screen.getByRole('button', { name: 'Votar' }));
    await waitFor(() => expect(p.vote).toHaveBeenCalledWith('ct1', 'c9'));
  });

  it('só o Prefeito ajusta a política', async () => {
    const p = cities('c1');
    await screen.findByLabelText('Política de Vila Alta');
    fireEvent.change(screen.getByLabelText('Taxa de mercado'), { target: { value: '10' } });
    fireEvent.click(screen.getByLabelText('Santuário'));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar política' }));
    await waitFor(() => expect(p.setPolicy).toHaveBeenCalledWith('ct1', { landTaxPct: 2, marketTaxPct: 10, sanctuary: true }));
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
});

describe('WarPanel', () => {
  it('lista guerras, declara e ergue torre', async () => {
    const p = { load: jest.fn(async () => [WAR]), declare: done(), buildTower: done() };
    render(<WarPanel {...p} />);
    expect(await screen.findByText('Em guerra')).toBeInTheDocument();
    expect(screen.getByText('k1 3 × 1 k2')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Clã alvo'), { target: { value: 'k3' } });
    fireEvent.click(screen.getByRole('button', { name: /Declarar/ }));
    await waitFor(() => expect(p.declare).toHaveBeenCalledWith('k3'));
    fireEvent.click(screen.getByRole('button', { name: /Torre de Controle/ }));
    await waitFor(() => expect(p.buildTower).toHaveBeenCalled());
  });
});
