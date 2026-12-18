import { buildQuestEdit, EMPTY_QUEST, emptyObjective, questDraft } from '../quest-draft';
import { blockText, objectiveProgress, objectiveText, rewardText, triggerText } from '../quest-view';
import type { Catalog, QuestDefData } from '../protocol';

const CATALOG = {
  items: [{ id: 'boar-hide', name: 'Pele de Javali', type: 'RESOURCE', weightGrams: 800, toolTag: null }, { id: 'bread', name: 'Pão', type: 'RESOURCE', weightGrams: 350, toolTag: null }],
  resources: [], biomes: [], moveTimeMs: 1, creatures: [{ id: 'wild-boar', name: 'Javali' }],
  economy: { feeRate: 0.05, tradeMs: 1, restockMs: 1, merchants: [{ id: 'orla', name: 'Relicário da Orla', at: { q: 20, r: 18 }, buys: [], sells: [] }] },
} as unknown as Catalog;
const QUEST: QuestDefData = {
  id: 'peles', title: 'Peles', intro: 'Traga.', active: true, trigger: { kind: 'TALK', merchantId: 'orla' },
  conditions: [{ kind: 'SKILL', skillId: 'combat', min: 505 }, { kind: 'QUEST', questId: 'antes' }],
  objectives: [{ kind: 'KILL', creatureId: 'wild-boar', count: 2 }, { kind: 'FETCH', itemId: 'boar-hide', quantity: 1 }, { kind: 'REACH', at: { q: -3, r: 4 }, radius: 2, text: 'Vá ao vau.' }, { kind: 'TALK', merchantId: 'orla' }],
  rewards: { coins: 60, items: [{ itemId: 'bread', quantity: 2 }], skill: { skillId: 'combat', gain: 10 } },
  repeatMs: 48 * 3_600_000, window: { from: Date.UTC(2027, 0, 1, 12), to: Date.UTC(2027, 1, 1, 12) },
};

const AT = { q: -5, r: 7 };
const AREA_EDIT = { title: 'Área', intro: '', active: true, trigger: { kind: 'AREA', at: AT, radius: 4 }, conditions: [], objectives: [{ kind: 'TALK', merchantId: 'orla' }], rewards: {} };

describe('missões na tela (spec 078)', () => {
  it('textos de objetivo, progresso, gatilho, bloqueio e recompensa', () => {
    expect(QUEST.objectives.map((o) => objectiveText(o, CATALOG))).toEqual(['Vença 2 caçadas de Javali', 'Leve 1 Pele de Javali', 'Vá ao vau.', 'Fale com o Relicário da Orla']);
    expect(objectiveText({ kind: 'REACH', at: { q: 1, r: -2 }, radius: 0 }, null)).toBe('Vá até Q 1, R −2');
    expect(objectiveText({ kind: 'KILL', creatureId: 'x', count: 1 }, null)).toBe('Vença 1 caçada de x');
    expect([objectiveProgress(QUEST.objectives[0]!, 5, {}), objectiveProgress(QUEST.objectives[1]!, 0, { 'boar-hide': 3 }), objectiveProgress(QUEST.objectives[3]!, 0, {})]).toEqual(['2/2', '1/1', null]);
    expect(triggerText({ kind: 'AREA', at: { q: 0, r: 0 }, radius: 3 }, CATALOG)).toBe('Aceite perto de Q 0, R 0');
    expect(blockText('NOT_AT_TRIGGER', QUEST, CATALOG)).toBe('Aceite com o Relicário da Orla');
    expect(blockText('CONDITION', QUEST, CATALOG)).toBe('Requer Combate 50,5 e concluir "antes"');
    expect(blockText('CONDITION', QUEST, CATALOG, () => 'A primeira')).toBe('Requer Combate 50,5 e concluir "A primeira"');
    expect([blockText(null, QUEST, CATALOG), blockText('TOO_SOON', QUEST, CATALOG)]).toEqual([null, 'Indisponível agora']);
    expect(rewardText(QUEST.rewards, CATALOG)).toBe('60 moedas · 2 Pão · +1,0 em Combate');
    expect(rewardText({}, CATALOG)).toBe('Sem recompensa');
  });

  it('o formulário vai e volta sem perder nada', () => {
    const built = buildQuestEdit(questDraft(QUEST));
    expect(built).toEqual({ ok: true, value: { id: 'peles', edit: { ...QUEST, id: undefined } } });
  });

  it('missão de área, sem recompensa nem repetição; erros do formulário em português', () => {
    const area = { ...EMPTY_QUEST, id: 'area-1', title: 'Área', triggerKind: 'AREA' as const, triggerQ: '-5', triggerR: '7', triggerRadius: '4', objectives: [{ ...emptyObjective('TALK'), ref: 'orla' }] };
    expect(buildQuestEdit(area)).toEqual({ ok: true, value: { id: 'area-1', edit: AREA_EDIT } });
    const bad = { ...EMPTY_QUEST, id: 'X', coins: 'muito', repeatHours: '1,5', from: '2027-01-01T10:00', skillId: 'combat', skillPoints: 'x',
      conditions: [{ kind: 'SKILL' as const, ref: '', amount: 'x' }], objectives: [{ ...emptyObjective('FETCH'), amount: 'dois' }, { ...emptyObjective('REACH'), q: 'a' }], items: [{ itemId: 'bread', quantity: 'x' }] };
    const result = buildQuestEdit(bad);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.errors).toEqual(expect.arrayContaining(['Id: 3 a 40 letras minúsculas, números ou hífen.', 'Título: obrigatório.', 'Gatilho: escolha o Relicário.', 'Moedas: número inteiro.', 'Repetir: horas inteiras.', 'Janela: preencha as duas datas.', 'Objetivo 1: a quantidade deve ser um número inteiro.', 'Objetivo 2: q deve ser um número inteiro.', 'Condição: pontos de skill como 50,0.']));
    expect(buildQuestEdit({ ...EMPTY_QUEST, id: 'sem', title: 'T', triggerRef: 'orla', objectives: [] })).toEqual({ ok: false, errors: ['Pelo menos um objetivo.'] });
    expect(buildQuestEdit({ ...EMPTY_QUEST, id: 'area-2', title: 'T', triggerKind: 'AREA', triggerRadius: 'x', objectives: [{ ...emptyObjective('TALK'), ref: 'orla' }] })).toEqual({ ok: false, errors: ['Gatilho: área com números inteiros.'] });
  });
});
