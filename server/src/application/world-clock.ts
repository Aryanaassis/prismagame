/**
 * Relógio do mundo (spec 058; DEC-127): o que as regras das specs 030, 031 e 032 decidem com a passagem do tempo e que
 * nenhum processo rodava — o fim das guerras, o fecho das eleições e o imposto semanal da terra. Em lotes, pelo que já
 * venceu (índices e semana do imposto), nunca varrendo o mundo (DEC-80); cada item numa transação própria.
 */
import { upkeepWeekOf } from '../domain/clan';
import { concludeElection } from './cities';
import type { Clock, IdGenerator, UnitOfWork } from './ports';
import type { LandAppraiser } from '../domain/land-value';
import { concludeAuction } from './land-auction';
import { collectLandTax } from './territory';
import { concludeWar } from './war';

export interface WorldClockDeps {
  readonly uow: UnitOfWork;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  /** Valor dos recursos e das melhorias para o imposto (spec 065); sem ele, só a base. */
  readonly appraiser?: LandAppraiser;
}

export interface WorldClockReport {
  readonly wars: number;
  readonly elections: number;
  readonly taxPaid: number;
  readonly taxReleased: number;
  readonly auctions: number;
}

export async function runWorldClock(deps: WorldClockDeps, limit = 100): Promise<WorldClockReport> {
  const now = deps.clock.now();
  const warIds = await deps.uow.run((s) => s.listWarsToConclude(now, limit));
  let wars = 0;
  for (const id of warIds) if ((await concludeWar(deps, id)).ok) wars++;

  const cityIds = await deps.uow.run((s) => s.cities.listCitiesDueElection(now, limit));
  let elections = 0;
  for (const id of cityIds) if ((await concludeElection(deps, id)).ok) elections++;

  const week = upkeepWeekOf(now);
  const due = await deps.uow.run((s) => s.listTilesDueTax(week, limit));
  const cities = due.length > 0 ? await deps.uow.run((s) => s.cities.listCities()) : [];
  let taxPaid = 0;
  let taxReleased = 0;
  for (const { coord } of due) {
    const outcome = await collectLandTax(deps, coord, week, cities, deps.appraiser);
    if (outcome.status === 'PAID') taxPaid++;
    else if (outcome.status === 'RELEASED') taxReleased++;
  }

  const closing = await deps.uow.run((s) => s.land.listAuctionsDue(now, limit));
  let auctions = 0;
  for (const coord of closing) if ((await concludeAuction(deps, coord)) !== 'SKIPPED') auctions++;
  return { wars, elections, taxPaid, taxReleased, auctions };
}
