/**
 * Direitos do titular (LGPD art. 18): portabilidade (V) e eliminação (VI).
 * Eliminação = saga de passos idempotentes, na ordem que nunca deixa dado órfão inacessível:
 * 1º apaga os personagens (o titular segue autenticado e pode repetir se o 2º falhar);
 * 2º anonimiza a conta e revoga as sessões. A linha do jogador permanece (a trilha de auditoria a referencia).
 */
import type { AccountDeps } from './accounts';
import type { CharacterView, GameQueries, UnitOfWork } from './ports';

export interface PrivacyDeps {
  readonly accounts: AccountDeps;
  readonly game: UnitOfWork;
  readonly queries: GameQueries;
}

export interface AccountExport {
  readonly account: { readonly id: string; readonly email: string; readonly role: string; readonly status: string };
  readonly characters: readonly CharacterView[];
}

export async function exportAccount(deps: PrivacyDeps, playerId: string): Promise<{ ok: true; data: AccountExport } | { ok: false; reason: 'NOT_FOUND' }> {
  const player = await deps.accounts.identity.run((store) => store.findPlayerById(playerId));
  if (!player || player.status === 'erased') return { ok: false, reason: 'NOT_FOUND' };
  const summaries = await deps.queries.listCharacters(playerId);
  const views = await Promise.all(summaries.map((c) => deps.queries.getCharacter(c.id)));
  return {
    ok: true,
    data: {
      account: { id: player.id, email: player.email, role: player.role, status: player.status },
      characters: views.filter((v): v is CharacterView => v !== null),
    },
  };
}

export async function eraseAccount(
  deps: PrivacyDeps,
  playerId: string,
  password: string,
): Promise<{ ok: true; charactersDeleted: number } | { ok: false; reason: 'INVALID_CREDENTIALS' }> {
  const { identity, hasher, clock } = deps.accounts;
  const player = await identity.run((store) => store.findPlayerById(playerId));
  // Reautenticação: uma sessão roubada não basta para destruir a conta (OWASP ASVS V2/V3).
  const valid = player !== null && player.status === 'active' && (await hasher.verify(password, player.passwordHash));
  if (!valid) return { ok: false, reason: 'INVALID_CREDENTIALS' };
  const charactersDeleted = await deps.game.run((store) => store.deleteCharactersOf(playerId));
  await identity.run((store) => store.erasePlayer(playerId, clock.now()));
  return { ok: true, charactersDeleted };
}
