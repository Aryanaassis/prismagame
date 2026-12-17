/** Suíte de contrato da porta GameQueries (lado de leitura): memória e PostgreSQL DEVEM concordar. */
import { DEFAULT_RANKS } from '../../src/domain/clan';
import type { GameQueries, UnitOfWork } from '../../src/application/ports';
import type { MemoryWorldSeed } from '../../src/adapters/memory/memory-state';
import { BOAR, characterSeed, ROUGH_AXE, WOOD } from '../support/world';

export type QueriesFactory = (seed: MemoryWorldSeed) => Promise<{ queries: GameQueries; uow: UnitOfWork }>;

const P1 = '00000000-0000-4000-8000-0000000000a1';
const P2 = '00000000-0000-4000-8000-0000000000a2';
const C1 = '00000000-0000-4000-8000-0000000000c1';
const C2 = '00000000-0000-4000-8000-0000000000c2';
const C3 = '00000000-0000-4000-8000-0000000000c3';
const J1 = '00000000-0000-4000-8000-0000000000f1';

const SEED: MemoryWorldSeed = {
  characters: [
    characterSeed(C1, { playerId: P1, position: { q: 1, r: -1 }, inventory: { 'primitive-axe': 1, wood: 3 } }),
    characterSeed(C2, { playerId: P1 }),
    characterSeed(C3, { playerId: P2 }),
  ],
  tiles: [
    { coord: { q: 0, r: 0 }, terrain: 'FOREST', resources: { wood: 10 } },
    { coord: { q: 1, r: 0 }, terrain: 'HILLS', resources: {} },
    { coord: { q: 2, r: 0 }, terrain: 'PLAINS', resources: {} },
    { coord: { q: -1, r: 1 }, terrain: 'FOREST', resources: { wood: 1 } },
    { coord: { q: 0, r: -1 }, terrain: 'HILLS', resources: {} },
  ],
  resources: [WOOD],
  items: { 'primitive-axe': { weightGrams: 2000, toolTag: 'axe' }, wood: { weightGrams: 1000 } },
  recipes: [ROUGH_AXE],
};

