# Sistema de Sprites e APIs

## Visão Geral

O sistema de sprites gerencia todos os elementos visuais do jogo, incluindo personagens, itens, estruturas e efeitos. O sistema suporta upload de sprites personalizados e integração com APIs externas para geração de conteúdo.

## Estrutura de Dados

### Tipos Principais

```typescript
// Sprite
interface Sprite {
  id: string;
  name: string;
  category: SpriteCategory;
  subcategory: SpriteSubcategory;
  url: string;
  size: SpriteSize;
  layers: SpriteLayer[];
  metadata: SpriteMetadata;
  uploadDate: Date;
  isCustom: boolean;
}

// Categoria de Sprite
interface SpriteCategory {
  id: string;
  name: string;
  description: string;
  subcategories: SpriteSubcategory[];
  defaultSprite: string;
}

// Camada de Sprite
interface SpriteLayer {
  type: 'base' | 'overlay' | 'character' | 'player';
  spriteId: string;
  zIndex: number;
  opacity: number;
  blendMode: BlendMode;
}
```

## Categorias de Sprites

### Categorias Principais

#### World View
- **Biomas**: Terreno, vegetação, água
- **Estruturas**: Edifícios, ruínas, pontos de interesse
- **Efeitos**: Clima, partículas, iluminação

#### Region View
- **Tiles**: Hexágonos individuais
- **NPCs**: Personagens não jogáveis
- **Recursos**: Minerais, plantas, objetos coletáveis

#### Itens
- **Armas**: Espadas, arcos, cajados
- **Armaduras**: Elmos, armaduras, escudos
- **Consumíveis**: Poções, alimentos, scrolls
- **Recursos**: Minérios, madeira, ervas

#### Criaturas
- **Animais**: Lobos, ursos, pássaros
- **Monstros**: Goblins, orcs, dragões
- **Bosses**: Inimigos especiais

#### NPCs
- **Comerciantes**: Vendedores, ferreiros
- **Quest Givers**: Doadores de missões
- **Companions**: Acompanhantes do jogador

## Sistema de Upload

### Funcionalidades de Upload

#### Upload de Arquivos
```typescript
interface UploadSystem {
  supportedFormats: string[]; // ['png', 'jpg', 'gif', 'svg']
  maxFileSize: number; // 5MB
  autoResize: boolean;
  qualitySettings: QualitySettings;
  
  uploadSprite(file: File, category: string, metadata: SpriteMetadata): Promise<Sprite>;
  validateSprite(file: File): ValidationResult;
  processSprite(imageData: ImageData): ProcessedSprite;
}
```

#### Validação de Sprites
- **Formato**: PNG, JPG, GIF, SVG
- **Tamanho**: Máximo 5MB
- **Dimensões**: Múltiplos de 16px (16x16, 32x32, 64x64)
- **Transparência**: Suporte a canal alpha

### Armazenamento Local

#### LocalStorage
```typescript
interface SpriteStorage {
  sprites: Map<string, Sprite>;
  categories: Map<string, SpriteCategory>;
  userSprites: Map<string, Sprite>;
  
  saveSprite(sprite: Sprite): void;
  loadSprite(spriteId: string): Sprite | null;
  deleteSprite(spriteId: string): void;
  getSpritesByCategory(category: string): Sprite[];
}
```

#### Estrutura de Dados
```json
{
  "sprites": {
    "player-avatar": {
      "id": "player-avatar",
      "name": "Avatar do Jogador",
      "category": "characters",
      "subcategory": "player",
      "url": "data:image/png;base64,...",
      "size": { "width": 32, "height": 32 },
      "isCustom": true,
      "uploadDate": "2024-01-01T00:00:00Z"
    }
  }
}
```

## Sistema de Múltiplas Camadas

### Camadas de Renderização

#### Base Layer
- **Função**: Fundo do tile/hexágono
- **Exemplos**: Grama, água, pedra
- **Propriedades**: Sem transparência, tamanho fixo

#### Overlay Layer
- **Função**: Elementos sobrepostos
- **Exemplos**: Árvores, rochas, construções
- **Propriedades**: Transparência parcial, animações

#### Character Layer
- **Função**: Personagens e NPCs
- **Exemplos**: Jogador, inimigos, comerciantes
- **Propriedades**: Animação, direção, estados

