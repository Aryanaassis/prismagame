/**
 * Unidade de trabalho em memória com semântica transacional real:
 * transações serializadas, cópia de trabalho, commit atômico e rollback em exceção.
 */
import { MemoryGameQueries } from './memory-queries';
import type { Axial } from '../../domain/hex';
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
    return new MemoryGameQueries(() => this.state);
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
  }

  /** Injeção de falha: a próxima chamada ao método lança, para provar o rollback. */
  failNext(method: keyof GameStore): void {
    this.injectedFailure = method;
  }

  /**
   * Transações serializadas sobre uma cópia de trabalho; só o sucesso substitui o estado (commit).
   * Os hexes são compartilhados (cópia rasa do mapa): os adaptadores sempre substituem o objeto de um hex,
   * nunca o alteram no lugar. Copiar fundo os 5.419 hexes custava ~16 ms por transação e limitava a vazão do dev.
   */
  private enqueue<T>(work: (workingCopy: MemoryState) => Promise<T>): Promise<T> {
    const result = this.queue.then(async () => {
      const { tiles, ...rest } = this.state;
      const workingCopy: MemoryState = { ...structuredClone(rest), tiles: { ...tiles } };
      const value = await work(workingCopy);
      this.state = workingCopy;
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
