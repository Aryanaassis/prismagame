/**
 * Suíte de contrato da porta UnitOfWork/GameStore.
 * Todo adaptador (memória, Postgres) DEVE passar nela — ver docs/central-system.md §5.
 */
import { DEFAULT_RANKS } from '../../src/domain/clan';
import type { ActionJob } from '../../src/domain/action-job';
import type { GameStore, UnitOfWork } from '../../src/application/ports';
import type { MemoryWorldSeed } from '../../src/adapters/memory/memory-state';
import { characterNameKey, characterNameSkeleton } from '../../src/domain/identity';
import { BOAR, characterSeed, ROUGH_AXE, WOOD } from '../support/world';
import { LEDGER_REASONS } from '../../src/domain/trade';

/** Nome com chave e esqueleto calculados como a aplicação calcula. */
const named = (name: string) => ({ name, nameKey: characterNameKey(name), nameSkeleton: characterNameSkeleton(name) });

export type StoreFactory = (seed: MemoryWorldSeed) => Promise<UnitOfWork>;

export const C1 = '00000000-0000-4000-8000-0000000000c1';
const C2 = '00000000-0000-4000-8000-0000000000c2';
const C3 = '00000000-0000-4000-8000-0000000000c3';
const P1 = '00000000-0000-4000-8000-0000000000a1';
const J1 = '00000000-0000-4000-8000-0000000000f1';
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const SEED: MemoryWorldSeed = {
  characters: [
    characterSeed(C1, { playerId: P1 }),
    characterSeed(C2, { playerId: uuid(902) }),
    characterSeed(C3, { playerId: uuid(903) }),
  ],
  tiles: [
    { coord: { q: 0, r: 0 }, terrain: 'FOREST', resources: { wood: 10 } },
    // a caverna embaixo (spec 009): o mesmo (q, r) em outro nível; e um hexágono fora do raio 1
    { coord: { q: 0, r: 0 }, level: -1, terrain: 'CAVE_STONE', object: 'ENTRANCE', resources: {} },
    { coord: { q: 1, r: 0 }, level: -1, terrain: 'CAVE_STONE', object: 'ROCK', resources: { stone: 3 } },
    { coord: { q: 3, r: 0 }, terrain: 'PLAINS', resources: {} },
  ],
  resources: [WOOD],
  items: { 'primitive-axe': { weightGrams: 2000, toolTag: 'axe' }, wood: { weightGrams: 1000 } },
  recipes: [ROUGH_AXE],
};

const job = (overrides: Partial<ActionJob> = {}): ActionJob => ({
  id: J1,
  characterId: C1,
  type: 'GATHER',
  resourceId: 'wood',
  target: { q: 0, r: 0 },
  status: 'PENDING',
  createdAt: 0,
  completesAt: 100,
  ...overrides,
});

/** Coleta de madeira no hexágono (0, 0) com 10; `after` é o estado que o domínio calculou (spec 010 FR-002). */
const gather = (quantity: number, after: { object: string | null; resources: Record<string, number>; regrowsAt: number | null } = { object: null, resources: { wood: 10 - quantity }, regrowsAt: null }) => ({
  characterId: C1,
  tile: { q: 0, r: 0 },
  level: 0 as const,
  resource: WOOD,
  quantity,
  weightAddedGrams: quantity * 1000,
  skills: [{ skillId: 'woodcutting', value: 101, isLocked: false }],
  after,
});