#### Player Layer
- **Função**: Jogador principal
- **Exemplos**: Avatar customizado
- **Propriedades**: Prioridade máxima, efeitos especiais

### Composição de Sprites

```typescript
interface SpriteComposition {
  base: SpriteLayer;
  overlays: SpriteLayer[];
  characters: SpriteLayer[];
  player: SpriteLayer;
  
  render(): HTMLCanvasElement;
  updateLayer(layerType: string, spriteId: string): void;
  getCompositionHash(): string;
}
```

## Integração com API Pixellab

### Configuração da API

```typescript
interface PixellabConfig {
  apiKey: string;
  baseUrl: string;
  timeout: number;
  retryAttempts: number;
  
  // Endpoints
  endpoints: {
    createCharacter: string;
    createTile: string;
    createTileset: string;
    getStatus: string;
  };
}
```

### Funcionalidades da API

#### Criação de Personagens
```typescript
interface CharacterCreation {
  description: string;
  directions: number; // 4 ou 8
  size: number; // 16-128px
  proportions: Proportions;
  style: CharacterStyle;
  
  create(): Promise<CharacterJob>;
  getStatus(jobId: string): Promise<CharacterStatus>;
  download(characterId: string): Promise<Blob>;
}
```

#### Criação de Tiles
```typescript
interface TileCreation {
  description: string;
  size: number; // 16-64px
  shape: TileShape; // thin, thick, block
  style: TileStyle;
  
  create(): Promise<TileJob>;
  getStatus(tileId: string): Promise<TileStatus>;
}
```

#### Criação de Tilesets
```typescript
interface TilesetCreation {
  lowerDescription: string;
  upperDescription: string;
  transitionSize: number; // 0, 0.25, 0.5, 1.0
  tileSize: { width: number; height: number };
  style: TilesetStyle;
  
  create(): Promise<TilesetJob>;
  getStatus(tilesetId: string): Promise<TilesetStatus>;
}
```

### Proxy Local

#### Configuração do Proxy
```typescript
interface ProxyConfig {
  enabled: boolean;
  port: number;
  corsHeaders: Record<string, string>;
  cache: CacheConfig;
  rateLimit: RateLimitConfig;
}
```

#### Implementação do Proxy
```typescript
// Next.js API Route
export async function POST(request: NextRequest) {
  const { endpoint, data } = await request.json();
  
  // Adicionar headers de autenticação
  const headers = {
    'Authorization': `Bearer ${process.env.PIXELLAB_API_KEY}`,
    'Content-Type': 'application/json',
    ...request.headers
  };
  
  // Fazer requisição para API Pixellab
  const response = await fetch(`${PIXELLAB_BASE_URL}${endpoint}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(data)
  });
  
  return Response.json(await response.json());
}
```

## Sistema de SpriteManager

### Gerenciamento Centralizado

```typescript
class SpriteManager {
  private sprites: Map<string, Sprite> = new Map();
  private categories: Map<string, SpriteCategory> = new Map();
  private loadCallbacks: Map<string, Function[]> = new Map();
  
  // Métodos principais
  registerSprite(sprite: Sprite): void;
  getSprite(spriteId: string): Sprite | null;
  getSpritesByCategory(category: string): Sprite[];
  loadSprite(spriteId: string): Promise<Sprite>;
  preloadSprites(spriteIds: string[]): Promise<void>;
  
  // Gerenciamento de upload
  uploadSprite(file: File, metadata: SpriteMetadata): Promise<Sprite>;
  deleteSprite(spriteId: string): boolean;
  replaceSprite(oldId: string, newSprite: Sprite): void;
}
```

### Catálogo de Sprites

#### Sprites do Mundo
```typescript
const worldSprites: SpriteCategory = {
  id: 'world',
  name: 'Mundo',
  subcategories: [
    {
      id: 'biomes',
      name: 'Biomas',
      sprites: ['plains', 'forest', 'mountains', 'desert', 'swamp']
    },
    {
      id: 'structures',
      name: 'Estruturas',
      sprites: ['house', 'castle', 'bridge', 'ruins']
    }
  ]
};
```

#### Sprites de Personagens
```typescript
const characterSprites: SpriteCategory = {
  id: 'characters',
  name: 'Personagens',
  subcategories: [
    {
      id: 'player',
      name: 'Jogador',
      sprites: ['player-base', 'player-armor', 'player-weapon']
    },
    {
      id: 'npcs',
      name: 'NPCs',
      sprites: ['merchant', 'blacksmith', 'guard', 'mage']
    }
  ]
};
```

## Sistema de Animação

### Tipos de Animação

#### Spritesheets
```typescript
interface Spritesheet {
  spriteId: string;
  frameWidth: number;
  frameHeight: number;
  frameCount: number;
  fps: number;
  loop: boolean;
  
