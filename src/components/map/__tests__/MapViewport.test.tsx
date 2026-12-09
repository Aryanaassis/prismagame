import { act, fireEvent, render, screen } from '@testing-library/react';
import { MapViewport } from '../MapViewport';
import { axialToPixel } from '@/lib/game-client/hex-layout';

// jsdom 20 não tem PointerEvent: o mínimo para os gestos (clientX/Y vêm de MouseEvent).
class FakePointerEvent extends MouseEvent {
  readonly pointerId: number;
  readonly pointerType: string;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 1;
    this.pointerType = init.pointerType ?? 'mouse';
  }
}
(globalThis as unknown as { PointerEvent: typeof FakePointerEvent }).PointerEvent = FakePointerEvent;

const SIZE = 20;

function setup(onSelect = jest.fn()) {
  const utils = render(
    <MapViewport label="Mapa" size={SIZE} home={axialToPixel({ q: 0, r: 0 }, SIZE)} homeKey="a" homeLabel="Centrar em mim" describe={(c) => `Hex ${c.q},${c.r}`}>
      {(view) => (
        <>
          <g role="gridcell" aria-label="alvo" tabIndex={0} onClick={onSelect}>
            <circle r={5} />
          </g>
          <text data-testid="lod">{view.lod}</text>
          <text data-testid="far-visible">{String(view.visible({ x: 5000, y: 0 }))}</text>
        </>
      )}
    </MapViewport>,
  );
  const transform = () => screen.getByTestId('camera').getAttribute('transform');
  return { ...utils, onSelect, transform, svg: screen.getByRole('grid', { name: 'Mapa' }) };
}

const down = (el: Element, x: number, y: number, pointerId = 1, pointerType = 'mouse') => fireEvent.pointerDown(el, { clientX: x, clientY: y, pointerId, pointerType, button: 0 });
const move = (el: Element, x: number, y: number, pointerId = 1, pointerType = 'mouse') => fireEvent.pointerMove(el, { clientX: x, clientY: y, pointerId, pointerType, buttons: 1 });
const up = (el: Element, x: number, y: number, pointerId = 1) => fireEvent.pointerUp(el, { clientX: x, clientY: y, pointerId });

