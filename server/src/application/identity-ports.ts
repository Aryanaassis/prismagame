/**
 * Portas de identidade (contas e sessões). Separadas do GameStore (Interface Segregation).
 * Ref: Manifesto Cap. II 1.1; OWASP ASVS V2 (autenticação) e V3 (sessões).
 */

/** `erased`: conta anonimizada a pedido do titular (LGPD); nunca volta a autenticar. */
export type PlayerStatus = 'active' | 'banned' | 'pending_verification' | 'erased';
export type PlayerRole = 'player' | 'admin';

export interface PlayerRecord {
  readonly id: string;
  readonly email: string;
  readonly passwordHash: string;
  readonly status: PlayerStatus;
  readonly role: PlayerRole;
}

export interface NewPlayer {
  readonly id: string;
  readonly email: string;
  readonly passwordHash: string;
}

export interface NewSession {
  readonly id: string;
  readonly playerId: string;
  readonly tokenHash: string;
  readonly createdAt: number;
  readonly expiresAt: number;
}

export interface SessionRecord {
  readonly sessionId: string;
  readonly playerId: string;
  readonly role: PlayerRole;
  readonly expiresAt: number;
}

export interface IdentityStore {
  insertPlayer(player: NewPlayer): Promise<'OK' | 'EMAIL_TAKEN'>;
  findPlayerByEmail(email: string): Promise<PlayerRecord | null>;
  findPlayerById(playerId: string): Promise<PlayerRecord | null>;
  /**
   * Anonimiza a conta (LGPD): e-mail substituído por um inválido e único, senha inutilizável, status `erased`,
   * todas as sessões revogadas. A linha permanece porque a trilha de auditoria (append-only) a referencia. Idempotente.
   */
  erasePlayer(playerId: string, now: number): Promise<void>;
  insertSession(session: NewSession): Promise<void>;
  /** Sessão não revogada, não expirada, de jogador ativo. */
  findActiveSession(tokenHash: string, now: number): Promise<SessionRecord | null>;
  revokeSession(tokenHash: string, now: number): Promise<void>;
  /** Banir (`banned`, todas as sessões revogadas) ou devolver a `active` (spec 083). Não mexe em conta apagada. */
  setBanned(playerId: string, banned: boolean, now: number): Promise<'OK' | 'NOT_FOUND'>;
  /** Revoga todas as sessões do jogador (FORCE_DISCONNECT, spec 083): para voltar, entra de novo. */
  endSessions(playerId: string, now: number): Promise<void>;
  /** Operação administrativa fora da API (CLI): define o papel de uma conta. */
  setRole(email: string, role: PlayerRole): Promise<'OK' | 'NOT_FOUND'>;
  recordLogin(playerId: string, now: number): Promise<void>;
}

export interface IdentityUnitOfWork {
  run<T>(work: (store: IdentityStore) => Promise<T>): Promise<T>;
  /** Só leitura (spec 019): sem transação, para o que roda a cada requisição (a sessão). Sem ela, vale `run`. */
  read?<T>(work: (store: IdentityStore) => Promise<T>): Promise<T>;
}

export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(password: string, encoded: string): Promise<boolean>;
}

export interface SessionTokens {
  /** Token opaco para o cliente e o hash que é guardado no banco (o token em si nunca é persistido). */
  issue(): { token: string; tokenHash: string };
  hash(token: string): string;
}
