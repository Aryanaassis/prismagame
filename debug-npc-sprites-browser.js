/**
 * Script de Debug para NPC Sprites - Para executar no console do navegador
 * 
 * Copie e cole este código no console do navegador enquanto estiver na página do jogo
 */

// Função para verificar sprites locais carregados
function checkLocalSprites() {
  console.log('=== VERIFICANDO SPRITES LOCAIS ===');
  
  try {
    // Verificar sistema antigo (SpriteManager)
    const spriteKeys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('sprite-')) {
        spriteKeys.push(key);
      }
    }
    
    console.log('Sprites do sistema antigo:', spriteKeys);
    
    // Verificar sistema novo (sprite-storage)
    const stored = localStorage.getItem('prismma-sprites-v1');
    if (stored) {
      const storedSprites = JSON.parse(stored);
      console.log('Sprites do sistema novo:', storedSprites);
      
      // Verificar sprites de NPCs específicos
      const npcSprites = storedSprites.filter(sprite => 
        sprite.id.includes('character') || 
        sprite.tags?.includes('npc') ||
        sprite.type === 'character'
      );
      
      console.log('Sprites de NPCs encontrados:', npcSprites);
    } else {
      console.log('Nenhum sprite encontrado no sistema novo');
    }
    
  } catch (error) {
    console.error('Erro ao verificar sprites locais:', error);
  }
}

// Função para verificar mapeamento de NPCs para sprites
function checkNPCMapping() {
  console.log('\n=== VERIFICANDO MAPEAMENTO NPCs ===');
  
  const npcProfessions = ['Merchant', 'Guard', 'Blacksmith', 'Herbalist', 'Mystic'];
  
  npcProfessions.forEach(profession => {
    let spriteId = '';
    
    switch (profession) {
      case 'Merchant':
        spriteId = 'character-merchant';
        break;
      case 'Guard':
        spriteId = 'character-guard';
        break;
      case 'Blacksmith':
        spriteId = 'character-blacksmith';
        break;
      case 'Herbalist':
        spriteId = 'character-herbalist';
        break;
      case 'Mystic':
        spriteId = 'character-mage';
        break;
      default:
        spriteId = 'character-player';
    }
    
    console.log(`NPC ${profession} -> Sprite ID: ${spriteId}`);
    
    // Verificar se o sprite existe
    const spriteDef = getSprite(spriteId);
    console.log(`  Sprite encontrado: ${!!spriteDef}, Path: ${spriteDef?.path}`);
  });
}

// Função para simular a função getSprite do sistema
function getSprite(spriteId) {
  // Simulação da função getSprite do sistema
  const SPRITE_CATALOG = {
    'character-merchant': { id: 'character-merchant', path: '/sprites/characters/placeholder-characters.svg' },
    'character-guard': { id: 'character-guard', path: '/sprites/characters/placeholder-characters.svg' },
    'character-blacksmith': { id: 'character-blacksmith', path: '/sprites/characters/placeholder-characters.svg' },
    'character-herbalist': { id: 'character-herbalist', path: '/sprites/characters/placeholder-characters.svg' },
    'character-mage': { id: 'character-mage', path: '/sprites/characters/placeholder-characters.svg' },
    'character-player': { id: 'character-player', path: '/sprites/characters/placeholder-characters.svg' }
  };
  
  // Verificar sprites locais primeiro
  const localSprites = getLocalSprites();
  const localSprite = localSprites.find(sprite => sprite.id === `local-${spriteId}`);
  
  if (localSprite) {
    return localSprite;
  }
  
  return SPRITE_CATALOG[spriteId];
}

// Função para obter sprites locais
function getLocalSprites() {
  const localSprites = [];
  
  // Verificar sistema antigo
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith('sprite-')) {
      const spriteId = key.replace('sprite-', '');
      const imageData = localStorage.getItem(key);
      if (imageData) {
        localSprites.push({
          id: `local-${spriteId}`,
          path: imageData,
          width: 32,
          height: 32,
          category: 'characters',
          description: `Sprite para ${spriteId}`
        });
      }
    }
  }
  
  // Verificar sistema novo
  const stored = localStorage.getItem('prismma-sprites-v1');
  if (stored) {
    const storedSprites = JSON.parse(stored);
    storedSprites.forEach((storedSprite) => {
      localSprites.push({
        id: `local-${storedSprite.id}`,
        path: storedSprite.imageData,
        width: storedSprite.size,
        height: storedSprite.size,
        category: 'characters',
        description: storedSprite.description
      });
    });
  }
  
  return localSprites;
}

