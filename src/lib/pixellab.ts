/**
 * Módulo de integração com a API Pixellab
 * 
 * Exporta todas as funcionalidades para geração de assets de pixel art
 * 
 * @module Pixellab
 */

// Exportar cliente principal e tipos
export * from './pixellab-client';

// Exportar utilitários e presets
export * from './pixellab-utils';

// Exportar exemplos (use com cuidado em produção)
export * from './pixellab-examples';

// Re-exportar tipos principais para conveniência
export type {
  PixellabConfig,
  CharacterCreationParams,
  TilesetCreationParams,
  IsometricTileParams,
  CharacterStatus,
  TilesetStatus,
  IsometricTileStatus,
  ApiResponse
} from './pixellab-client';

// Re-exportar presets e utilitários
export {
  CharacterPresets,
  TilesetPresets,
  IsometricTilePresets,
  setupPixellab,
  createCompleteCharacter,
  createConnectedTilesets,
  createIsometricTileSet,
  checkAccountBalance
} from './pixellab-utils';

// Re-exportar exemplos (para desenvolvimento)
export {
  exampleCreateRPGCharacter,
  exampleCreateBiomeChain,
  exampleCreateDungeonTiles,
  exampleCreatePartyMembers,
  exampleCreateMultipleBiomes,
  quickTest
} from './pixellab-examples';

/**
 * Inicialização rápida do cliente Pixellab
 * 
 * @example
 * ```typescript
 * import { initPixellab } from '../lib/pixellab';
 * 
 * const client = initPixellab('sua-chave-api');
 * const balance = await client.getBalance();
 * ```
 */
export function initPixellab(apiKey: string, config?: Partial<import('./pixellab-client').PixellabConfig>) {
  const { setupPixellab } = require('./pixellab-utils');
  return setupPixellab({ apiKey, ...config });
}

/**
 * Verificação rápida de conectividade
 * 
 * @example
 * ```typescript
 * import { healthCheck } from '../lib/pixellab';
 * 
 * const isHealthy = await healthCheck('sua-chave-api');
 * console.log('API Pixellab:', isHealthy ? '✅ Conectada' : '❌ Offline');
 * ```
 */
export async function healthCheck(apiKey: string): Promise<boolean> {
  try {
    const client = initPixellab(apiKey);
    const balance = await client.getBalance();
    return balance.success;
  } catch {
    return false;
  }
}

/**
 * Utilitário para criar múltiplos assets de uma vez
 * 
 * @example
 * ```typescript
 * import { batchCreateAssets } from '../lib/pixellab';
 * 
 * const results = await batchCreateAssets('sua-chave-api', {
 *   characters: [
 *     { description: 'knight', animations: ['walking'] }
 *   ],
 *   tilesets: [
 *     { lower: 'ocean', upper: 'beach' }
 *   ]
 * });
 * ```
 */
export async function batchCreateAssets(
  apiKey: string,
  assets: {
    characters?: Array<{
      description: string;
      name?: string;
      animations?: string[];
    }>;
    tilesets?: Array<{
      lower_description: string;
      upper_description: string;
      transition_description?: string;
    }>;
    isometricTiles?: Array<{
      description: string;
      shape?: 'thick tile' | 'thin tile' | 'block';
    }>;
  }
) {
  const client = initPixellab(apiKey);
  const results = {
    characters: [] as any[],
    tilesets: [] as any[],
    isometricTiles: [] as any[]
  };

  const { 
    createCompleteCharacter, 
    createConnectedTilesets, 
    createIsometricTileSet 
  } = require('./pixellab-utils');

  // Criar personagens
  if (assets.characters) {
    for (const char of assets.characters) {
      try {
        const result = await createCompleteCharacter(
          client,
          {
            description: char.description,
            name: char.name,
            n_directions: 8
          },
          char.animations || ['walking', 'breathing-idle']
        );
        results.characters.push(result);
      } catch (error) {
        console.error(`❌ Erro ao criar personagem "${char.description}":`, error);
        results.characters.push({ error: error instanceof Error ? error.message : 'Erro desconhecido' });
      }
    }
  }

  // Criar tilesets
  if (assets.tilesets && assets.tilesets.length > 0) {
    try {
      const tilesetResults = await createConnectedTilesets(client, assets.tilesets);
      results.tilesets = tilesetResults;
    } catch (error) {
      console.error('❌ Erro ao criar tilesets:', error);
      results.tilesets.push({ error: error instanceof Error ? error.message : 'Erro desconhecido' });
    }
  }

  // Criar tiles isométricos
  if (assets.isometricTiles) {
    const tileParams = assets.isometricTiles.map(tile => ({
      description: tile.description,
      shape: tile.shape || 'block',
      size: 32
    }));
    
    try {
      const tileResults = await createIsometricTileSet(client, tileParams);
      results.isometricTiles = tileResults;
    } catch (error) {
      console.error('❌ Erro ao criar tiles isométricos:', error);
      results.isometricTiles.push({ error: error instanceof Error ? error.message : 'Erro desconhecido' });
    }
  }

  return results;
}

// Exportação padrão para conveniência
export default {
  initPixellab,
  healthCheck,
  batchCreateAssets,
  // Re-exportações
  ...require('./pixellab-client'),
  ...require('./pixellab-utils'),
  ...require('./pixellab-examples')
};