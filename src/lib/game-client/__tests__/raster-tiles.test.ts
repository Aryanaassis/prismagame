import {
  HEX_RASTER_THRESHOLD_PX,
  hexWidthPx,
  rasterZoomFor,
  renderModeFor,
  scaleForZoom,
  visibleRasterTiles,
} from '../raster-tiles';

describe('raster-tiles LoD contínuo (spec 044)', () => {
  it('troca para raster exatamente abaixo de 3 px de largura por hexatile', () => {
    const kAt3px = HEX_RASTER_THRESHOLD_PX / 56;
    expect(hexWidthPx(kAt3px)).toBeCloseTo(3, 5);
    expect(renderModeFor(kAt3px)).toBe('hex-simple');
    expect(renderModeFor(kAt3px - 0.001)).toBe('raster');
    expect(renderModeFor(0.5)).toBe('hex-full');
    expect(renderModeFor(0.15)).toBe('hex-simple');
  });

  it('sincroniza zoom contínuo com escalas Local, Região e Continente', () => {
    expect(scaleForZoom(1.0)).toBe('local');
    expect(scaleForZoom(0.04)).toBe('region');
    expect(scaleForZoom(0.013)).toBe('continent');
  });

  it('escolhe nível z da pirâmide compatível com o zoom e dpr (z=0..6)', () => {
    expect(rasterZoomFor(0.004, 1)).toBe(0);
    expect(rasterZoomFor(0.008, 1)).toBe(1);
    expect(rasterZoomFor(0.015, 1)).toBe(2);
    expect(rasterZoomFor(0.032, 1)).toBe(3);
    expect(rasterZoomFor(0.065, 1)).toBe(4);
    expect(rasterZoomFor(0.13, 1)).toBe(5);
    expect(rasterZoomFor(0.3, 1)).toBe(6);
  });

  it('calcula apenas os tiles visíveis na janela', () => {
    const allZ0 = visibleRasterTiles({ x: 640, y: 400, k: 0.013 }, { width: 1280, height: 800 }, 0);
    expect(allZ0).toHaveLength(1);
    const partialZ3 = visibleRasterTiles({ x: 640, y: 400, k: 0.042 }, { width: 1280, height: 800 }, 3);
    expect(partialZ3.length).toBeGreaterThan(0);
    expect(partialZ3.length).toBeLessThan(64);
  });
});
