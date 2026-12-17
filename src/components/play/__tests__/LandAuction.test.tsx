import { act, fireEvent, render, screen } from '@testing-library/react';
import type { LandAuctionData } from '@/lib/game-client/protocol';
import { LandAuction } from '../LandAuction';

async function show(auction: LandAuctionData | null) {
  const bid = jest.fn(async () => undefined);
  const load = async () => auction;
  await act(async () => { render(<LandAuction actions={{ load, bid }} />); });
  return bid;
}

describe('leilão da terra (spec 067)', () => {
  it('sem lance, explica e propõe o mínimo; abaixo dele não deixa enviar', async () => {
    const bid = await show({ amount: null, endsAt: null, minimum: 200, leading: false });
    expect(screen.getByText(/Zona segura.*200 moedas/)).toBeInTheDocument();
    const value = screen.getByLabelText('Valor do lance');
    expect(value).toHaveValue(200);
    fireEvent.change(value, { target: { value: '199' } });
    expect(screen.getByRole('button', { name: 'Dar lance' })).toBeDisabled();
    fireEvent.change(value, { target: { value: '250' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Dar lance' })); });
    expect(bid).toHaveBeenCalledWith(250);
  });

  it('quem lidera vê o próprio lance, sem campo; sem leilão, nada aparece', async () => {
    await show({ amount: 1500, endsAt: 1_700_000_000_000, minimum: 1575, leading: true });
    expect(screen.getByText(/Seu lance lidera: 1\.500 moedas/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Valor do lance')).toBeNull();
  });

  it('sem leilão, nada aparece', async () => {
    await show(null);
    expect(screen.queryByLabelText('Leilão da terra')).toBeNull();
  });
});
