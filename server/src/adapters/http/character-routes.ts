import { CITY } from '../../domain/city';
import { DEFAULT_CLAN_RULES } from '../../domain/clan';
import { TERRITORY } from '../../domain/territory';
import { WAR } from '../../domain/war';
import { startTrade } from '../../application/trade';
import { viewMarketQuotes } from '../../application/markets';
import type { EconomyRules, TradeRequest } from '../../domain/trade';
import type { TransportSpec } from '../../domain/transport';
import type { VesselKind } from '../../domain/vessel';
import { VITALS } from '../../domain/vitals';
import { COMBAT_QUALITY } from '../../domain/combat';
import type { EquipSlot, GearRef } from '../../domain/equipment';
import { equip } from '../../application/equip';
import { stopAuto } from '../../application/stop-auto';
import type { Chart } from '../../domain/course';
import { registerVesselRoutes } from './vessel-routes';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { AccountDeps } from '../../application/accounts';
import { createCharacter, toggleSkillLock } from '../../application/characters';
import type { CatalogBiome, CatalogObject, GameQueries } from '../../application/ports';
import { listMyCharacters, lodMap, viewCharacter, viewport } from '../../application/queries';
import type { ResolveJobDeps } from '../../application/resolve-job';
import { startGather, type StartGatherDeps } from '../../application/start-gather';
import { startBuild } from '../../application/start-build';
import { type PortalWorld, startExplore } from '../../application/explore';
import { startProspect } from '../../application/prospect';
import type { ProspectRules } from '../../domain/prospect';
import { startTerraform } from '../../application/terraform';
import { startEnterDungeon, startLeaveDungeon } from '../../application/dungeon';
import type { DungeonRules } from '../../domain/dungeon';
import type { Terraform } from '../../domain/terraform';
import { startCraft } from '../../application/start-craft';
import { withCarryCapacity } from '../../application/carry';
import { huntOptions, startHunt } from '../../application/start-hunt';
import { startMove } from '../../application/start-move';
import { attackCharacter } from '../../application/pvp';
import { auctionHere, bidLand } from '../../application/land-auction';
import { eat } from '../../application/eat';
import { abandonHex, claimHex } from '../../application/territory';
import { attackControlTower, buildControlTower, declareWar, listClanWars } from '../../application/war';
import { repairStructure, strikeStructure } from '../../application/siege';
import { SIEGE, type SiegeLayer } from '../../domain/siege';
import type { FaunaWorld } from '../fauna/fauna-world';
import { registerChestRoutes } from './chest-routes';
import { registerCityRoutes } from './city-routes';
import { registerChatRoutes } from './chat-routes';
import { registerSocialRoutes } from './social-routes';
import { registerContractRoutes } from './contract-routes';
import { registerQuestRoutes } from './quest-routes';
import type { CharacterTemplate } from '../../domain/content';
import { SUCCESS_CHANCE } from '../../domain/craft';
import type { StructureContent } from '../../domain/build';
import { type CombatContent, movementRules, objectRules, type WorkbenchRule } from '../../domain/game-content';
import type { Quality } from '../../domain/quality';
import type { Axial } from '../../domain/hex';
import { type FoodValue, NOURISHMENT } from '../../domain/nourishment';
import type { LodScale } from '../../domain/lod';
import type { Level } from '../../domain/walk';
import { statusForReason } from './errors';
import { attackTowerBody, buildBody, eatBody, equipBody, landBidBody, characterParams, claimTerritoryBody, craftBody, createCharacterBody, declareWarBody, gatherBody, exploreBody, huntBody, lodMapQuery, marketParams, prospectBody, pvpAttackBody, moveBody, siegeRepairBody, siegeStrikeBody, skillLockBody, skillParams, tradeBody, viewportQuery } from './schemas';
import { requireSession } from './session';

/**
 * Personagem de outro jogador responde como inexistente (404), não 403: o 403 confirmaria que o id existe
 * (rito tático RT01, achado S-06).
 */
function denied(reply: FastifyReply, reason: string): FastifyReply {
  const error = reason === 'FORBIDDEN' ? 'CHARACTER_NOT_FOUND' : reason;
  return reply.code(statusForReason(error)).send({ error });
}

