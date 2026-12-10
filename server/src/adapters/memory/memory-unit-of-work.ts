/**
 * Unidade de trabalho em memória com semântica transacional real:
 * transações serializadas, cópia de trabalho, commit atômico e rollback em exceção.
 */
import { MemoryGameQueries } from './memory-queries';
import type { Axial } from '../../domain/hex';
import type { Level } from '../../domain/walk';
import type { AdminStore, AdminUnitOfWork } from '../../application/admin-ports';
import type { GameStore, UnitOfWork } from '../../application/ports';
import { MemoryAdminStore } from './memory-admin-store';
import { MemoryGameStore } from './memory-store';
import type { RecipeDefinition } from '../../domain/content';
import type { CreatureContent } from '../../domain/game-content';
import { type MemoryState, type MemoryWorldSeed, stateFromSeed, tileKey } from './memory-state';

export type { MemoryWorldSeed } from './memory-state';

export class MemoryUnitOfWork implements UnitOfWork, AdminUnitOfWork {
  private state: MemoryState;
  private queue: Promise<unknown> = Promise.resolve();
  private injectedFailure: keyof GameStore | null = null;
  /** Versão do mapa de hexágonos: sobe a cada commit que escreveu e nas escritas diretas de teste. */
  private tilesVersion = 0;

  constructor(seed: MemoryWorldSeed) {
    this.state = stateFromSeed(seed);
  }

  run<T>(work: (store: GameStore) => Promise<T>): Promise<T> {
    return this.enqueue((copy) => work(new MemoryGameStore(copy, (method) => this.maybeFail(method))));
  }

  runAdmin<T>(work: (store: AdminStore) => Promise<T>): Promise<T> {
    return this.enqueue((copy) => work(new MemoryAdminStore(copy)));
  }

  /** Lado de leitura sobre o estado confirmado (commits substituem o objeto; nunca há leitura suja). */
  queries(): MemoryGameQueries {
    return new MemoryGameQueries(() => this.state, () => this.tilesVersion);
  }

  /** Cópia profunda do estado confirmado (para asserções). */
  snapshot(): MemoryState {
    return structuredClone(this.state);
  }

  /** Utilitário de teste/operação: altera presença online fora de uma ação de jogo. */
  setOnline(characterId: string, isOnline: boolean): void {
    const row = this.state.characters[characterId];
    if (row) row.isOnline = isOnline;
  }

  /** Operação de designer (Manifesto Cap. V): retira um recurso do catálogo. */
  removeResource(resourceId: string): void {
    delete this.state.resources[resourceId];
  }

  /** Operação de designer: troca uma receita do catálogo (a criação em andamento segue com a do início, FR-015). */
  replaceRecipe(recipe: RecipeDefinition): void {
    this.state.recipes[recipe.id] = recipe;
  }

  /** Edição de criatura no conteúdo, para os testes de mundo vivo (spec 006 FR-014). */
  replaceCreature(creature: CreatureContent): void {
    this.state.creatures[creature.id] = creature;
  }

  removeTile(coord: Axial): void {
    delete this.state.tiles[tileKey(coord)];
    this.tilesVersion++;
  }

  /** Põe (ou tira, com null) um objeto num hexágono existente: o mundo mudando sob uma caminhada (spec 009 FR-005). */
  setTileObject(coord: Axial, object: string | null, level: Level = 0): void {
    const key = tileKey(coord, level);
    const tile = this.state.tiles[key];
    if (tile) this.state.tiles[key] = { ...tile, object };
    this.tilesVersion++;
  }

  /** Injeção de falha: a próxima chamada ao método lança, para provar o rollback. */
  failNext(method: keyof GameStore): void {
    this.injectedFailure = method;
  }

  /**
   * Transações serializadas sobre uma cópia de trabalho; só o sucesso substitui o estado (commit).
   * Os hexes não são copiados: a transação escreve numa camada por cima do mapa (cópia sob escrita), aplicada só no
   * commit. Com o mundo de 1 m (1,15 milhão de hexes, spec 008), copiar o mapa custava ~1,8 s por transação.
   * Os adaptadores sempre substituem o objeto de um hex, nunca o alteram no lugar.
   */
  private enqueue<T>(work: (workingCopy: MemoryState) => Promise<T>): Promise<T> {
    const result = this.queue.then(async () => {
      const { tiles, ...rest } = this.state;
      const layer = copyOnWrite(tiles);
      const workingCopy: MemoryState = { ...structuredClone(rest), tiles: layer.view };
      const value = await work(workingCopy);
      if (layer.commit()) this.tilesVersion++;
      this.state = { ...workingCopy, tiles };
      return value;
    });
    this.queue = result.catch(() => undefined);
    return result;
  }

  private maybeFail(method: keyof GameStore): void {
    if (this.injectedFailure !== method) return;
    this.injectedFailure = null;
    throw new Error(`falha injetada em ${method}`);
  }
}

/**
 * Camada de escrita sobre o mapa de hexes: leituras passam ao mapa confirmado, escritas e remoções ficam na camada.
 * `commit` aplica a camada de uma vez (síncrono: nenhuma leitura vê metade); sem commit, a camada é descartada.
 * Só acesso por chave (o adaptador nunca enumera o mapa).
 */
/** `commit` diz se houve escrita: a versão do mapa só muda quando ele muda (cache do zoom, spec 012). */
export function copyOnWrite<T>(base: Record<string, T>): { view: Record<string, T>; commit(): boolean } {
  const writes = new Map<string, T | undefined>();
  const view = new Proxy(base, {
    get: (target, key) => (typeof key === 'string' && writes.has(key) ? writes.get(key) : Reflect.get(target, key)),
    has: (target, key) => (typeof key === 'string' && writes.has(key) ? writes.get(key) !== undefined : Reflect.has(target, key)),
    set: (_target, key, value: T) => {
      writes.set(String(key), value);
      return true;
    },
    deleteProperty: (_target, key) => {
      writes.set(String(key), undefined);
      return true;
    },
  });
  const commit = () => {
    for (const [key, value] of writes) {
      if (value === undefined) delete base[key];
      else base[key] = value;
    }
    return writes.size > 0;
  };
  return { view, commit };
}
