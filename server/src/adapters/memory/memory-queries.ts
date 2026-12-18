/** GameQueries sobre o estado em memória (lê o estado confirmado; nunca a cópia de uma transação). */
import type { Catalog, CharacterSummary, CharacterView, GameQueries, LodCountRow, TileOwnerView, TileView, ViewportSnapshot } from '../../application/ports';
import type { TileOwner } from '../../domain/territory';
import { type Axial, hexesInRadius } from '../../domain/hex';
import { type Cell, cellCenter } from '../../domain/lod';
import { walkView } from '../../domain/movement';
import type { Level } from '../../domain/walk';
import { fleetOf } from './memory-vessels';
import { vitalsOf } from '../../domain/vitals';
import { type MemoryState, inventoryStacks, resolveTile, tileKey } from './memory-state';
import type { CharacterRankingEntry, ClanPublic, ClanRankingEntry, ClanScreen, VisibleCharacter } from '../../application/clan-ports';
import { characterRankings, charactersInRadius, clanRankings, clanScreen, listClans, publicClan } from './memory-clans';

/** Total por item (somando as qualidades) e as pilhas por qualidade (spec 005 FR-007). */
/** A Torre de Controle do hexágono (DEC-130); só na superfície. */
function towerView(state: MemoryState, coord: Axial, level: Level): { tower?: { clanId: string; health: number; maxHealth: number } } {
  const t = level === 0 ? state.wars.towers[`${coord.q},${coord.r}`] : undefined;
  return t ? { tower: { clanId: t.clanId, health: t.health, maxHealth: t.maxHealth } } : {};
}

/** O dono da terra para a vista (DEC-129): o nome do personagem ou a tag do clã. */
function ownerView(state: MemoryState, owner: TileOwner | undefined): { owner?: TileOwnerView } {
  if (!owner || (!owner.characterId && !owner.clanId)) return {};
  const name = owner.clanId ? `[${state.clans[owner.clanId]?.tag ?? ''}]` : state.characters[owner.characterId!]?.name ?? '';
  return { owner: { characterId: owner.characterId ?? null, clanId: owner.clanId ?? null, name } };
}

function inventoryViews(inventory: Readonly<Record<string, number>>): Pick<CharacterView, 'inventory' | 'stacks'> {
  const stacks = inventoryStacks(inventory);
  const totals: Record<string, number> = {};
  for (const s of stacks) totals[s.itemId] = (totals[s.itemId] ?? 0) + s.quantity;
  return { inventory: totals, stacks };
}

export class MemoryGameQueries implements GameQueries {
  /** Contagens por (nível, raio, célula), válidas enquanto a versão do mapa não muda (spec 012). */
  private lod = { version: -1, cells: new Map<string, LodCountRow[]>() };

  /** `tilesVersion`: sem ela, nada é guardado (cada leitura recalcula). */
  constructor(
    private readonly read: () => MemoryState,
    private readonly tilesVersion?: () => number,
  ) {}

  async worldCounters(names: readonly string[]): Promise<Readonly<Record<string, number>>> {
    const { worldCounters } = this.read();
    return Object.fromEntries(names.filter((n) => n in worldCounters).map((n) => [n, worldCounters[n]!]));
  }

  async clanScreen(characterId: string): Promise<ClanScreen> {
    return clanScreen(this.read(), characterId);
  }

  async publicClan(clanId: string): Promise<ClanPublic | null> {
    return publicClan(this.read(), clanId);
  }

  async listClans(page: number): Promise<{ clans: readonly ClanPublic[]; total: number }> {
    return listClans(this.read(), page);
  }

  async charactersInRadius(viewerCharacterId: string, center: Axial, radius: number, level: Level = 0): Promise<VisibleCharacter[]> {
    return charactersInRadius(this.read(), viewerCharacterId, center, radius, level);
  }

  async characterRankings(page: number): Promise<{ entries: readonly CharacterRankingEntry[]; total: number }> {
    return characterRankings(this.read(), page);
  }

  async clanRankings(page: number): Promise<{ entries: readonly ClanRankingEntry[]; total: number }> {
    return clanRankings(this.read(), page);
  }

  async catalog(): Promise<Catalog> {
    const state = this.read();
    const byId = <T extends { id: string }>(a: T, b: T) => a.id.localeCompare(b.id);
    return {
      items: Object.entries(state.items)
        .map(([id, i]) => ({
          id,
          name: i.name ?? id,
          type: i.type ?? (i.toolTag ? 'TOOL' : 'RESOURCE'),
          weightGrams: i.weightGrams,
          toolTag: i.toolTag ?? null,
          toolSpeed: i.toolSpeed ?? null,
          weaponDamage: i.weaponDamage ?? null,
          weaponAttribute: i.weaponAttribute ?? null,
          armorValue: i.armorValue ?? null,
        }))
        .sort(byId),
      resources: Object.values(state.resources)
        .map((r) => ({ id: r.id, itemId: r.itemId, requiredSkillId: r.requiredSkillId, requiredToolTag: r.requiredToolTag }))
        .sort(byId),
      recipes: Object.values(state.recipes).sort(byId),
      creatures: Object.values(state.creatures).sort(byId),
    };
  }

  async listCharacters(playerId: string): Promise<CharacterSummary[]> {
    return Object.values(this.read().characters)
      .filter((c) => c.playerId === playerId)
      .map((c) => ({ id: c.id, name: c.name, position: c.position, level: c.level }));
  }

