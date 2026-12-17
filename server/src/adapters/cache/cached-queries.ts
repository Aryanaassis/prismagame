/**
 * Cache em memória para o catálogo público em GameQueries (spec 038 FR-004; DEC-80, DEC-101).
 * Evita 3 consultas ao PostgreSQL a cada abertura do cliente, com invalidação imediata quando o admin edita.
 */
import type { Catalog, CharacterSummary, CharacterView, GameQueries, LodCountRow, TileView, ViewportSnapshot } from '../../application/ports';
import type { CharacterRankingEntry, ClanPublic, ClanRankingEntry, ClanScreen, VisibleCharacter } from '../../application/clan-ports';
import type { Axial } from '../../domain/hex';
import type { Cell } from '../../domain/lod';
import type { Level } from '../../domain/walk';

export class CachedGameQueries implements GameQueries {
  private cachedCatalog: { readonly value: Catalog; readonly at: number } | null = null;

  constructor(
    private readonly inner: GameQueries,
    private readonly ttlMs: number = 30_000,
    private readonly now: () => number = () => Date.now(),
  ) {}

  invalidateCatalog(): void {
    this.cachedCatalog = null;
  }

  async catalog(): Promise<Catalog> {
    if (this.ttlMs > 0 && this.cachedCatalog && this.now() - this.cachedCatalog.at < this.ttlMs) {
      return this.cachedCatalog.value;
    }
    const value = await this.inner.catalog();
    if (this.ttlMs > 0) this.cachedCatalog = { value, at: this.now() };
    return value;
  }

  listCharacters(playerId: string): Promise<CharacterSummary[]> { return this.inner.listCharacters(playerId); }
  getCharacter(characterId: string): Promise<CharacterView | null> { return this.inner.getCharacter(characterId); }
  tilesInRadius(center: Axial, radius: number, level?: Level): Promise<TileView[]> { return this.inner.tilesInRadius(center, radius, level); }
  lodCounts(level: Level, radius: number, cells: readonly Cell[]): Promise<LodCountRow[]> { return this.inner.lodCounts(level, radius, cells); }
  worldCounters(names: readonly string[]): Promise<Readonly<Record<string, number>>> { return this.inner.worldCounters(names); }
  clanScreen(characterId: string): Promise<ClanScreen> { return this.inner.clanScreen(characterId); }
  publicClan(clanId: string): Promise<ClanPublic | null> { return this.inner.publicClan(clanId); }
  listClans(page: number): Promise<{ readonly clans: readonly ClanPublic[]; readonly total: number }> { return this.inner.listClans(page); }
  charactersInRadius(viewerCharacterId: string, center: Axial, radius: number, level?: Level): Promise<VisibleCharacter[]> { return this.inner.charactersInRadius(viewerCharacterId, center, radius, level); }
  characterRankings(page: number): Promise<{ readonly entries: readonly CharacterRankingEntry[]; readonly total: number }> { return this.inner.characterRankings(page); }
  clanRankings(page: number): Promise<{ readonly entries: readonly ClanRankingEntry[]; readonly total: number }> { return this.inner.clanRankings(page); }
  async viewportSnapshot(characterId: string, radius: number): Promise<ViewportSnapshot | null> {
    if (this.inner.viewportSnapshot) return this.inner.viewportSnapshot(characterId, radius);
    const ch = await this.inner.getCharacter(characterId);
    if (!ch) return null;
    const [tiles, characters, screen] = await Promise.all([
      this.inner.tilesInRadius(ch.position, radius, ch.level),
      this.inner.charactersInRadius(characterId, ch.position, radius, ch.level),
      this.inner.clanScreen(characterId),
    ]);
    return { playerId: ch.playerId, viewerClanId: screen.clan?.id ?? null, position: ch.position, level: ch.level, tiles, characters };
  }
}
