'use client';
/** Mostra a janela de itens aberta (spec 075 FR-005) e a fecha quando o personagem se afasta do que ela mostra. */
import { useEffect } from 'react';
import type { GameSession } from '@/hooks/useGame';
import type { MapActions, OpenWindow } from '@/hooks/useMapActions';
import { useMarketQuotes } from '@/hooks/useMarketQuotes';
import type { BoxActions } from '@/lib/game-client/box';
import { hexDistance } from '@/lib/game-client/hex-layout';
import { objectName } from '@/lib/game-client/objects';
import type { Axial, Catalog, CharacterState } from '@/lib/game-client/protocol';
import { merchantAt, merchantOption } from '@/lib/game-client/trade-view';
import { BoxWindow, TradeWindow } from './ItemWindows';
import { TalkWindow } from './TalkWindow';

/** Os itens do baú: no próprio hexágono ou num vizinho; o servidor confere a chave (spec 053). */
const chestBox = (session: GameSession, at: Axial): BoxActions => ({
  load: () => session.loadChest(at),
  deposit: (stack) => session.chestDeposit(at, stack),
  withdraw: (stack) => session.chestWithdraw(at, stack),
});

const holdBox = (session: GameSession, vesselId: string): BoxActions => ({
  load: () => session.loadHold(vesselId),
  deposit: (stack) => session.holdMove(vesselId, 'deposit', stack),
  withdraw: (stack) => session.holdMove(vesselId, 'withdraw', stack),
});

/** Onde está o que a janela mostra; null se sumiu (o barco foi desmanchado). */
function placeOf(window: OpenWindow, character: CharacterState): Axial | null {
  if (window.kind !== 'hold') return window.at;
  const boat = character.vessels?.find((v) => v.id === window.vesselId);
  return boat ? (boat.at ?? character.position) : null;
}

interface HostProps {
  session: GameSession;
  character: CharacterState;
  catalog: Catalog;
  actions: MapActions;
}

export function WindowHost({ session, character, catalog, actions }: HostProps) {
  const { window, open } = actions;
  const place = window ? placeOf(window, character) : null;
  const away = window !== null && (place === null || hexDistance(place, character.position) > 1);
  useEffect(() => { if (away) open(null); }, [away, open]);
  if (!window || away) return null;
  const close = () => open(null);
  if (window.kind === 'talk') return <Talk at={window.at} session={session} catalog={catalog} onClose={close} />;
  if (window.kind === 'trade') return <Stall at={window.at} session={session} character={character} catalog={catalog} onClose={close} />;
  if (window.kind === 'hold') return <Hold vesselId={window.vesselId} session={session} character={character} catalog={catalog} onClose={close} />;
  return <BoxWindow title="Baú" owner={`bau:${window.at.q},${window.at.r}`} box={chestBox(session, window.at)} character={character} catalog={catalog} onClose={close} />;
}

function Stall({ at, session, character, catalog, onClose }: Omit<HostProps, 'actions'> & { at: Axial; onClose(): void }) {
  const merchant = merchantAt(at, catalog);
  const quotes = useMarketQuotes(session.loadQuotes, merchant?.id ?? null, character.coins);
  const option = merchantOption(at, character, catalog, quotes);
  if (!option || !merchant) return null;
  const contracts = { load: session.loadContracts, deliver: session.deliverContract, character, catalog, merchantId: merchant.id };
  return <TradeWindow option={option} character={character} catalog={catalog} contracts={contracts} onTrade={(request) => void session.trade(request)} onClose={onClose} />;
}

function Talk({ at, session, catalog, onClose }: Pick<HostProps, 'session' | 'catalog'> & { at: Axial; onClose(): void }) {
  const merchant = merchantAt(at, catalog);
  return merchant ? <TalkWindow merchantId={merchant.id} merchantName={merchant.name} catalog={catalog} loadDialogs={session.loadDialogs} talk={session.talk} onClose={onClose} /> : null;
}

function Hold({ vesselId, session, character, catalog, onClose }: Omit<HostProps, 'actions'> & { vesselId: string; onClose(): void }) {
  const kind = character.vessels?.find((v) => v.id === vesselId)?.kind ?? '';
  return <BoxWindow title={`Porão: ${objectName(kind)}`} owner={`porao:${vesselId}`} box={holdBox(session, vesselId)} character={character} catalog={catalog} onClose={onClose} />;
}