export interface CharacterRouteDeps {
  /** O que se come e o que cada comida faz (spec 069). */
  readonly foods?: ReadonlyMap<string, FoodValue>;
  readonly game: StartGatherDeps & ResolveJobDeps;
  readonly accounts: AccountDeps;
  readonly template: CharacterTemplate;
  /** Skills de ataque e defesa da caçada (spec 006 Q3), do conteúdo. */
  readonly combat: CombatContent;
  readonly queries: GameQueries;
  readonly moveTimeMs: number;
  /** Descer ou subir por uma entrada de caverna (spec 009 Q5). */
  readonly climbTimeMs: number;
  /** Biomas do conteúdo: catálogo do cliente e regras de movimento (spec 002 FR-007; spec 003). */
  readonly biomes: readonly CatalogBiome[];
  /** Objetos do conteúdo: catálogo do cliente e bloqueio do passo (spec 008 FR-008, FR-010). */
  readonly objects: readonly CatalogObject[];
  /** O que se constrói (spec 011 FR-001) e a bancada (FR-005), do conteúdo. */
  readonly structures?: readonly StructureContent[];
  readonly workbench?: WorkbenchRule;
  /** Cascos das embarcações (spec 070), para o catálogo. */
  readonly vessels?: readonly VesselKind[];
  /** Mapa das viagens longas (spec 071); sem ele, anda-se até 40 m por vez. */
  readonly chart?: Chart;
  /** Portais vagantes (spec 014), do conteúdo; sem eles, o mundo não tem portais. */
  readonly portals?: PortalWorld;
  /** Prospecção (spec 015), do conteúdo. */
  readonly prospecting?: ProspectRules;
  /** Terraformação (spec 017). */
  readonly terraforming?: readonly Terraform[];
  /** Masmorras (spec 018). */
  readonly dungeons?: DungeonRules;
  /** Moeda e mercadores (spec 020). */
  readonly economy?: EconomyRules;
  /** Montarias e veículos (spec 027). */
  readonly transports?: ReadonlyMap<string, TransportSpec>;
  /** Fauna viva em memória por região ativa (spec 042). */
  readonly fauna?: FaunaWorld;
  readonly isPlayerOnline?: (playerId: string) => boolean;
}

type CharacterParams = { characterId: string };

/** Custos que o servidor cobra, para o cliente mostrar o mesmo número no botão (DEC-132). */
function gameCosts() {
  return {
    landClaim: TERRITORY.claimCost,
    landTax: TERRITORY.taxBase,
    controlTower: WAR.towerBuildCost,
    cityFound: CITY.foundCost,
    mayorFee: CITY.mayorFee,
    warDeclare: WAR.declareCost,
    clanFound: DEFAULT_CLAN_RULES.foundCost,
  };
}