describe('MapViewport (câmera dos mapas)', () => {
  it('começa centrado no ponto de origem, em zoom 1, com culling e LoD', () => {
    const { transform } = setup();
    expect(transform()).toBe('translate(300 300) scale(1)');
    expect(screen.getByTestId('lod').textContent).toBe('mid');
    expect(screen.getByTestId('far-visible').textContent).toBe('false');
  });

  it('apertar e soltar sem arrastar seleciona e não move a câmera', () => {
    const { svg, onSelect, transform } = setup();
    const cell = screen.getByLabelText('alvo');
    down(cell, 100, 100);
    move(cell, 102, 101);
    up(cell, 102, 101);
    fireEvent.click(cell);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(transform()).toBe('translate(300 300) scale(1)');
    expect(svg).toBeInTheDocument();
  });

  it('arrastar além do limiar move a câmera e engole o clique que vem depois', () => {
    const { onSelect, transform } = setup();
    const cell = screen.getByLabelText('alvo');
    down(cell, 100, 100);
    move(cell, 130, 90);
    up(cell, 130, 90);
    fireEvent.click(cell);
    expect(onSelect).not.toHaveBeenCalled();
    expect(transform()).toBe('translate(330 290) scale(1)');
    // o clique seguinte (sem arrasto) volta a selecionar
    down(cell, 10, 10);
    up(cell, 10, 10);
    fireEvent.click(cell);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('arrasto que sai do mapa: captura o ponteiro depois do limiar, segue até soltar e não seleciona; cancelamento encerra', () => {
    const { svg, onSelect, transform } = setup();
    const capture = jest.fn();
    (svg as unknown as { setPointerCapture: jest.Mock }).setPointerCapture = capture;
    const cell = screen.getByLabelText('alvo');
    down(cell, 100, 100);
    move(cell, 102, 100);
    // antes do limiar não captura: o clique ainda precisa chegar ao hexágono
    expect(capture).not.toHaveBeenCalled();
    move(cell, 130, 100);
    expect(capture).toHaveBeenCalledWith(1);
    // fora do mapa (coordenadas além da caixa), a câmera continua seguindo o ponteiro capturado
    move(svg, 900, 700);
    expect(transform()).toBe('translate(1100 900) scale(1)');
    fireEvent.pointerCancel(svg, { pointerId: 1 });
    fireEvent.click(cell);
    expect(onSelect).not.toHaveBeenCalled();
    // encerrado: mover sem apertar não arrasta mais
    move(svg, 0, 0);
    expect(transform()).toBe('translate(1100 900) scale(1)');
  });

  it('pinça de dois dedos dá zoom', () => {
    const { svg, transform } = setup();
    down(svg, 100, 100, 1, 'touch');
    down(svg, 200, 100, 2, 'touch');
    move(svg, 300, 100, 2, 'touch');
    up(svg, 300, 100, 2);
    up(svg, 100, 100, 1);
    expect(transform()).toMatch(/scale\(2\)$/);
  });

  it('a roda dá zoom ancorado e não rola a página (ouvinte não passivo)', () => {
    const { svg, transform } = setup();
    const wheel = new WheelEvent('wheel', { deltaY: -500, clientX: 300, clientY: 300, cancelable: true, bubbles: true });
    act(() => {
      svg.dispatchEvent(wheel);
    });
    expect(wheel.defaultPrevented).toBe(true);
    // ancorado no centro (onde está a origem do mundo): a translação não muda
    expect(transform()).toMatch(/^translate\(300 300\) scale\(2\.1/);
  });

  it('botões + / − respeitam os limites; "Centrar em mim" volta à origem', () => {
    const { svg, transform } = setup();
    const plus = screen.getByRole('button', { name: 'Aproximar' });
    const minus = screen.getByRole('button', { name: 'Afastar' });
    for (let i = 0; i < 10; i += 1) fireEvent.click(plus);
    expect(transform()).toMatch(/scale\(2\.5\)$/);
    expect(plus).toBeDisabled();
    for (let i = 0; i < 10; i += 1) fireEvent.click(minus);
    expect(transform()).toMatch(/scale\(0\.5\)$/);
    expect(minus).toBeDisabled();
    expect(screen.getByTestId('lod').textContent).toBe('far');
    down(svg, 0, 0);
    move(svg, 50, 0);
    up(svg, 50, 0);
    fireEvent.click(screen.getByRole('button', { name: 'Centrar em mim' }));
    expect(transform()).toBe('translate(300 300) scale(0.5)');
  });

  it('teclado: setas movem a câmera, + e − dão zoom, Home centra', () => {
    const { transform } = setup();
    const cell = screen.getByLabelText('alvo');
    fireEvent.keyDown(cell, { key: 'ArrowRight' });
    expect(transform()).toBe('translate(252 300) scale(1)');
    fireEvent.keyDown(cell, { key: 'ArrowDown' });
    expect(transform()).toBe('translate(252 252) scale(1)');
    fireEvent.keyDown(cell, { key: 'ArrowLeft' });
    fireEvent.keyDown(cell, { key: 'ArrowUp' });
    expect(transform()).toBe('translate(300 300) scale(1)');
    fireEvent.keyDown(cell, { key: '+' });
    expect(transform()).toMatch(/scale\(1\.25\)$/);
    fireEvent.keyDown(cell, { key: '-' });
    expect(transform()).toMatch(/scale\(1\)$/);
    fireEvent.keyDown(cell, { key: 'ArrowRight' });
    fireEvent.keyDown(cell, { key: 'Home' });
    expect(transform()).toBe('translate(300 300) scale(1)');
  });

  it('tooltip: hover do mouse e toque longo mostram o hexágono sob o ponteiro', () => {
    jest.useFakeTimers();
    try {
      const { svg } = setup();
      fireEvent.pointerMove(svg, { clientX: 300, clientY: 300, pointerId: 1, pointerType: 'mouse' });
      expect(screen.getByRole('tooltip').textContent).toBe('Hex 0,0');
      fireEvent.pointerLeave(svg, { pointerId: 1, pointerType: 'mouse' });
      expect(screen.queryByRole('tooltip')).toBeNull();
      down(svg, 330, 300, 3, 'touch');
      act(() => {
        jest.advanceTimersByTime(600);
      });
      expect(screen.getByRole('tooltip').textContent).toBe('Hex 1,0');
      up(svg, 330, 300, 3);
    } finally {
      jest.useRealTimers();
    }
  });

  it('mudar homeKey recentra', () => {
    const { rerender, transform, svg } = setup();
    down(svg, 0, 0);
    move(svg, 50, 0);
    up(svg, 50, 0);
    rerender(
      <MapViewport label="Mapa" size={SIZE} home={{ x: 10, y: 0 }} homeKey="b" homeLabel="Centrar em mim" describe={() => null}>
        {() => null}
      </MapViewport>,
    );
    expect(transform()).toBe('translate(290 300) scale(1)');
  });

  it('mede o contêiner (ResizeObserver) e mantém o mesmo ponto do mundo no centro ao redimensionar', () => {
    let notify: () => void = () => undefined;
    const original = (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
      constructor(cb: () => void) {
        notify = cb;
      }
      observe() {}
      disconnect() {}
    };
    let width = 800;
    const spyW = jest.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width);
    const spyH = jest.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => 400);
    try {
      const { transform } = setup();
      expect(transform()).toBe('translate(400 200) scale(1)');
      width = 1000;
      act(() => notify());
      expect(transform()).toBe('translate(500 200) scale(1)');
      act(() => notify()); // mesmo tamanho: nada muda
      expect(transform()).toBe('translate(500 200) scale(1)');
      // mapa escondido (display: none, outra tela no celular) mede 0: ignora, para a câmera não pular
      width = 0;
      act(() => notify());
      expect(transform()).toBe('translate(500 200) scale(1)');
      width = 1000;
      act(() => notify());
      expect(transform()).toBe('translate(500 200) scale(1)');
    } finally {
      spyW.mockRestore();
      spyH.mockRestore();
      (globalThis as { ResizeObserver?: unknown }).ResizeObserver = original;
    }
  });
});
