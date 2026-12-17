import { readFileSync } from 'fs';
import { join } from 'path';
import { cursorCss, cursorSvg } from '../cursors';
import { ITEM_ART, itemArt } from '../item-art';
import { loadLayout, moveItem, packItems, rowsOf, saveLayout, stackKeyOf, stacksOf, type GridItem } from '../item-grid';

const item = (itemId: string, quantity = 1, quality: GridItem['quality'] = 'COMMON'): GridItem => ({ itemId, quality, quantity, key: stackKeyOf({ itemId, quality }) });

describe('desenhos dos itens (spec 075 FR-001)', () => {
  it('todo item do conteúdo tem desenho; o desconhecido vira "?"', () => {
    const content = JSON.parse(readFileSync(join(__dirname, '../../../../server/content/alpha.json'), 'utf8')) as { items: { id: string }[] };
    expect(content.items.map((i) => i.id).filter((id) => !ITEM_ART[id])).toEqual([]);
    expect(itemArt('novo-item').shape).toBe('unknown');
  });
});

describe('grade de itens (spec 075 FR-002)', () => {
  it('pilhas por qualidade; servidor sem pilhas: uma por item, Comum', () => {
    expect(stacksOf({ inventory: { wood: 2, gone: 0 } }).map((s) => s.key)).toEqual(['wood']);
    expect(stacksOf({ inventory: {}, stacks: [{ itemId: 'stone-axe', quality: 'MASTERWORK', quantity: 1 }] })[0]?.key).toBe('stone-axe#MASTERWORK');
  });

  it('encaixa os maiores primeiro, sem sobrepor, e a grade cresce para baixo', () => {
    const placed = packItems([item('wood', 3), item('leather-jerkin'), item('stone-axe')], 3);
    const at = Object.fromEntries(placed.map((p) => [p.itemId, [p.x, p.y, p.w, p.h]]));
    expect(at).toEqual({ 'leather-jerkin': [0, 0, 2, 3], 'stone-axe': [2, 0, 1, 3], wood: [0, 3, 1, 1] });
    expect(rowsOf(placed, 2)).toBe(4);
    expect(rowsOf([], 2)).toBe(2);
  });

  it('o lugar guardado vale; ocupado ou fora da grade, cai no primeiro livre', () => {
    expect(packItems([item('wood')], 4, { wood: { x: 3, y: 2 } })[0]).toMatchObject({ x: 3, y: 2 });
    expect(packItems([item('stone-axe')], 4, { 'stone-axe': { x: 9, y: 0 } })[0]).toMatchObject({ x: 0, y: 0 });
  });

  it('arrastar para um lugar livre muda só aquela pilha; para um ocupado, nada', () => {
    const placed = packItems([item('wood'), item('stone')], 4);
    expect(moveItem(placed, 'wood', { x: 2, y: 3 }, 4)).toEqual({ wood: { x: 2, y: 3 }, stone: { x: placed[1]!.x, y: placed[1]!.y } });
    expect(moveItem(placed, 'wood', { x: placed[1]!.x, y: placed[1]!.y }, 4)).toBeNull();
    expect(moveItem(placed, 'nada', { x: 0, y: 0 }, 4)).toBeNull();
  });

  it('a arrumação fica no aparelho, por dono; lixo guardado vira vazio', () => {
    saveLayout('c9', { wood: { x: 1, y: 1 } });
    expect(loadLayout('c9')).toEqual({ wood: { x: 1, y: 1 } });
    localStorage.setItem('prismma.grade.c8', '{');
    expect(loadLayout('c8')).toEqual({});
  });
});

describe('cursores (spec 074 FR-001)', () => {
  it('desenho com contorno e cor da ação; o CSS guarda o resultado e tem reserva', () => {
    expect(cursorSvg('attack')).toContain('#ff8a7a');
    expect(cursorCss('walk')).toMatch(/^url\("data:image\/svg\+xml,.+"\) 15 15, pointer$/);
    expect(cursorCss('walk')).toBe(cursorCss('walk'));
    expect(cursorCss('blocked')).toMatch(/not-allowed$/);
    expect(cursorCss('wait')).toMatch(/, wait$/);
  });
});