export function registerCharacterRoutes(app: FastifyInstance, deps: CharacterRouteDeps): void {
  const rules = movementRules(deps.biomes);
  const objects = objectRules(deps.objects);
  // Catálogo é público (nomes, regras de coleta, movimento e criação), sem dados de jogadores.
  const craftRules = { successChance: SUCCESS_CHANCE };
  const foods = deps.foods ?? new Map<string, FoodValue>();
  const nourishment = { speed: NOURISHMENT.speed, foods: Object.fromEntries(foods) };
  app.get('/v1/catalog', async (_request, reply) => reply.send({ ...(await deps.queries.catalog()), biomes: deps.biomes, objects: deps.objects, moveTimeMs: deps.moveTimeMs, climbTimeMs: deps.climbTimeMs, craftRules, structures: deps.structures ?? [], vessels: deps.vessels ?? [], siege: { faceHealth: SIEGE.faceHealth, toolDamage: SIEGE.toolDamage }, costs: gameCosts(), nourishment, vitals: { runFactor: VITALS.runFactor, runCost: VITALS.runCost }, gearQuality: COMBAT_QUALITY, transports: [...(deps.transports?.values() ?? [])], ...(deps.workbench ? { workbench: deps.workbench } : {}), ...portalCatalog(deps.portals), ...(deps.prospecting ? { prospecting: prospectCatalog(deps.prospecting) } : {}), ...(deps.terraforming ? { terraforming: terraformCatalog(deps.terraforming) } : {}), ...(deps.dungeons ? { dungeons: { kinds: deps.dungeons.kinds, enterMs: deps.dungeons.enterMs, ttlMs: deps.dungeons.ttlMs, exitObject: deps.dungeons.exitObject } } : {}), ...(deps.economy ? { economy: deps.economy } : {}) }));
  const structures = new Map((deps.structures ?? []).map((x) => [x.id, x]));
  // a capacidade soma o transporte em toda ação que acrescenta itens (spec 055 FR-002)
  const carryGame = deps.transports ? { ...deps.game, transports: deps.transports } : deps.game;
  const craftDeps = deps.workbench ? { ...carryGame, workbench: deps.workbench } : carryGame;

  app.get('/v1/characters', async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    return reply.send({ characters: await listMyCharacters(deps.queries, session.playerId) });
  });

  app.get<{ Params: CharacterParams }>('/v1/characters/:characterId', { schema: { params: characterParams } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await viewCharacter(deps.queries, session.playerId, request.params.characterId, deps.game.clock.now());
    if (!result.ok) return denied(reply, result.reason);
    const { playerId: _owner, ...character } = result.character;
    // a tela mostra a mesma capacidade que o servidor usa (spec 055 FR-004)
    return reply.send(withCarryCapacity(character, deps.transports));
  });

  app.get<{ Params: CharacterParams; Querystring: { radius?: string } }>(
    '/v1/characters/:characterId/viewport',
    { schema: { params: characterParams, querystring: viewportQuery } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const input = { playerId: session.playerId, characterId: request.params.characterId };
      const portals = deps.portals ? { portals: deps.portals, now: () => deps.game.clock.now() } : undefined;
      const result = await viewport(deps.queries, request.query.radius === undefined ? input : { ...input, radius: Number(request.query.radius) }, portals);
      if (!result.ok) return denied(reply, result.reason);
      const { ok: _ok, ...body } = result;
      if (!deps.fauna) return reply.send(body);
      const players = [body.center, ...body.characters.map((c) => c.position)];
      const fauna = deps.fauna.observeViewport({
        center: body.center,
        radius: body.radius,
        level: body.level,
        tiles: body.tiles,
        players,
        now: deps.game.clock.now(),
      });
      return reply.send({ ...body, fauna });
    },
  );

  app.get<{ Params: CharacterParams; Querystring: { scale: LodScale } }>(
    '/v1/characters/:characterId/map',
    { schema: { params: characterParams, querystring: lodMapQuery } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const result = await lodMap(deps.queries, { playerId: session.playerId, characterId: request.params.characterId, scale: request.query.scale }, deps.portals ? { portals: deps.portals } : undefined);
      if (!result.ok) return denied(reply, result.reason);
      const { ok: _ok, ...body } = result;
      return reply.send(body);
    },
  );

  app.post<{ Body: { name: string } }>('/v1/characters', { schema: { body: createCharacterBody } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await createCharacter({ uow: deps.game.uow, ids: deps.game.ids, template: deps.template, ...(deps.isPlayerOnline ? { isPlayerOnline: deps.isPlayerOnline } : {}) }, { playerId: session.playerId, name: request.body.name });
    if (!result.ok) return denied(reply, result.reason);
    return reply.code(201).send({ characterId: result.characterId });
  });

  app.post<{ Params: CharacterParams; Body: { resourceId: string; target: Axial } }>(
    '/v1/characters/:characterId/actions/gather',
    { schema: { params: characterParams, body: gatherBody } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const result = await startGather(carryGame, { playerId: session.playerId, characterId: request.params.characterId, ...request.body });
      if (!result.ok) return denied(reply, result.reason);
      return reply.code(202).send({ jobId: result.jobId, completesAt: result.completesAt });
    },
  );

  app.post<{ Params: CharacterParams }>('/v1/characters/:characterId/actions/stop', { schema: { params: characterParams } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await stopAuto({ uow: deps.game.uow }, { playerId: session.playerId, characterId: request.params.characterId });
    return result.ok ? reply.send({}) : denied(reply, result.reason);
  });

  app.post<{ Params: CharacterParams; Body: { itemId: string; quality: Quality } }>('/v1/characters/:characterId/eat', { schema: { params: characterParams, body: eatBody } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await eat({ uow: deps.game.uow, clock: deps.game.clock, foods }, { playerId: session.playerId, characterId: request.params.characterId, ...request.body });
    return result.ok ? reply.send({ health: result.health, fedUntil: result.fedUntil }) : denied(reply, result.reason);
  });

  app.post<{ Params: CharacterParams; Body: { recipeId: string } }>(
    '/v1/characters/:characterId/actions/craft',
    { schema: { params: characterParams, body: craftBody } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const result = await startCraft(craftDeps, { playerId: session.playerId, characterId: request.params.characterId, recipeId: request.body.recipeId });
      if (!result.ok) return denied(reply, result.reason);
      return reply.code(202).send({ jobId: result.jobId, completesAt: result.completesAt });
    },
  );

  app.post<{ Params: CharacterParams; Body: { structureId: string; target: Axial; mask?: number; dismantle?: boolean } }>(
    '/v1/characters/:characterId/actions/build',
    { schema: { params: characterParams, body: buildBody } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const input = {
        playerId: session.playerId,
        characterId: request.params.characterId,
        structureId: request.body.structureId,
        target: request.body.target,
        ...(request.body.mask !== undefined ? { mask: request.body.mask } : {}),
        ...(request.body.dismantle ? { dismantle: true } : {}),
      };
      const result = await startBuild({ ...deps.game, structures, biomes: rules, objects }, input);
      if (!result.ok) return denied(reply, result.reason);
      return reply.code(202).send({ jobId: result.jobId, completesAt: result.completesAt });
    },
  );

  app.post<{ Params: CharacterParams; Body: { target: Axial } }>(
    '/v1/characters/:characterId/actions/prospect',
    { schema: { params: characterParams, body: prospectBody } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const input = { playerId: session.playerId, characterId: request.params.characterId, target: request.body.target };
      const result = await startProspect({ ...deps.game, ...(deps.prospecting ? { prospecting: deps.prospecting } : {}) }, input);
      if (!result.ok) return denied(reply, result.reason);
      return reply.code(202).send({ jobId: result.jobId, completesAt: result.completesAt });
    },
  );

  // masmorras (spec 018 FR-007): entrar por um portal; sair, sem corpo, na saída
  const dungeonDeps = () => ({ ...deps.game, ...(deps.portals ? { portals: deps.portals } : {}), ...(deps.dungeons ? { dungeons: deps.dungeons } : {}) });
  app.post<{ Params: CharacterParams; Body: { portalId: string } }>('/v1/characters/:characterId/actions/enter-dungeon', { schema: { params: characterParams, body: exploreBody } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await startEnterDungeon(dungeonDeps(), { playerId: session.playerId, characterId: request.params.characterId, portalId: request.body.portalId });
    if (!result.ok) return denied(reply, result.reason);
    return reply.code(202).send({ jobId: result.jobId, completesAt: result.completesAt });
  });
  app.post<{ Params: CharacterParams }>('/v1/characters/:characterId/actions/leave-dungeon', { schema: { params: characterParams } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await startLeaveDungeon(dungeonDeps(), { playerId: session.playerId, characterId: request.params.characterId });
    if (!result.ok) return denied(reply, result.reason);
    return reply.code(202).send({ jobId: result.jobId, completesAt: result.completesAt });
  });

  // negociar com um mercador (spec 020 FR-004)
  app.post<{ Params: CharacterParams; Body: TradeRequest }>('/v1/characters/:characterId/actions/trade', { schema: { params: characterParams, body: tradeBody } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const input = { ...request.body, playerId: session.playerId, characterId: request.params.characterId };
    const result = await startTrade({ ...deps.game, ...(deps.economy ? { economy: deps.economy } : {}), ...(deps.transports ? { transports: deps.transports } : {}) }, input);
    if (!result.ok) return denied(reply, result.reason);
    return reply.code(202).send({ jobId: result.jobId, completesAt: result.completesAt });
  });

  // terraformar o próprio hexágono (spec 017 FR-004): sem corpo, o alvo é a posição do personagem
  app.post<{ Params: CharacterParams }>('/v1/characters/:characterId/actions/terraform', { schema: { params: characterParams } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const input = { playerId: session.playerId, characterId: request.params.characterId };
    const result = await startTerraform({ ...deps.game, ...(deps.terraforming ? { terraforming: deps.terraforming } : {}) }, input);
    if (!result.ok) return denied(reply, result.reason);
    return reply.code(202).send({ jobId: result.jobId, completesAt: result.completesAt });
  });

  app.post<{ Params: CharacterParams; Body: { portalId: string } }>(
    '/v1/characters/:characterId/actions/explore',
    { schema: { params: characterParams, body: exploreBody } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const input = { playerId: session.playerId, characterId: request.params.characterId, portalId: request.body.portalId };
      const result = await startExplore({ ...carryGame, portals: deps.portals ?? NO_PORTALS }, input);
      if (!result.ok) return denied(reply, result.reason);
      return reply.code(202).send({ jobId: result.jobId, completesAt: result.completesAt });
    },
  );

  app.post<{ Params: CharacterParams; Body: { creatureId: string; spellId?: string; mitigationItemId?: string } }>(
    '/v1/characters/:characterId/actions/hunt',
    { schema: { params: characterParams, body: huntBody } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const input = {
        playerId: session.playerId,
        characterId: request.params.characterId,
        creatureId: request.body.creatureId,
        ...(request.body.spellId ? { spellId: request.body.spellId } : {}),
        ...(request.body.mitigationItemId ? { mitigationItemId: request.body.mitigationItemId } : {}),
      };
      const result = await startHunt({ ...carryGame, combat: deps.combat }, input);
      if (!result.ok) return denied(reply, result.reason);
      return reply.code(202).send({ jobId: result.jobId, completesAt: result.completesAt });
    },
  );

  // Opções de caça do hexágono onde o personagem está, com a faixa de risco (spec 006 FR-013, Q11).
  app.get<{ Params: CharacterParams }>('/v1/characters/:characterId/hunts', { schema: { params: characterParams } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await huntOptions({ ...carryGame, combat: deps.combat }, { playerId: session.playerId, characterId: request.params.characterId });
    if (!result.ok) return denied(reply, result.reason);
    return reply.send({ biome: result.biome, habitat: result.habitat, creatures: result.creatures, healthReadyAt: result.healthReadyAt });
  });

  app.post<{ Params: CharacterParams; Body: { target: Axial; level?: Level; run?: boolean } }>(
    '/v1/characters/:characterId/actions/move',
    { schema: { params: characterParams, body: moveBody } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const walk = { moveTimeMs: deps.moveTimeMs, climbTimeMs: deps.climbTimeMs, biomes: rules, objects, ...(deps.transports ? { transports: deps.transports } : {}), ...(deps.chart ? { chart: deps.chart } : {}) };
      const { target, level, run } = request.body;
      const input = { playerId: session.playerId, characterId: request.params.characterId, target, ...(level === undefined ? {} : { level }), ...(run ? { run } : {}) };
      const result = await startMove({ ...deps.game, ...walk }, input);
      if (!result.ok) return denied(reply, result.reason);
      return reply.code(202).send({ jobId: result.jobId, completesAt: result.completesAt, arrivesAt: result.arrivesAt });
    },
  );

  app.put<{ Params: CharacterParams & { skillId: string }; Body: { isLocked: boolean } }>(
    '/v1/characters/:characterId/skills/:skillId/lock',
    { schema: { params: skillParams, body: skillLockBody } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const { characterId, skillId } = request.params;
      const result = await toggleSkillLock({ uow: deps.game.uow }, { playerId: session.playerId, characterId, skillId, isLocked: request.body.isLocked });
      if (!result.ok) return denied(reply, result.reason);
      return reply.code(204).send();
    },
  );
  registerMarketRoutes(app, deps);
  registerPvpRoutes(app, deps);
  registerTerritoryRoutes(app, deps);
  registerWarRoutes(app, deps);
  registerCityRoutes(app, deps);
  registerChestRoutes(app, deps);
  registerVesselRoutes(app, deps);
  registerEquipRoute(app, deps);
  registerChatRoutes(app, deps);
  registerSocialRoutes(app, deps);
  registerContractRoutes(app, deps);
  registerQuestRoutes(app, { accounts: deps.accounts, quests: () => ({ uow: deps.game.uow, clock: deps.game.clock, ids: deps.game.ids, ...(deps.economy ? { economy: deps.economy } : {}), ...(deps.transports ? { transports: deps.transports } : {}) }) });
}

