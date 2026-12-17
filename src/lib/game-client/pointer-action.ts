/**
 * O que o clique esquerdo faz num hexágono (spec 074 FR-002): uma ação só, a mais natural do que está ali. O cursor e o
 * rótulo saem daqui; o resto das opções fica no clique direito. Só dica: o servidor decide tudo de novo.
 */
import type { CursorKind } from './cursors';
import { dungeonOption } from './dungeon-view';
import { hexDistance } from './hex-layout';
import { objectName } from './objects';
import { exploreOption } from './portals';
import type { Axial, Catalog, CharacterState, FaunaEntityData, Level, Portal, Tile, VisibleCharacterData } from './protocol';
import { merchantAt } from './trade-view';
import { vesselAboard, vesselAt } from './vessel-view';
import { runBlocked, wantsRun } from './vitals-view';
import { ERROR_MESSAGES, tileActions, VESSEL_OBJECTS } from './view-model';

export type Intent =
  | { readonly kind: 'move'; readonly level?: Level }
  | { readonly kind: 'gather'; readonly resourceId: string }
  | { readonly kind: 'hunt'; readonly creatureId: string }
  | { readonly kind: 'attack'; readonly characterId: string }
  | { readonly kind: 'explore'; readonly portalId: string }
  | { readonly kind: 'dungeon'; readonly portalId: string | null }
  | { readonly kind: 'chest' }
  | { readonly kind: 'trade' }
  | { readonly kind: 'craft' };

export interface PointerAction {
  readonly cursor: CursorKind;
  /** "Cortar Árvore", "Caçar Lobo", "Ir para cá". */
  readonly label: string;
  readonly coord: Axial;
  /** O que fazer; null, nada (o cursor diz por quê). */
  readonly intent: Intent | null;
  /** Precisa estar no hexágono ou ao lado: de longe, o personagem anda até lá e então age. */
  readonly near: boolean;
}

export interface PointerScene {
  readonly tile: Tile;
  readonly character: CharacterState;
  readonly catalog: Catalog;
  readonly fauna?: readonly FaunaEntityData[];
  readonly characters?: readonly VisibleCharacterData[];
  readonly portals?: readonly Portal[];
}

const at = (a: Axial, b: Axial) => a.q === b.q && a.r === b.r;

const VERB_CURSOR: Readonly<Record<string, CursorKind>> = { Cortar: 'chop', Quebrar: 'mine', Minerar: 'mine', Raspar: 'mine', Colher: 'harvest', Pescar: 'fish', Abrir: 'open' };
const STATIONS: ReadonlySet<string> = new Set(['WORKBENCH', 'FORGE', 'FIREPIT']);

/** Quem está no hexágono: a criatura se caça; o inimigo de clã se ataca. Os outros, só pelo clique direito. */
function livingAction({ tile, fauna, characters }: PointerScene): PointerAction | null {
  const foe = characters?.find((c) => at(c.position, tile.coord) && c.relation === 'HOSTILE');
  if (foe) return { cursor: 'attack', label: `Atacar ${foe.name}`, coord: tile.coord, intent: { kind: 'attack', characterId: foe.characterId }, near: true };
  const beast = fauna?.find((f) => at(f.coord, tile.coord));
  return beast ? { cursor: 'attack', label: `Caçar ${beast.name}`, coord: tile.coord, intent: { kind: 'hunt', creatureId: beast.speciesId }, near: true } : null;
}

/** Lugares que abrem uma janela ou levam a outro lugar. */
function placeAction({ tile, character, catalog, portals }: PointerScene): PointerAction | null {
  const base = { coord: tile.coord, near: true };
  const surface = (character.level ?? 0) === 0;
  const merchant = surface ? merchantAt(tile.coord, catalog) : null;
  if (merchant) return { ...base, cursor: 'trade', label: `Negociar com ${merchant.name}`, intent: { kind: 'trade' } };
  const dungeon = dungeonOption(tile, character, portals, catalog);
  if (dungeon) return { ...base, cursor: 'enter', label: dungeon.label, intent: { kind: 'dungeon', portalId: dungeon.portalId ?? null } };
  const explore = exploreOption(tile.coord, character, portals, catalog);
  if (explore) return { ...base, cursor: 'explore', label: explore.label, intent: { kind: 'explore', portalId: explore.portalId } };
  if (tile.object?.startsWith('CHEST_')) return { ...base, cursor: 'open', label: `Abrir ${objectName(tile.object)}`, intent: { kind: 'chest' } };
  if (tile.object && STATIONS.has(tile.object)) return { ...base, cursor: 'craft', label: `Usar ${objectName(tile.object)}`, intent: { kind: 'craft' } };
  return null;
}

