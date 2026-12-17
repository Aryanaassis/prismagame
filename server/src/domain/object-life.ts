/**
 * Ciclo de vida dos objetos do hexágono (spec 010): o que fica depois da coleta (FR-002) e o que volta pelo
 * renascimento (FR-003). Funções puras: quem chama lê o hexágono travado e grava o resultado na mesma transação.
 */

/** Renascimento: depois de `afterMs`, o objeto vira `into`, com o estoque inicial dele; sem `into`, some e a natureza retoma o chão (spec 068). */
export interface Regrowth {
  readonly into?: string;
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
  /** Renovação parcial (spec 016): o estoque abaixo do cheio volta uma unidade por vez, com esta T90. */
  readonly renewal?: { readonly t90Ms: number };
  /** Resto que a obra limpa (spec 063 FR-002). */
  readonly clearable?: boolean;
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

/** O hexágono como o mundo o gerou. */
export interface NaturalTile {
  readonly terrain: string;
  readonly object: string | null;
}

/**
 * A natureza retoma o chão (spec 064 FR-002): sem obra nenhuma, o hexágono volta ao resto do objeto que o mundo tem ali,
 * e o renascimento cuida do resto. Só o que a obra pode ter limpado volta, e só se o chão ainda é o original
 * (terraformado, não); null: nada a retomar.
 */
export function reclaimed(natural: NaturalTile | null | undefined, terrain: string | undefined, book: ObjectBook, now: number): TileObjectState | null {
  const left = natural?.object && natural.terrain === terrain ? book.get(natural.object)?.depletedInto : undefined;
  return left !== undefined && book.get(left)?.clearable ? placed(left, book, now) : null;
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
  if (object === null) return { object, resources, regrowsAt: null };
  if (!exhausted) return { object, resources, regrowsAt: nextRenewalAt(book.get(object), resources, now) };
  return placed(book.get(object)?.depletedInto ?? null, book, now);
}

/**
 * Passo logístico (spec 016 FR-002): o tempo para o estoque ir de `S` a `S + 1`, com cheio `K` e T90 (de 10% a 90%).
 * O meio-ponto em `K + ½` e o piso em ½ evitam os infinitos da curva contínua nas pontas.
 */
export function renewalStepMs(full: number, stock: number, t90Ms: number): number {
  const r = Math.log(81) / t90Ms;
  const L = (x: number) => Math.log(x / (full + 0.5 - x));
  return (L(stock + 1) - L(Math.max(stock, 0.5))) / r;
}

/** A hora da próxima unidade: o menor passo entre os recursos abaixo do cheio; nenhum abaixo ou sem renovação, null. */
function nextRenewalAt(life: ObjectLifeContent | undefined, resources: Readonly<Record<string, number>>, now: number): number | null {
  // colhido pela metade, o que tem prazo recomeça a contar (spec 068): não fica no mundo para sempre
  if (!life?.renewal) return life?.regrowth ? now + life.regrowth.afterMs : null;
  const steps = Object.entries(life.stock)
    .filter(([id, full]) => (resources[id] ?? 0) < full)
    .map(([id, full]) => renewalStepMs(full, resources[id] ?? 0, life.renewal!.t90Ms));
  return steps.length === 0 ? null : Math.round(now + Math.min(...steps));
}

/** FR-004: uma unidade de cada recurso abaixo do cheio, remarcando; objeto que não renova, null. */
export function renewOne(tile: { readonly object: string | null; readonly resources: Readonly<Record<string, number>> }, book: ObjectBook, now: number): TileObjectState | null {
  const life = tile.object === null ? undefined : book.get(tile.object);
  if (!life?.renewal) return null;
  const resources: Record<string, number> = { ...tile.resources };
  for (const [id, full] of Object.entries(life.stock)) if ((resources[id] ?? 0) < full) resources[id] = (resources[id] ?? 0) + 1;
  return { object: tile.object, resources, regrowsAt: nextRenewalAt(life, resources, now) };
}

/** FR-001: renovação só em objeto com estoque cheio, sem `regrowth`, com T90 inteira positiva. */
export function renewalErrors(objects: readonly ObjectLifeContent[]): string[] {
  return objects.flatMap((o) => {
    if (!o.renewal) return [];
    if (Object.keys(o.stock).length === 0) return [`objeto ${o.id}: renewal sem estoque`];
    if (!(Number.isInteger(o.renewal.t90Ms) && o.renewal.t90Ms > 0)) return [`objeto ${o.id}: renewal.t90Ms deve ser inteiro > 0`];
    return o.regrowth ? [`objeto ${o.id}: renewal e regrowth juntos`] : [];
  });
}

/** Os objetos que o jogador põe no mundo e aquilo em que eles se transformam (o broto, a lavoura madura): têm dono (spec 068 FR-003). */
export function madeObjects(structures: readonly { readonly places: { readonly object: string } | { readonly floor: string } }[], book: ObjectBook): ReadonlySet<string> {
  const made = new Set<string>();
  for (const s of structures) {
    let at = 'object' in s.places ? s.places.object : undefined;
    for (; at !== undefined && !made.has(at); at = book.get(at)?.regrowth?.into) made.add(at);
  }
  return made;
}

/** Referências, tempos, verbos e ciclos de esgotamento (FR-006). */
export function regrowthErrors(objects: readonly ObjectLifeContent[]): string[] {
  const book = objectBook(objects);
  const errors: string[] = [];
  for (const o of objects) {
    if (o.verb !== undefined && !o.verb.trim()) errors.push(`objeto ${o.id}: verbo vazio`);
    if (o.depletedInto !== undefined && !book.has(o.depletedInto)) errors.push(`objeto ${o.id}: depletedInto inexistente ${o.depletedInto}`);
    if (o.regrowth?.into !== undefined && !book.has(o.regrowth.into)) errors.push(`objeto ${o.id}: regrowth.into inexistente ${o.regrowth.into}`);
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