/** Equipar, esvaziar o lugar ou voltar ao automático (spec 075 FR-003). */
function registerEquipRoute(app: FastifyInstance, deps: CharacterRouteDeps): void {
  app.post<{ Params: CharacterParams; Body: { slot: EquipSlot; item?: GearRef | null } }>('/v1/characters/:characterId/equipment', { schema: { params: characterParams, body: equipBody } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await equip({ uow: deps.game.uow, ...(deps.transports ? { transports: deps.transports } : {}) }, { playerId: session.playerId, characterId: request.params.characterId, ...request.body });
    return result.ok ? reply.send({ loadout: result.loadout }) : denied(reply, result.reason);
  });
}

/** Guerra de clãs e Torres de Controle (spec 031 FR-004; Manifesto IV 4.3). */
function registerWarRoutes(app: FastifyInstance, deps: CharacterRouteDeps): void {
  const wDeps = () => ({ uow: deps.game.uow, clock: deps.game.clock, ids: deps.game.ids });
  app.get<{ Params: CharacterParams }>('/v1/characters/:characterId/war', { schema: { params: characterParams } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await listClanWars(wDeps(), { playerId: session.playerId, characterId: request.params.characterId });
    if (!result.ok) return denied(reply, result.reason);
    return reply.send({ wars: result.wars });
  });
  app.post<{ Params: CharacterParams; Body: { targetClanId: string } }>('/v1/characters/:characterId/war/declare', { schema: { params: characterParams, body: declareWarBody } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await declareWar(wDeps(), { playerId: session.playerId, characterId: request.params.characterId, targetClanId: request.body.targetClanId });
    if (!result.ok) return denied(reply, result.reason);
    return reply.code(201).send(result.war);
  });
  app.post<{ Params: CharacterParams }>('/v1/characters/:characterId/war/tower', { schema: { params: characterParams } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await buildControlTower(wDeps(), { playerId: session.playerId, characterId: request.params.characterId });
    if (!result.ok) return denied(reply, result.reason);
    return reply.code(201).send(result.tower);
  });
  app.post<{ Params: CharacterParams; Body: { target: Axial } }>('/v1/characters/:characterId/war/attack-tower', { schema: { params: characterParams, body: attackTowerBody } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await attackControlTower(wDeps(), { playerId: session.playerId, characterId: request.params.characterId, target: request.body.target });
    if (!result.ok) return denied(reply, result.reason);
    const { ok: _ok, ...body } = result;
    return reply.send(body);
  });
  registerSiegeRoutes(app, deps);
}

