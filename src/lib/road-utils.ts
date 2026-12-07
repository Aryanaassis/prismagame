import { AxialCoordinates, BuildingInstance } from '@/lib/types';

// Configurações centrais de estradas
export const ROAD_CONFIG = {
  foundationGoldCost: 24000, // custo coletivo para iniciar fundação em linha
  finalizeGoldCost: 5000,    // custo por tile para finalizar fundação em segmento
  foundationTTL: 15 * 24 * 60 * 60 * 1000, // 15 dias
  gridSize: 16,
  center: 8,
} as const;

export type RoadOrientation = NonNullable<BuildingInstance['orientation']>;
export type RoadLineOrientation = Extract<RoadOrientation, 'vertical' | 'diagUp' | 'diagDown'>;
export type RoadSegmentOrientation = Extract<RoadOrientation, 'segN' | 'segNE' | 'segSE' | 'segS' | 'segSW' | 'segNW'>;

export const isRoadTemplateId = (templateId: string | undefined): boolean => !!templateId && templateId.startsWith('road');
export const isRoadFoundation = (templateId: string | undefined): boolean => templateId === 'road-foundation';
export const isRoadSegment = (templateId: string | undefined): boolean => templateId === 'road-segment';

// Mapear orientação de segmento para eixo de linha
export const toRoadLineOrientation = (orientation: RoadOrientation): RoadLineOrientation => {
  switch (orientation) {
    case 'vertical':
    case 'diagUp':
    case 'diagDown':
      return orientation;
    case 'segN':
    case 'segS':
      return 'vertical';
    case 'segNE':
    case 'segSW':
      return 'diagUp';
    case 'segNW':
    case 'segSE':
      return 'diagDown';
    default:
      return 'vertical';
  }
};

// Retorna todos os tiles de uma linha de estrada de acordo com a orientação
export const computeRoadLineTiles = (orientation: RoadOrientation): AxialCoordinates[] => {
  const size = ROAD_CONFIG.gridSize;
  const center = ROAD_CONFIG.center;

  const rayFromCenter = (dx: number, dy: number): AxialCoordinates[] => {
    const out: AxialCoordinates[] = [];
    let q = center + dx;
    let r = center + dy;
    while (q >= 0 && q < size && r >= 0 && r < size) {
      out.push({ q, r });
      q += dx;
      r += dy;
    }
    return out;
  };

  switch (orientation) {
    case 'vertical':
      return Array.from({ length: size }, (_, r) => ({ q: center, r }));
    case 'diagUp':
      // q + r = 2 * center (passa por 8,8 quando size=16)
      return Array.from({ length: size }, (_, q) => ({ q, r: center * 2 - q }))
        .filter(t => t.r >= 0 && t.r < size);
    case 'diagDown':
      // q - r = 0 (diagonal principal)
      return Array.from({ length: size }, (_, q) => ({ q, r: q }));
    case 'segN':
      return rayFromCenter(0, -1);
    case 'segS':
      return rayFromCenter(0, 1);
    case 'segNE':
      return rayFromCenter(1, -1);
    case 'segSE':
      return rayFromCenter(1, 1);
    case 'segNW':
      return rayFromCenter(-1, -1);
    case 'segSW':
      return rayFromCenter(-1, 1);
    default:
      return [];
  }
};

// Vizinho imediato ao tile para validar fundação ao longo do eixo da orientação
export const neighborsForFoundation = (tile: AxialCoordinates, orientation: RoadLineOrientation): AxialCoordinates[] => {
  switch (orientation) {
    case 'vertical':
      return [
        { q: tile.q, r: tile.r - 1 },
        { q: tile.q, r: tile.r + 1 },
      ];
    case 'diagUp':
      return [
        { q: tile.q + 1, r: tile.r - 1 },
        { q: tile.q - 1, r: tile.r + 1 },
      ];
    case 'diagDown':
      return [
        { q: tile.q + 1, r: tile.r + 1 },
        { q: tile.q - 1, r: tile.r - 1 },
      ];
    default:
      return [];
  }
};