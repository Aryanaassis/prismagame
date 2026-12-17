import {
  beginRasterFrame,
  bestReadyTile,
  subscribeTileLoads,
  HEX_METERS,
  HEX_RASTER_THRESHOLD_PX,
  hexWidthPx,
  RASTER_MAX_ZOOM,
  RASTER_WORLD_HALF,
  rasterZoomFor,
  renderModeFor,
  scaleForZoom,
  visibleRasterTiles,
} from '../raster-tiles';

describe('raster-tiles LoD contínuo planetário (spec 044 / spec 048)', () => {
  it('troca para raster exatamente abaixo de 3 px de largura por hexatile', () => {
    const kAt3px = HEX_RASTER_THRESHOLD_PX / 56;
    expect(hexWidthPx(kAt3px)).toBeCloseTo(3, 5);
    expect(renderModeFor(kAt3px)).toBe('hex-simple');
    expect(renderModeFor(kAt3px - 0.001)).toBe('raster');
    expect(renderModeFor(0.5)).toBe('hex-full');
    expect(renderModeFor(0.15)).toBe('hex-simple');
  });

  it('sincroniza zoom contínuo com escalas Local, Região e Continente mantendo 1 m/hex (400× proporção de biomas/rios)', () => {
    expect(HEX_METERS).toBe(1);
    expect(RASTER_WORLD_HALF).toBe(12_288_000);
    expect(RASTER_MAX_ZOOM).toBe(15);
    expect(scaleForZoom(1.0)).toBe('local');
    expect(scaleForZoom(0.004)).toBe('region');
    expect(scaleForZoom(0.000032)).toBe('continent');
  });

  it('escolhe nível z da pirâmide compatível com o zoom e dpr (z=0..15)', () => {
    expect(rasterZoomFor(0.00001, 1)).toBe(0);
    expect(rasterZoomFor(0.00002, 1)).toBe(1);
    expect(rasterZoomFor(0.00004, 1)).toBe(2);
    expect(rasterZoomFor(0.004, 1)).toBe(9);
    expect(rasterZoomFor(0.3, 1)).toBe(15);
  });

  it('calcula apenas os tiles visíveis na janela', () => {
    const allZ0 = visibleRasterTiles({ x: 640, y: 400, k: 0.000032 }, { width: 1280, height: 800 }, 0);
    expect(allZ0).toHaveLength(1);
    const partialZ3 = visibleRasterTiles({ x: 640, y: 400, k: 0.0002 }, { width: 1280, height: 800 }, 3);
    expect(partialZ3.length).toBeGreaterThan(0);
    expect(partialZ3.length).toBeLessThan(64);
  });
});

describe('fila das imagens do mapa', () => {
  const images: { src: string; onload?: () => void; onerror?: () => void }[] = [];
  const RealImage = global.Image;
  beforeEach(() => {
    images.length = 0;
    jest.useFakeTimers();
    global.Image = function FakeImage(this: object) { images.push(this as never); } as never;
  });
  afterEach(() => { global.Image = RealImage; jest.useRealTimers(); });

  it('pede a grosseira primeiro, poucas por vez, e tenta de novo a recusada', () => {
    const drawn = jest.fn();
    const stop = subscribeTileLoads(drawn);
    const frame = () => { beginRasterFrame(); for (let x = 40; x < 60; x++) bestReadyTile(9, x, 80); };
    frame();
    jest.advanceTimersByTime(5_000);
    // três em voo, mesmo com 20 na tela; a primeira é a de dois níveis acima
    expect(images.map((i) => i.src)).toHaveLength(3);
    expect(images[0]!.src).toMatch(/\/v1\/world\/tiles\/7\//);
    images[0]!.onerror!();
    expect(drawn).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1_200);
    expect(drawn).toHaveBeenCalledTimes(1);
    images[1]!.onload!();
    images[2]!.onload!();
    const refused = images[0]!.src;
    frame();
    jest.advanceTimersByTime(1_000);
    expect(images.slice(3).map((i) => i.src)).toContain(refused);
    // a tela mudou: o que não se vê mais sai da fila
    const asked = images.length;
    beginRasterFrame();
    for (const i of images.slice(3)) i.onload!();
    jest.advanceTimersByTime(5_000);
    expect(images.length).toBeLessThanOrEqual(asked + 1);
    stop();
  });
});