/** Cerco (spec 057 FR-003, FR-004; DEC-120): golpear e reparar paredes e portões. */
function registerSiegeRoutes(app: FastifyInstance, deps: CharacterRouteDeps): void {
  const sDeps = { uow: deps.game.uow, clock: deps.game.clock, structures: new Map((deps.structures ?? []).map((x) => [x.id, x])) };
  app.post<{ Params: CharacterParams; Body: { target: Axial; layer: SiegeLayer; edge: number } }>('/v1/characters/:characterId/siege/strike', { schema: { params: characterParams, body: siegeStrikeBody } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await strikeStructure(sDeps, { playerId: session.playerId, characterId: request.params.characterId, ...request.body });
    if (!result.ok) return denied(reply, result.reason);
    const { ok: _ok, ...body } = result;
    return reply.send(body);
  });
  app.post<{ Params: CharacterParams; Body: { target: Axial; layer: SiegeLayer } }>('/v1/characters/:characterId/siege/repair', { schema: { params: characterParams, body: siegeRepairBody } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await repairStructure(sDeps, { playerId: session.playerId, characterId: request.params.characterId, ...request.body });
    if (!result.ok) return denied(reply, result.reason);
    return reply.send({ consumed: result.consumed });
  });
}

/** Posse de hexágono (spec 030 FR-004; Manifesto IV 4.1). */
function registerTerritoryRoutes(app: FastifyInstance, deps: CharacterRouteDeps): void {
  const biomes = movementRules(deps.biomes);
  const tDeps = () => ({ uow: deps.game.uow, clock: deps.game.clock, ids: deps.game.ids, biomes, spawn: deps.template.spawn });
  app.post<{ Params: CharacterParams; Body?: { forClan?: boolean } }>(
    '/v1/characters/:characterId/territory/claim',
    { schema: { params: characterParams, body: claimTerritoryBody } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const result = await claimHex(tDeps(), { playerId: session.playerId, characterId: request.params.characterId, forClan: Boolean(request.body?.forClan) });
      if (!result.ok) return denied(reply, result.reason);
      return reply.send({ owner: result.owner, cost: result.cost });
    },
  );
  // leilão da terra em zona segura (spec 067; Manifesto IV 4.1)
  app.get<{ Params: CharacterParams }>('/v1/characters/:characterId/territory/auction', { schema: { params: characterParams } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await auctionHere(tDeps(), { playerId: session.playerId, characterId: request.params.characterId });
    return result.ok ? reply.send({ auction: result.auction }) : denied(reply, result.reason);
  });
  app.post<{ Params: CharacterParams; Body: { amount: number } }>('/v1/characters/:characterId/territory/bid', { schema: { params: characterParams, body: landBidBody } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await bidLand(tDeps(), { playerId: session.playerId, characterId: request.params.characterId, amount: request.body.amount });
    return result.ok ? reply.send({ amount: result.amount, endsAt: result.endsAt }) : denied(reply, result.reason);
  });
  app.post<{ Params: CharacterParams }>(
    '/v1/characters/:characterId/territory/abandon',
    { schema: { params: characterParams } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const result = await abandonHex(tDeps(), { playerId: session.playerId, characterId: request.params.characterId });
      if (!result.ok) return denied(reply, result.reason);
      return reply.code(204).send();
    },
  );
}

