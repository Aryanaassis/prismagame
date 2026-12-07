/**
 * Utilitários para integração com a API Pixellab
 * 
 * Funções auxiliares para geração de assets de pixel art
 */

import { 
  PixellabClient, 
  CharacterCreationParams, 
  TilesetCreationParams,
  IsometricTileParams,
  initializePixellab,
  getPixellabClient
} from './pixellab-client';

/**
 * Inicializa o cliente Pixellab com a chave da API
 */
export function setupPixellab(apiKey: string): PixellabClient {
  return initializePixellab({
    apiKey,
    baseUrl: 'https://api.pixellab.ai/v2',
    timeout: 30000
  });
}

/**
 * Exemplos pré-configurados para criação de personagens
 */
export const CharacterPresets = {
  // Personagens de RPG
  knight: {
    description: 'brave knight with shining armor and sword',
    size: 48,
    proportions: '{"type": "preset", "name": "heroic"}',
    outline: 'single color black outline',
    shading: 'basic shading',
    detail: 'medium detail',
    view: 'low top-down'
  } as Partial<CharacterCreationParams>,

  wizard: {
    description: 'wise wizard with blue robes and staff',
    size: 48,
    proportions: '{"type": "preset", "name": "stylized"}',
    outline: 'single color black outline',
    shading: 'basic shading',
    detail: 'high detail',
    view: 'low top-down'
  } as Partial<CharacterCreationParams>,

  rogue: {
    description: 'stealthy rogue with leather armor and daggers',
    size: 48,
    proportions: '{"type": "preset", "name": "realistic_male"}',
    outline: 'single color black outline',
    shading: 'basic shading',
    detail: 'medium detail',
    view: 'low top-down'
  } as Partial<CharacterCreationParams>,

  // Criaturas
  goblin: {
    description: 'ugly goblin with green skin and sharp teeth',
    size: 32,
    proportions: '{"type": "preset", "name": "chibi"}',
    outline: 'single color black outline',
    shading: 'basic shading',
    detail: 'medium detail',
    view: 'low top-down'
  } as Partial<CharacterCreationParams>,

  dragon: {
    description: 'fierce dragon with scales and wings',
    size: 64,
    proportions: '{"type": "preset", "name": "stylized"}',
    outline: 'single color black outline',
    shading: 'basic shading',
    detail: 'high detail',
    view: 'low top-down'
  } as Partial<CharacterCreationParams>
};

/**
 * Exemplos pré-configurados para tilesets
 */
export const TilesetPresets = {
  // Biomas naturais
  oceanBeach: {
    lower_description: 'deep ocean water with waves',
    upper_description: 'sandy beach with shells',
    transition_description: 'wet sand with foam',
    tile_size: { width: 16, height: 16 },
    view: 'high top-down',
    transition_size: 0.25
  } as Partial<TilesetCreationParams>,

  beachGrass: {
    lower_description: 'sandy beach',
    upper_description: 'green grass with flowers',
    transition_description: 'dunes with sparse grass',
    tile_size: { width: 16, height: 16 },
    view: 'high top-down',
    transition_size: 0.25
  } as Partial<TilesetCreationParams>,

  grassForest: {
    lower_description: 'green grass',
    upper_description: 'dense forest with trees',
    transition_description: 'grass with scattered trees',
    tile_size: { width: 16, height: 16 },
    view: 'high top-down',
    transition_size: 0.25
  } as Partial<TilesetCreationParams>,

  forestMountain: {
    lower_description: 'forest floor',
    upper_description: 'rocky mountain with snow',
    transition_description: 'rocky slopes with trees',
    tile_size: { width: 16, height: 16 },
    view: 'high top-down',
    transition_size: 0.25
  } as Partial<TilesetCreationParams>,

  // Biomas especiais
  lavaRock: {
    lower_description: 'molten lava with bubbles',
    upper_description: 'volcanic rock with cracks',
    transition_description: 'cooling lava with rock formations',
    tile_size: { width: 16, height: 16 },
    view: 'high top-down',
    transition_size: 0.25
  } as Partial<TilesetCreationParams>,

  snowIce: {
    lower_description: 'frozen ice',
    upper_description: 'snow covered ground',
    transition_description: 'snow on ice',
    tile_size: { width: 16, height: 16 },
    view: 'high top-down',
    transition_size: 0.25
  } as Partial<TilesetCreationParams>
};

