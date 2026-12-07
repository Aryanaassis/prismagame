// Script para testar o sistema de sprites
console.log('=== Teste do Sistema de Sprites ===');

// Simular localStorage para teste
const localStorageMock = {
  getItem: (key) => {
    if (key === 'prismma-sprites-v1') {
      // Simular um sprite carregado para plains-tile
      return JSON.stringify([
        {
          id: 'test-plains-sprite',
          name: 'Grama Verde',
          description: 'Tile de grama verde para planícies',
          type: 'tile',
          size: 32,
          style: 'uploaded sprite',
          imageData: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
          filePath: '/sprites/tiles/grama-verde.png',
          createdAt: new Date().toISOString(),
          tags: ['grama', 'verde', 'plains']
        }
      ]);
    }
    return null;
  }
};

// Testar função getLocalSprites
function getLocalSprites() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return [];
    }
    
    const stored = localStorage.getItem('prismma-sprites-v1');
    if (!stored) return [];
    
    const storedSprites = JSON.parse(stored);
    
    return storedSprites.map((storedSprite) => ({
      id: `local-${storedSprite.id}`,
      path: storedSprite.imageData,
      width: storedSprite.size,
      height: storedSprite.size,
      category: mapSpriteTypeToCategory(storedSprite.type),
      description: storedSprite.description
    }));
  } catch (error) {
    console.error('Erro ao carregar sprites locais:', error);
    return [];
  }
}

function mapSpriteTypeToCategory(type) {
  switch (type) {
    case 'tile':
    case 'hexatile':
      return 'map';
    case 'item':
      return 'items';
    case 'character':
      return 'characters';
    default:
      return 'ui';
  }
}

// Substituir localStorage global para teste
global.localStorage = localStorageMock;

// Testar
console.log('Sprites locais encontrados:', getLocalSprites());

// Testar mapeamento de tile types para sprite IDs
const tileTypes = ['plains', 'forest', 'mountain', 'water', 'desert'];
const getTileSpriteId = (tileType) => {
  switch (tileType) {
    case 'plains': return 'plains-tile';
    case 'forest': return 'forest-tile';
    case 'mountain': return 'mountain-tile';
    case 'water': return 'water-tile';
    case 'desert': return 'desert-tile';
    case 'fortress': return 'plains-tile';
    default: return 'plains-tile';
  }
};

console.log('\n=== Mapeamento de Tiles ===');
tileTypes.forEach(type => {
  console.log(`Tile: ${type} -> Sprite ID: ${getTileSpriteId(type)}`);
});

console.log('\n=== Teste Concluído ===');