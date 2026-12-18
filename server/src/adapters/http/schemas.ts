/**
 * Esquemas JSON da fronteira HTTP. `additionalProperties: false` + coerção desligada (server.ts):
 * nada que não esteja no contrato chega aos casos de uso (OWASP ASVS V5.1).
 */

const COORD = { type: 'integer', minimum: -1_000_000, maximum: 1_000_000 } as const;
const ID = { type: 'string', minLength: 1, maxLength: 64, pattern: '^[A-Za-z0-9_-]+$' } as const;

export const credentialsBody = {
  type: 'object',
  additionalProperties: false,
  required: ['email', 'password'],
  properties: {
    email: { type: 'string', minLength: 3, maxLength: 255 },
    password: { type: 'string', minLength: 1, maxLength: 512 },
  },
} as const;

export const eraseAccountBody = {
  type: 'object',
  additionalProperties: false,
  required: ['password'],
  properties: { password: { type: 'string', minLength: 1, maxLength: 512 } },
} as const;

export const createCharacterBody = {
  type: 'object',
  additionalProperties: false,
  required: ['name'],
  properties: { name: { type: 'string', minLength: 1, maxLength: 100 } },
} as const;

export const gatherBody = {
  type: 'object',
  additionalProperties: false,
  required: ['resourceId', 'target'],
  properties: {
    resourceId: ID,
    target: { type: 'object', additionalProperties: false, required: ['q', 'r'], properties: { q: COORD, r: COORD } },
    mode: { type: 'string', enum: ['repeat', 'roam'] },
  },
} as const;

/** Comer uma unidade (spec 069). */
export const eatBody = {
  type: 'object',
  additionalProperties: false,
  required: ['itemId', 'quality'],
  properties: { itemId: ID, quality: { type: 'string', enum: ['COMMON', 'EXCELLENT', 'MASTERWORK'] } },
} as const;

export const buildBody = {
  type: 'object',
  additionalProperties: false,
  required: ['structureId', 'target'],
  properties: {
    structureId: ID,
    target: { type: 'object', additionalProperties: false, required: ['q', 'r'], properties: { q: COORD, r: COORD } },
    mask: { type: 'integer', minimum: 1, maximum: 63 },
    /** Desmontar os bits de `mask` (spec 049 FR-002). */
    dismantle: { type: 'boolean' },
  },
} as const;

export const craftBody = {
  type: 'object',
  additionalProperties: false,
  required: ['recipeId'],
  properties: { recipeId: ID },
} as const;

export const huntBody = {
  type: 'object',
  additionalProperties: false,
  required: ['creatureId'],
  properties: { creatureId: ID, spellId: ID, mitigationItemId: ID },
} as const;

export const moveBody = {
  type: 'object',
  additionalProperties: false,
  required: ['target'],
  properties: {
    target: { type: 'object', additionalProperties: false, required: ['q', 'r'], properties: { q: COORD, r: COORD } },
    // 0 superfície, −1 caverna (spec 009 FR-001)
    level: { type: 'integer', enum: [0, -1] },
    /** Correr enquanto houver vigor (spec 073). */
    run: { type: 'boolean' },
  },
} as const;

export const skillLockBody = {
  type: 'object',
  additionalProperties: false,
  required: ['isLocked'],
  properties: { isLocked: { type: 'boolean' } },
} as const;

export const characterParams = {
  type: 'object',
  additionalProperties: false,
  required: ['characterId'],
  properties: { characterId: ID },
} as const;

export const viewportQuery = {
  type: 'object',
  additionalProperties: false,
  // Query string é sempre texto e a coerção global está desligada: padrão estrito 0–20, conversão explícita na rota.
  properties: { radius: { type: 'string', pattern: '^(?:[0-9]|1[0-9]|20)$' } },
} as const;

/** Prospectar uma Rocha (spec 015 FR-003). */
export const prospectBody = {
  type: 'object',
  additionalProperties: false,
  required: ['target'],
  properties: { target: { type: 'object', additionalProperties: false, required: ['q', 'r'], properties: { q: COORD, r: COORD } } },
} as const;

/** Ataque PvP direto (spec 029 FR-006). */
export const pvpAttackBody = {
  type: 'object',
  additionalProperties: false,
  required: ['targetCharacterId'],
  properties: { targetCharacterId: { type: 'string', minLength: 1, maxLength: 64 } },
} as const;