/**
 * Exemplos pré-configurados para tiles isométricos
 */
export const IsometricTilePresets = {
  // Terreno
  grassBlock: {
    description: 'grass on top of dirt block',
    image_size: { width: 32, height: 32 },
    isometric_tile_shape: 'block',
    detail: 'medium detail'
  } as Partial<IsometricTileParams>,

  stoneWall: {
    description: 'stone brick wall with moss',
    image_size: { width: 32, height: 32 },
    isometric_tile_shape: 'thick tile',
    detail: 'high detail'
  } as Partial<IsometricTileParams>,

  woodenFloor: {
    description: 'wooden floor planks',
    image_size: { width: 32, height: 32 },
    isometric_tile_shape: 'thin tile',
    detail: 'medium detail'
  } as Partial<IsometricTileParams>,

  // Objetos
  treasureChest: {
    description: 'wooden treasure chest with gold trim',
    image_size: { width: 32, height: 32 },
    isometric_tile_shape: 'block',
    detail: 'high detail'
  } as Partial<IsometricTileParams>,

  crystal: {
    description: 'magic crystal with glowing interior',
    image_size: { width: 32, height: 32 },
    isometric_tile_shape: 'block',
    detail: 'high detail'
  } as Partial<IsometricTileParams>,

  barrel: {
    description: 'wooden barrel with metal bands',
    image_size: { width: 32, height: 32 },
    isometric_tile_shape: 'block',
    detail: 'medium detail'
  } as Partial<IsometricTileParams>
};

/**
 * Utilitário para criar um personagem completo com animações
 */
export async function createCompleteCharacter(
  client: PixellabClient,
  params: CharacterCreationParams,
  animations: string[] = ['walking', 'breathing-idle']
) {
  try {
    console.log('🔄 Criando personagem...');
    
    // Criar personagem
    const characterResponse = await client.createCharacter(params);
    
    if (!characterResponse.success) {
      throw new Error(`Falha ao criar personagem: ${characterResponse.error}`);
    }
    
    const characterId = characterResponse.data.character_id;
    console.log(`✅ Personagem criado: ${characterId}`);
    
    // Aguardar personagem ficar pronto
    console.log('⏳ Aguardando personagem ficar pronto...');
    const character = await client.waitForJob(
      (id) => client.getCharacter(id),
      characterId,
      5000,
      60 // 5 minutos máximo
    );
    
    console.log(`✅ Personagem pronto: ${characterId}`);
    
    // Criar animações
    const animationJobs = [];
    for (const animation of animations) {
      console.log(`🔄 Criando animação: ${animation}`);
      const animationResponse = await client.animateCharacter({
        character_id: characterId,
        template_animation_id: animation
      });
      
      if (animationResponse.success) {
        animationJobs.push({
          animation,
          jobId: animationResponse.data.job_id
        });
        console.log(`✅ Animação ${animation} em processamento`);
      } else {
        console.warn(`⚠️ Falha ao criar animação ${animation}: ${animationResponse.error}`);
      }
    }
    
    return {
      characterId,
      character,
      animationJobs,
      downloadUrl: character.download_url
    };
    
  } catch (error) {
    console.error('❌ Erro ao criar personagem completo:', error);
    throw error;
  }
}

/**
 * Utilitário para criar uma cadeia de tilesets conectados
 */
