/**
 * Exemplos de uso da API Pixellab
 * 
 * Demonstrações práticas de como usar o cliente Pixellab
 */

import { 
  setupPixellab, 
  CharacterPresets, 
  TilesetPresets,
  IsometricTilePresets,
  createCompleteCharacter,
  createConnectedTilesets,
  createIsometricTileSet,
  checkAccountBalance
} from './pixellab-utils';

/**
 * Exemplo 1: Criar um personagem de RPG completo
 */
export async function exampleCreateRPGCharacter(apiKey: string) {
  console.log('🎮 Exemplo 1: Criando personagem de RPG');
  
  const client = setupPixellab(apiKey);
  
  try {
    // Verificar saldo primeiro
    await checkAccountBalance(client);
    
    // Criar cavaleiro com animações
    const result = await createCompleteCharacter(
      client,
      {
        description: CharacterPresets.knight.description!,
        name: 'Sir Gallant',
        n_directions: 8,
        size: CharacterPresets.knight.size,
        proportions: CharacterPresets.knight.proportions,
        outline: CharacterPresets.knight.outline,
        shading: CharacterPresets.knight.shading,
        detail: CharacterPresets.knight.detail,
        view: CharacterPresets.knight.view
      },
      ['walking', 'breathing-idle', 'fight-stance-idle-8-frames']
    );
    
    console.log('✅ Personagem criado com sucesso!');
    console.log(`📥 Download: ${result.downloadUrl}`);
    console.log(`🔄 Animações em processamento: ${result.animationJobs.length}`);
    
    return result;
    
  } catch (error) {
    console.error('❌ Erro no exemplo 1:', error);
    throw error;
  }
}

/**
 * Exemplo 2: Criar cadeia de biomas conectados
 */
export async function exampleCreateBiomeChain(apiKey: string) {
  console.log('🌍 Exemplo 2: Criando cadeia de biomas');
  
  const client = setupPixellab(apiKey);
  
  try {
    // Verificar saldo primeiro
    await checkAccountBalance(client);
    
    // Criar cadeia de biomas: Oceano → Praia → Grama → Floresta → Montanha
    const results = await createConnectedTilesets(client, [
      {
        lower_description: 'deep ocean water with waves',
        upper_description: 'sandy beach with shells',
        transition_description: 'wet sand with foam'
      },
      {
        lower_description: 'sandy beach',
        upper_description: 'green grass with flowers',
        transition_description: 'dunes with sparse grass'
      },
      {
        lower_description: 'green grass',
        upper_description: 'dense forest with trees',
        transition_description: 'grass with scattered trees'
      },
      {
        lower_description: 'forest floor',
        upper_description: 'rocky mountain with snow',
        transition_description: 'rocky slopes with trees'
      }
    ]);
    
    console.log('✅ Cadeia de biomas criada com sucesso!');
    results.forEach((result, index) => {
      console.log(`   Bioma ${index + 1}: ${result.downloadUrl}`);
    });
    
    return results;
    
  } catch (error) {
    console.error('❌ Erro no exemplo 2:', error);
    throw error;
  }
}

/**
 * Exemplo 3: Criar conjunto de tiles isométricos para dungeon
 */
export async function exampleCreateDungeonTiles(apiKey: string) {
  console.log('🏰 Exemplo 3: Criando tiles para dungeon');
  
  const client = setupPixellab(apiKey);
  
  try {
    // Verificar saldo primeiro
    await checkAccountBalance(client);
    
    // Criar conjunto de tiles para uma dungeon
    const results = await createIsometricTileSet(client, [
      {
        description: 'stone floor with cracks',
        shape: 'thin tile',
        size: 32
      },
      {
        description: 'stone brick wall with moss',
        shape: 'thick tile',
        size: 32
      },
      {
        description: 'stone pillar with carvings',
        shape: 'block',
        size: 32
      },
      {
        description: 'wooden treasure chest with gold trim',
        shape: 'block',
        size: 32
      },
      {
        description: 'torch on wall with fire',
        shape: 'thick tile',
        size: 32
      },
      {
        description: 'stone staircase going up',
        shape: 'block',
        size: 32
      }
    ]);
    
    console.log('✅ Tiles de dungeon criados com sucesso!');
    results.forEach((result, index) => {
      console.log(`   Tile ${index + 1}: ${result.downloadUrl}`);
    });
    
    return results;
    
  } catch (error) {
    console.error('❌ Erro no exemplo 3:', error);
    throw error;
  }
}

/**
 * Exemplo 4: Criar múltiplos personagens para um jogo
 */
