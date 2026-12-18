/** Spec 082: o diálogo em árvore como dado, validado e percorrido. */
import { choose, type DialogDef, dialogErrors, giftKey } from '../../src/domain/dialogs';

const REFS = { items: new Set(['bread']), skills: new Set(['mining']), merchants: new Set(['orla']), quests: new Set(['peles']) };
const DEF: DialogDef = {
  id: 'conversa', merchantId: 'orla', title: 'Conversa', active: true, root: 'a',
  nodes: [
    { id: 'a', text: 'Olá.', options: [{ text: 'Trabalho?', next: 'b' }, { text: 'Leio os selos.', check: { skillId: 'mining', min: 100 }, next: 'c', failNext: 'd' }, { text: 'Sei tudo.', check: { skillId: 'mining', min: 100 } }, { text: 'Tchau.' }] },
    { id: 'b', text: 'Traga peles.', options: [{ text: 'Aceito.', action: { kind: 'START_QUEST', questId: 'peles' } }, { text: 'Pão?', action: { kind: 'GIVE_ITEM', itemId: 'bread', quantity: 2 }, next: 'a' }] },
    { id: 'c', text: 'A Serra.', options: [{ text: 'Volta.', next: 'a' }] },
    { id: 'd', text: 'Ilegível.', options: [{ text: 'Volta.', next: 'a' }] },
  ],
};
const MINER = [{ skillId: 'mining', value: 150, isLocked: false }];

describe('diálogo em árvore (spec 082)', () => {
  it('válido como está; cada erro dito pelo nome', () => {
    expect(dialogErrors(DEF, REFS)).toEqual([]);
    const broken: DialogDef = {
      ...DEF, merchantId: 'x', root: 'z',
      nodes: [
        { id: 'a', text: '', options: [{ text: 'ok', next: 'nada' }, { text: 'f', failNext: 'a' }, { text: 's', check: { skillId: 'voo', min: 1 } }, { text: 'g', action: { kind: 'GIVE_ITEM', itemId: 'bread', quantity: 9 } }, { text: 'q', action: { kind: 'START_QUEST', questId: 'nada' } }] },
        { id: 'a', text: 'dup', options: [] },
      ],
    };
    expect(dialogErrors(broken, REFS)).toEqual([
      'quem fala: Relicário inexistente x',
      'falas: ids repetidos',
      'início: nó inexistente z',
      'fala a: texto de 1 a 600 caracteres',
      'fala a, resposta 1: leva a um nó inexistente nada',
      'fala a, resposta 2: falha sem teste ou nó inexistente',
      'fala a, resposta 3: teste de skill inválido',
      'fala a, resposta 4: presente inválido (item do conteúdo, 1 a 5)',
      'fala a, resposta 5: missão inexistente nada',
      'fala a: de 1 a 6 respostas',
    ]);
    const orphan: DialogDef = { ...DEF, nodes: [...DEF.nodes, { id: 'solta', text: 'Ninguém chega.', options: [{ text: 'x' }] }] };
    expect(dialogErrors(orphan, REFS)).toEqual(['fala solta: nenhuma resposta leva até ela']);
  });

  it('escolher: vai adiante, encerra, o teste de skill passa ou cai na falha; sem falha, recusa', () => {
    expect(choose(DEF, 'a', 0, [])).toEqual({ ok: true, next: 'b', passed: true });
    expect(choose(DEF, 'a', 3, [])).toEqual({ ok: true, next: null, passed: true });
    expect(choose(DEF, 'a', 1, MINER)).toEqual({ ok: true, next: 'c', passed: true });
    expect(choose(DEF, 'a', 1, [])).toEqual({ ok: true, next: 'd', passed: false });
    expect(choose(DEF, 'a', 2, [])).toEqual({ ok: false, reason: 'CHECK_FAILED' });
    expect(choose(DEF, 'zz', 0, [])).toEqual({ ok: false, reason: 'NO_SUCH_NODE' });
    expect(choose(DEF, 'a', 9, [])).toEqual({ ok: false, reason: 'NO_SUCH_OPTION' });
    expect(giftKey('b', 1)).toBe('b#1');
  });
});
