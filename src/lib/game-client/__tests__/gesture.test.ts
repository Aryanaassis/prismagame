import { CLICK_SLOP, IDLE, pointerDown, pointerMove, pointerUp } from '../gesture';

describe('gestos do mapa (arrasto com limiar, pinça)', () => {
  it('soltar sem passar do limiar é clique: nenhum pan', () => {
    let s = pointerDown(IDLE, 1, { x: 10, y: 10 });
    const m = pointerMove(s, 1, { x: 13, y: 12 });
    expect(m.pan).toBeUndefined();
    s = m.state;
    const u = pointerUp(s, 1);
    expect(u.wasDrag).toBe(false);
    expect(u.state).toEqual(IDLE);
  });

  it('ao passar do limiar, o mapa acompanha o ponteiro desde o ponto inicial (sem salto)', () => {
    let s = pointerDown(IDLE, 1, { x: 10, y: 10 });
    const a = pointerMove(s, 1, { x: 13, y: 10 });
    s = a.state;
    const b = pointerMove(s, 1, { x: 10 + CLICK_SLOP + 1, y: 10 });
    expect(b.pan).toEqual({ dx: CLICK_SLOP + 1, dy: 0 });
    expect(b.startedDrag).toBe(true);
    const c = pointerMove(b.state, 1, { x: 20, y: 14 });
    expect(c.pan).toEqual({ dx: 20 - (10 + CLICK_SLOP + 1), dy: 4 });
    expect(c.startedDrag).toBe(false);
    expect(pointerUp(c.state, 1).wasDrag).toBe(true);
  });

  it('ponteiro desconhecido é ignorado', () => {
    expect(pointerMove(IDLE, 9, { x: 1, y: 1 })).toEqual({ state: IDLE });
    expect(pointerUp(IDLE, 9)).toEqual({ state: IDLE, wasDrag: false });
  });

  it('pinça: a razão das distâncias vira zoom ancorado no ponto médio', () => {
    let s = pointerDown(IDLE, 1, { x: 0, y: 0 });
    s = pointerDown(s, 2, { x: 100, y: 0 });
    const m = pointerMove(s, 2, { x: 200, y: 0 });
    expect(m.zoom).toEqual({ anchor: { x: 100, y: 0 }, factor: 2 });
    // o ponto médio andou 50 px: vira pan também
    expect(m.pan).toEqual({ dx: 50, dy: 0 });
    // dois dedos nunca são clique
    expect(pointerUp(m.state, 2).wasDrag).toBe(true);
  });

  it('pinça que vira arrasto de um dedo continua sem salto', () => {
    let s = pointerDown(IDLE, 1, { x: 0, y: 0 });
    s = pointerDown(s, 2, { x: 100, y: 0 });
    s = pointerMove(s, 2, { x: 120, y: 0 }).state;
    const up = pointerUp(s, 2);
    expect(up.wasDrag).toBe(true);
    const m = pointerMove(up.state, 1, { x: 7, y: 3 });
    expect(m.pan).toEqual({ dx: 7, dy: 3 });
    expect(m.zoom).toBeUndefined();
    expect(pointerUp(m.state, 1)).toEqual({ state: IDLE, wasDrag: true });
  });

  it('pinça com os dois dedos no mesmo ponto não divide por zero', () => {
    let s = pointerDown(IDLE, 1, { x: 5, y: 5 });
    s = pointerDown(s, 2, { x: 5, y: 5 });
    const m = pointerMove(s, 2, { x: 50, y: 5 });
    expect(m.zoom).toBeUndefined();
  });
});