export async function createConnectedTilesets(
  client: PixellabClient,
  tilesetChain: Array<{
    lower_description: string;
    upper_description: string;
    transition_description?: string;
  }>
) {
  try {
    console.log('🔄 Criando cadeia de tilesets...');
    
    const results = [];
    let previousBaseTileId: string | undefined;
    
    for (let i = 0; i < tilesetChain.length; i++) {
      const tilesetParams = tilesetChain[i];
      console.log(`🔄 Criando tileset ${i + 1}/${tilesetChain.length}: ${tilesetParams.lower_description} → ${tilesetParams.upper_description}`);
      
      const tilesetResponse = await client.createTileset({
        ...tilesetParams,
        lower_base_tile_id: previousBaseTileId,
        tile_size: { width: 16, height: 16 },
        view: 'high top-down',
        transition_size: 0.25
      } as TilesetCreationParams);
      
      if (!tilesetResponse.success) {
        throw new Error(`Falha ao criar tileset: ${tilesetResponse.error}`);
      }
      
      const tilesetId = tilesetResponse.data.tileset_id;
      console.log(`✅ Tileset criado: ${tilesetId}`);
      
      // Aguardar tileset ficar pronto
      console.log('⏳ Aguardando tileset ficar pronto...');
      const tileset = await client.waitForJob(
        (id) => client.getTileset(id),
        tilesetId,
        5000,
        60 // 5 minutos máximo
      );
      
      console.log(`✅ Tileset pronto: ${tilesetId}`);
      
      // Salvar base tile ID para o próximo tileset
      previousBaseTileId = tilesetResponse.data.upper_base_tile_id;
      
      results.push({
        tilesetId,
        tileset,
        downloadUrl: tileset.download_url,
        baseTileId: previousBaseTileId
      });
    }
    
    return results;
    
  } catch (error) {
    console.error('❌ Erro ao criar cadeia de tilesets:', error);
    throw error;
  }
}

/**
 * Utilitário para criar um conjunto de tiles isométricos
 */
export async function createIsometricTileSet(
  client: PixellabClient,
  tiles: Array<{
    description: string;
    shape?: 'thick tile' | 'thin tile' | 'block';
    size?: number;
  }>
) {
  try {
    console.log('🔄 Criando conjunto de tiles isométricos...');
    
    const results = [];
    
    for (let i = 0; i < tiles.length; i++) {
      const tile = tiles[i];
      console.log(`🔄 Criando tile ${i + 1}/${tiles.length}: ${tile.description}`);
      
      const tileResponse = await client.createIsometricTile({
        description: tile.description,
        image_size: { width: tile.size || 32, height: tile.size || 32 },
        isometric_tile_shape: tile.shape || 'block',
        detail: 'medium detail'
      } as IsometricTileParams);
      
      if (!tileResponse.success) {
        throw new Error(`Falha ao criar tile: ${tileResponse.error}`);
      }
      
      const tileId = tileResponse.data.tile_id;
      console.log(`✅ Tile criado: ${tileId}`);
      
      // Aguardar tile ficar pronto
      console.log('⏳ Aguardando tile ficar pronto...');
      const isometricTile = await client.waitForJob(
        (id) => client.getIsometricTile(id),
        tileId,
        5000,
        60 // 5 minutos máximo
      );
      
      console.log(`✅ Tile pronto: ${tileId}`);
      
      results.push({
        tileId,
        tile: isometricTile,
        downloadUrl: isometricTile.download_url
      });
    }
    
    return results;
    
  } catch (error) {
    console.error('❌ Erro ao criar conjunto de tiles isométricos:', error);
    throw error;
  }
}

/**
 * Utilitário para verificar o saldo da conta
 */
export async function checkAccountBalance(client: PixellabClient) {
  try {
    const balanceResponse = await client.getBalance();
    
    if (balanceResponse.success) {
      const { credits, generations } = balanceResponse.data;
      console.log(`💰 Saldo da conta:`);
      console.log(`   Créditos: ${credits}`);
      console.log(`   Gerações: ${generations}`);
      return balanceResponse.data;
    } else {
      console.error('❌ Erro ao verificar saldo:', balanceResponse.error);
      return null;
    }
  } catch (error) {
    console.error('❌ Erro ao verificar saldo:', error);
    return null;
  }
}

/**
 * Exportar todos os tipos e funções principais
 */
export * from './pixellab-client';