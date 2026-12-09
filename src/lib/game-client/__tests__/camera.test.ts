import { KEY_PAN, ZOOM, cameraForKey, centerOn, isVisible, lodFor, panBy, screenToWorld, worldToScreen, zoomAt, zoomStep } from '../camera';

const cam = { x: 100, y: 50, k: 2 };

describe('câmera {x, y, k}: tela = mundo·k + (x, y)', () => {
  it('converte tela ↔ mundo nos dois sentidos', () => {
    expect(worldToScreen(cam, { x: 10, y: 20 })).toEqual({ x: 120, y: 90 });
    expect(screenToWorld(cam, { x: 120, y: 90 })).toEqual({ x: 10, y: 20 });
  });

  it('pan desloca a câmera em pixels de tela', () => {
    expect(panBy(cam, 15, -5)).toEqual({ x: 115, y: 45, k: 2 });
  });

  it('zoom ancorado: o ponto do mundo sob o cursor continua sob o cursor', () => {
    const anchor = { x: 300, y: 200 };
    const before = screenToWorld(cam, anchor);
    const zoomed = zoomAt({ ...cam, k: 1 }, anchor, 1.5);
    expect(zoomed.k).toBe(1.5);
    const fresh = zoomAt(cam, anchor, 0.5);
    const after = screenToWorld(fresh, anchor);
    expect(after.x).toBeCloseTo(before.x, 9);
    expect(after.y).toBeCloseTo(before.y, 9);
    expect(fresh.k).toBe(1);
  });

  it('zoom fica entre os limites (Q2: 0,5× a 2,5×) e não mexe na câmera quando já está no limite', () => {
    expect(zoomAt(cam, { x: 0, y: 0 }, 99).k).toBe(ZOOM.max);
    expect(zoomAt(cam, { x: 0, y: 0 }, 0.01).k).toBe(ZOOM.min);
    const atMax = { x: 7, y: 9, k: ZOOM.max };
    expect(zoomAt(atMax, { x: 300, y: 300 }, 3)).toEqual(atMax);
  });

  it('zoomStep dos botões anda de 0,25 em 0,25 pelo centro da tela', () => {
    const size = { width: 400, height: 300 };
    expect(zoomStep({ x: 0, y: 0, k: 1 }, size, +1).k).toBe(1.25);
    expect(zoomStep({ x: 0, y: 0, k: 1 }, size, -1).k).toBe(0.75);
    expect(zoomStep({ x: 0, y: 0, k: 1.1 }, size, +1).k).toBe(1.25);
    expect(zoomStep({ x: 0, y: 0, k: 1.1 }, size, -1).k).toBe(1);
    // o passo cai exatamente no múltiplo (1,25 × 1,5/1,25 dava 1,4999…, e o LoD 'near' não ligava)
    let c = { x: 3, y: 7, k: 0.5 };
    for (let i = 0; i < 8; i += 1) {
      c = zoomStep(c, size, +1);
      expect(c.k).toBe(0.5 + 0.25 * Math.min(i + 1, 8));
    }
    // depois da roda o zoom é qualquer (1,3498…): o botão + ainda tem de cair em 1,5 exato
    expect(zoomStep({ x: 0, y: 0, k: 1.3498588075760032 }, size, +1).k).toBe(1.5);
    expect(lodFor(zoomStep({ x: 0, y: 0, k: 1.3498588075760032 }, size, +1).k)).toBe('near');
  });

  it('centrar põe o ponto do mundo no meio da tela', () => {
    const c = centerOn({ x: 30, y: -12 }, 2, { width: 400, height: 300 });
    expect(worldToScreen(c, { x: 30, y: -12 })).toEqual({ x: 200, y: 150 });
    expect(c.k).toBe(2);
  });

  it('culling: só o que cai na tela (mais a margem) é visível', () => {
    const size = { width: 400, height: 300 };
    const c = { x: 0, y: 0, k: 1 };
    expect(isVisible(c, size, { x: 200, y: 150 }, 0)).toBe(true);
    expect(isVisible(c, size, { x: 450, y: 150 }, 0)).toBe(false);
    expect(isVisible(c, size, { x: 450, y: 150 }, 60)).toBe(true);
    expect(isVisible(c, size, { x: -30, y: -30 }, 40)).toBe(true);
    expect(isVisible({ x: 0, y: 0, k: 2 }, size, { x: 250, y: 0 }, 0)).toBe(false);
  });

  it('nível de detalhe pelo zoom: longe < 0,75 ≤ médio < 1,5 ≤ perto', () => {
    expect(lodFor(0.5)).toBe('far');
    expect(lodFor(0.75)).toBe('mid');
    expect(lodFor(1.49)).toBe('mid');
    expect(lodFor(1.5)).toBe('near');
  });

  it('teclado: setas movem KEY_PAN, + / = / − dão zoom, Home centra; outras teclas não são do mapa', () => {
    const size = { width: 400, height: 300 };
    const c = { x: 0, y: 0, k: 1 };
    const home = { x: 10, y: 10 };
    expect(cameraForKey(c, 'ArrowLeft', size, home)).toEqual({ x: KEY_PAN, y: 0, k: 1 });
    expect(cameraForKey(c, 'ArrowRight', size, home)).toEqual({ x: -KEY_PAN, y: 0, k: 1 });
    expect(cameraForKey(c, 'ArrowUp', size, home)).toEqual({ x: 0, y: KEY_PAN, k: 1 });
    expect(cameraForKey(c, 'ArrowDown', size, home)).toEqual({ x: 0, y: -KEY_PAN, k: 1 });
    expect(cameraForKey(c, '+', size, home)?.k).toBe(1.25);
    expect(cameraForKey(c, '=', size, home)?.k).toBe(1.25);
    expect(cameraForKey(c, '-', size, home)?.k).toBe(0.75);
    expect(cameraForKey(c, 'Home', size, home)).toEqual(centerOn(home, 1, size));
    expect(cameraForKey(c, 'Enter', size, home)).toBeNull();
  });
});
