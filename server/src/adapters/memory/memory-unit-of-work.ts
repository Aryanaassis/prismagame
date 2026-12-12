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
    const { tileFallback: _fb, ...cloneable } = this.state;
    return structuredClone(cloneable) as MemoryState;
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
   * Transações serializadas sobre uma vista de trabalho; só o sucesso escreve no estado (commit síncrono).
   * Nada é copiado por inteiro: os hexes passam por uma camada de escrita (os adaptadores sempre substituem o objeto
   * de um hex) e as demais coleções por uma camada que copia só a entrada que a transação tocar. Copiar o estado
   * inteiro a cada transação custava O(personagens + jobs + eventos): 92% da CPU com 1.000 personagens (spec 019).
   */
  private enqueue<T>(work: (workingCopy: MemoryState) => Promise<T>): Promise<T> {
    const result = this.queue.then(async () => {
      const state = this.state as unknown as Record<string, unknown>;
      const tiles = copyOnWrite(this.state.tiles);
      const layers = new Map<string, { view: object; commit(): void }>();
      const working: Record<string, unknown> = { tiles: tiles.view };
      for (const [key, value] of Object.entries(state)) {
        if (key === 'tiles') continue;
        const layer = value !== null && typeof value === 'object' ? cloneOnTouch(value) : null;
        if (layer) layers.set(key, layer);
        working[key] = layer ? layer.view : value;
      }
      const value = await work(working as unknown as MemoryState);
      if (tiles.commit()) this.tilesVersion++;
      for (const [key, current] of Object.entries(working)) {
        if (key === 'tiles') continue;
        const layer = layers.get(key);
        if (layer && current === layer.view) layer.commit();
        else state[key] = current;
      }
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

const GONE = Symbol('removido');
type Bag = Record<string | symbol, unknown>;

/**
 * Camada transacional sobre uma coleção (objeto ou array): a entrada é copiada (cópia profunda só dela) no primeiro
 * acesso e a cópia guardada; escritas e remoções ficam na camada. `commit` grava as entradas tocadas na coleção.
 * O custo é proporcional ao que a transação toca, não ao tamanho da coleção; alterar a entrada no lugar é seguro.
 */
export function cloneOnTouch<T extends object>(base: T): { view: T; commit(): void } {
  const target = base as Bag;
  const writes = new Map<string | symbol, unknown>();
  const own = (key: string | symbol) => Object.prototype.hasOwnProperty.call(target, key);
  const present = (key: string | symbol) => (writes.has(key) ? writes.get(key) !== GONE : own(key));
  const read = (key: string | symbol): unknown => {
    if (writes.has(key)) {
      const value = writes.get(key);
      return value === GONE ? undefined : value;
    }
    const copy = structuredClone(target[key]);
    writes.set(key, copy);
    return copy;
  };
  const view = new Proxy(target, {
    get: (t, key, receiver) => (writes.has(key) || own(key) ? read(key) : Reflect.get(t, key, receiver)),
    set: (_t, key, value) => {
      writes.set(key, value);
      return true;
    },
    deleteProperty: (_t, key) => {
      writes.set(key, GONE);
      return true;
    },
    has: (t, key) => (writes.has(key) ? writes.get(key) !== GONE : Reflect.has(t, key)),
    ownKeys: (t) => {
      const keys = new Set(Reflect.ownKeys(t));
      for (const [key, value] of writes) {
        if (value === GONE) keys.delete(key);
        else keys.add(key);
      }
      return [...keys];
    },
    getOwnPropertyDescriptor: (t, key) => {
      if (!present(key)) return undefined;
      const fixed = Reflect.getOwnPropertyDescriptor(t, key);
      if (fixed && !fixed.configurable) return { ...fixed, value: read(key) };
      return { value: read(key), writable: true, enumerable: true, configurable: true };
    },
  });
  const commit = () => {
    for (const [key, value] of writes) {
      if (value === GONE) delete target[key];
      else target[key] = value;
    }
  };
  return { view: view as T, commit };
}