/** Ataque PvP direto em tempo real (spec 029 FR-006; Manifesto IV Art. 1). */
function registerPvpRoutes(app: FastifyInstance, deps: CharacterRouteDeps): void {
  app.post<{ Params: CharacterParams; Body: { targetCharacterId: string } }>(
    '/v1/characters/:characterId/pvp/attack',
    { schema: { params: characterParams, body: pvpAttackBody } },
    async (request, reply) => {
      const session = await requireSession(deps.accounts, request, reply);
      if (!session) return reply;
      const result = await attackCharacter(
        { uow: deps.game.uow, clock: deps.game.clock, ids: deps.game.ids, rng: deps.game.rng, combat: deps.combat, spawn: deps.template.spawn, ...(deps.game.vessels ? { vessels: deps.game.vessels } : {}) },
        { playerId: session.playerId, characterId: request.params.characterId, targetCharacterId: request.body.targetCharacterId },
      );
      if (!result.ok) return denied(reply, result.reason);
      const { ok: _ok, ...body } = result;
      return reply.send(body);
    },
  );
}

/** Cotações locais de mercados regionais (spec 023 FR-004, SC-002): só responde com o personagem no local. */
function registerMarketRoutes(app: FastifyInstance, deps: CharacterRouteDeps): void {
  app.get<{ Params: { characterId: string; merchantId: string } }>('/v1/characters/:characterId/markets/:merchantId', { schema: { params: marketParams } }, async (request, reply) => {
    const session = await requireSession(deps.accounts, request, reply);
    if (!session) return reply;
    const result = await viewMarketQuotes(deps.queries, deps.economy, { playerId: session.playerId, characterId: request.params.characterId, merchantId: request.params.merchantId }, deps.game.clock.now());
    if (!result.ok) return denied(reply, result.reason);
    return reply.send(result.market);
  });
}