  getFrame(frameNumber: number): SpriteFrame;
  update(deltaTime: number): void;
}
```

#### Animação por Estado
```typescript
interface StateAnimation {
  state: CharacterState; // 'idle', 'walking', 'attacking'
  spritesheet: Spritesheet;
  transitions: AnimationTransition[];
  
  play(): void;
  stop(): void;
  transitionTo(newState: CharacterState): boolean;
}
```

### Sistema de Partículas

```typescript
interface ParticleSystem {
  emitter: ParticleEmitter;
  particles: Particle[];
  textures: Sprite[];
  
  emit(count: number): void;
  update(deltaTime: number): void;
  render(context: CanvasRenderingContext2D): void;
}
```

## Interface do Usuário

### Componentes de Sprite

#### SpriteUploader
```typescript
interface SpriteUploaderProps {
  category: string;
  onUpload: (sprite: Sprite) => void;
  allowedFormats: string[];
  maxSize: number;
}
```

#### SpriteSelector
```typescript
interface SpriteSelectorProps {
  category: string;
  selectedSprite: string | null;
  onSelect: (spriteId: string) => void;
  showCustom: boolean;
}
```

#### SpritePreview
```typescript
interface SpritePreviewProps {
  spriteId: string;
  size: number;
  showInfo: boolean;
  onEdit?: (spriteId: string) => void;
}
```

### Página de Administração

#### Funcionalidades
- **Upload de sprites**: Interface drag & drop
- **Gerenciamento de categorias**: Organização hierárquica
- **Preview em tempo real**: Visualização instantânea
- **Substituição automática**: Troca de sprites padrão
- **Backup e restore**: Salvamento de configurações

## Configurações de Performance

### Otimizações

#### Cache de Sprites
```typescript
interface SpriteCache {
  maxSize: number;
  ttl: number; // Time to live em milissegundos
  
  get(spriteId: string): Sprite | null;
  set(spriteId: string, sprite: Sprite): void;
  clear(): void;
  preload(prioritySprites: string[]): Promise<void>;
}
```

#### Lazy Loading
```typescript
interface LazyLoading {
  enabled: boolean;
  viewportThreshold: number; // pixels
  priorityQueue: string[];
  
  shouldLoad(spriteId: string, position: Vector2): boolean;
  addToQueue(spriteId: string, priority: number): void;
  loadNext(): Promise<void>;
}
```

### Configurações de Qualidade

```typescript
interface QualitySettings {
  textureFiltering: 'nearest' | 'linear';
  mipmapping: boolean;
  compression: 'none' | 'lossy' | 'lossless';
  maxResolution: number;
  
  applySettings(quality: 'low' | 'medium' | 'high'): void;
}
```

## Integração com Game Engine

### Renderização no RegionGrid

```typescript
class RegionGridRenderer {
  private context: CanvasRenderingContext2D;
  private spriteManager: SpriteManager;
  
  renderTile(tile: Tile, position: Vector2): void {
    const baseSprite = this.spriteManager.getSprite(tile.baseSpriteId);
    const overlaySprite = this.spriteManager.getSprite(tile.overlaySpriteId);
    
    // Renderizar camada base
    this.context.drawImage(baseSprite.image, position.x, position.y);
    
    // Renderizar camadas sobrepostas
    if (overlaySprite) {
      this.context.drawImage(overlaySprite.image, position.x, position.y);
    }
    
    // Renderizar personagens
    tile.characters.forEach(character => {
      const characterSprite = this.spriteManager.getSprite(character.spriteId);
      this.context.drawImage(characterSprite.image, position.x, position.y);
    });
  }
}
```

### Sistema de Eventos

```typescript
interface SpriteEvents {
  onSpriteLoaded: (spriteId: string) => void;
  onSpriteError: (spriteId: string, error: Error) => void;
  onUploadComplete: (sprite: Sprite) => void;
  onCategoryChange: (category: string) => void;
}
```

Esta documentação fornece uma base completa para expansão e gerenciamento do sistema de sprites e integração com APIs externas.