  async getCharacter(characterId: string): Promise<CharacterView | null> {
    const state = this.read();
    const c = state.characters[characterId];
    if (!c) return null;
    const job = c.busyJobId ? state.jobs[c.busyJobId] : undefined;
    return {
      id: c.id,
      name: c.name,
      playerId: c.playerId,
      position: c.position,
      level: c.level,
      isOnline: c.isOnline,
      skills: c.skills,
      ...inventoryViews(state.inventories[c.id] ?? {}),
      inventoryWeightCurrent: c.inventoryWeightCurrent,
      inventoryWeightMax: c.inventoryWeightMax,
      coins: c.coins,
      health: c.health,
      fedUntil: c.meal?.fedUntil ?? 0,
      vitals: vitalsOf(c),
      loadout: c.loadout ?? {},
      vessels: fleetOf(state, c.id).map(({ id, kind, at, refits }) => ({ id, kind, at, refits })),
      activeJob: job ? { jobId: job.id, type: job.type, resourceId: job.resourceId, recipeId: job.craft?.recipe.id ?? null, creatureId: job.hunt?.creature.id ?? null, ...(job.build ? { structureId: job.build.structure.id } : {}), ...(job.build?.dismantle ? { dismantle: true as const } : {}), ...(job.explore ? { portalKind: job.explore.kind.id } : {}), target: job.target, startedAt: job.createdAt, completesAt: job.completesAt, ...walkView(job), ...(job.gather ? { auto: job.gather.mode } : job.walk?.then ? { auto: 'roam' as const } : {}) } : null,
    };
  }

  /**
   * Na memória, calcula na leitura (spec 012 FR-004): a célula é o disco de raio `radius` em volta do centro. O
   * Continente percorre 1,7 milhão de hexágonos (2 s no mundo da Alfa): cada célula fica guardada até o mapa mudar.
   */
  async lodCounts(level: Level, radius: number, cells: readonly Cell[]): Promise<LodCountRow[]> {
    const version = this.tilesVersion?.();
    if (version !== this.lod.version) this.lod = { version: version ?? -1, cells: new Map() };
    const rows: LodCountRow[] = [];
    for (const cell of [...cells].sort((a, b) => a.i - b.i || a.j - b.j)) {
      const key = `${level}:${radius}:${cell.i},${cell.j}`;
      const counted = this.lod.cells.get(key) ?? this.countCell(level, radius, cell);
      if (version !== undefined) this.lod.cells.set(key, counted);
      rows.push(...counted);
    }
    return rows;
  }

  private countCell(level: Level, radius: number, cell: Cell): LodCountRow[] {
    const state = this.read();
    const counts = new Map<string, number>();
    const add = (k: string) => counts.set(k, (counts.get(k) ?? 0) + 1);
    for (const coord of hexesInRadius(cellCenter(cell, radius), radius)) {
      const t = resolveTile(state, coord, level);
      if (!t) continue;
      add(`T:${t.terrain ?? 'UNKNOWN'}`);
      if (t.object) add(`O:${t.object}`);
    }
    return [...counts].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, n]) => ({ ...cell, kind: k[0] as 'T' | 'O', key: k.slice(2), n }));
  }

  async tilesInRadius(center: Axial, radius: number, level: Level = 0): Promise<TileView[]> {
    // Visita só os hexes do raio (O(raio²)), já na ordem (q, r), em vez de varrer o mundo inteiro.
    const state = this.read();
    const { regrowing } = state;
    return hexesInRadius(center, radius)
      .map((coord) => [tileKey(coord, level), resolveTile(state, coord, level)] as const)
      .filter((entry): entry is readonly [string, NonNullable<(typeof entry)[1]>] => entry[1] !== undefined)
      .map(([key, t]) => {
        const at = regrowing[key]?.at;
        return {
          coord: t.coord,
          terrain: t.terrain ?? 'UNKNOWN',
          object: t.object ?? null,
          resources: { ...t.resources },
          ...(at === undefined ? {} : { regrowsAt: at }),
          ...(t.floorMask ? { floorType: t.floorType ?? null, floorMask: t.floorMask } : {}),
          ...(t.wallMask ? { wallType: t.wallType ?? null, wallMask: t.wallMask } : {}),
          ...(t.gateMask ? { gateType: t.gateType ?? null, gateMask: t.gateMask } : {}),
          ...(t.wallDamage ? { wallDamage: t.wallDamage } : {}),
          ...(t.gateDamage ? { gateDamage: t.gateDamage } : {}),
          ...ownerView(state, t.owner),
          ...towerView(state, t.coord, level),
          ...(t.sanctuary ? { sanctuary: true as const } : {}),
        };
      });
  }

  async viewportSnapshot(characterId: string, radius: number): Promise<ViewportSnapshot | null> {
    const ch = this.read().characters[characterId];
    if (!ch) return null;
    const [tiles, characters] = await Promise.all([
      this.tilesInRadius(ch.position, radius, ch.level),
      this.charactersInRadius(characterId, ch.position, radius, ch.level),
    ]);
    const viewerClanId = this.read().clanMembers[characterId]?.clanId ?? null;
    return { playerId: ch.playerId, viewerClanId, position: ch.position, level: ch.level, tiles, characters };
  }
}