export async function exampleCreatePartyMembers(apiKey: string) {
  console.log('👥 Exemplo 4: Criando grupo de aventureiros');
  
  const client = setupPixellab(apiKey);
  
  try {
    // Verificar saldo primeiro
    await checkAccountBalance(client);
    
    const partyMembers = [
      {
        name: 'Knight',
        preset: CharacterPresets.knight,
        animations: ['walking', 'fight-stance-idle-8-frames']
      },
      {
        name: 'Wizard',
        preset: CharacterPresets.wizard,
        animations: ['walking', 'breathing-idle', 'fireball']
      },
      {
        name: 'Rogue',
        preset: CharacterPresets.rogue,
        animations: ['walking', 'crouching', 'crouched-walking']
      }
    ];
    
    const results = [];
    
    for (const member of partyMembers) {
      console.log(`🔄 Criando ${member.name}...`);
      
      const result = await createCompleteCharacter(
        client,
        {
          description: member.preset.description!,
          name: member.name,
          n_directions: 8,
          size: member.preset.size,
          proportions: member.preset.proportions,
          outline: member.preset.outline,
          shading: member.preset.shading,
          detail: member.preset.detail,
          view: member.preset.view
        },
        member.animations
      );
      
      results.push({
        name: member.name,
        ...result
      });
      
      console.log(`✅ ${member.name} criado com sucesso!`);
    }
    
    console.log('✅ Grupo completo criado com sucesso!');
    results.forEach(member => {
      console.log(`   ${member.name}: ${member.downloadUrl}`);
    });
    
    return results;
    
  } catch (error) {
    console.error('❌ Erro no exemplo 4:', error);
    throw error;
  }
}

/**
 * Exemplo 5: Criar tilesets para diferentes biomas
 */
export async function exampleCreateMultipleBiomes(apiKey: string) {
  console.log('🌲 Exemplo 5: Criando múltiplos biomas');
  
  const client = setupPixellab(apiKey);
  
  try {
    // Verificar saldo primeiro
    await checkAccountBalance(client);
    
    const biomes = [
      {
        name: 'Floresta Verde',
        preset: TilesetPresets.grassForest
      },
      {
        name: 'Vulcão',
        preset: TilesetPresets.lavaRock
      },
      {
        name: 'Tundra',
        preset: TilesetPresets.snowIce
      }
    ];
    
    const results = [];
    
    for (const biome of biomes) {
      console.log(`🔄 Criando ${biome.name}...`);
      
      const tilesetResponse = await client.createTileset({
        lower_description: biome.preset.lower_description!,
        upper_description: biome.preset.upper_description!,
        transition_description: biome.preset.transition_description,
        tile_size: { width: 16, height: 16 },
        view: biome.preset.view,
        transition_size: biome.preset.transition_size
      });
      
      if (!tilesetResponse.success) {
        console.warn(`⚠️ Falha ao criar ${biome.name}: ${tilesetResponse.error}`);
        continue;
      }
      
      const tilesetId = tilesetResponse.data.tileset_id;
      console.log(`✅ ${biome.name} criado: ${tilesetId}`);
      
      // Aguardar tileset ficar pronto
      const tileset = await client.waitForJob(
        (id) => client.getTileset(id),
        tilesetId,
        5000,
        60
      );
      
      results.push({
        name: biome.name,
        tilesetId,
        tileset,
        downloadUrl: tileset.download_url
      });
      
      console.log(`✅ ${biome.name} pronto!`);
    }
    
    console.log('✅ Biomas criados com sucesso!');
    results.forEach(biome => {
      console.log(`   ${biome.name}: ${biome.downloadUrl}`);
    });
    
    return results;
    
  } catch (error) {
    console.error('❌ Erro no exemplo 5:', error);
    throw error;
  }
}

/**
 * Função para executar todos os exemplos (usar com cuidado devido ao custo)
 */
export async function runAllExamples(apiKey: string) {
  console.log('🚀 Executando todos os exemplos da API Pixellab');
  console.log('⚠️  Atenção: Esta operação pode consumir muitos créditos!');
  
  try {
    // Exemplo 1: Personagem
    await exampleCreateRPGCharacter(apiKey);
    
    // Exemplo 2: Biomas conectados
    await exampleCreateBiomeChain(apiKey);
    
    // Exemplo 3: Tiles de dungeon
    await exampleCreateDungeonTiles(apiKey);
    
    // Exemplo 4: Grupo de personagens
    await exampleCreatePartyMembers(apiKey);
    
    // Exemplo 5: Múltiplos biomas
    await exampleCreateMultipleBiomes(apiKey);
    
    console.log('🎉 Todos os exemplos executados com sucesso!');
    
  } catch (error) {
    console.error('❌ Erro ao executar exemplos:', error);
    throw error;
  }
}

/**
 * Função para teste rápido com um exemplo simples
 */
export async function quickTest(apiKey: string) {
  console.log('🧪 Teste rápido da API Pixellab');
  
  const client = setupPixellab(apiKey);
  
  try {
    // Verificar saldo
    const balance = await checkAccountBalance(client);
    if (!balance) {
      throw new Error('Não foi possível verificar o saldo da conta');
    }
    
    console.log('✅ Cliente Pixellab configurado com sucesso!');
    console.log(`💰 Créditos disponíveis: ${balance.credits}`);
    console.log(`🔄 Gerações disponíveis: ${balance.generations}`);
    
    return {
      success: true,
      balance
    };
    
  } catch (error) {
    console.error('❌ Teste rápido falhou:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Erro desconhecido'
    };
  }
}