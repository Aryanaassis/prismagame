/** Esquemas das rotas de missões (spec 078): só a forma; o conteúdo quem confere é `questErrors`. */
const ID = { type: 'string', minLength: 1, maxLength: 64, pattern: '^[A-Za-z0-9_-]+$' } as const;

/** Missões (spec 078): a forma de cada peça; o conteúdo (ids, tetos) quem confere é `questErrors`. */
const QUEST_ID = { type: 'string', minLength: 3, maxLength: 40, pattern: '^[a-z0-9-]+$' } as const;
const AXIAL = { type: 'object', additionalProperties: false, required: ['q', 'r'], properties: { q: { type: 'integer' }, r: { type: 'integer' } } } as const;
const KEY = { type: 'string', minLength: 1, maxLength: 64 } as const;
const COUNT = { type: 'integer', minimum: 0, maximum: 1_000_000 } as const;
const TEXT = { type: 'string', maxLength: 1000 } as const;
const kind = (k: string, props: Record<string, unknown>) => ({ type: 'object', additionalProperties: false, required: ['kind', ...Object.keys(props).filter((p) => p !== 'text')], properties: { kind: { const: k }, ...props } });

const REWARD_ITEM = { type: 'object', additionalProperties: false, required: ['itemId', 'quantity'], properties: { itemId: KEY, quantity: COUNT } } as const;
const REWARD_SKILL = { type: 'object', additionalProperties: false, required: ['skillId', 'gain'], properties: { skillId: KEY, gain: COUNT } } as const;
const REWARDS = { type: 'object', additionalProperties: false, properties: { coins: COUNT, items: { type: 'array', maxItems: 8, items: REWARD_ITEM }, skill: REWARD_SKILL } } as const;
const OBJECTIVE = { oneOf: [kind('FETCH', { itemId: KEY, quantity: COUNT, text: TEXT }), kind('KILL', { creatureId: KEY, count: COUNT, text: TEXT }), kind('REACH', { at: AXIAL, radius: COUNT, text: TEXT }), kind('TALK', { merchantId: KEY, text: TEXT })] };
const OBJECTIVES = { type: 'array', minItems: 1, maxItems: 8, items: OBJECTIVE } as const;
const INT = { type: 'integer' } as const;
const WINDOW = { type: 'object', additionalProperties: false, required: ['from', 'to'], properties: { from: INT, to: INT } } as const;

export const questEditBody = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'intro', 'active', 'trigger', 'conditions', 'objectives', 'rewards'],
  properties: {
    title: { type: 'string', minLength: 1, maxLength: 60 },
    intro: TEXT,
    active: { type: 'boolean' },
    trigger: { oneOf: [kind('TALK', { merchantId: KEY }), kind('AREA', { at: AXIAL, radius: COUNT })] },
    conditions: { type: 'array', maxItems: 8, items: { oneOf: [kind('SKILL', { skillId: KEY, min: COUNT }), kind('QUEST', { questId: QUEST_ID })] } },
    objectives: OBJECTIVES,
    rewards: REWARDS,
    repeatMs: { type: 'integer', minimum: 0 },
    window: WINDOW,
  },
} as const;

export const questParams = { type: 'object', required: ['questId'], properties: { questId: QUEST_ID } } as const;
export const questPlayParams = { type: 'object', required: ['characterId', 'questId', 'action'], properties: { characterId: ID, questId: QUEST_ID, action: { type: 'string', enum: ['accept', 'advance', 'abandon'] } } } as const;

/** Diálogos (spec 082): a forma; o conteúdo quem confere é `dialogErrors`. */
const NODE_ID = { type: 'string', minLength: 1, maxLength: 40, pattern: '^[a-z0-9-]+$' } as const;
const ACTION = { oneOf: [kind('START_QUEST', { questId: QUEST_ID }), kind('GIVE_ITEM', { itemId: KEY, quantity: COUNT })] };
const OPTION = {
  type: 'object',
  additionalProperties: false,
  required: ['text'],
  properties: { text: { type: 'string', maxLength: 120 }, next: NODE_ID, failNext: NODE_ID, check: { type: 'object', additionalProperties: false, required: ['skillId', 'min'], properties: { skillId: KEY, min: COUNT } }, action: ACTION },
} as const;
const NODE = { type: 'object', additionalProperties: false, required: ['id', 'text', 'options'], properties: { id: NODE_ID, text: { type: 'string', maxLength: 600 }, options: { type: 'array', minItems: 1, maxItems: 6, items: OPTION } } } as const;

export const dialogEditBody = {
  type: 'object',
  additionalProperties: false,
  required: ['merchantId', 'title', 'active', 'root', 'nodes'],
  properties: { merchantId: KEY, title: { type: 'string', minLength: 1, maxLength: 60 }, active: { type: 'boolean' }, root: NODE_ID, nodes: { type: 'array', minItems: 1, maxItems: 40, items: NODE } },
} as const;
export const dialogParams = { type: 'object', required: ['dialogId'], properties: { dialogId: QUEST_ID } } as const;
export const dialogPlayParams = { type: 'object', required: ['characterId', 'dialogId'], properties: { characterId: ID, dialogId: QUEST_ID } } as const;
export const talkBody = { type: 'object', additionalProperties: false, properties: { nodeId: NODE_ID, option: { type: 'integer', minimum: 0, maximum: 5 } } } as const;