export function describeGameStoreContract(name: string, factory: StoreFactory): void {
  describe(`contrato GameStore — ${name}`, () => {
    let uow: UnitOfWork;
    const tx = <T>(work: (store: GameStore) => Promise<T>) => uow.run(work);
    beforeEach(async () => {
      uow = await factory(SEED);
    });

    it('lê personagem com etiquetas de ferramenta derivadas do inventário', async () => {
      const c = await tx((s) => s.lockCharacter(C1));
      expect(c).toMatchObject({ id: C1, playerId: P1, busyJobId: null, inventoryWeightCurrent: 2000, tools: [{ tag: 'axe', quality: 'COMMON' }] });
      expect(await tx((s) => s.lockCharacter(uuid(999)))).toBeNull();
    });

    it('insertCharacter cria com skills, itens e peso; nome repetido é NAME_TAKEN', async () => {
      const novo = {
        id: uuid(500),
        playerId: P1,
        ...named('Aethelred'),
        position: { q: 0, r: 0 },
        skills: [{ skillId: 'woodcutting', value: 100, isLocked: false }],
        startingItems: { 'primitive-axe': 1, wood: 2 },
        inventoryWeightMax: 30_000,
        healthMax: 100,
        isOnline: true,
      };
      expect(await tx((s) => s.insertCharacter(novo, 3))).toBe('OK');
      expect(await tx((s) => s.lockCharacter(uuid(500)))).toMatchObject({
        playerId: P1, busyJobId: null, isOnline: true, tools: [{ tag: 'axe', quality: 'COMMON' }], inventoryWeightCurrent: 4000, skills: novo.skills,
      });
      expect(await tx((s) => s.insertCharacter({ ...novo, id: uuid(501) }, 3))).toBe('NAME_TAKEN');
      // RT03 S-12: a unicidade é pela chave, não pelo texto exato.
      expect(await tx((s) => s.insertCharacter({ ...novo, id: uuid(502), playerId: uuid(902), ...named('AETHELRED') }, 3))).toBe('NAME_TAKEN');
      // RT04 S-16: o esqueleto também é único ("Аеthelred" com А e е cirílicos imita "Aethelred").
      expect(await tx((s) => s.insertCharacter({ ...novo, id: uuid(503), playerId: uuid(902), ...named('Аеthelred') }, 3))).toBe('NAME_TAKEN');
    });

    it('vida (spec 006 FR-006): o personagem novo nasce com a vida máxima do modelo; setHealth grava vida e hora', async () => {
      const novo = {
        id: uuid(510), playerId: P1, ...named('Guerreira'), position: { q: 0, r: 0 }, skills: [], startingItems: {},
        inventoryWeightMax: 30_000, healthMax: 80, isOnline: false,
      };
      expect(await tx((s) => s.insertCharacter(novo, 3))).toBe('OK');
      expect((await tx((s) => s.lockCharacter(uuid(510))))?.health).toMatchObject({ current: 80, max: 80 });
      expect((await tx((s) => s.lockCharacter(C1)))?.health).toEqual({ current: 100, max: 100, updatedAt: 0 });
      await tx((s) => s.setHealth(C1, 30, 5000));
      expect((await tx((s) => s.lockCharacter(C1)))?.health).toEqual({ current: 30, max: 100, updatedAt: 5000 });
      await expect(tx((s) => s.setHealth(uuid(999), 30, 5000))).rejects.toThrow();
    });

    it('rito RT02 S-04: insertCharacter recusa além do limite por jogador, também em criações concorrentes', async () => {
      const base = {
        playerId: P1,
        position: { q: 0, r: 0 },
        skills: [{ skillId: 'woodcutting', value: 100, isLocked: false }],
        startingItems: {},
        inventoryWeightMax: 30_000,
        healthMax: 100,
        isOnline: false,
      };
      // P1 já tem C1: com limite 3, cabem mais dois.
      const nomes = ['Alfa', 'Bravo', 'Charlie', 'Delta', 'Eco'];
      const outcomes = await Promise.all(nomes.map((name, i) => tx((s) => s.insertCharacter({ ...base, id: uuid(600 + i), ...named(name) }, 3))));
      expect(outcomes.filter((o) => o === 'OK')).toHaveLength(2);
      expect(outcomes.filter((o) => o === 'CHARACTER_LIMIT')).toHaveLength(3);
      // Outro jogador não é afetado.
      expect(await tx((s) => s.insertCharacter({ ...base, playerId: uuid(902), id: uuid(700), ...named('Foxtrot') }, 3))).toBe('OK');
    });

    it('presença: setPlayerOnline marca os personagens do jogador; markAllOffline zera todos', async () => {
      await tx((s) => s.setPlayerOnline(P1, false));
      expect((await tx((s) => s.lockCharacter(C1)))?.isOnline).toBe(false);
      await tx((s) => s.setPlayerOnline(P1, true));
      expect((await tx((s) => s.lockCharacter(C1)))?.isOnline).toBe(true);
      await tx((s) => s.markAllOffline());
      expect((await tx((s) => s.lockCharacter(C1)))?.isOnline).toBe(false);
    });

    it('moveCharacter atualiza a posição; sem nível, é a superfície', async () => {
      await tx((s) => s.moveCharacter(C1, { q: 1, r: -1 }));
      expect(await tx((s) => s.lockCharacter(C1))).toMatchObject({ position: { q: 1, r: -1 }, level: 0 });
      await tx((s) => s.moveCharacter(C1, { q: 0, r: 0 }, -1));
      expect(await tx((s) => s.lockCharacter(C1))).toMatchObject({ position: { q: 0, r: 0 }, level: -1 });
    });

    it('níveis (spec 009 FR-008): lockTile lê o nível pedido; readArea traz os níveis pedidos no raio, sem trava', async () => {
      expect(await tx((s) => s.lockTile({ q: 0, r: 0 }, -1))).toEqual({ coord: { q: 0, r: 0 }, terrain: 'CAVE_STONE', object: 'ENTRANCE', resources: {} });
      expect((await tx((s) => s.lockTile({ q: 0, r: 0 })))?.terrain).toBe('FOREST');
      expect(await tx((s) => s.lockTile({ q: 3, r: 0 }, -1))).toBeNull();
      expect(await tx((s) => s.readArea({ q: 0, r: 0 }, 1, [0]))).toEqual([{ q: 0, r: 0, level: 0, terrain: 'FOREST', object: null }]);
      const area = await tx((s) => s.readArea({ q: 0, r: 0 }, 1, [0, -1]));
      expect([...area].sort((a, b) => a.level - b.level || a.q - b.q)).toEqual([
        { q: 0, r: 0, level: -1, terrain: 'CAVE_STONE', object: 'ENTRANCE' },
        { q: 1, r: 0, level: -1, terrain: 'CAVE_STONE', object: 'ROCK' },
        { q: 0, r: 0, level: 0, terrain: 'FOREST', object: null },
      ]);
    });

    it('lockTilePair (spec 049): os dois hexágonos do passo numa ida só, na ordem pedida; ausente é null', async () => {
      const [a, b] = await tx((s) => s.lockTilePair({ q: 1, r: 0 }, { q: 0, r: 0 }, -1));
      expect(a).toEqual({ coord: { q: 1, r: 0 }, terrain: 'CAVE_STONE', object: 'ROCK', resources: { stone: 3 } });
      expect(b).toEqual({ coord: { q: 0, r: 0 }, terrain: 'CAVE_STONE', object: 'ENTRANCE', resources: {} });
      expect(await tx((s) => s.lockTilePair({ q: 0, r: 0 }, { q: 3, r: 0 }, -1))).toEqual([b, null]);
    });

    it('writeTileModular (spec 049 FR-002): grava e também apaga o tipo quando a máscara volta a 0', async () => {
      await tx((s) => s.writeTileModular({ q: 0, r: 0 }, 0, { wallType: 'WALL_WOOD', wallMask: 0b000111, floorType: 'FLOOR_WOOD', floorMask: 63 }));
      expect(await tx((s) => s.lockTile({ q: 0, r: 0 }))).toMatchObject({ terrain: 'FOREST', wallType: 'WALL_WOOD', wallMask: 0b000111, floorType: 'FLOOR_WOOD', floorMask: 63 });
      await tx((s) => s.writeTileModular({ q: 0, r: 0 }, 0, { wallType: null, wallMask: 0 }));
      const tile = await tx((s) => s.lockTile({ q: 0, r: 0 }));
      expect(tile?.wallMask ?? 0).toBe(0);
      expect(tile?.wallType ?? null).toBeNull();
      expect(tile).toMatchObject({ floorType: 'FLOOR_WOOD', floorMask: 63 });
      await tx((s) => s.writeTileModular({ q: 0, r: 0 }, 0, { wallType: 'WALL_WOOD', wallMask: 1 }));
      expect(await tx((s) => s.lockTile({ q: 0, r: 0 }))).toMatchObject({ wallType: 'WALL_WOOD', wallMask: 1 });
    });

    it('portão (spec 052 FR-001): grava a camada própria e a leitura do caminho traz as chaves do dono', async () => {
      await tx((s) => s.writeTileModular({ q: 0, r: 0 }, 0, { gateType: 'GATE_WOOD', gateMask: 0b000100 }));
      expect(await tx((s) => s.lockTile({ q: 0, r: 0 }))).toMatchObject({ gateType: 'GATE_WOOD', gateMask: 0b000100 });
      expect(await tx((s) => s.readArea({ q: 0, r: 0 }, 0, [0]))).toEqual([{ q: 0, r: 0, level: 0, terrain: 'FOREST', object: null, gateType: 'GATE_WOOD', gateMask: 0b000100 }]);
      await tx((s) => s.setTileOwner({ q: 0, r: 0 }, { characterId: C1, clanId: null }, 0, 0));
      expect((await tx((s) => s.readArea({ q: 0, r: 0 }, 0, [0])))[0]).toMatchObject({ gateKeys: { characterId: C1, clanId: null } });
      // dono personagem com clã: o clã dele também tem a chave (spec 052 FR-001); a contagem de terras por clã não o inclui
      await tx(async (s) => {
        await s.insertClan({ id: uuid(795), name: 'Chaveiros', tag: 'CHV', founderId: C1, createdAt: 1000, ranks: DEFAULT_RANKS, nameKey: 'chaveiros', nameSkeleton: 'chaveiros' });
        await s.putMember(uuid(795), { characterId: C1, rankId: 0, joinedAt: 1000 });
      });
      expect((await tx((s) => s.readArea({ q: 0, r: 0 }, 0, [0])))[0]).toMatchObject({ gateKeys: { characterId: C1, clanId: uuid(795) } });
      expect(await tx((s) => s.countOwnedTiles({ clanId: uuid(795) }))).toBe(0);
      await tx((s) => s.setTileOwner({ q: 0, r: 0 }, { characterId: null, clanId: uuid(795) }, 0, 0));
      expect(await tx((s) => s.countOwnedTiles({ clanId: uuid(795) }))).toBe(1);
      expect((await tx((s) => s.readArea({ q: 0, r: 0 }, 0, [0])))[0]).toMatchObject({ gateKeys: { characterId: null, clanId: uuid(795) } });
      await tx((s) => s.writeTileModular({ q: 0, r: 0 }, 0, { gateType: null, gateMask: 0 }));
      const tile = await tx((s) => s.lockTile({ q: 0, r: 0 }));
      expect(tile?.gateMask ?? 0).toBe(0);
      expect(tile?.gateType ?? null).toBeNull();
    });

    it('cerco (spec 057 FR-001): o dano da parede e do portão é gravado por camada; a camada que zera a máscara zera o dano', async () => {
      await tx((s) => s.writeTileModular({ q: 0, r: 0 }, 0, { wallType: 'WALL_WOOD', wallMask: 0b000011, gateType: 'GATE_WOOD', gateMask: 0b000100 }));
      expect(await tx((s) => s.lockTile({ q: 0, r: 0 }))).not.toHaveProperty('wallDamage');
      await tx((s) => s.writeTileModular({ q: 0, r: 0 }, 0, { wallDamage: 40, gateDamage: 7 }));
      expect(await tx((s) => s.lockTile({ q: 0, r: 0 }))).toMatchObject({ wallMask: 0b000011, wallDamage: 40, gateMask: 0b000100, gateDamage: 7 });
      // só o dano muda; as máscaras ficam
      await tx((s) => s.writeTileModular({ q: 0, r: 0 }, 0, { wallDamage: 0 }));
      expect(await tx((s) => s.lockTile({ q: 0, r: 0 }))).not.toHaveProperty('wallDamage');
      await tx((s) => s.writeTileModular({ q: 0, r: 0 }, 0, { wallDamage: 30 }));
      // a parede some (desmonte ou queda da última face): o dano dela não fica para a próxima obra
      await tx((s) => s.writeTileModular({ q: 0, r: 0 }, 0, { wallType: null, wallMask: 0 }));
      await tx((s) => s.writeTileModular({ q: 0, r: 0 }, 0, { wallType: 'WALL_WOOD', wallMask: 1 }));
      const tile = await tx((s) => s.lockTile({ q: 0, r: 0 }));
      expect(tile).not.toHaveProperty('wallDamage');
      expect(tile).toMatchObject({ gateDamage: 7 });
    });

    it('magia (spec 046; DEC-128): o perfil mágico muda na transação do jogo e some com a conta', async () => {
      expect(await tx((s) => s.magic.getProfile(C1, 1000))).toEqual({ grimoires: [], tomes: [], spells: [], spellSkills: {}, drains: [] });
      await tx(async (s) => {
        await s.magic.unlockGrimoire(C1, 'grimoire-forest', ['thorn-bind', 'sap-mend'], 1000);
        await s.magic.unlockTome(C1, 'tome-life', ['sap-mend', 'bloom'], 1000);
        await s.magic.unlockSpells(C1, ['supreme-a'], 1000);
        await s.magic.setSpellSkill(C1, 'thorn-bind', 30);
        await s.magic.setSpellSkill(C1, 'nao-aprendida', 99);
        await s.magic.addStatDrain(C1, { id: uuid(771), stat: 'strength', amount: 2, expiresAt: 5000 }, 1000);
        await s.magic.addStatDrain(C1, { id: uuid(772), stat: 'dexterity', amount: 1, expiresAt: null }, 1000);
      });
      expect(await tx((s) => s.magic.getProfile(C1, 2000))).toEqual({
        grimoires: ['grimoire-forest'],
        tomes: ['tome-life'],
        spells: ['bloom', 'sap-mend', 'supreme-a', 'thorn-bind'],
        spellSkills: { bloom: 0, 'sap-mend': 0, 'supreme-a': 0, 'thorn-bind': 30 },
        drains: [
          { id: uuid(771), stat: 'strength', amount: 2, expiresAt: 5000 },
          { id: uuid(772), stat: 'dexterity', amount: 1, expiresAt: null },
        ],
      });
      // o dreno vencido some; o permanente fica
      expect((await tx((s) => s.magic.getProfile(C1, 6000))).drains).toEqual([{ id: uuid(772), stat: 'dexterity', amount: 1, expiresAt: null }]);
      // a transação que falha não deixa o desbloqueio (gasto e desbloqueio andam juntos)
      await expect(tx(async (s) => {
        await s.magic.unlockGrimoire(C1, 'grimoire-sea', ['tide'], 1000);
        throw new Error('falhou depois');
      })).rejects.toThrow('falhou depois');
      expect((await tx((s) => s.magic.getProfile(C1, 6000))).grimoires).toEqual(['grimoire-forest']);
      await tx((s) => s.deleteCharactersOf(P1));
      expect(await tx((s) => s.magic.getProfile(C1, 6000))).toEqual({ grimoires: [], tomes: [], spells: [], spellSkills: {}, drains: [] });
    });

    it('baú (spec 053 FR-001): o conteúdo muda por pilhas, na transação; tirar o que não há lança', async () => {
      const at = { q: 0, r: 0, level: 0 as const };
      expect(await tx((s) => s.chests.lockChest(at))).toEqual([]);
      await tx((s) => s.chests.changeChest(at, { remove: [], add: [{ itemId: 'wood', quality: 'COMMON', quantity: 3 }, { itemId: 'stone', quality: 'EXCELLENT', quantity: 1 }] }));
      await tx((s) => s.chests.changeChest(at, { remove: [{ itemId: 'wood', quality: 'COMMON', quantity: 1 }], add: [] }));
      expect(await tx((s) => s.chests.lockChest(at))).toEqual([
        { itemId: 'stone', quality: 'EXCELLENT', quantity: 1 },
        { itemId: 'wood', quality: 'COMMON', quantity: 2 },
      ]);
      await expect(tx((s) => s.chests.changeChest(at, { remove: [{ itemId: 'wood', quality: 'COMMON', quantity: 5 }], add: [] }))).rejects.toThrow();
      await tx((s) => s.chests.changeChest(at, { remove: [{ itemId: 'wood', quality: 'COMMON', quantity: 2 }, { itemId: 'stone', quality: 'EXCELLENT', quantity: 1 }], add: [] }));
      expect(await tx((s) => s.chests.lockChest(at))).toEqual([]);
    });

    it('caminhada (spec 009 FR-004, FR-006): o job guarda o resto; rearma de RESOLVING para PENDING; muda de destino só PENDING', async () => {
      const walk = { level: 0 as const, rest: [{ q: 2, r: 0, level: 0 as const, durationMs: 700 }], destination: { q: 2, r: 0, level: 0 as const } };
      await tx((s) => s.insertJob(job({ id: uuid(801), type: 'MOVE', resourceId: null, target: { q: 1, r: 0 }, walk })));
      expect(await tx((s) => s.findJob(uuid(801)))).toMatchObject({ status: 'PENDING', walk });
      expect(await tx((s) => s.findJob(uuid(899)))).toBeNull();
      const longer = { ...walk, rest: [...walk.rest, { q: 3, r: 0, level: 0 as const, durationMs: 700 }], destination: { q: 3, r: 0, level: 0 as const } };
      expect(await tx((s) => s.redirectWalk(uuid(801), longer))).toBe(true);
      await tx((s) => s.claimDueJob(uuid(801), 99_999_999));
      expect(await tx((s) => s.redirectWalk(uuid(801), walk))).toBe(false);
      const next = { target: { q: 2, r: 0 }, completesAt: 5_000, walk: { ...longer, rest: longer.rest.slice(1) } };
      await tx((s) => s.rearmJob(uuid(801), next));
      expect(await tx((s) => s.findJob(uuid(801)))).toMatchObject({ status: 'PENDING', ...next });
      await expect(tx((s) => s.rearmJob(uuid(801), next))).rejects.toThrow();
    });

    it('job de movimento persiste sem recurso', async () => {
      await tx((s) => s.insertJob(job({ id: uuid(800), type: 'MOVE', resourceId: null, target: { q: 1, r: 0 } })));
      expect(await tx((s) => s.claimDueJob(uuid(800), 99_999_999))).toMatchObject({ type: 'MOVE', resourceId: null, target: { q: 1, r: 0 } });
    });

    it('setSkillLock altera só a trava da skill indicada', async () => {
      await tx((s) => s.setSkillLock(C1, 'woodcutting', true));
      expect((await tx((s) => s.lockCharacter(C1)))?.skills).toEqual([{ skillId: 'woodcutting', value: 100, isLocked: true }]);
    });

    it('lê tile e recurso; ausentes viram null', async () => {
      expect(await tx((s) => s.lockTile({ q: 0, r: 0 }))).toEqual({ coord: { q: 0, r: 0 }, terrain: 'FOREST', object: null, resources: { wood: 10 } });
      expect(await tx((s) => s.lockTile({ q: 5, r: 5 }))).toBeNull();
      expect(await tx((s) => s.getResource('wood'))).toEqual(WOOD);
      expect(await tx((s) => s.getResource('x'))).toBeNull();
    });

    it('recusa job com id duplicado', async () => {
      await tx((s) => s.insertJob(job()));
      await expect(tx((s) => s.insertJob(job()))).rejects.toThrow();
    });

    it('claimDueJob: só PENDING vencido, e só uma vez', async () => {
      await tx((s) => s.insertJob(job()));
      expect(await tx((s) => s.claimDueJob(J1, 99))).toBeNull();
      expect(await tx((s) => s.claimDueJob(J1, 100))).toMatchObject({ id: J1, status: 'RESOLVING' });
      expect(await tx((s) => s.claimDueJob(J1, 100))).toBeNull();
      expect(await tx((s) => s.claimDueJob(uuid(998), 100))).toBeNull();
    });

    it('finishJob respeita a máquina de estados', async () => {
      await tx((s) => s.insertJob(job()));
      await expect(tx((s) => s.finishJob(J1, 'DONE'))).rejects.toThrow(/transição inválida/);
      await tx((s) => s.claimDueJob(J1, 100));
      await tx((s) => s.finishJob(J1, 'DONE'));
      await expect(tx((s) => s.finishJob(J1, 'CANCELLED'))).rejects.toThrow(/transição inválida/);
      await expect(tx((s) => s.finishJob(uuid(998), 'DONE'))).rejects.toThrow();
    });

    it('applyGather move recurso do tile para o inventário e atualiza peso e skills', async () => {
      await tx((s) => s.applyGather(gather(3)));
      const c = await tx((s) => s.lockCharacter(C1));
      expect(c?.inventoryWeightCurrent).toBe(5000);
      expect(c?.skills).toEqual([{ skillId: 'woodcutting', value: 101, isLocked: false }]);
      expect((await tx((s) => s.lockTile({ q: 0, r: 0 })))?.resources.wood).toBe(7);
    });

    it('pilhas por qualidade (spec 005 FR-007): ferramentas com a qualidade de cada pilha; a coleta entra na pilha Comum', async () => {
      const crafted = { ...SEED, characters: [characterSeed(C1, { playerId: P1, inventory: { 'primitive-axe': 1, 'primitive-axe#MASTERWORK': 1, 'wood#EXCELLENT': 2 } })] };
      uow = await factory(crafted);
      const c = await tx((s) => s.lockCharacter(C1));
      expect(c?.tools).toEqual(expect.arrayContaining([{ tag: 'axe', quality: 'COMMON' }, { tag: 'axe', quality: 'MASTERWORK' }]));
      expect(c?.tools).toHaveLength(2);
      expect(c?.inventoryWeightCurrent).toBe(6000);
      await tx((s) => s.applyGather(gather(3)));
      expect(await tx((s) => s.lockCharacter(C1))).toMatchObject({ inventoryWeightCurrent: 9000 });
    });

    it('velocidade da ferramenta (spec 005 Q11): vem do item; ausente, a ferramenta não traz o campo (vale 1)', async () => {
      const items = { ...SEED.items, 'stone-axe': { weightGrams: 2000, toolTag: 'axe', toolSpeed: 1.15 } };
      uow = await factory({ ...SEED, items, characters: [characterSeed(C1, { playerId: P1, inventory: { 'primitive-axe': 1, 'stone-axe#EXCELLENT': 1 } })] });
      const c = await tx((s) => s.lockCharacter(C1));
      expect(c?.tools).toEqual(expect.arrayContaining([{ tag: 'axe', quality: 'COMMON' }, { tag: 'axe', quality: 'EXCELLENT', speed: 1.15 }]));
      expect(c?.tools).toHaveLength(2);
    });

    it('applyGather grava o objeto que o domínio calculou: a árvore esgotada vira toco com hora de rebrota (spec 010 FR-002)', async () => {
      uow = await factory({ ...SEED, tiles: [{ coord: { q: 0, r: 0 }, terrain: 'FOREST', object: 'TREE', resources: { wood: 10 } }] });
      await tx((s) => s.applyGather(gather(3, { object: 'TREE', resources: { wood: 7 }, regrowsAt: null })));
      expect(await tx((s) => s.lockTile({ q: 0, r: 0 }))).toEqual({ coord: { q: 0, r: 0 }, terrain: 'FOREST', object: 'TREE', resources: { wood: 7 } });
      await tx((s) => s.applyGather(gather(7, { object: 'STUMP', resources: {}, regrowsAt: 5000 })));
      expect(await tx((s) => s.lockTile({ q: 0, r: 0 }))).toEqual({ coord: { q: 0, r: 0 }, terrain: 'FOREST', object: 'STUMP', resources: {} });
      expect(await tx((s) => s.lockDueRegrowths(4999, 10))).toEqual([]);
      expect(await tx((s) => s.lockDueRegrowths(5000, 10))).toEqual([{ coord: { q: 0, r: 0 }, level: 0, object: 'STUMP', resources: {}, occupied: true }]);
    });

    it('applyGather no nível do personagem: minerar a rocha da caverna (spec 010 FR-001)', async () => {
      const mine = { ...gather(3, { object: null, resources: {}, regrowsAt: null }), tile: { q: 1, r: 0 }, level: -1 as const, resource: { ...WOOD, id: 'stone', itemId: 'wood' } };
      await tx((s) => s.applyGather(mine));
      expect(await tx((s) => s.lockTile({ q: 1, r: 0 }, -1))).toEqual({ coord: { q: 1, r: 0 }, terrain: 'CAVE_STONE', object: null, resources: {} });
      expect(await tx((s) => s.lockTile({ q: 1, r: 0 }, 0))).toBeNull();
    });

    it('renascimento (spec 010 FR-003, FR-004): vencidos pela ordem da hora, com limite, e se há alguém no hexágono', async () => {
      await tx(async (s) => {
        await s.writeTileObject({ q: 3, r: 0 }, 0, { object: 'STUMP', resources: {}, regrowsAt: 300 });
        await s.writeTileObject({ q: 0, r: 0 }, -1, { object: 'STUMP', resources: {}, regrowsAt: 200 });
        await s.writeTileObject({ q: 0, r: 0 }, 0, { object: 'BUSH_BARE', resources: {}, regrowsAt: 900 });
      });
      // C1 está em (0, 0) na superfície; na caverna embaixo não há ninguém
      expect(await tx((s) => s.lockDueRegrowths(1000, 2))).toEqual([
        { coord: { q: 0, r: 0 }, level: -1, object: 'STUMP', resources: {}, occupied: false },
        { coord: { q: 3, r: 0 }, level: 0, object: 'STUMP', resources: {}, occupied: false },
      ]);
      await tx((s) => s.writeTileObject({ q: 0, r: 0 }, -1, { object: 'TREE', resources: { wood: 5 }, regrowsAt: null }));
      expect(await tx((s) => s.lockTile({ q: 0, r: 0 }, -1))).toEqual({ coord: { q: 0, r: 0 }, terrain: 'CAVE_STONE', object: 'TREE', resources: { wood: 5 } });
      expect((await tx((s) => s.lockDueRegrowths(1000, 10))).map((d) => d.object)).toEqual(['STUMP', 'BUSH_BARE']);
      expect((await tx((s) => s.lockDueRegrowths(1000, 10)))[1]).toMatchObject({ occupied: true });
      // a renovação parcial lê o estoque de agora (spec 016 FR-004)
      await tx((s) => s.writeTileObject({ q: 3, r: 0 }, 0, { object: 'BUSH', resources: { fruit: 1 }, regrowsAt: 400 }));
      expect((await tx((s) => s.lockDueRegrowths(1000, 10))).find((d) => d.object === 'BUSH')).toMatchObject({ coord: { q: 3, r: 0 }, resources: { fruit: 1 } });
      await expect(tx((s) => s.writeTileObject({ q: 9, r: 9 }, 0, { object: null, resources: {}, regrowsAt: null }))).rejects.toThrow();
    });

    it('writeTileObjects grava o lote num comando só; hexágono inexistente no lote lança e nada muda', async () => {
      await tx((s) =>
        s.writeTileObjects([
          { coord: { q: 3, r: 0 }, level: 0, state: { object: 'STUMP', resources: {}, regrowsAt: 10 } },
          { coord: { q: 1, r: 0 }, level: -1, state: { object: 'TREE', resources: { wood: 5 }, regrowsAt: null } },
        ]),
      );
      expect(await tx((s) => s.lockTile({ q: 1, r: 0 }, -1))).toMatchObject({ object: 'TREE', resources: { wood: 5 } });
      expect(await tx((s) => s.lockDueRegrowths(10, 10))).toEqual([{ coord: { q: 3, r: 0 }, level: 0, object: 'STUMP', resources: {}, occupied: false }]);
      await expect(
        tx((s) => s.writeTileObjects([{ coord: { q: 3, r: 0 }, level: 0, state: { object: null, resources: {}, regrowsAt: null } }, { coord: { q: 9, r: 9 }, level: 0, state: { object: null, resources: {}, regrowsAt: null } }])),
      ).rejects.toThrow();
      expect(await tx((s) => s.lockTile({ q: 3, r: 0 }))).toMatchObject({ object: 'STUMP' });
      await tx((s) => s.writeTileObjects([]));
    });

    it('construir (spec 011): occupied vê personagem no hexágono e nível; writeTileFloor troca o chão', async () => {
      // C1, C2 e C3 nascem em (0, 0) na superfície
      expect(await tx((s) => s.occupied({ q: 0, r: 0 }, 0))).toBe(true);
      expect(await tx((s) => s.occupied({ q: 0, r: 0 }, -1))).toBe(false);
      expect(await tx((s) => s.occupied({ q: 3, r: 0 }, 0))).toBe(false);
      await tx((s) => s.writeTileFloor({ q: 3, r: 0 }, 0, 'FLOOR_WOOD'));
      expect(await tx((s) => s.lockTile({ q: 3, r: 0 }))).toEqual({ coord: { q: 3, r: 0 }, terrain: 'FLOOR_WOOD', object: null, resources: {} });
      expect(await tx((s) => s.readArea({ q: 3, r: 0 }, 0, [0]))).toEqual([{ q: 3, r: 0, level: 0, terrain: 'FLOOR_WOOD', object: null }]);
      await expect(tx((s) => s.writeTileFloor({ q: 9, r: 9 }, 0, 'FLOOR_WOOD'))).rejects.toThrow();
    });

    it('job BUILD guarda a construção, o nível e os materiais, e os devolve na reivindicação', async () => {
      const structure = { id: 'wooden-wall', name: 'Parede', places: { object: 'WALL_WOOD' }, inputs: { wood: 3 }, requiredToolTag: 'hammer', skillId: 'crafting', baseTimeMs: 6000, gainChance: 0.3, gainAmount: 1 };
      const build = { structure, level: -1 as const, consumed: [{ itemId: 'wood', quality: 'COMMON' as const, quantity: 3 }] };
      await tx((s) => s.insertJob(job({ type: 'BUILD', resourceId: null, build })));
      expect(await tx((s) => s.claimDueJob(J1, 1_000))).toEqual(job({ type: 'BUILD', resourceId: null, build, status: 'RESOLVING' }));
    });

    it('job EXPLORE guarda o portal e o tipo da hora do início (spec 014 FR-006)', async () => {
      const kind = { id: 'HIDEOUT', name: 'Esconderijo', weight: 3, loot: [{ itemId: 'wood', chance: 1, quantity: 2 }] };
      const explore = { portalId: 'P3.-2', kind };
      await tx((s) => s.insertJob(job({ type: 'EXPLORE', resourceId: null, explore })));
      expect(await tx((s) => s.claimDueJob(J1, 1_000))).toEqual(job({ type: 'EXPLORE', resourceId: null, explore, status: 'RESOLVING' }));
    });

    it('job PROSPECT (spec 015 FR-004): só o alvo, sem dados próprios', async () => {
      await tx((s) => s.insertJob(job({ type: 'PROSPECT', resourceId: null })));
      expect(await tx((s) => s.claimDueJob(J1, 1_000))).toEqual(job({ type: 'PROSPECT', resourceId: null, status: 'RESOLVING' }));
    });

    it('masmorra (spec 018): abre com os hexágonos, acha, lista as vencidas, diz quem está dentro e fecha apagando tudo', async () => {
      const instance = { level: -100, characterId: C1, portalId: 'P3.-2', anchor: { q: 0, r: 0 }, radius: 1, openedAt: 1_000, expiresAt: 5_000 };
      const tiles = [
        { coord: { q: 0, r: 0 }, terrain: 'CAVE_STONE', object: 'PASSAGE', resources: {} },
        { coord: { q: 1, r: 0 }, terrain: 'CAVE_STONE', object: 'TREE', resources: { wood: 2 } },
      ];
      await tx((s) => s.openDungeon(instance, tiles));
      expect(await tx((s) => s.findDungeon(-100))).toEqual(instance);
      expect(await tx((s) => s.findDungeon(-101))).toBeNull();
      expect(await tx((s) => s.lockTile({ q: 1, r: 0 }, -100))).toEqual({ coord: { q: 1, r: 0 }, terrain: 'CAVE_STONE', object: 'TREE', resources: { wood: 2 } });
      await expect(tx((s) => s.openDungeon(instance, []))).rejects.toThrow();
      await tx((s) => s.moveCharacter(C1, { q: 0, r: 0 }, -100));
      expect(await tx((s) => s.charactersAt(-100))).toEqual([{ id: C1, busyJobId: null }]);
      expect(await tx((s) => s.lockExpiredDungeons(4_999, 10))).toEqual([]);
      expect(await tx((s) => s.lockExpiredDungeons(5_000, 10))).toEqual([instance]);
      await tx((s) => s.writeTileObject({ q: 1, r: 0 }, -100, { object: 'STUMP', resources: {}, regrowsAt: 9_000 }));
      await tx((s) => s.moveCharacter(C1, { q: 0, r: 0 }, 0));
      await tx((s) => s.closeDungeon(instance));
      expect(await tx((s) => s.findDungeon(-100))).toBeNull();
      expect(await tx((s) => s.lockTile({ q: 1, r: 0 }, -100))).toBeNull();
      expect(await tx((s) => s.lockDueRegrowths(10_000, 10))).toEqual([]);
    });

    it('jobs ENTER_DUNGEON (com o portal) e LEAVE_DUNGEON (só o alvo) (spec 018)', async () => {
      const explore = { portalId: 'P3.-2', kind: { id: 'RUIN', name: 'Ruína', weight: 2, loot: [] } };
      await tx((s) => s.insertJob(job({ type: 'ENTER_DUNGEON', resourceId: null, explore })));
      expect(await tx((s) => s.claimDueJob(J1, 1_000))).toEqual(job({ type: 'ENTER_DUNGEON', resourceId: null, explore, status: 'RESOLVING' }));
      await tx((s) => s.finishJob(J1, 'DONE'));
      const J2 = '00000000-0000-4000-8000-0000000000f2';
      await tx((s) => s.insertJob(job({ id: J2, type: 'LEAVE_DUNGEON', resourceId: null })));
      expect(await tx((s) => s.claimDueJob(J2, 1_000))).toEqual(job({ id: J2, type: 'LEAVE_DUNGEON', resourceId: null, status: 'RESOLVING' }));
    });

    it('job TERRAFORM (spec 017 FR-002): só o alvo; o contador do hexágono cabe no nome', async () => {
      await tx((s) => s.insertJob(job({ type: 'TERRAFORM', resourceId: null })));
      expect(await tx((s) => s.claimDueJob(J1, 1_000))).toEqual(job({ type: 'TERRAFORM', resourceId: null, status: 'RESOLVING' }));
      await tx((s) => s.setWorldCounter('tf:reforest:-99999:-99999', 7));
      expect(await tx((s) => s.lockWorldCounter('tf:reforest:-99999:-99999'))).toBe(7);
    });

    it('contador do mundo (spec 015 FR-002): começa em 0, trava e grava', async () => {
      expect(await tx((s) => s.lockWorldCounter('veins-found'))).toBe(0);
      await tx((s) => s.setWorldCounter('veins-found', 3));
      expect(await tx((s) => s.lockWorldCounter('veins-found'))).toBe(3);
      await tx((s) => s.setWorldCounter('veins-found', 4));
      expect(await tx((s) => s.lockWorldCounter('veins-found'))).toBe(4);
      expect(await tx((s) => s.lockWorldCounter('outro'))).toBe(0);
    });

    it('visitas a portal (spec 014 FR-006): a última por personagem e portal; gravar de novo substitui', async () => {
      expect(await tx((s) => s.lastPortalVisit(C1, 'P1.1'))).toBeNull();
      await tx((s) => s.recordPortalVisit(C1, 'P1.1', 1_000));
      expect(await tx((s) => s.lastPortalVisit(C1, 'P1.1'))).toBe(1_000);
      await tx((s) => s.recordPortalVisit(C1, 'P1.1', 90_000_000));
      expect(await tx((s) => s.lastPortalVisit(C1, 'P1.1'))).toBe(90_000_000);
      expect(await tx((s) => s.lastPortalVisit(C1, 'P2.1'))).toBeNull();
      expect(await tx((s) => s.lastPortalVisit(C2, 'P1.1'))).toBeNull();
    });

    it('applyGather com quantidade 0 não cria item', async () => {
      await tx((s) => s.applyGather(gather(0)));
      expect((await tx((s) => s.lockCharacter(C1)))?.inventoryWeightCurrent).toBe(2000);
    });

    it('applyGather recusa deixar o tile negativo ou tile inexistente', async () => {
      await expect(tx((s) => s.applyGather(gather(11)))).rejects.toThrow();
      await expect(tx((s) => s.applyGather({ ...gather(1), tile: { q: 9, r: 9 } }))).rejects.toThrow();
    });

    it('setCharacterBusy em personagem inexistente falha', async () => {
      await expect(tx((s) => s.setCharacterBusy(uuid(999), null))).rejects.toThrow();
    });

    it('findOverdueJobIds: só PENDING vencidos, ordem de vencimento, com limite', async () => {
      await tx(async (s) => {
        await s.insertJob(job({ id: uuid(1), characterId: C1, completesAt: 50 }));
        await s.insertJob(job({ id: uuid(2), characterId: C2, completesAt: 10 }));
        await s.insertJob(job({ id: uuid(3), characterId: C3, completesAt: 500 }));
      });
      expect(await tx((s) => s.findOverdueJobIds(100, 10))).toEqual([uuid(2), uuid(1)]);
      expect(await tx((s) => s.findOverdueJobIds(100, 1))).toEqual([uuid(2)]);
    });

    it('outbox: eventos saem em ordem com dono e id; publicados não voltam', async () => {
      const ev = (jobId: string, type: 'ACTION_STARTED' | 'ACTION_COMPLETED') => ({ type, characterId: C1, jobId, occurredAt: 10, payload: { n: 1 } });
      await tx(async (s) => {
        await s.appendEvent(ev(uuid(700), 'ACTION_STARTED'));
        await s.appendEvent(ev(uuid(700), 'ACTION_COMPLETED'));
      });
      const pending = await tx((s) => s.fetchUnpublishedEvents(10));
      expect(pending.map((e) => [e.type, e.playerId, e.payload])).toEqual([
        ['ACTION_STARTED', P1, { n: 1 }],
        ['ACTION_COMPLETED', P1, { n: 1 }],
      ]);
      expect(pending[0]!.eventId).toBeLessThan(pending[1]!.eventId);
      await tx((s) => s.markEventsPublished([pending[0]!.eventId], 20));
      expect((await tx((s) => s.fetchUnpublishedEvents(10))).map((e) => e.type)).toEqual(['ACTION_COMPLETED']);
      expect(await tx((s) => s.fetchUnpublishedEvents(0))).toEqual([]);
    });

    it('deleteCharactersOf (LGPD): apaga personagens, jobs e eventos do jogador; os de outros ficam; o relay segue', async () => {
      await tx(async (s) => {
        await s.insertJob(job());
        await s.setCharacterBusy(C1, J1);
        await s.appendEvent({ type: 'ACTION_STARTED', characterId: C1, jobId: J1, occurredAt: 10, payload: {} });
        await s.appendEvent({ type: 'ACTION_STARTED', characterId: C2, jobId: uuid(701), occurredAt: 11, payload: {} });
      });
      expect(await tx((s) => s.deleteCharactersOf(P1))).toBe(1);
      expect(await tx((s) => s.lockCharacter(C1))).toBeNull();
      expect(await tx((s) => s.claimDueJob(J1, 1_000))).toBeNull();
      expect((await tx((s) => s.fetchUnpublishedEvents(10))).map((e) => e.characterId)).toEqual([C2]);
      expect(await tx((s) => s.lockCharacter(C2))).not.toBeNull();
      expect(await tx((s) => s.deleteCharactersOf(P1))).toBe(0);
    });

    it('deleteCharactersOf (LGPD): solta o que era do personagem como o banco faz (posse, prefeito) e apaga as ordens à venda', async () => {
      const CT = uuid(760);
      const order = { id: uuid(761), cityId: CT, sellerId: C1, itemId: 'wood', quality: 'COMMON' as const, quantity: 3, remaining: 3, unitPrice: 5, status: 'OPEN' as const, createdAt: 1000 };
      await tx(async (s) => {
        await s.cities.insertCity({ id: CT, name: 'Vila Apagada', center: { q: 0, r: 0 }, radius: 3, mayorId: C1, landTaxPct: 0, marketTaxPct: 5, sanctuary: false, electionCycle: 1, electionEndsAt: 99_000, foundedAt: 1000 });
        await s.p2pMarket.insertOrder(order);
        await s.p2pMarket.insertOrder({ ...order, id: uuid(762), sellerId: C2 });
        await s.setTileOwner({ q: 0, r: 0 }, { characterId: C1, clanId: null }, 1000, 0);
      });
      await tx((s) => s.deleteCharactersOf(P1));
      // a ordem do personagem apagado some: comprá-la levaria a moeda do comprador a ninguém
      expect(await tx((s) => s.p2pMarket.lockOrder(order.id))).toBeNull();
      expect(await tx((s) => s.p2pMarket.listOpenOrders(CT))).toEqual([expect.objectContaining({ id: uuid(762), sellerId: C2 })]);
      expect(await tx((s) => s.p2pMarket.countOpenOrders(C1))).toBe(0);
      // o hexágono fica sem dono e a cidade sem prefeito (ON DELETE SET NULL)
      expect((await tx((s) => s.lockTile({ q: 0, r: 0 })))?.owner).toBeUndefined();
      expect((await tx((s) => s.cities.lockCity(CT)))?.mayorId).toBeNull();
    });

    it('deleteCharactersOf (LGPD): a masmorra do personagem fecha inteira; o nível volta a abrir sem colisão', async () => {
      const instance = { level: -100, characterId: C1, portalId: 'P3.-2', anchor: { q: 0, r: 0 }, radius: 1, openedAt: 1_000, expiresAt: 5_000 };
      const tiles = [{ coord: { q: 0, r: 0 }, terrain: 'CAVE_STONE', object: 'PASSAGE', resources: {} }];
      await tx((s) => s.openDungeon(instance, tiles));
      await tx((s) => s.deleteCharactersOf(P1));
      expect(await tx((s) => s.findDungeon(-100))).toBeNull();
      expect(await tx((s) => s.lockTile({ q: 0, r: 0 }, -100))).toBeNull();
      // 30.000 masmorras depois, o nível é reaproveitado: os hexágonos órfãos davam chave duplicada aqui
      await tx((s) => s.openDungeon({ ...instance, characterId: C2 }, tiles));
      expect(await tx((s) => s.findDungeon(-100))).toMatchObject({ characterId: C2 });
    });

    it('deleteCharactersOf (LGPD): o líder apagado passa a liderança; o clã sem ninguém some com a terra, a torre e a guerra (DEC-135)', async () => {
      const K1 = uuid(781);
      const K2 = uuid(782);
      const K3 = uuid(783);
      await tx(async (s) => {
        await s.insertClan({ id: K1, name: 'Herdeiros', tag: 'HER', founderId: C1, createdAt: 1000, ranks: DEFAULT_RANKS, nameKey: 'herdeiros', nameSkeleton: 'herdeiros' });
        await s.putMember(K1, { characterId: C1, rankId: 0, joinedAt: 1000 });
        await s.putMember(K1, { characterId: C2, rankId: 2, joinedAt: 2000 });
        await s.putMember(K1, { characterId: C3, rankId: 1, joinedAt: 3000 });
      });
      await tx((s) => s.deleteCharactersOf(P1));
      // o herdeiro é o de melhor rank (Oficial), não o mais antigo
      expect((await tx((s) => s.membershipOf(C3)))?.rankId).toBe(0);
      expect((await tx((s) => s.membershipOf(C2)))?.rankId).toBe(2);

      await tx(async (s) => {
        await s.insertClan({ id: K2, name: 'Solitários', tag: 'SOL', founderId: C2, createdAt: 1000, ranks: DEFAULT_RANKS, nameKey: 'solitários', nameSkeleton: 'solitários' });
        await s.insertClan({ id: K3, name: 'Vizinhos', tag: 'VIZ', founderId: C3, createdAt: 1000, ranks: DEFAULT_RANKS, nameKey: 'vizinhos', nameSkeleton: 'vizinhos' });
        await s.removeMember(C2);
        await s.putMember(K2, { characterId: C2, rankId: 0, joinedAt: 4000 });
        await s.setTileOwner({ q: 0, r: 0 }, { characterId: null, clanId: K2 }, 1000, 1);
        await s.putControlTower({ coord: { q: 0, r: 0 }, clanId: K2, health: 500, maxHealth: 500, value: 1000, builtAt: 1000 });
        await s.insertWar({ id: uuid(784), attackerClanId: K3, defenderClanId: K2, declaredAt: 1000, startsAt: 2000, endsAt: 9000, scoreAttacker: 0, scoreDefender: 0, status: 'ACTIVE', winnerClanId: null, truceUntil: 0 });
      });
      await tx((s) => s.deleteCharactersOf(uuid(902)));
      expect(await tx((s) => s.lockClan(K2))).toBeNull();
      expect((await tx((s) => s.lockTile({ q: 0, r: 0 })))?.owner).toBeUndefined();
      expect(await tx((s) => s.lockControlTower({ q: 0, r: 0 }))).toBeNull();
      expect(await tx((s) => s.findWar(uuid(784)))).toBeNull();
      expect(await tx((s) => s.lockClan(K3))).not.toBeNull();
    });

    it('rito RT04 S-20: depois de deleteCharactersOf, o jogador não cria mais personagens (ACCOUNT_CLOSED)', async () => {
      const novo = {
        id: uuid(800),
        playerId: P1,
        ...named('Retardatario'),
        position: { q: 0, r: 0 },
        skills: [],
        startingItems: {},
        inventoryWeightMax: 30_000,
        healthMax: 100,
        isOnline: false,
      };
      await tx((s) => s.deleteCharactersOf(P1));
      expect(await tx((s) => s.insertCharacter(novo, 3))).toBe('ACCOUNT_CLOSED');
      expect(await tx((s) => s.insertCharacter({ ...novo, playerId: uuid(902) }, 3))).toBe('OK');
    });

    describe('Lei da Espada (spec 006 incremento 4)', () => {
      const ARMED: MemoryWorldSeed = {
        ...SEED,
        characters: [characterSeed(C1, { playerId: P1, inventory: { 'stone-spear': 1, 'stone-spear#MASTERWORK': 1, 'leather-jerkin#EXCELLENT': 1, wood: 1 } })],
        items: {
          ...SEED.items,
          'stone-spear': { weightGrams: 2000, weaponDamage: 8, weaponAttribute: 'dexterity' },
          'leather-jerkin': { weightGrams: 3000, armorValue: 60 },
          'boar-hide': { weightGrams: 800 },
          'raw-meat': { weightGrams: 500 },
        },
        creatures: [{ ...BOAR, id: 'wolf-pup', name: 'Filhote de Lobo' }, BOAR],
      };
      beforeEach(async () => {
        uow = await factory(ARMED);
      });

      it('getCreature lê a criatura do conteúdo; desconhecida é null; listCreatures em ordem de id', async () => {
        expect(await tx((s) => s.getCreature('wild-boar'))).toEqual(BOAR);
        expect(await tx((s) => s.getCreature('dragao'))).toBeNull();
        expect((await tx((s) => s.listCreatures())).map((c) => c.id)).toEqual(['wild-boar', 'wolf-pup']);
      });

      it('gearOf: armas e armaduras do inventário, por qualidade; o resto fica de fora', async () => {
        const gear = await tx((s) => s.gearOf(C1));
        expect(gear.weapons).toEqual([
          { itemId: 'stone-spear', damage: 8, attribute: 'dexterity', quality: 'COMMON' },
          { itemId: 'stone-spear', damage: 8, attribute: 'dexterity', quality: 'MASTERWORK' },
        ]);
        expect(gear.armors).toEqual([{ itemId: 'leather-jerkin', armor: 60, quality: 'EXCELLENT' }]);
      });

      it('job HUNT guarda o retrato da caçada e o devolve na reivindicação', async () => {
        const data = {
          creature: BOAR,
          hunter: { attackSkill: 0, defenseSkill: 0, health: 100, rawDamage: 8.4, armor: 0 },
          skillIds: { attack: 'combat', defense: 'defense' },
        };
        await tx((s) => s.insertJob(job({ type: 'HUNT', resourceId: null, hunt: data })));
        expect(await tx((s) => s.claimDueJob(J1, 100))).toMatchObject({ type: 'HUNT', resourceId: null, hunt: data });
      });
    });

    describe('Forja (spec 005 incremento 4)', () => {
      const withStacks = (inventory: Record<string, number>) => ({ ...SEED, characters: [characterSeed(C1, { playerId: P1, inventory })] });

      it('getRecipe lê a receita do catálogo; desconhecida é null', async () => {
        expect(await tx((s) => s.getRecipe('rough-axe'))).toEqual(ROUGH_AXE);
        expect(await tx((s) => s.getRecipe('nao-existe'))).toBeNull();
      });

      it('inventoryOf devolve as pilhas por item e qualidade; itemWeights só os itens conhecidos', async () => {
        uow = await factory(withStacks({ wood: 3, 'wood#EXCELLENT': 1, 'primitive-axe#MASTERWORK': 1 }));
        expect(await tx((s) => s.inventoryOf(C1))).toEqual([
          { itemId: 'primitive-axe', quality: 'MASTERWORK', quantity: 1 },
          { itemId: 'wood', quality: 'COMMON', quantity: 3 },
          { itemId: 'wood', quality: 'EXCELLENT', quantity: 1 },
        ]);
        expect(await tx((s) => s.itemWeights(['wood', 'primitive-axe', 'mithril']))).toEqual({ wood: 1000, 'primitive-axe': 2000 });
      });

      it('changeInventory tira e põe pilhas por qualidade e recalcula o peso; pilha zerada some', async () => {
        uow = await factory(withStacks({ wood: 3, 'wood#EXCELLENT': 1 }));
        await tx((s) =>
          s.changeInventory(C1, {
            remove: [{ itemId: 'wood', quality: 'COMMON', quantity: 3 }, { itemId: 'wood', quality: 'EXCELLENT', quantity: 1 }],
            add: [{ itemId: 'primitive-axe', quality: 'EXCELLENT', quantity: 1 }],
          }),
        );
        expect(await tx((s) => s.inventoryOf(C1))).toEqual([{ itemId: 'primitive-axe', quality: 'EXCELLENT', quantity: 1 }]);
        expect((await tx((s) => s.lockCharacter(C1)))?.inventoryWeightCurrent).toBe(2000);
        await tx((s) => s.changeInventory(C1, { remove: [], add: [{ itemId: 'primitive-axe', quality: 'EXCELLENT', quantity: 2 }] }));
        expect(await tx((s) => s.inventoryOf(C1))).toEqual([{ itemId: 'primitive-axe', quality: 'EXCELLENT', quantity: 3 }]);
      });

      it('changeInventory recusa tirar o que não há (nada muda)', async () => {
        uow = await factory(withStacks({ wood: 1 }));
        await expect(tx((s) => s.changeInventory(C1, { remove: [{ itemId: 'wood', quality: 'COMMON', quantity: 2 }], add: [] }))).rejects.toThrow();
        await expect(tx((s) => s.changeInventory(C1, { remove: [{ itemId: 'wood', quality: 'MASTERWORK', quantity: 1 }], add: [] }))).rejects.toThrow();
        expect(await tx((s) => s.inventoryOf(C1))).toEqual([{ itemId: 'wood', quality: 'COMMON', quantity: 1 }]);
      });

      it('spec 055 FR-001: o peso pode passar da base (o transporte soma capacidade); quem confere é a aplicação, nos dois adaptadores', async () => {
        uow = await factory(withStacks({ wood: 1 }));
        const max = (await tx((s) => s.lockCharacter(C1)))!.inventoryWeightMax;
        const extra = Math.ceil(max / 1000);
        await tx((s) => s.changeInventory(C1, { remove: [], add: [{ itemId: 'wood', quality: 'COMMON', quantity: extra }] }));
        expect((await tx((s) => s.lockCharacter(C1)))?.inventoryWeightCurrent).toBe(1000 * (extra + 1));
      });

      it('saveSkills grava a skill existente e cria a que o personagem não tinha (FR-009)', async () => {
        await tx((s) => s.saveSkills(C1, [{ skillId: 'woodcutting', value: 150, isLocked: false }, { skillId: 'crafting', value: 1, isLocked: false }]));
        expect((await tx((s) => s.lockCharacter(C1)))?.skills).toEqual(
          expect.arrayContaining([{ skillId: 'woodcutting', value: 150, isLocked: false }, { skillId: 'crafting', value: 1, isLocked: false }]),
        );
      });

      it('job CRAFT guarda a receita e os insumos retirados, e os devolve na reivindicação', async () => {
        const craft = { recipe: ROUGH_AXE, consumed: [{ itemId: 'wood', quality: 'COMMON' as const, quantity: 2 }] };
        await tx((s) => s.insertJob(job({ type: 'CRAFT', resourceId: null, craft })));
        expect(await tx((s) => s.claimDueJob(J1, 1_000))).toEqual(job({ type: 'CRAFT', resourceId: null, craft, status: 'RESOLVING' }));
      });

      it('appendAudit grava a criação de Obra-Prima na trilha', async () => {
        await expect(
          tx((s) => s.appendAudit({ actorPlayerId: P1, action: 'CRAFT_MASTERWORK', target: C1, before: null, after: { recipeId: 'rough-axe' }, occurredAt: 5 })),
        ).resolves.toBeUndefined();
      });
    });

    describe('Moeda (spec 020)', () => {
      const sell = [
        { delta: 36, source: 'merchant:m', sink: 'character', reason: 'SELL' as const },
        { delta: -2, source: 'character', sink: 'tax', reason: 'FEE' as const },
      ];

      it('postLedger muda o saldo pela soma dos lançamentos; o estado mostra o saldo', async () => {
        await tx((s) => s.postLedger(C1, sell, J1, 1_000));
        expect((await tx((s) => s.lockCharacter(C1)))?.coins).toBe(34);
        await tx((s) => s.postLedger(C1, [{ delta: -30, source: 'character', sink: 'merchant:m', reason: 'BUY' }, { delta: -2, source: 'character', sink: 'tax', reason: 'FEE' }], J1, 2_000));
        expect((await tx((s) => s.lockCharacter(C1)))?.coins).toBe(2);
      });

      it('postLedger recusa deixar o saldo negativo e nada muda', async () => {
        await tx((s) => s.postLedger(C1, sell, J1, 1_000));
        await expect(tx((s) => s.postLedger(C1, [{ delta: -35, source: 'character', sink: 'tax', reason: 'FEE' }], J1, 2_000))).rejects.toThrow();
        expect((await tx((s) => s.lockCharacter(C1)))?.coins).toBe(34);
      });

      it('job TRADE guarda a negociação com os preços e a devolve na reivindicação', async () => {
        const trade = { merchantId: 'm', side: 'buy' as const, itemId: 'primitive-axe', quantity: 1, gross: 60, fee: 3 };
        await tx((s) => s.insertJob(job({ type: 'TRADE', resourceId: null, trade })));
        expect(await tx((s) => s.claimDueJob(J1, 1_000))).toEqual(job({ type: 'TRADE', resourceId: null, trade, status: 'RESOLVING' }));
      });
    });

    describe('Clãs (specs 021 e 022)', () => {
      const K1 = uuid(701);
      const K2 = uuid(702);
      const orla = { id: K1, name: 'Guardiões da Orla', nameKey: 'guardiões da orla', nameSkeleton: 'guardiões da orla', tag: 'ORLA', founderId: C1, createdAt: 1_000, ranks: DEFAULT_RANKS };
      const found = async () => {
        expect(await tx((s) => s.insertClan(orla))).toBe('OK');
        await tx((s) => s.putMember(K1, { characterId: C1, rankId: 0, joinedAt: 1_000 }));
      };

      it('fundar: nome único pela chave e pelo esqueleto, tag única; o fundador é o Líder', async () => {
        await found();
        expect(await tx((s) => s.insertClan({ ...orla, id: K2, tag: 'OUTRA' }))).toBe('NAME_TAKEN');
        expect(await tx((s) => s.insertClan({ ...orla, id: K2, name: 'Outros', nameKey: 'outros', nameSkeleton: 'outros' }))).toBe('TAG_TAKEN');
        expect(await tx((s) => s.insertClan({ ...orla, id: K2, name: 'Outros', nameKey: 'outros-x', nameSkeleton: 'guardiões da orla', tag: 'OUTRA' }))).toBe('NAME_TAKEN');
        expect(await tx((s) => s.membershipOf(C1))).toEqual({ clanId: K1, rankId: 0 });
        expect(await tx((s) => s.membershipOf(C2))).toBeNull();
        expect(await tx((s) => s.lockClan(K1))).toEqual({ id: K1, name: 'Guardiões da Orla', tag: 'ORLA', ranks: DEFAULT_RANKS, members: [{ characterId: C1, rankId: 0, joinedAt: 1_000 }], pendingInvites: 0, recruiting: false, treasury: 0, arrears: 0, lastUpkeepWeek: -1 });
        expect(await tx((s) => s.lockClan(K2))).toBeNull();
      });

      it('convites: um por clã e personagem; tirar diz se existia; entrar apaga os outros', async () => {
        await found();
        expect(await tx((s) => s.insertClan({ ...orla, id: K2, name: 'Outros', nameKey: 'outros', nameSkeleton: 'outros', tag: 'OUT' }))).toBe('OK');
        expect(await tx((s) => s.putInvite({ clanId: K1, characterId: C2, invitedBy: C1, at: 2_000 }))).toBe('OK');
        expect(await tx((s) => s.putInvite({ clanId: K1, characterId: C2, invitedBy: C1, at: 2_001 }))).toBe('ALREADY_INVITED');
        expect(await tx((s) => s.putInvite({ clanId: K2, characterId: C2, invitedBy: C1, at: 2_000 }))).toBe('OK');
        expect(await tx((s) => s.putInvite({ clanId: K1, characterId: C3, invitedBy: C1, at: 2_000 }))).toBe('OK');
        expect((await tx((s) => s.lockClan(K1)))?.pendingInvites).toBe(2);
        expect(await tx((s) => s.takeInvite(K1, C2))).toBe(true);
        expect(await tx((s) => s.takeInvite(K1, C2))).toBe(false);
        await tx((s) => s.dropInvitesOf(C2));
        expect(await tx((s) => s.takeInvite(K2, C2))).toBe(false);
        expect((await tx((s) => s.lockClan(K1)))?.pendingInvites).toBe(1);
      });

      it('spec 022 I2: candidaturas: uma por personagem; tirar diz se existia; recrutar liga e desliga; textos internos', async () => {
        await found();
        expect(await tx((s) => s.insertClan({ ...orla, id: K2, name: 'Outros', nameKey: 'outros', nameSkeleton: 'outros', tag: 'OUT' }))).toBe('OK');
        expect((await tx((s) => s.lockClan(K1)))?.recruiting).toBe(false);
        await tx((s) => s.setRecruiting(K1, true));
        expect((await tx((s) => s.lockClan(K1)))?.recruiting).toBe(true);
        expect(await tx((s) => s.putApplication({ clanId: K1, characterId: C2, message: 'Quero entrar', at: 2_000 }))).toBe('OK');
        expect(await tx((s) => s.putApplication({ clanId: K2, characterId: C2, message: 'Outro', at: 2_001 }))).toBe('ALREADY_APPLIED');
        expect(await tx((s) => s.takeApplication(K2, C2))).toBe(false);
        expect(await tx((s) => s.takeApplication(K1, C2))).toBe(true);
        expect(await tx((s) => s.takeApplication(K1, C2))).toBe(false);
        expect(await tx((s) => s.putApplication({ clanId: K1, characterId: C3, message: 'Oi', at: 3_000 }))).toBe('OK');
        expect(await tx((s) => s.dropApplicationOf(C3))).toBe(K1);
        expect(await tx((s) => s.dropApplicationOf(C3))).toBeNull();
        await tx((s) => s.setClanTexts(K1, { internalText: 'Só para nós' }));
        // apagar o clã apaga as candidaturas para ele
        expect(await tx((s) => s.putApplication({ clanId: K2, characterId: C3, message: 'Oi', at: 4_000 }))).toBe('OK');
        await tx((s) => s.deleteClan(K2));
        expect(await tx((s) => s.dropApplicationOf(C3))).toBeNull();
      });

      it('spec 022 I4: tesouraria, dívida e lista de clãs com manutenção vencida', async () => {
        await found();
        await tx((s) => s.updateTreasury(K1, { treasury: 50, arrears: 20, lastUpkeepWeek: 10 }, [{ kind: 'DEPOSIT', delta: 50, characterId: C1, at: 5_000 }]));
        expect(await tx((s) => s.lockClan(K1))).toMatchObject({ treasury: 50, arrears: 20, lastUpkeepWeek: 10 });
        expect(await tx((s) => s.listClansDueUpkeep(10, 10))).toEqual([]);
        expect(await tx((s) => s.listClansDueUpkeep(11, 10))).toEqual([K1]);
      });

      it('membros: entrar, mudar de rank sem perder a data, sair; um só Líder; nunca em dois clãs', async () => {
        await found();
        await tx((s) => s.putMember(K1, { characterId: C2, rankId: 2, joinedAt: 3_000 }));
        await tx((s) => s.putMember(K1, { characterId: C2, rankId: 1, joinedAt: 9_999 }));
        expect((await tx((s) => s.lockClan(K1)))?.members).toEqual([
          { characterId: C1, rankId: 0, joinedAt: 1_000 },
          { characterId: C2, rankId: 1, joinedAt: 3_000 },
        ]);
        await expect(tx((s) => s.putMember(K1, { characterId: C2, rankId: 0, joinedAt: 3_000 }))).rejects.toThrow();
        expect(await tx((s) => s.insertClan({ ...orla, id: K2, name: 'Outros', nameKey: 'outros', nameSkeleton: 'outros', tag: 'OUT' }))).toBe('OK');
        await expect(tx((s) => s.putMember(K2, { characterId: C2, rankId: 2, joinedAt: 4_000 }))).rejects.toThrow();
        await tx((s) => s.removeMember(C2));
        expect(await tx((s) => s.membershipOf(C2))).toBeNull();
      });

      it('eliminação de conta: o Oficial mais antigo assume; o clã vazio some; os convites do apagado somem', async () => {
        await found();
        await tx((s) => s.putMember(K1, { characterId: C2, rankId: 2, joinedAt: 2_000 }));
        await tx((s) => s.putMember(K1, { characterId: C3, rankId: 1, joinedAt: 3_000 }));
        await tx((s) => s.deleteCharactersOf(P1));
        expect(await tx((s) => s.membershipOf(C3))).toEqual({ clanId: K1, rankId: 0 });
        expect(await tx((s) => s.membershipOf(C2))).toEqual({ clanId: K1, rankId: 2 });
        // sem Oficial, o Membro mais antigo; e o clã de um só some com ele
        expect(await tx((s) => s.insertClan({ ...orla, id: K2, name: 'Outros', nameKey: 'outros', nameSkeleton: 'outros', tag: 'OUT', founderId: C2 }))).toBe('OK');
        await tx((s) => s.removeMember(C2));
        await tx((s) => s.putMember(K2, { characterId: C2, rankId: 0, joinedAt: 5_000 }));
        await tx((s) => s.putInvite({ clanId: K1, characterId: C2, invitedBy: C3, at: 6_000 }));
        await tx((s) => s.deleteCharactersOf(uuid(902)));
        expect(await tx((s) => s.lockClan(K2))).toBeNull();
        expect((await tx((s) => s.lockClan(K1)))?.pendingInvites).toBe(0);
        await tx((s) => s.deleteCharactersOf(uuid(903)));
        expect(await tx((s) => s.lockClan(K1))).toBeNull();
      });

      it('spec 022: ranks próprios; apagar um rank leva os membros dele ao padrão; o herdeiro é o de rank mais alto', async () => {
        await found();
        await tx((s) => s.putMember(K1, { characterId: C2, rankId: 1, joinedAt: 2_000 }));
        await tx((s) => s.putMember(K1, { characterId: C3, rankId: 2, joinedAt: 3_000 }));
        // o Membro (2) passa para cima do Oficial (1), e um rank novo (3) entra embaixo como padrão
        const ranks = { ranks: [DEFAULT_RANKS.ranks[0]!, { id: 2, name: 'Capitão', perms: 4 }, { id: 1, name: 'Oficial', perms: 1 }, { id: 3, name: 'Recruta', perms: 0 }], defaultRank: 3 };
        await tx((s) => s.setRanks(K1, ranks, []));
        expect((await tx((s) => s.lockClan(K1)))?.ranks).toEqual(ranks);
        await tx((s) => s.deleteCharactersOf(P1));
        expect(await tx((s) => s.membershipOf(C3))).toEqual({ clanId: K1, rankId: 0 });
        const without = { ranks: [ranks.ranks[0]!, ranks.ranks[1]!, ranks.ranks[3]!], defaultRank: 3 };
        await tx((s) => s.setRanks(K1, without, [1]));
        expect(await tx((s) => s.membershipOf(C2))).toEqual({ clanId: K1, rankId: 3 });
        expect(await tx((s) => s.membershipOf(C3))).toEqual({ clanId: K1, rankId: 0 });
      });

      it('eliminação sem clã não mexe em clã nenhum', async () => {
        await found();
        await tx((s) => s.deleteCharactersOf(uuid(902)));
        expect((await tx((s) => s.lockClan(K1)))?.members).toHaveLength(1);
      });

      it('textos, nome do personagem pela chave e desfazer o clã com membros e convites', async () => {
        await found();
        await tx((s) => s.setClanTexts(K1, { motd: 'Caçada às 20 h' }));
        await tx((s) => s.setClanTexts(K1, { description: 'Protegemos a orla' }));
        expect(await tx((s) => s.characterIdByNameKey(characterNameKey(C2)))).toBe(C2);
        expect(await tx((s) => s.characterIdByNameKey('ninguém'))).toBeNull();
        await tx((s) => s.putInvite({ clanId: K1, characterId: C2, invitedBy: C1, at: 2_000 }));
        await tx((s) => s.deleteClan(K1));
        expect(await tx((s) => s.membershipOf(C1))).toBeNull();
        expect(await tx((s) => s.lockClan(K1))).toBeNull();
        expect(await tx((s) => s.insertClan(orla))).toBe('OK');
        expect(await tx((s) => s.takeInvite(K1, C2))).toBe(false);
      });
    });

    it('PvP (spec 029): setLastPvpAt e setTileSanctuary persistem e falham se inexistente', async () => {
      expect((await tx((s) => s.lockCharacter(C1)))?.lastPvpAt).toBe(0);
      expect((await tx((s) => s.lockTile({ q: 0, r: 0 })))?.sanctuary).toBeUndefined();
      await tx((s) => s.setLastPvpAt(C1, 123_456));
      await tx((s) => s.setTileSanctuary({ q: 0, r: 0 }, true));
      expect((await tx((s) => s.lockCharacter(C1)))?.lastPvpAt).toBe(123_456);
      expect((await tx((s) => s.lockTile({ q: 0, r: 0 })))?.sanctuary).toBe(true);
      await expect(tx((s) => s.setLastPvpAt(uuid(999), 1))).rejects.toThrow(/inexistente/);
      await expect(tx((s) => s.setTileSanctuary({ q: 99, r: 99 }, true))).rejects.toThrow(/inexistente/);
    });

    it('Território (spec 030): setTileOwner e countOwnedTiles persistem, contam e limpam posse', async () => {
      expect(await tx((s) => s.countOwnedTiles({ characterId: C1 }))).toBe(0);
      await tx((s) => s.setTileOwner({ q: 0, r: 0 }, { characterId: C1, clanId: null }, 5000, 1));
      expect((await tx((s) => s.lockTile({ q: 0, r: 0 })))?.owner).toEqual({ characterId: C1, clanId: null });
      expect(await tx((s) => s.countOwnedTiles({ characterId: C1 }))).toBe(1);
      await tx((s) => s.setTileOwner({ q: 0, r: 0 }, null, 0, 0));
      expect((await tx((s) => s.lockTile({ q: 0, r: 0 })))?.owner).toBeUndefined();
      expect(await tx((s) => s.countOwnedTiles({ characterId: C1 }))).toBe(0);
    });

    it('Guerra de Clãs e Torres (spec 031): persiste guerra, placar, trégua e torre de controle', async () => {
      const K1 = uuid(701);
      const K2 = uuid(702);
      const W1 = uuid(710);
      await tx(async (s) => {
        await s.insertClan({ id: K1, name: 'Orla', tag: 'ORL', founderId: C1, createdAt: 1000, ranks: DEFAULT_RANKS, nameKey: 'orla', nameSkeleton: 'orla' });
        await s.insertClan({ id: K2, name: 'Serra', tag: 'SER', founderId: C2, createdAt: 1000, ranks: DEFAULT_RANKS, nameKey: 'serra', nameSkeleton: 'serra' });
        await s.insertWar({ id: W1, attackerClanId: K1, defenderClanId: K2, declaredAt: 1000, startsAt: 2000, endsAt: 3000, scoreAttacker: 0, scoreDefender: 0, status: 'WARMUP', winnerClanId: null, truceUntil: 0 });
        await s.putControlTower({ coord: { q: 0, r: 0 }, clanId: K2, health: 500, maxHealth: 500, value: 1000, builtAt: 1000 });
      });
      expect((await tx((s) => s.findActiveWarBetween(K1, K2)))?.id).toBe(W1);
      expect((await tx((s) => s.lockControlTower({ q: 0, r: 0 })))?.health).toBe(500);
      await tx(async (s) => {
        await s.updateControlTowerHealth({ q: 0, r: 0 }, 400);
        await s.addWarScore(W1, 'attacker', 1000);
        await s.finishWar(W1, K1, 99_000);
        await s.deleteControlTower({ q: 0, r: 0 });
      });
      expect((await tx((s) => s.findWar(W1)))?.scoreAttacker).toBe(1000);
      expect(await tx((s) => s.hasActiveTruce(K2, 50_000))).toBe(true);
      expect(await tx((s) => s.hasActiveTruce(K1, 50_000))).toBe(false);
      expect(await tx((s) => s.lockControlTower({ q: 0, r: 0 }))).toBeNull();
    });

    it('guerras: placar do defensor, trégua de quem perde (atacante ou defensor) e lista da mais nova para a mais antiga', async () => {
      const [KA, KB] = [uuid(796), uuid(797)];
      const war = { attackerClanId: KA, defenderClanId: KB, startsAt: 2000, endsAt: 3000, scoreAttacker: 0, scoreDefender: 0, status: 'ACTIVE' as const, winnerClanId: null, truceUntil: 0 };
      await tx(async (s) => {
        await s.insertClan({ id: KA, name: 'Atacantes', tag: 'ATK', founderId: C1, createdAt: 1000, ranks: DEFAULT_RANKS, nameKey: 'atacantes', nameSkeleton: 'atacantes' });
        await s.insertClan({ id: KB, name: 'Defensores', tag: 'DEF', founderId: C2, createdAt: 1000, ranks: DEFAULT_RANKS, nameKey: 'defensores', nameSkeleton: 'defensores' });
        await s.insertWar({ ...war, id: uuid(798), declaredAt: 1000 });
        await s.addWarScore(uuid(798), 'defender', 1000);
        await s.finishWar(uuid(798), KA, 50_000);
        await s.insertWar({ ...war, id: uuid(799), declaredAt: 5000, attackerClanId: KB, defenderClanId: KA });
      });
      expect((await tx((s) => s.findWar(uuid(798))))?.scoreDefender).toBe(1000);
      // o atacante venceu: quem fica em trégua é o defensor
      expect(await tx((s) => s.hasActiveTruce(KB, 10_000))).toBe(true);
      expect(await tx((s) => s.hasActiveTruce(KA, 10_000))).toBe(false);
      expect((await tx((s) => s.listWarsOf(KA))).map((w) => w.id)).toEqual([uuid(799), uuid(798)]);
      expect((await tx((s) => s.findActiveWarBetween(KA, KB)))?.id).toBe(uuid(799));
    });

    it('relógio do mundo (spec 058 FR-001): guerras e eleições vencidas, hexágonos com imposto atrasado', async () => {
      const K1 = uuid(731);
      const K2 = uuid(732);
      const war = { attackerClanId: K1, defenderClanId: K2, declaredAt: 1000, startsAt: 2000, scoreAttacker: 0, scoreDefender: 0, status: 'WARMUP' as const, winnerClanId: null, truceUntil: 0 };
      const city = { landTaxPct: 0, marketTaxPct: 5, sanctuary: false, electionCycle: 1, foundedAt: 1000, mayorId: null, radius: 2 };
      await tx(async (s) => {
        await s.insertClan({ id: K1, name: 'Orla', tag: 'ORL', founderId: C1, createdAt: 1000, ranks: DEFAULT_RANKS, nameKey: 'orla', nameSkeleton: 'orla' });
        await s.insertClan({ id: K2, name: 'Serra', tag: 'SER', founderId: C2, createdAt: 1000, ranks: DEFAULT_RANKS, nameKey: 'serra', nameSkeleton: 'serra' });
        await s.insertWar({ ...war, id: uuid(733), endsAt: 3000 });
        await s.insertWar({ ...war, id: uuid(734), endsAt: 9000 });
        await s.insertWar({ ...war, id: uuid(735), endsAt: 2500 });
        await s.cities.insertCity({ ...city, id: uuid(736), name: 'Vencida', center: { q: 0, r: 0 }, electionEndsAt: 3000 });
        await s.cities.insertCity({ ...city, id: uuid(737), name: 'Em curso', center: { q: 30, r: 0 }, electionEndsAt: 9000 });
        await s.setTileOwner({ q: 0, r: 0 }, { characterId: C1, clanId: null }, 1000, 4);
        await s.setTileOwner({ q: 3, r: 0 }, { characterId: null, clanId: K1 }, 1000, 5);
      });
      await tx((s) => s.finishWar(uuid(735), null, 0));
      expect(await tx((s) => s.listWarsToConclude(5000, 10))).toEqual([uuid(733)]);
      expect(await tx((s) => s.listWarsToConclude(9000, 1))).toHaveLength(1);
      expect(await tx((s) => s.cities.listCitiesDueElection(5000, 10))).toEqual([uuid(736)]);
      // o hexágono travado traz a semana do imposto; a lista traz só os atrasados, com o dono
      expect(await tx((s) => s.lockTile({ q: 0, r: 0 }))).toMatchObject({ owner: { characterId: C1 }, taxWeek: 4 });
      expect(await tx((s) => s.listTilesDueTax(5, 10))).toEqual([{ coord: { q: 0, r: 0 }, owner: { characterId: C1, clanId: null } }]);
      expect(await tx((s) => s.listTilesDueTax(6, 10))).toHaveLength(2);
      expect(await tx((s) => s.listTilesDueTax(6, 1))).toHaveLength(1);
      // marcar a semana não mexe no dono
      await tx((s) => s.setTileTaxWeek({ q: 0, r: 0 }, 6));
      expect(await tx((s) => s.lockTile({ q: 0, r: 0 }))).toMatchObject({ owner: { characterId: C1 }, taxWeek: 6 });
      expect(await tx((s) => s.listTilesDueTax(6, 10))).toEqual([{ coord: { q: 3, r: 0 }, owner: { characterId: null, clanId: K1 } }]);
      // sem dono, sem semana
      await tx((s) => s.setTileOwner({ q: 0, r: 0 }, null, 0, 0));
      expect(await tx((s) => s.lockTile({ q: 0, r: 0 }))).not.toHaveProperty('taxWeek');
    });

    it('quadro da cidade (DEC-139): nome do Prefeito e candidatos só da eleição em curso, por nome', async () => {
      const id = uuid(738);
      const boards = () => uow.run((s) => s.cities.listCityBoards());
      await uow.run(async (s) => {
        await s.cities.insertCity({ id, name: 'Quadro', center: { q: 0, r: 0 }, radius: 2, mayorId: C1, landTaxPct: 0, marketTaxPct: 5, sanctuary: false, electionCycle: 1, electionEndsAt: 9, foundedAt: 1 });
        await s.cities.addCandidate(id, 1, C2, 2);
        await s.cities.addCandidate(id, 1, C1, 3);
      });
      const [board] = await boards();
      expect(board!.candidates.map((c) => c.characterId).sort()).toEqual([C1, C2]);
      const names = board!.candidates.map((c) => c.name);
      expect(names).toEqual([...names].sort());
      expect(board).toMatchObject({ id, name: 'Quadro', mayorId: C1, mayorName: board!.candidates.find((c) => c.characterId === C1)!.name });
      // imposto de importação (spec 062): começa em 0, muda com a política e fica quando ela não o cita
      expect(board!.importTaxPct ?? 0).toBe(0);
      await uow.run((s) => s.cities.setPolicy(id, { landTaxPct: 1, marketTaxPct: 5, importTaxPct: 15, sanctuary: false }, { q: 0, r: 0 }, 2));
      await uow.run((s) => s.cities.setPolicy(id, { landTaxPct: 2, marketTaxPct: 5, sanctuary: false }, { q: 0, r: 0 }, 2));
      expect((await boards())[0]).toMatchObject({ landTaxPct: 2, importTaxPct: 15 });
      await uow.run((s) => s.cities.advanceElection(id, { mayorId: null, elected: true }, 2, 99));
      expect((await boards())[0]).toMatchObject({ mayorName: null, mayorElected: true, candidates: [] });
      // o nome é o mesmo com outra caixa, nos dois adaptadores
      expect(await uow.run((s) => s.cities.insertCity({ id: uuid(739), name: 'qUADRO', center: { q: 9, r: 9 }, radius: 2, mayorId: C1, landTaxPct: 0, marketTaxPct: 5, sanctuary: false, electionCycle: 1, electionEndsAt: 9, foundedAt: 1 }))).toBe('NAME_TAKEN');
    });

    it('vigor e mana (spec 073): nascem cheios, gravam-se juntos ou separados, e o passo correndo leva o vigor', async () => {
      const read = async () => (await tx((s) => s.lockCharacter(C1)))!.vitals;
      const vital = (current: number, updatedAt: number) => ({ current, max: 100, updatedAt });
      await tx((s) => s.setVitals(C1, { stamina: vital(100, 0), mana: vital(100, 0) }));
      await tx((s) => s.setVitals(C1, { stamina: vital(40, 9_000_000_000_000) }));
      expect(await read()).toEqual({ stamina: vital(40, 9_000_000_000_000), mana: vital(100, 0) });
      await tx((s) => s.setVitals(C1, { mana: vital(7, 5) }));
      await tx((s) => s.moveCharacter(C1, { q: 1, r: 0 }, 0, vital(39, 6)));
      await tx((s) => s.moveCharacter(C1, { q: 0, r: 0 }, 0));
      expect(await read()).toEqual({ stamina: vital(39, 6), mana: vital(7, 5) });
      await expect(tx((s) => s.setVitals(uuid(999), { mana: vital(1, 1) }))).rejects.toThrow();
    });

    it('o que se usa fica no personagem e vem na leitura (spec 075)', async () => {
      expect((await tx((s) => s.lockCharacter(C1)))?.loadout ?? {}).toEqual({});
      const chosen = { weapon: { itemId: 'stone-spear', quality: 'MASTERWORK' as const }, mount: null };
      await tx((s) => s.setLoadout(C1, chosen));
      expect((await tx((s) => s.lockCharacter(C1)))?.loadout).toEqual(chosen);
      await expect(tx((s) => s.setLoadout(uuid(999), {}))).rejects.toThrow();
    });

    it('a refeição fica no personagem (spec 069)', async () => {
      await tx((s) => s.setMeal(C1, { fedUntil: 9_000_000_000_000, lastMealAt: 5 }));
      expect((await tx((s) => s.lockCharacter(C1)))?.meal).toEqual({ fedUntil: 9_000_000_000_000, lastMealAt: 5 });
      await expect(tx((s) => s.setMeal(uuid(999), { fedUntil: 1, lastMealAt: 1 }))).rejects.toThrow();
    });

    it('o banco aceita todo motivo do livro-razão e todo ato de registro obrigatório (specs 066 e 067)', async () => {
      const before = (await tx((s) => s.lockCharacter(C1)))!.coins;
      for (const reason of LEDGER_REASONS) await tx((s) => s.postLedger(C1, [{ delta: 1, source: 'teste', sink: 'character', reason }], uuid(744), 1000));
      expect((await tx((s) => s.lockCharacter(C1)))!.coins).toBe(before + LEDGER_REASONS.length);
      for (const action of ['TILE_OWNER', 'PVP_DEFEAT', 'MARKET_TRADE', 'QUEST_UPSERT', 'DIALOG_UPSERT'] as const) await tx((s) => s.appendAudit({ actorPlayerId: P1, action, target: '1,0', before: null, after: { ok: true }, occurredAt: 1000 }));
    });

    it('despojos de guerra e leilões (specs 066 e 067): um por hexágono, vencidos em ordem, lances liderados e quem responde pelo clã', async () => {
      const K1 = uuid(742);
      const K2 = uuid(743);
      const W = uuid(741);
      await tx(async (s) => {
        await s.insertClan({ id: K1, name: 'Despojo', tag: 'DSP', founderId: C1, createdAt: 1000, ranks: DEFAULT_RANKS, nameKey: 'despojo', nameSkeleton: 'despojo' });
        await s.insertClan({ id: K2, name: 'Vencido', tag: 'VNC', founderId: C2, createdAt: 1000, ranks: DEFAULT_RANKS, nameKey: 'vencido', nameSkeleton: 'vencido' });
        await s.putMember(K1, { characterId: C2, rankId: 2, joinedAt: 500 });
        await s.putMember(K1, { characterId: C1, rankId: 0, joinedAt: 1000 });
        await s.insertWar({ id: W, attackerClanId: K1, defenderClanId: K2, declaredAt: 1, startsAt: 2, endsAt: 3000, scoreAttacker: 0, scoreDefender: 0, status: 'WARMUP', winnerClanId: null, truceUntil: 0 });
        await s.land.putSpoil({ q: 4, r: 0 }, W, K2, 5);
        await s.land.putSpoil({ q: 4, r: 0 }, W, K1, 6);
      });
      expect(await tx((s) => s.land.spoilAt({ q: 4, r: 0 }))).toEqual({ clanId: K1, war: { status: 'WARMUP', winnerClanId: null, endsAt: 3000 } });
      expect(await tx((s) => s.land.spoilAt({ q: 5, r: 0 }))).toBeNull();
      expect(await tx((s) => s.land.clanActor(K1))).toBe(P1);
      expect(await tx((s) => s.land.clanActor(uuid(749)))).toBeNull();
      const bid = (q: number, bidderId: string, amount: number, endsAt: number) => ({ coord: { q, r: 0 }, bidderId, amount, endsAt });
      await tx(async (s) => {
        await s.land.putAuction(bid(1, C1, 200, 50));
        await s.land.putAuction(bid(1, C2, 300, 60));
        await s.land.putAuction(bid(2, C2, 200, 40));
      });
      expect(await tx((s) => s.land.auctionAt({ q: 1, r: 0 }))).toEqual(bid(1, C2, 300, 60));
      expect(await tx((s) => s.land.auctionAt({ q: 9, r: 0 }))).toBeNull();
      expect(await tx((s) => s.land.countLeading(C2))).toBe(2);
      expect(await tx((s) => s.land.countLeading(C1))).toBe(0);
      expect(await tx((s) => s.land.listAuctionsDue(60, 10))).toEqual([{ q: 2, r: 0 }, { q: 1, r: 0 }]);
      expect(await tx((s) => s.land.listAuctionsDue(45, 10))).toEqual([{ q: 2, r: 0 }]);
      await tx((s) => s.land.deleteAuction({ q: 2, r: 0 }));
      expect(await tx((s) => s.land.countLeading(C2))).toBe(1);
    });

    it('embarcações (spec 070): frota, atracar e embarcar, melhorias, porão e o que apodrece', async () => {
      const A = uuid(761);
      const B = uuid(762);
      const raft = (id: string, q: number | null) => ({ id, ownerId: C1, kind: 'RAFT', at: q === null ? null : { q, r: 0 }, refits: {} });
      await tx(async (s) => {
        await s.vessels.insertVessel(raft(B, null));
        await s.vessels.insertVessel(raft(A, 3));
      });
      expect(await tx((s) => s.vessels.fleetOf(C1))).toEqual([raft(A, 3), raft(B, null)]);
      expect(await tx((s) => s.vessels.fleetOf(C2))).toEqual([]);
      await tx(async (s) => {
        await s.vessels.setMooring(B, { q: 4, r: 0 });
        await s.vessels.setMooring(A, null);
        await s.vessels.setRefits(B, { 'vessel-sail': 2 });
      });
      expect(await tx((s) => s.vessels.fleetOf(C1))).toEqual([raft(A, null), { ...raft(B, 4), refits: { 'vessel-sail': 2 } }]);
      const wood = (quantity: number, quality: 'COMMON' | 'EXCELLENT' = 'COMMON') => ({ itemId: 'wood', quality, quantity });
      await tx((s) => s.vessels.changeHold(B, { remove: [], add: [wood(3), wood(1, 'EXCELLENT')] }));
      await tx((s) => s.vessels.changeHold(B, { remove: [wood(1), wood(1, 'EXCELLENT')], add: [wood(5)] }));
      expect(await tx((s) => s.vessels.lockHold(B))).toEqual([wood(7)]);
      await expect(tx((s) => s.vessels.changeHold(B, { remove: [wood(8)], add: [] }))).rejects.toThrow('porão sem 8');
      await expect(tx((s) => s.vessels.setMooring(uuid(769), null))).rejects.toThrow('embarcação inexistente');
      await tx((s) => s.vessels.deleteMooredAt({ q: 4, r: 0 }));
      expect(await tx((s) => s.vessels.lockHold(B))).toEqual([]);
      await tx((s) => s.vessels.deleteVessel(A));
      expect(await tx((s) => s.vessels.fleetOf(C1))).toEqual([]);
      // a conta eliminada leva a frota (LGPD)
      await tx((s) => s.vessels.insertVessel(raft(A, 3)));
      await tx((s) => s.deleteCharactersOf(P1));
      expect(await tx((s) => s.vessels.fleetOf(C1))).toEqual([]);
    });

    it('Cidades e Eleições (spec 032): persiste cidade, 1 voto por conta Player e Santuário por raio', async () => {
      const CT = uuid(720);
      await tx(async (s) => {
        await s.setTileOwner({ q: 0, r: 0 }, { characterId: C1, clanId: null }, 1000, 1);
        expect(await s.cities.insertCity({ id: CT, name: 'Porto Alvo', center: { q: 0, r: 0 }, radius: 2, mayorId: C1, landTaxPct: 0, marketTaxPct: 5, sanctuary: false, electionCycle: 1, electionEndsAt: 99_000, foundedAt: 1000 })).toBe('OK');
        expect(await s.cities.insertCity({ id: uuid(721), name: 'Porto Alvo', center: { q: 5, r: 5 }, radius: 2, mayorId: C1, landTaxPct: 0, marketTaxPct: 5, sanctuary: false, electionCycle: 1, electionEndsAt: 99_000, foundedAt: 1000 })).toBe('NAME_TAKEN');
      });
      expect(await tx((s) => s.cities.hasPropertyInCity({ characterId: C1 }, { q: 0, r: 0 }, 2))).toBe(true);
      expect(await tx((s) => s.cities.addCandidate(CT, 1, C1, 2000))).toBe('OK');
      expect(await tx((s) => s.cities.addCandidate(CT, 1, C1, 2001))).toBe('ALREADY_CANDIDATE');
      expect(await tx((s) => s.cities.castVote(CT, 1, P1, C1, 3000))).toBe('OK');
      expect(await tx((s) => s.cities.castVote(CT, 1, P1, C1, 3001))).toBe('ALREADY_VOTED');
      expect(await tx((s) => s.cities.tallyVotes(CT, 1))).toEqual([{ candidateId: C1, votes: 1 }]);
      await tx((s) => s.cities.setPolicy(CT, { landTaxPct: 12, marketTaxPct: 7, sanctuary: true }, { q: 0, r: 0 }, 2));
      expect((await tx((s) => s.lockTile({ q: 0, r: 0 })))?.sanctuary).toBe(true);
      expect((await tx((s) => s.cities.lockCity(CT)))?.landTaxPct).toBe(12);
    });

    it('Mercado P2P (spec 033): persiste, lista, conta e atualiza ordens abertas', async () => {
      const CT = uuid(730);
      const O1 = uuid(731);
      await tx(async (s) => {
        await s.cities.insertCity({ id: CT, name: 'Vila Comércio', center: { q: 0, r: 0 }, radius: 5, mayorId: C1, landTaxPct: 0, marketTaxPct: 5, sanctuary: false, electionCycle: 1, electionEndsAt: 99_000, foundedAt: 1000 });
        await s.p2pMarket.insertOrder({ id: O1, cityId: CT, sellerId: C1, itemId: 'wood', quality: 'COMMON', quantity: 10, remaining: 10, unitPrice: 12, status: 'OPEN', createdAt: 2000 });
      });
      expect(await tx((s) => s.p2pMarket.countOpenOrders(C1))).toBe(1);
      expect((await tx((s) => s.p2pMarket.listOpenOrders(CT))).map((o) => o.id)).toEqual([O1]);
      await tx((s) => s.p2pMarket.updateOrder(O1, 0, 'FILLED'));
      expect(await tx((s) => s.p2pMarket.countOpenOrders(C1))).toBe(0);
      expect((await tx((s) => s.p2pMarket.lockOrder(O1)))?.status).toBe('FILLED');
    });

    it('Social/Chat (spec 034): grava mensagens, devolve em ordem cronológica e poda acima do limite', async () => {
      await tx(async (s) => {
        await s.chat.appendMessage({ channelKey: 'reg:0:0.0', authorId: C1, authorName: 'A', body: 'm1', sentAt: 1000 }, 2);
        await s.chat.appendMessage({ channelKey: 'reg:0:0.0', authorId: C1, authorName: 'A', body: 'm2', sentAt: 2000 }, 2);
        await s.chat.appendMessage({ channelKey: 'reg:0:0.0', authorId: C1, authorName: 'A', body: 'm3', sentAt: 3000 }, 2);
      });
      const msgs = await tx((s) => s.chat.listMessages('reg:0:0.0', 10));
      expect(msgs.map((m) => m.body)).toEqual(['m2', 'm3']);
      expect(await tx((s) => s.chat.lastMessageAt(C1))).toBe(3000);
    });

    it('Correio (spec 076): caixa pelo destinatário, poda, ler e apagar só na própria caixa, último envio', async () => {
      const name = (await tx((s) => s.social.nameOf(C1)))!;
      expect(await tx((s) => s.social.characterByNameKey(characterNameKey(name)))).toEqual({ id: C1, name });
      expect(await tx((s) => s.social.characterByNameKey('ninguem-aqui'))).toBeNull();
      expect(await tx((s) => s.social.nameOf(uuid(999)))).toBeNull();
      expect(await tx((s) => s.social.lastLetterAt(C1))).toBeNull();
      const sent = await tx(async (s) => {
        const out = [];
        for (const [i, at] of [[1, 1000], [2, 2000], [3, 3000]] as const) out.push(await s.social.putLetter({ fromId: C1, fromName: 'A', toId: C2, subject: `s${i}`, body: `b${i}`, sentAt: at }, 2));
        return out;
      });
      expect(sent[2]).toMatchObject({ fromId: C1, toId: C2, subject: 's3', readAt: null });
      const box = await tx((s) => s.social.inbox(C2, 10));
      expect(box.map((l) => l.subject)).toEqual(['s3', 's2']);
      expect(await tx((s) => s.social.lastLetterAt(C1))).toBeNull();
      await tx((s) => s.social.stampLetter(C1, 3000));
      expect(await tx((s) => s.social.lastLetterAt(C1))).toBe(3000);
      expect(await tx((s) => s.social.markRead(box[0]!.id, C3, 5000))).toBe(false);
      expect(await tx((s) => s.social.markRead(box[0]!.id, C2, 5000))).toBe(true);
      expect(await tx((s) => s.social.markRead(box[0]!.id, C2, 6000))).toBe(true);
      expect((await tx((s) => s.social.inbox(C2, 10)))[0]!.readAt).toBe(5000);
      expect(await tx((s) => s.social.deleteLetter(box[1]!.id, C3))).toBe(false);
      expect(await tx((s) => s.social.deleteLetter(box[1]!.id, C2))).toBe(true);
      expect(await tx((s) => s.social.inbox(C2, 10))).toHaveLength(1);
    });

    it('Amigos e bloqueio (spec 076): par único nas duas direções, aceite, contagem, lista e bloqueios', async () => {
      expect(await tx((s) => s.social.friendLink(C1, C2))).toBeNull();
      await tx((s) => s.social.putRequest(C1, C2, 1000));
      expect(await tx((s) => s.social.friendLink(C2, C1))).toEqual({ fromId: C1, accepted: false });
      expect((await tx((s) => s.social.friends(C2))).map((f) => [f.characterId, f.status])).toEqual([[C1, 'INCOMING']]);
      expect((await tx((s) => s.social.friends(C1))).map((f) => [f.characterId, f.status])).toEqual([[C2, 'OUTGOING']]);
      expect(await tx((s) => s.social.friendCount(C1))).toBe(0);
      await tx((s) => s.social.accept(C1, C2, 2000));
      expect(await tx((s) => s.social.friendLink(C1, C2))).toEqual({ fromId: C1, accepted: true });
      expect(await tx((s) => s.social.friendCount(C2))).toBe(1);
      const [friend] = await tx((s) => s.social.friends(C2));
      expect(friend).toMatchObject({ characterId: C1, status: 'FRIEND', online: expect.any(Boolean) });
      expect(await tx((s) => s.social.dropLink(C2, C1))).toBe(true);
      expect(await tx((s) => s.social.dropLink(C2, C1))).toBe(false);
      expect(await tx((s) => s.social.isBlocked(C2, C3))).toBe(false);
      await tx((s) => s.social.block(C2, C3, 3000));
      await tx((s) => s.social.block(C2, C3, 4000));
      expect(await tx((s) => s.social.isBlocked(C2, C3))).toBe(true);
      expect(await tx((s) => s.social.isBlocked(C3, C2))).toBe(false);
      expect((await tx((s) => s.social.blocked(C2))).map((b) => b.characterId)).toEqual([C3]);
      expect(await tx((s) => s.social.unblock(C2, C3))).toBe(true);
      expect(await tx((s) => s.social.unblock(C2, C3))).toBe(false);
    });

    it('Missões (spec 078): definição gravada e relida, progresso por personagem, contagem em curso', async () => {
      const def = { id: 'teste-contrato', title: 'T', intro: '', active: true, trigger: { kind: 'AREA' as const, at: { q: 0, r: 0 }, radius: 1 }, conditions: [], objectives: [{ kind: 'FETCH' as const, itemId: 'wood', quantity: 1 }], rewards: { coins: 5 } };
      await tx((s) => s.quests.put(def, 10));
      await tx((s) => s.quests.put({ ...def, title: 'T2' }, 20));
      expect(await tx((s) => s.quests.get('teste-contrato'))).toEqual({ ...def, title: 'T2' });
      expect(await tx((s) => s.quests.get('nada'))).toBeNull();
      expect((await tx((s) => s.quests.list())).map((q) => q.id)).toContain('teste-contrato');
      const p = { questId: 'teste-contrato', step: 0, count: 0, startedAt: 100, completedAt: null, timesDone: 0 };
      await tx((s) => s.quests.putProgress(C1, p));
      await tx((s) => s.quests.putProgress(C2, { ...p, completedAt: 200, timesDone: 1 }));
      expect(await tx((s) => s.quests.countInProgress('teste-contrato'))).toBe(1);
      await tx((s) => s.quests.putProgress(C1, { ...p, step: 1, count: 2 }));
      expect(await tx((s) => s.quests.lockProgress(C1, 'teste-contrato'))).toEqual({ ...p, step: 1, count: 2 });
      expect(await tx((s) => s.quests.progressOf(C2))).toEqual([{ ...p, completedAt: 200, timesDone: 1 }]);
      expect(await tx((s) => s.quests.lockProgress(C3, 'teste-contrato'))).toBeNull();
      await tx((s) => s.quests.dropProgress(C1, 'teste-contrato'));
      expect(await tx((s) => s.quests.progressOf(C1))).toEqual([]);
      await expect(tx((s) => s.quests.putProgress(C1, { ...p, questId: 'nada' }))).rejects.toThrow();
    });

    it('Diálogos (spec 082): definição gravada e relida; o presente marcado por personagem', async () => {
      const def = { id: 'conversa-contrato', merchantId: 'm', title: 'C', active: true, root: 'a', nodes: [{ id: 'a', text: 'Olá.', options: [{ text: 'Tchau.' }] }] };
      await tx((s) => s.quests.putDialog(def, 10));
      await tx((s) => s.quests.putDialog({ ...def, title: 'C2' }, 20));
      expect(await tx((s) => s.quests.getDialog('conversa-contrato'))).toEqual({ ...def, title: 'C2' });
      expect(await tx((s) => s.quests.getDialog('nada'))).toBeNull();
      expect((await tx((s) => s.quests.listDialogs())).map((d) => d.id)).toContain('conversa-contrato');
      expect(await tx((s) => s.quests.hasGift(C1, 'conversa-contrato', 'a#0'))).toBe(false);
      await tx((s) => s.quests.markGift(C1, 'conversa-contrato', 'a#0', 30));
      await tx((s) => s.quests.markGift(C1, 'conversa-contrato', 'a#0', 40));
      expect(await tx((s) => s.quests.hasGift(C1, 'conversa-contrato', 'a#0'))).toBe(true);
      expect(await tx((s) => s.quests.hasGift(C2, 'conversa-contrato', 'a#0'))).toBe(false);
      await expect(tx((s) => s.quests.markGift('00000000-0000-4000-8000-0000000000ff', 'conversa-contrato', 'a#0', 30))).rejects.toThrow();
    });

    it('coleta automática (spec 079): o modo vai e volta com o job; muda só enquanto pendente', async () => {
      await tx((s) => s.insertJob(job({ gather: { mode: 'roam' } })));
      expect((await tx((s) => s.findJob(J1)))?.gather).toEqual({ mode: 'roam' });
      expect(await tx((s) => s.setJobGather(J1, { mode: 'repeat' }))).toBe(true);
      expect((await tx((s) => s.findJob(J1)))?.gather).toEqual({ mode: 'repeat' });
      expect(await tx((s) => s.setJobGather(J1, null))).toBe(true);
      expect((await tx((s) => s.findJob(J1)))?.gather).toBeUndefined();
      await tx((s) => s.claimDueJob(J1, 1000));
      expect(await tx((s) => s.setJobGather(J1, { mode: 'repeat' }))).toBe(false);
      expect(await tx((s) => s.setJobGather('00000000-0000-4000-8000-0000000009ff', null))).toBe(false);
    });

    it('exceção dentro da transação desfaz tudo (atomicidade)', async () => {
      await expect(
        tx(async (s) => {
          await s.insertJob(job());
          await s.setCharacterBusy(C1, J1);
          throw new Error('aborta');
        }),
      ).rejects.toThrow('aborta');
      expect(await tx((s) => s.claimDueJob(J1, 1000))).toBeNull();
      expect((await tx((s) => s.lockCharacter(C1)))?.busyJobId).toBeNull();
    });
  });
}
