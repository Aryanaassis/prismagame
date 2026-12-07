/**
 * Presença do jogador (Manifesto Cap. II Art. 2: validação final "personagem vivo e online?").
 * Online = existe ao menos uma conexão de eventos aberta. Limitação declarada (MVP): um único
 * gateway; com réplicas, a contagem de conexões precisa ser global (Redis) — ver tasks.md T-302.
 */
import type { UnitOfWork } from './ports';

export function setPresence(deps: { uow: UnitOfWork }, playerId: string, isOnline: boolean): Promise<void> {
  return deps.uow.run((store) => store.setPlayerOnline(playerId, isOnline));
}

export function resetPresence(deps: { uow: UnitOfWork }): Promise<void> {
  return deps.uow.run((store) => store.markAllOffline());
}