/** Reivindicar hexágono (spec 030 FR-004). */
export const claimTerritoryBody = {
  type: 'object',
  additionalProperties: false,
  properties: { forClan: { type: 'boolean' } },
} as const;

/** Lance no leilão da terra em que o personagem está (spec 067). */
export const landBidBody = {
  type: 'object',
  additionalProperties: false,
  required: ['amount'],
  properties: { amount: { type: 'integer', minimum: 1, maximum: 1_000_000_000 } },
} as const;

/** Declarar guerra a outro clã (spec 031 FR-004). */
export const declareWarBody = {
  type: 'object',
  additionalProperties: false,
  required: ['targetClanId'],
  properties: { targetClanId: { type: 'string', minLength: 1, maxLength: 64 } },
} as const;

/** Atacar Torre de Controle inimiga (spec 031 FR-004). */
export const attackTowerBody = {
  type: 'object',
  additionalProperties: false,
  required: ['target'],
  properties: { target: { type: 'object', additionalProperties: false, required: ['q', 'r'], properties: { q: COORD, r: COORD } } },
} as const;

/** Cerco (spec 057 FR-003, FR-004): a camada e, no golpe, a face (0..5) do hexágono alvo. */
const SIEGE_TARGET = { type: 'object', additionalProperties: false, required: ['q', 'r'], properties: { q: COORD, r: COORD } } as const;
export const siegeStrikeBody = {
  type: 'object',
  additionalProperties: false,
  required: ['target', 'layer', 'edge'],
  properties: { target: SIEGE_TARGET, layer: { type: 'string', enum: ['wall', 'gate'] }, edge: { type: 'integer', minimum: 0, maximum: 5 } },
} as const;
export const siegeRepairBody = {
  type: 'object',
  additionalProperties: false,
  required: ['target', 'layer'],
  properties: { target: SIEGE_TARGET, layer: { type: 'string', enum: ['wall', 'gate'] } },
} as const;

/** Fundar cidade (spec 032 FR-004). */
export const foundCityBody = {
  type: 'object',
  additionalProperties: false,
  required: ['name'],
  properties: { name: { type: 'string', minLength: 1, maxLength: 40 } },
} as const;

/** Votar para Prefeito (spec 032 FR-004). */
export const cityVoteBody = {
  type: 'object',
  additionalProperties: false,
  required: ['candidateId'],
  properties: { candidateId: { type: 'string', minLength: 1, maxLength: 64 } },
} as const;

/** Política do Prefeito: taxas 0–25% e Santuário (spec 032 FR-004). */
export const cityPolicyBody = {
  type: 'object',
  additionalProperties: false,
  required: ['landTaxPct', 'marketTaxPct', 'sanctuary'],
  properties: {
    landTaxPct: { type: 'integer', minimum: 0, maximum: 25 },
    marketTaxPct: { type: 'integer', minimum: 0, maximum: 25 },
    importTaxPct: { type: 'integer', minimum: 0, maximum: 25 },
    sanctuary: { type: 'boolean' },
  },
} as const;

/** Publicar ordem de venda P2P (spec 033 FR-004). */
export const postOrderBody = {
  type: 'object',
  additionalProperties: false,
  required: ['itemId', 'quality', 'quantity', 'unitPrice'],
  properties: {
    itemId: { type: 'string', minLength: 1, maxLength: 50 },
    quality: { type: 'string', enum: ['CRUDE', 'COMMON', 'GOOD', 'EXCELLENT', 'MASTERWORK'] },
    quantity: { type: 'integer', minimum: 1, maximum: 10000 },
    unitPrice: { type: 'integer', minimum: 1, maximum: 1000000 },
  },
} as const;

/** Comprar de ordem P2P (spec 033 FR-004). */
export const buyOrderBody = {
  type: 'object',
  additionalProperties: false,
  required: ['quantity'],
  properties: { quantity: { type: 'integer', minimum: 1, maximum: 10000 } },
} as const;

/** Consulta do chat Social (spec 034 FR-004). */
export const chatQuery = {
  type: 'object',
  additionalProperties: false,
  properties: { channel: { type: 'string', enum: ['local', 'clan'] } },
} as const;