// Função para verificar dados dos NPCs no Region View
function checkNPCData() {
  console.log('\n=== VERIFICANDO DADOS DOS NPCs ===');
  
  // Simular dados dos NPCs do mockNPCs
  const mockNPCs = [
    { id: 'npc-1', name: 'Old Man Willow', profession: 'Herbalist' },
    { id: 'npc-2', name: 'Grizelda the Blacksmith', profession: 'Blacksmith' },
    { id: 'npc-3', name: 'Captain Valerius', profession: 'Guard' },
    { id: 'npc-4', name: 'Silas the Wanderer', profession: 'Merchant' }
  ];
  
  mockNPCs.forEach(npc => {
    console.log(`NPC: ${npc.name}, Profissão: ${npc.profession}`);
    
    // Verificar qual sprite seria usado
    let spriteId = '';
    switch (npc.profession) {
      case 'Merchant':
        spriteId = 'character-merchant';
        break;
      case 'Guard':
        spriteId = 'character-guard';
        break;
      case 'Blacksmith':
        spriteId = 'character-blacksmith';
        break;
      case 'Herbalist':
        spriteId = 'character-herbalist';
        break;
      default:
        spriteId = 'character-player';
    }
    
    const spriteDef = getSprite(spriteId);
    console.log(`  Sprite ID: ${spriteId}, Encontrado: ${!!spriteDef}, Path: ${spriteDef?.path}`);
  });
}

// Função para verificar se a função renderNPCSprite está sendo chamada
function checkRenderNPCSprite() {
  console.log('\n=== VERIFICANDO FUNÇÃO renderNPCSprite ===');
  
  // Simular a função renderNPCSprite
  function renderNPCSprite(npc) {
    console.log(`renderNPCSprite chamada para: ${npc.name} (${npc.profession})`);
    
    let spriteId = '';
    switch (npc.profession) {
      case 'Merchant':
        spriteId = 'character-merchant';
        break;
      case 'Guard':
        spriteId = 'character-guard';
        break;
      case 'Blacksmith':
        spriteId = 'character-blacksmith';
        break;
      case 'Herbalist':
        spriteId = 'character-herbalist';
        break;
      case 'Mystic':
        spriteId = 'character-mage';
        break;
      default:
        spriteId = 'character-player';
    }
    
    const spriteDef = getSprite(spriteId);
    console.log(`  Sprite ID: ${spriteId}, Encontrado: ${!!spriteDef}`);
    
    if (spriteDef && spriteDef.path) {
      console.log(`  Renderizando sprite: ${spriteDef.path}`);
      return `<img src="${spriteDef.path}" alt="${npc.profession}" />`;
    } else {
      console.log(`  Fallback para ícone Lucide`);
      return `<div>Fallback Icon</div>`;
    }
  }
  
  // Testar com NPCs de exemplo
  const testNPCs = [
    { name: 'Test Merchant', profession: 'Merchant' },
    { name: 'Test Guard', profession: 'Guard' },
    { name: 'Test Blacksmith', profession: 'Blacksmith' },
    { name: 'Test Herbalist', profession: 'Herbalist' }
  ];
  
  testNPCs.forEach(npc => {
    renderNPCSprite(npc);
  });
}

// Executar todas as verificações
console.log('=== INICIANDO DEBUG DE NPC SPRITES ===');
checkLocalSprites();
checkNPCMapping();
checkNPCData();
checkRenderNPCSprite();
console.log('=== DEBUG COMPLETO ===');

// Instruções para usar:
// 1. Abra o console do navegador (F12 -> Console)
// 2. Cole este código e pressione Enter
// 3. Verifique os logs para identificar o problema