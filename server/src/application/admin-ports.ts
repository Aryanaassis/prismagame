/** Portas da administração de conteúdo (FR-013). Separadas do jogo: só o papel admin chega aqui. */
import type { Axial } from '../domain/hex';

/** CRAFT_MASTERWORK não é edição de admin: é a criação de item de alta qualidade, ação logada (Cap. V 1.2). */
export type AuditAction = 'TILE_UPSERT' | 'TILE_DELETE' | 'ITEM_UPSERT' | 'CRAFT_MASTERWORK';

export interface AuditEntry {
  readonly actorPlayerId: string;
  readonly action: AuditAction;
  readonly target: string;
  readonly before: unknown;
  readonly after: unknown;
  readonly occurredAt: number;
}

export interface AuditRecord extends AuditEntry {
  readonly id: number;
  /** Elo da cadeia SHA-256: hash = SHA-256(hash anterior ‖ entrada canônica). */
  readonly hash: string;
}

export interface AdminTile {
  readonly coord: Axial;
  readonly terrain: string;
  readonly resources: Readonly<Record<string, number>>;
}

export interface AdminItem {
  readonly id: string;
  readonly name: string;
  readonly type: string;
  readonly weightGrams: number;
  readonly toolTag: string | null;
}

/** Operações dentro de UMA transação; leituras de tile/item travam a linha. */
export interface AdminStore {
  resourceIds(): Promise<string[]>;
  getTile(coord: Axial): Promise<AdminTile | null>;
  upsertTile(tile: AdminTile): Promise<void>;
  deleteTile(coord: Axial): Promise<void>;
  countCharactersAt(coord: Axial): Promise<number>;
  getItem(itemId: string): Promise<AdminItem | null>;
  /** Grava o item e recalcula o peso dos inventários que o contêm; recusa se alguém estouraria o máximo. */
  upsertItem(item: AdminItem): Promise<'OK' | 'WEIGHT_OVERFLOW'>;
  appendAudit(entry: AuditEntry): Promise<void>;
  /** Mais recentes primeiro. */
  listAudit(limit: number): Promise<AuditRecord[]>;
  /** Recalcula a cadeia inteira; devolve o id do primeiro registro adulterado, ou null se íntegra. */
  verifyAuditChain(): Promise<number | null>;
}

export interface AdminUnitOfWork {
  runAdmin<T>(work: (store: AdminStore) => Promise<T>): Promise<T>;
}