/** Envio de mensagem no chat Social (spec 034 FR-004). */
/** Correio e amigos (spec 076): a carta, o nome do outro e os ids nas rotas. */
export const letterBody = {
  type: 'object',
  additionalProperties: false,
  required: ['to', 'subject', 'body'],
  properties: { to: { type: 'string', minLength: 1, maxLength: 50 }, subject: { type: 'string', minLength: 1, maxLength: 120 }, body: { type: 'string', minLength: 1, maxLength: 2000 } },
} as const;

/** Contratos (spec 077): o id é `relicário_período_vaga`. */
export const contractParams = {
  type: 'object',
  required: ['characterId', 'contractId'],
  properties: { characterId: ID, contractId: { type: 'string', minLength: 5, maxLength: 80, pattern: '^[a-z0-9-]+_[0-9]{1,9}_[0-9]{1,3}$' } },
} as const;

export const deliverBody = { type: 'object', additionalProperties: false, required: ['quantity'], properties: { quantity: { type: 'integer', minimum: 1, maximum: 1000 } } } as const;

export { dialogEditBody, dialogParams, dialogPlayParams, questEditBody, questParams, questPlayParams, talkBody } from './quest-schemas';

export const nameBody = { type: 'object', additionalProperties: false, required: ['name'], properties: { name: { type: 'string', minLength: 1, maxLength: 50 } } } as const;

export const letterParams = {
  type: 'object',
  required: ['characterId', 'letterId'],
  properties: { characterId: ID, letterId: { type: 'string', pattern: '^[0-9]{1,15}$' } },
} as const;

export const otherParams = {
  type: 'object',
  required: ['characterId', 'otherId'],
  properties: { characterId: ID, otherId: ID },
} as const;

export const sendChatBody = {
  type: 'object',
  additionalProperties: false,
  required: ['channel', 'body'],
  properties: {
    channel: { type: 'string', enum: ['local', 'clan'] },
    body: { type: 'string', minLength: 1, maxLength: 400 },
  },
} as const;

/** Explorar um portal (spec 014 FR-006): o id é o da célula, "P<i>.<j>". */
export const exploreBody = {
  type: 'object',
  additionalProperties: false,
  required: ['portalId'],
  properties: { portalId: { type: 'string', minLength: 1, maxLength: 40 } },
} as const;

/** Negociar com um mercador (spec 020 FR-004). */
export const tradeBody = {
  type: 'object',
  additionalProperties: false,
  required: ['merchantId', 'side', 'itemId', 'quantity'],
  properties: {
    merchantId: { type: 'string', minLength: 1, maxLength: 40 },
    side: { type: 'string', enum: ['sell', 'buy'] },
    itemId: { type: 'string', minLength: 1, maxLength: 40 },
    quantity: { type: 'integer', minimum: 1, maximum: 1000 },
  },
} as const;

/** Escala do mapa agregado (spec 012 FR-003). */
export const lodMapQuery = {
  type: 'object',
  additionalProperties: false,
  required: ['scale'],
  properties: { scale: { type: 'string', enum: ['region', 'continent'] } },
} as const;

const COORD_TEXT = { type: 'string', pattern: '^-?[0-9]{1,7}$' } as const;

export const tileParams = {
  type: 'object',
  additionalProperties: false,
  required: ['q', 'r'],
  properties: { q: COORD_TEXT, r: COORD_TEXT },
} as const;

export const adminRegionQuery = {
  type: 'object',
  additionalProperties: false,
  required: ['q', 'r'],
  properties: { q: COORD_TEXT, r: COORD_TEXT, radius: { type: 'string', pattern: '^(?:[0-9]|1[0-9]|20)$' } },
} as const;

export const tileEditBody = {
  type: 'object',
  additionalProperties: false,
  required: ['terrain', 'resources'],
  properties: {
    terrain: { type: 'string', maxLength: 30 },
    object: { type: ['string', 'null'], maxLength: 30 },
    resources: { type: 'object', maxProperties: 32, propertyNames: ID, additionalProperties: { type: 'integer' } },
  },
} as const;

export const itemParams = {
  type: 'object',
  additionalProperties: false,
  required: ['itemId'],
  properties: { itemId: ID },
} as const;