/** A coleta do objeto, vista como se já se estivesse ao lado dele; a ferramenta que falta aparece no rótulo. */
function gatherPointer({ tile, character, catalog }: PointerScene): PointerAction | null {
  const object = catalog.objects?.find((o) => o.id === tile.object);
  const cursor = object?.verb ? VERB_CURSOR[object.verb] : undefined;
  if (!cursor) return null;
  const gather = tileActions(tile, { ...character, position: tile.coord, activeJob: null }, catalog).find((a) => a.kind === 'gather');
  if (gather?.kind !== 'gather') return null;
  const base = { coord: tile.coord, near: true };
  if (!gather.enabled) return { ...base, cursor: 'blocked', label: `${gather.label}: ${gather.hint ?? ''}`, intent: null };
  return { ...base, cursor, label: gather.label, intent: { kind: 'gather', resourceId: gather.resourceId } };
}

function movePointer({ tile, character, catalog }: PointerScene): PointerAction | null {
  const base = { coord: tile.coord, near: false };
  const object = catalog.objects?.find((o) => o.id === tile.object);
  if (object?.linksLevels) {
    const down = (character.level ?? 0) === 0;
    return { ...base, cursor: 'climb', label: down ? 'Descer à caverna' : 'Subir à superfície', intent: { kind: 'move', level: down ? -1 : 0 } };
  }
  if (at(tile.coord, character.position)) return null;
  const water = catalog.biomes.find((b) => b.id === tile.terrain)?.traversal === 'WATER';
  const aboard = vesselAboard(character) !== null;
  if (water && !aboard) {
    if (vesselAt(character, tile.coord)) return { ...base, cursor: 'board', label: `Embarcar: ${objectName(tile.object ?? '')}`, intent: { kind: 'move' } };
    return { ...base, cursor: 'blocked', label: ERROR_MESSAGES.REQUIRES_VESSEL ?? '', intent: null };
  }
  if (water && VESSEL_OBJECTS.has(tile.object ?? '')) return { ...base, cursor: 'blocked', label: ERROR_MESSAGES.TILE_TAKEN ?? '', intent: null };
  if (water) return { ...base, cursor: 'sail', label: 'Navegar para cá', intent: { kind: 'move' } };
  if (object?.blocks) return { ...base, cursor: 'blocked', label: objectName(object.id), intent: null };
  const run = wantsRun() && runBlocked(character, catalog) === null;
  return { ...base, cursor: run ? 'run' : 'walk', label: run ? 'Correr para cá' : 'Ir para cá', intent: { kind: 'move' } };
}

/** A ação do clique esquerdo; null no próprio hexágono sem nada a fazer. */
export function pointerAction(scene: PointerScene): PointerAction | null {
  const found = livingAction(scene) ?? placeAction(scene) ?? gatherPointer(scene) ?? movePointer(scene);
  const job = scene.character.activeJob;
  // andando, muda-se de ideia; em outra ação, espera-se
  if (found?.intent && job !== null && job.type !== 'MOVE') return { ...found, cursor: 'wait', label: `${found.label}: termine a ação atual`, intent: null };
  return found;
}

/** Onde ficar para agir num hexágono: o vizinho livre mais perto de quem anda, ou o próprio, se dá para pisar nele. */
export function standBeside(target: Axial, character: CharacterState, tiles: readonly Tile[], catalog: Catalog): Axial | null {
  const afloat = vesselAboard(character) !== null;
  const free = (t: Tile) => {
    const water = catalog.biomes.find((b) => b.id === t.terrain)?.traversal === 'WATER';
    return water === afloat && !(t.object && (catalog.objects?.find((o) => o.id === t.object)?.blocks || VESSEL_OBJECTS.has(t.object)));
  };
  // andando, quem decide é o hexágono a que o passo em curso leva
  const from = character.activeJob?.type === 'MOVE' ? character.activeJob.target : character.position;
  const spots = tiles.filter((t) => hexDistance(t.coord, target) <= 1 && free(t));
  const rank = (t: Tile) => hexDistance(t.coord, from) + (at(t.coord, target) ? 0.5 : 0);
  const best = spots.sort((a, b) => rank(a) - rank(b))[0];
  return best ? best.coord : null;
}
