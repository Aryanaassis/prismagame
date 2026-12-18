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