export const itemEditBody = {
  type: 'object',
  additionalProperties: false,
  required: ['name', 'type', 'weightGrams'],
  properties: {
    name: { type: 'string', maxLength: 200 },
    type: { type: 'string', maxLength: 30 },
    weightGrams: { type: 'integer' },
    toolTag: { type: 'string', maxLength: 30 },
    toolSpeed: { type: 'number' },
    weaponDamage: { type: 'number' },
    weaponAttribute: { type: 'string', maxLength: 30 },
    armorValue: { type: 'number' },
  },
} as const;

export const creatureParams = {
  type: 'object',
  additionalProperties: false,
  required: ['creatureId'],
  properties: { creatureId: ID },
} as const;

const lootEntry = {
  type: 'object',
  additionalProperties: false,
  required: ['itemId', 'chance', 'quantity'],
  properties: { itemId: ID, chance: { type: 'number' }, quantity: { type: 'integer', maximum: 1_000 } },
} as const;

export const creatureEditBody = {
  type: 'object',
  additionalProperties: false,
  required: ['name', 'biomes', 'skill', 'health', 'damage', 'attribute', 'armor', 'huntTimeMs', 'loot', 'gainChance', 'gainAmount'],
  properties: {
    name: { type: 'string', maxLength: 100 },
    biomes: { type: 'array', maxItems: 20, items: { type: 'string', maxLength: 30 } },
    skill: { type: 'integer' },
    health: { type: 'integer', maximum: 1_000_000 },
    damage: { type: 'number' },
    attribute: { type: 'number' },
    armor: { type: 'number' },
    huntTimeMs: { type: 'integer', maximum: 86_400_000 },
    loot: { type: 'array', maxItems: 20, items: lootEntry },
    gainChance: { type: 'number' },
    gainAmount: { type: 'integer' },
  },
} as const;

export const recipeParams = {
  type: 'object',
  additionalProperties: false,
  required: ['recipeId'],
  properties: { recipeId: ID },
} as const;

/** Receita do Editor (spec 005 FR-015): a forma aqui; as regras (referências, faixas, alcançabilidade) no caso de uso. */
export const recipeEditBody = {
  type: 'object',
  additionalProperties: false,
  required: ['name', 'skillId', 'difficulty', 'minSkill', 'inputs', 'outputItemId', 'outputQuantity', 'baseTimeMs', 'requiredToolTag', 'gainChance', 'gainAmount'],
  properties: {
    name: { type: 'string', maxLength: 100 },
    skillId: ID,
    difficulty: { type: 'integer' },
    minSkill: { type: 'integer' },
    inputs: { type: 'object', maxProperties: 20, propertyNames: ID, additionalProperties: { type: 'integer' } },
    outputItemId: ID,
    outputQuantity: { type: 'integer' },
    baseTimeMs: { type: 'integer', maximum: 86_400_000 },
    requiredToolTag: { anyOf: [{ type: 'null' }, { type: 'string', maxLength: 30 }] },
    gainChance: { type: 'number' },
    gainAmount: { type: 'integer' },
    station: { type: 'string', minLength: 1, maxLength: 30 },
  },
} as const;

export const auditQuery = {
  type: 'object',
  additionalProperties: false,
  properties: { limit: { type: 'string', pattern: '^[0-9]{1,3}$' } },
} as const;

export const skillParams = {
  type: 'object',
  additionalProperties: false,
  required: ['characterId', 'skillId'],
  properties: { characterId: ID, skillId: ID },
} as const;

/** Equipar (spec 075 FR-003): `item` null esvazia o lugar; ausente, volta ao automático. */
export const equipBody = {
  type: 'object',
  additionalProperties: false,
  required: ['slot'],
  properties: {
    slot: { type: 'string', enum: ['weapon', 'armor', 'mount', 'vehicle'] },
    item: { type: ['object', 'null'], additionalProperties: false, required: ['itemId', 'quality'], properties: { itemId: { type: 'string', minLength: 1, maxLength: 50 }, quality: { type: 'string', enum: ['COMMON', 'EXCELLENT', 'MASTERWORK'] } } },
  },
} as const;

export const marketParams = {
  type: 'object',
  additionalProperties: false,
  required: ['characterId', 'merchantId'],
  properties: { characterId: ID, merchantId: ID },
} as const;