export function describeGameQueriesContract(name: string, factory: QueriesFactory): void {
  describe(`contrato GameQueries — ${name}`, () => {
    it('catálogo: itens e recursos vigentes, ordenados por id', async () => {
      const { queries } = await factory(SEED);
      const catalog = await queries.catalog();
      expect(catalog.items.map((i) => [i.id, i.weightGrams, i.toolTag])).toEqual([
        ['primitive-axe', 2000, 'axe'],
        ['wood', 1000, null],
      ]);
      expect(catalog.items.every((i) => i.name.length > 0)).toBe(true);
      expect(Object.fromEntries(catalog.items.map((i) => [i.id, i.type]))).toMatchObject({ 'primitive-axe': 'TOOL', wood: 'RESOURCE' });
      expect(catalog.resources).toEqual([{ id: 'wood', itemId: 'wood', requiredSkillId: 'woodcutting', requiredToolTag: 'axe' }]);
      expect(catalog.recipes).toEqual([ROUGH_AXE]);
    });

    it('pilhas por qualidade (spec 005 FR-007): o total por item soma as qualidades; as pilhas vêm separadas e ordenadas', async () => {
      const crafted = { ...SEED, characters: [characterSeed(C1, { playerId: P1, inventory: { wood: 3, 'wood#MASTERWORK': 1, 'wood#EXCELLENT': 2 } })] };
      const { queries } = await factory(crafted);
      const view = await queries.getCharacter(C1);
      expect(view?.inventory).toEqual({ wood: 6 });
      expect(view?.stacks).toEqual([
        { itemId: 'wood', quality: 'COMMON', quantity: 3 },
        { itemId: 'wood', quality: 'EXCELLENT', quantity: 2 },
        { itemId: 'wood', quality: 'MASTERWORK', quantity: 1 },
      ]);
    });

    it('vida (spec 006 FR-006): o estado traz o retrato gravado (vida, máximo, hora)', async () => {
      const hurt = { ...SEED, characters: [characterSeed(C1, { playerId: P1, health: { current: 40, max: 100, updatedAt: 1000 } })] };
      const { queries } = await factory(hurt);
      expect((await queries.getCharacter(C1))?.health).toEqual({ current: 40, max: 100, updatedAt: 1000 });
    });

    it('Lei da Espada (spec 006): catálogo com criaturas e números de combate dos itens; caçada ativa traz a criatura', async () => {
      const armed: MemoryWorldSeed = {
        ...SEED,
        items: { ...SEED.items, 'stone-spear': { weightGrams: 2000, weaponDamage: 8, weaponAttribute: 'dexterity' }, 'leather-jerkin': { weightGrams: 3000, armorValue: 60 }, 'boar-hide': { weightGrams: 800 }, 'raw-meat': { weightGrams: 500 } },
        creatures: [BOAR],
      };
      const { queries, uow } = await factory(armed);
      const catalog = await queries.catalog();
      expect(catalog.creatures).toEqual([BOAR]);
      const byId = Object.fromEntries(catalog.items.map((i) => [i.id, i]));
      expect(byId['stone-spear']).toMatchObject({ weaponDamage: 8, weaponAttribute: 'dexterity', armorValue: null });
      expect(byId['leather-jerkin']).toMatchObject({ weaponDamage: null, weaponAttribute: null, armorValue: 60 });
      expect(byId.wood).toMatchObject({ weaponDamage: null, weaponAttribute: null, armorValue: null });

      const hunt = { creature: BOAR, hunter: { attackSkill: 0, defenseSkill: 0, health: 100, rawDamage: 8.4, armor: 0 }, skillIds: { attack: 'combat', defense: 'defense' } };
      await uow.run(async (s) => {
        await s.insertJob({ id: J1, characterId: C1, type: 'HUNT', resourceId: null, target: { q: 0, r: 0 }, status: 'PENDING', createdAt: 10, completesAt: 20, hunt });
        await s.setCharacterBusy(C1, J1);
      });
      expect((await queries.getCharacter(C1))?.activeJob).toEqual({ jobId: J1, type: 'HUNT', resourceId: null, recipeId: null, creatureId: 'wild-boar', target: { q: 0, r: 0 }, startedAt: 10, completesAt: 20, destination: null, arrivesAt: null });
    });

    it('construção em andamento (spec 011 FR-007): o job ativo diz o que se constrói', async () => {
      const { queries, uow } = await factory(SEED);
      const structure = { id: 'wooden-wall', name: 'Parede', places: { object: 'WALL_WOOD' }, inputs: { wood: 3 }, requiredToolTag: 'hammer', skillId: 'crafting', baseTimeMs: 6000, gainChance: 0.3, gainAmount: 1 };
      await uow.run(async (s) => {
        await s.insertJob({ id: J1, characterId: C1, type: 'BUILD', resourceId: null, target: { q: 1, r: 0 }, status: 'PENDING', createdAt: 10, completesAt: 20, build: { structure, level: 0, consumed: [] } });
        await s.setCharacterBusy(C1, J1);
      });
      expect((await queries.getCharacter(C1))?.activeJob).toEqual({
        jobId: J1, type: 'BUILD', resourceId: null, recipeId: null, creatureId: null, structureId: 'wooden-wall', target: { q: 1, r: 0 }, startedAt: 10, completesAt: 20, destination: null, arrivesAt: null,
      });
    });

    it('desmonte em andamento (spec 049 FR-002): o job ativo diz que é desmonte', async () => {
      const { queries, uow } = await factory(SEED);
      const structure = { id: 'wooden-wall', name: 'Parede', places: { object: 'WALL_WOOD' }, inputs: { wood: 3 }, requiredToolTag: 'hammer', skillId: 'crafting', baseTimeMs: 6000, gainChance: 0.3, gainAmount: 1 };
      await uow.run(async (s) => {
        await s.insertJob({ id: J1, characterId: C1, type: 'BUILD', resourceId: null, target: { q: 1, r: 0 }, status: 'PENDING', createdAt: 10, completesAt: 20, build: { structure, level: 0, consumed: [], mask: 7, dismantle: true } });
        await s.setCharacterBusy(C1, J1);
      });
      expect((await queries.getCharacter(C1))?.activeJob).toMatchObject({ type: 'BUILD', structureId: 'wooden-wall', dismantle: true });
    });

    it('exploração em andamento (spec 014 FR-007): o job ativo diz o tipo do portal', async () => {
      const { queries, uow } = await factory(SEED);
      const kind = { id: 'RUIN', name: 'Ruína', weight: 1, loot: [] };
      await uow.run(async (s) => {
        await s.insertJob({ id: J1, characterId: C1, type: 'EXPLORE', resourceId: null, target: { q: 1, r: 0 }, status: 'PENDING', createdAt: 10, completesAt: 20, explore: { portalId: 'P0.0', kind } });
        await s.setCharacterBusy(C1, J1);
      });
      expect((await queries.getCharacter(C1))?.activeJob).toEqual({
        jobId: J1, type: 'EXPLORE', resourceId: null, recipeId: null, creatureId: null, portalKind: 'RUIN', target: { q: 1, r: 0 }, startedAt: 10, completesAt: 20, destination: null, arrivesAt: null,
      });
    });

    it('zoom (spec 012 FR-002): contagens por célula e nível, mantidas a cada alteração', async () => {
      const { queries, uow } = await factory(SEED);
      const cell = { i: 0, j: 0 };
      // os cinco hexágonos da semente caem na célula (0, 0) de Região e de Continente; a (1, 0) está vazia
      expect(await queries.lodCounts(0, 5, [cell, { i: 1, j: 0 }])).toEqual([
        { i: 0, j: 0, kind: 'T', key: 'FOREST', n: 2 },
        { i: 0, j: 0, kind: 'T', key: 'HILLS', n: 2 },
        { i: 0, j: 0, kind: 'T', key: 'PLAINS', n: 1 },
      ]);
      await uow.run(async (s) => {
        await s.writeTileObject({ q: 0, r: 0 }, 0, { object: 'TREE', resources: { wood: 5 }, regrowsAt: null });
        await s.writeTileObject({ q: 1, r: 0 }, 0, { object: 'STUMP', resources: {}, regrowsAt: 99 });
        await s.writeTileFloor({ q: 2, r: 0 }, 0, 'FLOOR_WOOD');
      });
      expect(await queries.lodCounts(0, 5, [cell])).toContainEqual({ i: 0, j: 0, kind: 'O', key: 'TREE', n: 1 });
      await uow.run((s) => s.writeTileObject({ q: 0, r: 0 }, 0, { object: 'STUMP', resources: {}, regrowsAt: 5 }));
      // só a hora muda: os contadores ficam
      await uow.run((s) => s.writeTileObject({ q: 1, r: 0 }, 0, { object: 'STUMP', resources: {}, regrowsAt: 100 }));
      expect(await queries.lodCounts(0, 50, [cell])).toEqual([
        { i: 0, j: 0, kind: 'O', key: 'STUMP', n: 2 },
        { i: 0, j: 0, kind: 'T', key: 'FLOOR_WOOD', n: 1 },
        { i: 0, j: 0, kind: 'T', key: 'FOREST', n: 2 },
        { i: 0, j: 0, kind: 'T', key: 'HILLS', n: 2 },
      ]);
      expect(await queries.lodCounts(-1, 5, [cell])).toEqual([]);
      expect(await queries.lodCounts(0, 5, [])).toEqual([]);
    });

    it('contadores do mundo (spec 061): numa leitura só, os nunca gravados de fora', async () => {
      const { queries, uow } = await factory(SEED);
      await uow.run((s) => s.setWorldCounter('vol:a:b', 120_000_000_000));
      expect(await queries.worldCounters(['vol:a:b', 'vol:a:c'])).toEqual({ 'vol:a:b': 120_000_000_000 });
      expect(await queries.worldCounters([])).toEqual({});
    });

    it('lista só os personagens do jogador, com nome e posição', async () => {
      const { queries } = await factory(SEED);
      const mine = await queries.listCharacters(P1);
      expect(mine.map((c) => c.id).sort()).toEqual([C1, C2]);
      expect(mine.find((c) => c.id === C1)).toEqual({ id: C1, name: expect.any(String), position: { q: 1, r: -1 }, level: 0 });
      expect(await queries.listCharacters('00000000-0000-4000-8000-000000000999')).toEqual([]);
    });

    it('estado completo do personagem, incluindo inventário e job ativo', async () => {
      const { queries, uow } = await factory(SEED);
      expect(await queries.getCharacter(C1)).toMatchObject({
        id: C1,
        playerId: P1,
        position: { q: 1, r: -1 },
        level: 0,
        isOnline: true,
        skills: [{ skillId: 'woodcutting', value: 100, isLocked: false }],
        inventory: { 'primitive-axe': 1, wood: 3 },
        stacks: [
          { itemId: 'primitive-axe', quality: 'COMMON', quantity: 1 },
          { itemId: 'wood', quality: 'COMMON', quantity: 3 },
        ],
        inventoryWeightCurrent: 5000,
        inventoryWeightMax: 30_000,
        activeJob: null,
      });
      await uow.run(async (s) => {
        await s.insertJob({ id: J1, characterId: C1, type: 'GATHER', resourceId: 'wood', target: { q: 0, r: 0 }, status: 'PENDING', createdAt: 1_000, completesAt: 7_000 });
        await s.setCharacterBusy(C1, J1);
      });
      expect((await queries.getCharacter(C1))?.activeJob).toEqual({ jobId: J1, type: 'GATHER', resourceId: 'wood', recipeId: null, creatureId: null, target: { q: 0, r: 0 }, startedAt: 1_000, completesAt: 7_000, destination: null, arrivesAt: null });
      // job CRAFT: o cliente vê qual receita está em criação (spec 005 FR-011)
      const J2 = '00000000-0000-4000-8000-0000000000f2';
      await uow.run(async (s) => {
        await s.finishJob(J1, 'CANCELLED');
        const craft = { recipe: ROUGH_AXE, consumed: [{ itemId: 'wood', quality: 'COMMON' as const, quantity: 2 }] };
        await s.insertJob({ id: J2, characterId: C1, type: 'CRAFT', resourceId: null, target: { q: 1, r: -1 }, status: 'PENDING', createdAt: 2_000, completesAt: 9_000, craft });
        await s.setCharacterBusy(C1, J2);
      });
      expect((await queries.getCharacter(C1))?.activeJob).toMatchObject({ jobId: J2, type: 'CRAFT', resourceId: null, recipeId: 'rough-axe' });
      expect(await queries.getCharacter('00000000-0000-4000-8000-000000000999')).toBeNull();
    });

    it('viewport: só hexágonos dentro do raio, ordenados por (q, r)', async () => {
      const { queries } = await factory(SEED);
      const tiles = await queries.tilesInRadius({ q: 0, r: 0 }, 1);
      expect(tiles).toEqual([
        { coord: { q: -1, r: 1 }, terrain: 'FOREST', object: null, resources: { wood: 1 } },
        { coord: { q: 0, r: -1 }, terrain: 'HILLS', object: null, resources: {} },
        { coord: { q: 0, r: 0 }, terrain: 'FOREST', object: null, resources: { wood: 10 } },
        { coord: { q: 1, r: 0 }, terrain: 'HILLS', object: null, resources: {} },
      ]);
      expect((await queries.tilesInRadius({ q: 0, r: 0 }, 2)).length).toBe(5);
      expect(await queries.tilesInRadius({ q: 50, r: 50 }, 3)).toEqual([]);
    });

    it('viewport: o hexágono que espera renascer traz a hora (spec 010 FR-007)', async () => {
      const { queries, uow } = await factory(SEED);
      await uow.run((s) => s.writeTileObject({ q: 1, r: 0 }, 0, { object: 'STUMP', resources: {}, regrowsAt: 86_400_000 }));
      const tiles = await queries.tilesInRadius({ q: 0, r: 0 }, 1);
      expect(tiles.find((t) => t.coord.q === 1 && t.coord.r === 0)).toEqual({ coord: { q: 1, r: 0 }, terrain: 'HILLS', object: 'STUMP', resources: {}, regrowsAt: 86_400_000 });
      expect(tiles.filter((t) => 'regrowsAt' in t)).toHaveLength(1);
    });

    it('viewport: o dano de cerco aparece no hexágono, só quando maior que 0 (spec 057 FR-005)', async () => {
      const { queries, uow } = await factory(SEED);
      await uow.run((s) => s.writeTileModular({ q: 1, r: 0 }, 0, { wallType: 'WALL_STONE', wallMask: 3, gateType: 'GATE_WOOD', gateMask: 4, wallDamage: 120 }));
      const tiles = await queries.tilesInRadius({ q: 0, r: 0 }, 1);
      expect(tiles.find((t) => t.coord.q === 1 && t.coord.r === 0)).toMatchObject({ wallMask: 3, wallDamage: 120, gateMask: 4 });
      expect(tiles.find((t) => t.coord.q === 1 && t.coord.r === 0)).not.toHaveProperty('gateDamage');
      expect(tiles.filter((t) => 'wallDamage' in t)).toHaveLength(1);
      const view = await queries.viewportSnapshot!(C1, 1);
      expect(view?.tiles.find((t) => t.coord.q === 1 && t.coord.r === 0)).toMatchObject({ wallDamage: 120 });
      // piso parcial e portão danificado também aparecem
      await uow.run((s) => s.writeTileModular({ q: 0, r: -1 }, 0, { floorType: 'FLOOR_WOOD', floorMask: 7, gateType: 'GATE_WOOD', gateMask: 8, gateDamage: 30 }));
      const again = await queries.tilesInRadius({ q: 0, r: 0 }, 1);
      expect(again.find((t) => t.coord.q === 0 && t.coord.r === -1)).toMatchObject({ floorType: 'FLOOR_WOOD', floorMask: 7, gateType: 'GATE_WOOD', gateMask: 8, gateDamage: 30 });
    });

    it('viewport: o dono da terra aparece com o nome (personagem) ou a tag (clã), e o clã de quem olha (spec 030 FR-005; DEC-129)', async () => {
      const { queries, uow } = await factory(SEED);
      const K1 = '00000000-0000-4000-8000-000000000741';
      await uow.run(async (s) => {
        await s.insertClan({ id: K1, name: 'Guardiões', nameKey: 'guardiões', nameSkeleton: 'guardiões', tag: 'GRD', founderId: C1, createdAt: 1_000, ranks: DEFAULT_RANKS });
        await s.putMember(K1, { characterId: C1, rankId: 0, joinedAt: 1_000 });
        await s.setTileOwner({ q: 1, r: 0 }, { characterId: null, clanId: K1 }, 1000, 1);
        await s.setTileOwner({ q: 0, r: -1 }, { characterId: C2, clanId: null }, 1000, 1);
      });
      const tiles = await queries.tilesInRadius({ q: 0, r: 0 }, 1);
      const at = (q: number, r: number) => tiles.find((t) => t.coord.q === q && t.coord.r === r);
      expect(at(1, 0)?.owner).toEqual({ characterId: null, clanId: K1, name: '[GRD]' });
      expect(at(0, -1)?.owner).toEqual({ characterId: C2, clanId: null, name: expect.any(String) });
      expect(at(0, 0)).not.toHaveProperty('owner');
      const view = await queries.viewportSnapshot!(C1, 1);
      expect(view?.viewerClanId).toBe(K1);
      expect(view?.tiles.find((t) => t.coord.q === 1 && t.coord.r === 0)?.owner).toEqual({ characterId: null, clanId: K1, name: '[GRD]' });
      expect((await queries.viewportSnapshot!(C2, 1))?.viewerClanId).toBeNull();
    });

    it('viewport: a Torre de Controle aparece no hexágono, com o clã e a vida (spec 031 FR-005; DEC-130)', async () => {
      const { queries, uow } = await factory(SEED);
      const K1 = '00000000-0000-4000-8000-000000000751';
      await uow.run(async (s) => {
        await s.insertClan({ id: K1, name: 'Torreiros', nameKey: 'torreiros', nameSkeleton: 'torreiros', tag: 'TOR', founderId: C1, createdAt: 1_000, ranks: DEFAULT_RANKS });
        await s.setTileOwner({ q: 1, r: 0 }, { characterId: null, clanId: K1 }, 1000, 1);
        await s.putControlTower({ coord: { q: 1, r: 0 }, clanId: K1, health: 500, maxHealth: 500, value: 1000, builtAt: 1000 });
        await s.updateControlTowerHealth({ q: 1, r: 0 }, 420);
      });
      const tiles = await queries.tilesInRadius({ q: 0, r: 0 }, 1);
      expect(tiles.find((t) => t.coord.q === 1 && t.coord.r === 0)?.tower).toEqual({ clanId: K1, health: 420, maxHealth: 500 });
      expect(tiles.filter((t) => 'tower' in t)).toHaveLength(1);
      expect((await queries.viewportSnapshot!(C1, 1))?.tiles.find((t) => t.coord.q === 1 && t.coord.r === 0)?.tower).toEqual({ clanId: K1, health: 420, maxHealth: 500 });
    });

    it('clãs: desempates de ordem iguais nos dois adaptadores (convites, membros, relações e lista)', async () => {
      const { queries, uow } = await factory(SEED);
      const [KA, KB, KC] = ['00000000-0000-4000-8000-000000000791', '00000000-0000-4000-8000-000000000792', '00000000-0000-4000-8000-000000000793'];
      const clan = (id: string, name: string, tag: string, founderId: string) => ({ id, name, nameKey: name.toLowerCase(), nameSkeleton: name.toLowerCase(), tag, founderId, createdAt: 1_000, ranks: DEFAULT_RANKS });
      await uow.run(async (s) => {
        await s.insertClan(clan(KA, 'Zéfiros', 'ZEF', C2));
        await s.insertClan(clan(KB, 'Aldeões', 'ALD', C3));
        await s.insertClan(clan(KC, 'Montanheses', 'MON', C2));
        await s.putMember(KA, { characterId: C2, rankId: 0, joinedAt: 1_000 });
        await s.putMember(KB, { characterId: C3, rankId: 0, joinedAt: 1_000 });
        await s.putInvite({ clanId: KA, characterId: C1, invitedBy: C2, at: 2_000 });
        await s.putInvite({ clanId: KB, characterId: C1, invitedBy: C3, at: 3_000 });
        await s.putRelation({ clanA: KA < KB ? KA : KB, clanB: KA < KB ? KB : KA, kind: 'NAP', status: 'PENDING', proposedBy: KB, at: 2_000 });
        await s.putRelation({ clanA: KA < KC ? KA : KC, clanB: KA < KC ? KC : KA, kind: 'ALLY', status: 'ACTIVE', proposedBy: KA, at: 2_000 });
      });
      // convites recebidos: por nome do clã
      expect((await queries.clanScreen(C1)).invitations.map((i) => i.tag)).toEqual(['ALD', 'ZEF']);
      // relações do clã: por nome do outro clã
      const relations = (await queries.clanScreen(C2)).clan!.relations;
      expect(relations.map((r) => [r.tag, r.kind, r.status, r.proposedByMe])).toEqual([['ALD', 'NAP', 'PENDING', false], ['MON', 'ALLY', 'ACTIVE', true]]);
      // lista pública: mesmo número de membros e ninguém recrutando → por nome (Montanheses sem membros por último)
      expect((await queries.listClans(0)).clans.map((c) => c.tag)).toEqual(['ALD', 'ZEF', 'MON']);
    });

    it('tela de Clã (spec 021 FR-004): o clã com membros por rank e nome, e convites; sem clã, os convites recebidos', async () => {
      const { queries, uow } = await factory(SEED);
      const K1 = '00000000-0000-4000-8000-000000000701';
      const K2 = '00000000-0000-4000-8000-000000000702';
      expect(await queries.clanScreen(C1)).toEqual({ clan: null, rankId: null, invitations: [], application: null });
      await uow.run(async (s) => {
        await s.insertClan({ id: K1, name: 'Guardiões da Orla', nameKey: 'guardiões da orla', nameSkeleton: 'guardiões da orla', tag: 'ORLA', founderId: C2, createdAt: 1_000, ranks: DEFAULT_RANKS });
        await s.insertClan({ id: K2, name: 'Arqueiros', nameKey: 'arqueiros', nameSkeleton: 'arqueiros', tag: 'ARQ', founderId: C3, createdAt: 1_500, ranks: DEFAULT_RANKS });
        await s.putMember(K1, { characterId: C2, rankId: 0, joinedAt: 1_000 });
        await s.putMember(K1, { characterId: C1, rankId: 2, joinedAt: 2_000 });
        await s.putMember(K2, { characterId: C3, rankId: 0, joinedAt: 1_500 });
        await s.setClanTexts(K1, { description: 'Protegemos a orla', motd: 'Caçada às 20 h' });
        await s.putInvite({ clanId: K2, characterId: C1, invitedBy: C3, at: 3_000 });
      });
      const screen = await queries.clanScreen(C1);
      expect(screen).toEqual({
        rankId: 2,
        invitations: [],
        application: null,
        clan: {
          id: K1,
          name: 'Guardiões da Orla',
          tag: 'ORLA',
          description: 'Protegemos a orla',
          motd: 'Caçada às 20 h',
          createdAt: 1_000,
          ranks: DEFAULT_RANKS.ranks,
          defaultRank: 2,
          recruiting: false,
          internalText: '',
          applications: [],
          circulars: [],
          treasury: 0,
          arrears: 0,
          treasuryLog: [],
          relations: [],
          members: [
            { characterId: C2, rankId: 0, joinedAt: 1_000, name: C2, isOnline: true, busy: false },
            { characterId: C1, rankId: 2, joinedAt: 2_000, name: C1, isOnline: true, busy: false },
          ],
          invites: [],
        },
      });
      expect((await queries.clanScreen(C3)).clan?.invites).toEqual([{ characterId: C1, name: C1 }]);
      await uow.run((s) => s.removeMember(C1));
      expect(await queries.clanScreen(C1)).toEqual({ clan: null, rankId: null, invitations: [{ clanId: K2, name: 'Arqueiros', tag: 'ARQ' }], application: null });
    });

    it('spec 022 I2: candidaturas na tela de Clã, página pública e lista paginada', async () => {
      const { queries, uow } = await factory(SEED);
      const K1 = '00000000-0000-4000-8000-000000000701';
      const K2 = '00000000-0000-4000-8000-000000000702';
      const K3 = '00000000-0000-4000-8000-000000000703';
      const MISSING = '00000000-0000-4000-8000-000000000799';
      await uow.run(async (s) => {
        await s.insertClan({ id: K1, name: 'Bravos', nameKey: 'bravos', nameSkeleton: 'bravos', tag: 'BRV', founderId: C2, createdAt: 1_000, ranks: DEFAULT_RANKS });
        await s.insertClan({ id: K2, name: 'Alvorada', nameKey: 'alvorada', nameSkeleton: 'alvorada', tag: 'ALV', founderId: C3, createdAt: 1_500, ranks: DEFAULT_RANKS });
        await s.putMember(K1, { characterId: C2, rankId: 0, joinedAt: 1_000 });
        await s.putMember(K2, { characterId: C3, rankId: 0, joinedAt: 1_500 });
        await s.setRecruiting(K2, true);
        await s.setClanTexts(K2, { description: 'Abertos ao norte', internalText: 'Ponto no rio' });
        await s.putApplication({ clanId: K2, characterId: C1, message: 'Quero ajudar', at: 3_000 });
      });
      expect((await queries.clanScreen(C1)).application).toEqual({ clanId: K2, name: 'Alvorada', tag: 'ALV', message: 'Quero ajudar' });
      const memberView = (await queries.clanScreen(C3)).clan;
      expect(memberView).toMatchObject({ recruiting: true, internalText: 'Ponto no rio', applications: [{ characterId: C1, name: C1, message: 'Quero ajudar', at: 3_000 }] });
      expect(await queries.publicClan(K2)).toEqual({ id: K2, name: 'Alvorada', tag: 'ALV', description: 'Abertos ao norte', recruiting: true, memberCount: 1, leader: C3, createdAt: 1_500 });
      expect(await queries.publicClan(MISSING)).toBeNull();
      // K2 recruta (vem primeiro); K1 não recruta; página 1 vazia mas com total 2
      const page0 = await queries.listClans(0);
      expect(page0.total).toBe(2);
      expect(page0.clans.map((c) => c.id)).toEqual([K2, K1]);
      expect(await queries.listClans(1)).toEqual({ clans: [], total: 2 });
      // clã sem fundador explícito ainda responde na página pública (leader vazio)
      await uow.run((s) => s.insertClan({ id: K3, name: 'Vazio', nameKey: 'vazio', nameSkeleton: 'vazio', tag: 'VAZ', founderId: C2, createdAt: 2_000, ranks: DEFAULT_RANKS }));
      expect((await queries.publicClan(K3))?.leader).toBe('');
    });

    it('spec 022 I3: circulares aparecem das mais novas às mais antigas e guardam só as 50 últimas', async () => {
      const { queries, uow } = await factory(SEED);
      const K1 = '00000000-0000-4000-8000-000000000711';
      await uow.run(async (s) => {
        await s.insertClan({ id: K1, name: 'Orla', nameKey: 'orla', nameSkeleton: 'orla', tag: 'ORLA', founderId: C1, createdAt: 1_000, ranks: DEFAULT_RANKS });
        await s.putMember(K1, { characterId: C1, rankId: 0, joinedAt: 1_000 });
        for (let i = 1; i <= 52; i++) await s.addCircular({ clanId: K1, authorId: C1, body: `Aviso ${i}`, at: 1_000 + i });
      });
      const circulars = (await queries.clanScreen(C1)).clan?.circulars ?? [];
      expect(circulars).toHaveLength(50);
      expect(circulars[0]).toMatchObject({ authorId: C1, authorName: C1, body: 'Aviso 52', at: 1_052 });
      expect(circulars.at(-1)).toMatchObject({ body: 'Aviso 3', at: 1_003 });
      await uow.run((s) => s.updateTreasury(K1, { treasury: 80, arrears: 0 }, [{ kind: 'DEPOSIT', delta: 80, characterId: C1, at: 2_000 }]));
      const screen = await queries.clanScreen(C1);
      expect(screen.clan).toMatchObject({ treasury: 80, arrears: 0, treasuryLog: [{ kind: 'DEPOSIT', delta: 80, characterId: C1, characterName: C1, at: 2_000 }] });
    });

    it('spec 022 I5: diplomacia na tela de Clã e personagens visíveis no raio com tag e relação', async () => {
      const { queries, uow } = await factory(SEED);
      const K1 = '00000000-0000-4000-8000-000000000721';
      const K2 = '00000000-0000-4000-8000-000000000722';
      await uow.run(async (s) => {
        await s.insertClan({ id: K1, name: 'Orla', nameKey: 'orla', nameSkeleton: 'orla', tag: 'ORLA', founderId: C1, createdAt: 1_000, ranks: DEFAULT_RANKS });
        await s.insertClan({ id: K2, name: 'Arqueiros', nameKey: 'arqueiros', nameSkeleton: 'arqueiros', tag: 'ARQ', founderId: C2, createdAt: 1_000, ranks: DEFAULT_RANKS });
        await s.putMember(K1, { characterId: C1, rankId: 0, joinedAt: 1_000 });
        await s.putMember(K2, { characterId: C2, rankId: 0, joinedAt: 1_000 });
        await s.putRelation({ clanA: K1, clanB: K2, kind: 'ALLY', status: 'ACTIVE', proposedBy: K1, at: 2_000 });
      });
      expect((await queries.clanScreen(C1)).clan?.relations).toEqual([{ clanId: K2, name: 'Arqueiros', tag: 'ARQ', kind: 'ALLY', status: 'ACTIVE', proposedByMe: true, updatedAt: 2_000 }]);
      const visible = await queries.charactersInRadius(C1, { q: 0, r: 0 }, 5, 0);
      expect(visible.find((v) => v.characterId === C2)).toMatchObject({ clanTag: 'ARQ', relation: 'ALLY' });
      expect(visible.find((v) => v.characterId === C3)).toMatchObject({ clanTag: null, relation: 'NEUTRAL' });
      // spec 022 I6: recálculo de pontos e rankings paginados
      await uow.run((s) => s.saveSkills(C2, [{ skillId: 'woodcutting', value: 500, isLocked: false }]));
      const counts = await uow.run((s) => s.recalculateRankings(3_000));
      expect(counts).toEqual({ characters: 3, clans: 2 });
      const charRank = await queries.characterRankings(0);
      expect(charRank.total).toBe(3);
      expect(charRank.entries[0]).toMatchObject({ rank: 1, characterId: C2, clanTag: 'ARQ', points: 50 });
      const clanRank = await queries.clanRankings(0);
      expect(clanRank.total).toBe(2);
      expect(clanRank.entries[0]).toMatchObject({ rank: 1, clanId: K2, tag: 'ARQ', memberCount: 1, points: 50 });
      expect(await queries.clanRankings(1)).toEqual({ entries: [], total: 2 });
    });
  });
}