/** Sem regras de portal: nenhuma célula tem lugar. */
const NO_PORTALS: PortalWorld = {
  rules: { density: 0, legMs: 1, exploreMs: 1, revisitMs: 1, wildMax: 0, landMin: 1, traces: { objects: [], biomes: [] }, kinds: [] },
  isLand: () => false,
};

/** O que o cliente precisa dos portais: a duração da exploração e os nomes dos tipos (o loot fica no servidor). */
function portalCatalog(world: PortalWorld | undefined) {
  if (!world) return {};
  return { portals: { exploreMs: world.rules.exploreMs, kinds: world.rules.kinds.map(({ id, name }) => ({ id, name })) } };
}

/** O que o cliente precisa para o menu: o objeto, o tempo base, a ferramenta e a skill (a chance fica no servidor). */
function prospectCatalog(rules: ProspectRules) {
  const { object, timeMs, requiredToolTag, skillId } = rules;
  return { object, timeMs, requiredToolTag, skillId };
}

/** O menu precisa do nome, dos chãos, do custo, do tempo base, dos passos e da skill (spec 017 FR-004). */
function terraformCatalog(list: readonly Terraform[]) {
  return list.map(({ id, name, from, to, inputs, steps, timeMs, skillId }) => ({ id, name, from, to, inputs, steps, timeMs, skillId }));
}
