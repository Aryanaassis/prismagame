/**
 * Ciclo de vida dos objetos do hexágono (spec 010): o que fica depois da coleta (FR-002) e o que volta pelo
 * renascimento (FR-003). Funções puras: quem chama lê o hexágono travado e grava o resultado na mesma transação.
 */

/** Renascimento: depois de `afterMs`, o objeto vira `into`, com o estoque inicial dele. */
export interface Regrowth {
  readonly into: string;
  readonly afterMs: number;
}

/** O que do objeto do conteúdo importa ao ciclo de vida. */
export interface ObjectLifeContent {
  readonly id: string;
  readonly blocks: boolean;
  readonly stock: Readonly<Record<string, number>>;
  /** Verbo da coleta no menu (FR-005): Cortar, Colher, Quebrar, Minerar. */
  readonly verb?: string;
  /** Em que o objeto vira quando o estoque acaba; ausente: sai do hexágono. */
  readonly depletedInto?: string;
  readonly regrowth?: Regrowth;
}

export type ObjectBook = ReadonlyMap<string, ObjectLifeContent>;

/** O estado gravável do objeto de um hexágono. */
export interface TileObjectState {
  readonly object: string | null;
  readonly resources: Readonly<Record<string, number>>;
  /** Hora em que o objeto renasce; null se não renasce. */
  readonly regrowsAt: number | null;
}

export const objectBook = (objects: readonly ObjectLifeContent[]): ObjectBook => new Map(objects.map((o) => [o.id, o]));

/** Um objeto recém-colocado: estoque inicial e, se ele renasce, a hora (renascimento, esgotamento e editor). */
export function placed(objectId: string | null, book: ObjectBook, now: number): TileObjectState {
  if (objectId === null) return { object: null, resources: {}, regrowsAt: null };
  const life = book.get(objectId);
  return { object: objectId, resources: { ...(life?.stock ?? {}) }, regrowsAt: life?.regrowth ? now + life.regrowth.afterMs : null };
}

/** O hexágono depois de tirar `quantity` do recurso: o objeto esgotado vira `depletedInto` ou sai (FR-002). */
export function afterTaking(
  tile: { readonly object?: string | null; readonly resources: Readonly<Record<string, number>> },
  take: { readonly resourceId: string; readonly quantity: number },
  book: ObjectBook,
  now: number,
): TileObjectState {
  const remaining = (tile.resources[take.resourceId] ?? 0) - take.quantity;
  if (remaining < 0) throw new Error(`estoque de ${take.resourceId} ficaria negativo`);
  const resources = { ...tile.resources, [take.resourceId]: remaining };
  const object = tile.object ?? null;
  const exhausted = Object.values(resources).every((n) => n <= 0);
  if (object === null || !exhausted) return { object, resources, regrowsAt: null };
  return placed(book.get(object)?.depletedInto ?? null, book, now);
}

/** Referências, tempos, verbos e ciclos de esgotamento (FR-006). */
export function regrowthErrors(objects: readonly ObjectLifeContent[]): string[] {
  const book = objectBook(objects);
  const errors: string[] = [];
  for (const o of objects) {
    if (o.verb !== undefined && !o.verb.trim()) errors.push(`objeto ${o.id}: verbo vazio`);
    if (o.depletedInto !== undefined && !book.has(o.depletedInto)) errors.push(`objeto ${o.id}: depletedInto inexistente ${o.depletedInto}`);
    if (o.regrowth && !book.has(o.regrowth.into)) errors.push(`objeto ${o.id}: regrowth.into inexistente ${o.regrowth.into}`);
    if (o.regrowth && !(Number.isInteger(o.regrowth.afterMs) && o.regrowth.afterMs > 0)) errors.push(`objeto ${o.id}: regrowth.afterMs deve ser inteiro > 0`);
    if (depletionLoops(o.id, book)) errors.push(`objeto ${o.id}: esgotamento em ciclo`);
  }
  return errors;
}

/** Seguir `depletedInto` a partir do objeto volta a ele? (um objeto que esgota em si mesmo nunca acabaria) */
function depletionLoops(start: string, book: ObjectBook): boolean {
  const seen = new Set<string>();
  for (let at = book.get(start)?.depletedInto; at !== undefined; at = book.get(at)?.depletedInto) {
    if (at === start) return true;
    if (seen.has(at)) return false;
    seen.add(at);
  }
  return false;
}
