import { QUEST, type QuestDef, type QuestWorld, missingCondition, objectiveMet, questErrors, startBlock, triggerMet } from '../../src/domain/quests';
import { ALPHA } from '../support/alpha';

const ORLA = { q: 20, r: 18 };
const base: QuestDef = {
  id: 'teste', title: 'Teste', intro: 'Olá', active: true,
  trigger: { kind: 'TALK', merchantId: 'orla' }, conditions: [],
  objectives: [{ kind: 'FETCH', itemId: 'wood', quantity: 2 }], rewards: { coins: 10 },
};
const world = (over: Partial<QuestWorld> = {}): QuestWorld => ({ position: { q: 21, r: 18 }, level: 0, skills: [{ skillId: 'woodcutting', value: 120, isLocked: false }], inventory: { wood: 3 }, merchants: new Map([['orla', ORLA]]), progress: [], now: 1000, ...over });
const refs = { items: new Set(['wood']), creatures: new Set(['wild-boar']), skills: new Set(['woodcutting']), merchants: new Set(['orla']), quests: new Set(['teste', 'antes']) };

describe('o Tear do Destino: regras (spec 078)', () => {
  it('as missões do conteúdo valem pelas regras do editor', () => {
    expect(ALPHA.quests!.length).toBeGreaterThanOrEqual(3);
  });

  it('gatilho: ao lado do Relicário ou dentro da área, só na superfície', () => {
    expect(triggerMet(base.trigger, world())).toBe(true);
    expect(triggerMet(base.trigger, world({ position: { q: 25, r: 18 } }))).toBe(false);
    expect(triggerMet(base.trigger, world({ level: -1 }))).toBe(false);
    expect(triggerMet({ kind: 'TALK', merchantId: 'sumiu' }, world())).toBe(false);
    expect(triggerMet({ kind: 'AREA', at: { q: 0, r: 0 }, radius: 40 }, world())).toBe(true);
  });

  it('condições: skill mínima e missão concluída', () => {
    const q = { ...base, conditions: [{ kind: 'SKILL' as const, skillId: 'woodcutting', min: 150 }, { kind: 'QUEST' as const, questId: 'antes' }] };
    expect(missingCondition(q, world())).toEqual(q.conditions[0]);
    expect(missingCondition(q, world({ skills: [{ skillId: 'woodcutting', value: 150, isLocked: false }] }))).toEqual(q.conditions[1]);
    const done = [{ questId: 'antes', step: 1, count: 0, startedAt: 0, completedAt: 5, timesDone: 1 }];
    expect(missingCondition(q, world({ skills: [{ skillId: 'woodcutting', value: 150, isLocked: false }], progress: done }))).toBeNull();
  });

  it('o que impede aceitar, na ordem', () => {
    const p = (completedAt: number | null, timesDone = 1) => [{ questId: 'teste', step: 0, count: 0, startedAt: 0, completedAt, timesDone }];
    expect(startBlock({ ...base, active: false }, world())).toBe('INACTIVE');
    expect(startBlock({ ...base, window: { from: 2000, to: 3000 } }, world())).toBe('OUT_OF_WINDOW');
    expect(startBlock(base, world({ progress: p(null, 0) }))).toBe('IN_PROGRESS');
    expect(startBlock(base, world({ progress: p(500) }))).toBe('ALREADY_DONE');
    expect(startBlock({ ...base, repeatMs: QUEST.minRepeatMs }, world({ progress: p(500) }))).toBe('TOO_SOON');
    expect(startBlock({ ...base, repeatMs: QUEST.minRepeatMs }, world({ progress: p(500), now: 500 + QUEST.minRepeatMs }))).toBeNull();
    expect(startBlock({ ...base, conditions: [{ kind: 'QUEST', questId: 'antes' }] }, world())).toBe('CONDITION');
    expect(startBlock(base, world({ position: { q: 0, r: 0 } }))).toBe('NOT_AT_TRIGGER');
    expect(startBlock(base, world())).toBeNull();
  });

  it('objetivos: ter o item, vitórias contadas, estar no ponto, falar com o Relicário', () => {
    expect(objectiveMet({ kind: 'FETCH', itemId: 'wood', quantity: 3 }, 0, world())).toBe(true);
    expect(objectiveMet({ kind: 'FETCH', itemId: 'wood', quantity: 4 }, 0, world())).toBe(false);
    expect(objectiveMet({ kind: 'KILL', creatureId: 'x', count: 2 }, 2, world())).toBe(true);
    expect(objectiveMet({ kind: 'KILL', creatureId: 'x', count: 2 }, 1, world())).toBe(false);
    expect(objectiveMet({ kind: 'REACH', at: { q: 20, r: 18 }, radius: 1 }, 0, world())).toBe(true);
    expect(objectiveMet({ kind: 'REACH', at: { q: 0, r: 0 }, radius: 3 }, 0, world())).toBe(false);
    expect(objectiveMet({ kind: 'TALK', merchantId: 'orla' }, 0, world())).toBe(true);
  });

  it('a validação recusa o que quebraria a missão', () => {
    expect(questErrors(base, refs)).toEqual([]);
    const bad: QuestDef = {
      ...base, id: 'X!', title: ' ', intro: 'x'.repeat(1001), trigger: { kind: 'TALK', merchantId: 'nada' }, repeatMs: 1000, window: { from: 5, to: 1 },
      conditions: [{ kind: 'SKILL', skillId: 'voar', min: 1 }, { kind: 'QUEST', questId: 'X!' }],
      objectives: [
        { kind: 'FETCH', itemId: 'ouro', quantity: 0 }, { kind: 'KILL', creatureId: 'dragao', count: 0 }, { kind: 'REACH', at: { q: 0, r: 0 }, radius: 5000 },
        { kind: 'TALK', merchantId: 'nada', text: 'x'.repeat(1001) },
      ],
      rewards: { coins: 5000, items: [{ itemId: 'ouro', quantity: 500 }, ...Array(5).fill({ itemId: 'wood', quantity: 1 })], skill: { skillId: 'woodcutting', gain: 60 } },
    };
    expect(questErrors(bad, refs)).toHaveLength(20);
    expect(questErrors({ ...base, objectives: [] }, refs)).toEqual(['objetivos: de 1 a 8']);
    expect(questErrors({ ...base, trigger: { kind: 'AREA', at: { q: 0, r: 0 }, radius: -1 } }, refs)).toEqual(['gatilho: área inválida']);
  });
});
