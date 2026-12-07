# Proposta de Correções para o Sistema de Sprites

## Plano de Correção Baseado na Auditoria

### 1. Unificação da Estrutura de Dados

#### Problema Identificado
Estruturas de dados incompatíveis entre documentação e implementação.

#### Proposta de Correção
```typescript
// Nova estrutura unificada em src/lib/sprite-types.ts
export interface Sprite {
  id: string;
  name: string;
  category: SpriteCategory;
  subcategory?: string;
  path: string;
  width: number;
  height: number;
  layers?: SpriteLayer[];
  metadata: SpriteMetadata;
  uploadDate: Date;
  isCustom: boolean;
  description: string;
}

export interface SpriteLayer {
  type: 'base' | 'overlay' | 'character' | 'player';
  spriteId: string;
  zIndex: number;
  opacity: number;
  blendMode: BlendMode;
}

export interface SpriteMetadata {
  tags: string[];
  author?: string;
  version?: string;
  license?: string;
}

export type SpriteCategory = 'world' | 'region' | 'items' | 'creatures' | 'npcs' | 'ui';
```

### 2. Sistema de Categorias Hierárquicas

#### Problema Identificado
Categorias simplificadas sem subcategorias.

#### Proposta de Correção
```typescript
// src/lib/sprite-categories.ts
export const SPRITE_CATEGORIES = {
  world: {
    id: 'world',
    name: 'World View',
    subcategories: {
      biomes: { name: 'Biomas', sprites: ['plains', 'forest', 'mountains'] },
      structures: { name: 'Estruturas', sprites: ['house', 'castle', 'bridge'] },
      effects: { name: 'Efeitos', sprites: ['weather', 'particles'] }
    }
  },
  region: {
    id: 'region',
    name: 'Region View',
    subcategories: {
      tiles: { name: 'Tiles', sprites: ['hex-tile', 'square-tile'] },
      npcs: { name: 'NPCs', sprites: ['merchant', 'guard', 'blacksmith'] },
      resources: { name: 'Recursos', sprites: ['minerals', 'plants'] }
    }
  },
  // ... outras categorias
} as const;
```

### 3. Sistema de Múltiplas Camadas

#### Problema Identificado
Nenhuma implementação de sistema de camadas.

#### Proposta de Correção
```typescript
// src/lib/sprite-composition.ts
export class SpriteComposition {
  private base: SpriteLayer | null = null;
  private overlays: SpriteLayer[] = [];
  private characters: SpriteLayer[] = [];
  private player: SpriteLayer | null = null;

  constructor(private spriteManager: SpriteManager) {}

  setBaseLayer(spriteId: string): void {
    this.base = {
      type: 'base',
      spriteId,
      zIndex: 0,
      opacity: 1,
      blendMode: 'normal'
    };
  }

  addOverlay(spriteId: string, zIndex: number = 1): void {
    this.overlays.push({
      type: 'overlay',
      spriteId,
      zIndex,
      opacity: 1,
      blendMode: 'normal'
    });
  }

  async render(): Promise<HTMLCanvasElement> {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d')!;

    // Renderizar em ordem de zIndex
    const allLayers = [
      this.base,
      ...this.overlays,
      ...this.characters,
      this.player
    ].filter(Boolean).sort((a, b) => a!.zIndex - b!.zIndex);

    for (const layer of allLayers) {
      if (layer) {
        const sprite = await this.spriteManager.loadSprite(layer.spriteId);
        ctx.globalAlpha = layer.opacity;
        ctx.globalCompositeOperation = layer.blendMode;
        ctx.drawImage(sprite, 0, 0);
      }
    }

    return canvas;
  }
}
```

### 4. Integração com RegionGrid

#### Problema Identificado
Renderização simples sem sistema de camadas.

#### Proposta de Correção
```typescript
// Modificação em src/components/game/RegionGrid.tsx
interface TileComposition {
  base: string;
  overlays: string[];
  characters: string[];
  player?: string;
}

const renderTileWithComposition = async (
  tile: Tile, 
  composition: TileComposition,
  spriteManager: SpriteManager
): Promise<HTMLCanvasElement> => {
  const compositionEngine = new SpriteComposition(spriteManager);
  
  compositionEngine.setBaseLayer(composition.base);
  
  composition.overlays.forEach(overlayId => {
    compositionEngine.addOverlay(overlayId);
  });
  
  if (composition.player) {
    compositionEngine.setPlayerLayer(composition.player);
  }
  
  return compositionEngine.render();
};
```

### 5. Sistema de Upload Aprimorado

#### Problema Identificado
Upload funcional mas sem integração completa.

#### Proposta de Correção
```typescript
// src/lib/sprite-upload-manager.ts
export class SpriteUploadManager {
  async uploadSprite(
    file: File, 
    category: SpriteCategory,
    metadata: Partial<SpriteMetadata> = {}
  ): Promise<Sprite> {
    // Validação
    const validation = this.validateSprite(file);
    if (!validation.valid) {
      throw new Error(validation.error);
    }

    // Processamento
    const processedImage = await this.processSprite(file);
    
    // Criação do sprite
    const sprite: Omit<Sprite, 'id'> = {
      name: file.name.replace(/\.[^/.]+$/, ""),
      category,
      path: processedImage.dataUrl,
      width: processedImage.width,
      height: processedImage.height,
      metadata: {
        tags: metadata.tags || [],
        author: metadata.author,
        version: '1.0.0',
        license: 'custom'
      },
      uploadDate: new Date(),
      isCustom: true,
      description: metadata.description || `Sprite customizado para ${category}`
    };

    // Salvar no armazenamento
    return await spriteStorage.saveSprite(sprite);
  }

  private validateSprite(file: File): { valid: boolean; error?: string } {
    const validTypes = ['image/png', 'image/jpeg', 'image/gif', 'image/svg+xml'];
    const maxSize = 5 * 1024 * 1024; // 5MB

    if (!validTypes.includes(file.type)) {
      return { valid: false, error: 'Tipo de arquivo não suportado' };
    }

    if (file.size > maxSize) {
      return { valid: false, error: 'Arquivo muito grande (máx. 5MB)' };
    }

    return { valid: true };
  }
}
```

### 6. Sistema de Animação Básico

#### Problema Identificado
Nenhuma implementação de animação.

#### Proposta de Correção
```typescript
// src/lib/sprite-animation.ts
export interface Spritesheet {
  spriteId: string;
  frameWidth: number;
  frameHeight: number;
  frameCount: number;
  fps: number;
  loop: boolean;
  currentFrame: number;
  lastUpdate: number;
}

export class SpriteAnimation {
  private spritesheet: Spritesheet;
  private isPlaying: boolean = false;

  constructor(spritesheet: Spritesheet) {
    this.spritesheet = spritesheet;
  }

  play(): void {
    this.isPlaying = true;
    this.spritesheet.lastUpdate = Date.now();
  }

  stop(): void {
    this.isPlaying = false;
  }

  update(): void {
    if (!this.isPlaying) return;

    const now = Date.now();
    const delta = now - this.spritesheet.lastUpdate;
    const frameTime = 1000 / this.spritesheet.fps;

    if (delta >= frameTime) {
      this.spritesheet.currentFrame++;
      
      if (this.spritesheet.currentFrame >= this.spritesheet.frameCount) {
        if (this.spritesheet.loop) {
          this.spritesheet.currentFrame = 0;
        } else {
          this.spritesheet.currentFrame = this.spritesheet.frameCount - 1;
          this.stop();
        }
      }
      
      this.spritesheet.lastUpdate = now;
    }
  }

  getCurrentFrame(): { x: number; y: number } {
    const cols = Math.floor(this.spritesheet.frameWidth / this.spritesheet.frameWidth);
    const row = Math.floor(this.spritesheet.currentFrame / cols);
    const col = this.spritesheet.currentFrame % cols;
    
    return {
      x: col * this.spritesheet.frameWidth,
      y: row * this.spritesheet.frameHeight
    };
  }
}
```

### 7. Integração com API Pixellab

#### Problema Identificado
Cliente implementado mas não usado ativamente.

#### Proposta de Correção
```typescript
// src/components/admin/PixellabIntegration.tsx
export function PixellabIntegration() {
  const { createIsometricTile, isometricTileJob } = usePixellab({
    apiKey: process.env.NEXT_PUBLIC_PIXELLAB_API_KEY || ''
  });

  const handleGenerateTile = async (description: string) => {
    await createIsometricTile({
      description,
      image_size: { width: 32, height: 32 },
      isometric_tile_shape: 'block',
      text_guidance_scale: 8
    });
  };

  return (
    <div>
      <Button 
        onClick={() => handleGenerateTile('green grass plains tile')}
        disabled={isometricTileJob.loading}
      >
        {isometricTileJob.loading ? 'Gerando...' : 'Gerar Tile'}
      </Button>
      
      {isometricTileJob.data?.image_url && (
        <img src={isometricTileJob.data.image_url} alt="Tile gerado" />
      )}
    </div>
  );
}
```

## Plano de Implementação por Fases

### Fase 1 - Correções Críticas (1-2 semanas)
1. **Unificar estrutura de dados** - Criar `sprite-types.ts`
2. **Integrar upload com catálogo** - Atualizar `sprite-storage.ts`
3. **Corrigir mapeamento de sprites** - Atualizar `RegionGrid.tsx`

### Fase 2 - Funcionalidades Essenciais (2-3 semanas)
1. **Implementar sistema de camadas** - Criar `sprite-composition.ts`
2. **Adicionar categorias hierárquicas** - Criar `sprite-categories.ts`
3. **Implementar animação básica** - Criar `sprite-animation.ts`

### Fase 3 - Otimizações (1-2 semanas)
1. **Sistema de cache** - Melhorar `SpriteManager`
2. **Lazy loading** - Otimizar carregamento
3. **Integração Pixellab** - Usar cliente existente

## Arquivos a Serem Modificados/Criados

### Novos Arquivos
- `src/lib/sprite-types.ts` - Estruturas unificadas
- `src/lib/sprite-categories.ts` - Categorias hierárquicas
- `src/lib/sprite-composition.ts` - Sistema de camadas
- `src/lib/sprite-animation.ts` - Sistema de animação
- `src/lib/sprite-upload-manager.ts` - Upload aprimorado

### Arquivos a Modificar
- `src/lib/sprites.ts` - Atualizar para usar novas estruturas
- `src/lib/sprite-storage.ts` - Integrar com novo sistema
- `src/components/game/RegionGrid.tsx` - Usar sistema de camadas
- `src/components/admin/SpriteUpload.tsx` - Usar novo upload manager

## Benefícios Esperados

1. **Consistência** - Estruturas de dados unificadas
2. **Flexibilidade** - Sistema de camadas permite composições complexas
3. **Performance** - Cache e lazy loading otimizados
4. **Manutenibilidade** - Código mais organizado e modular
5. **Expansibilidade** - Fácil adição de novas funcionalidades

## Riscos e Mitigações

### Riscos
1. **Quebra de compatibilidade** - Sprites existentes podem parar de funcionar
2. **Complexidade aumentada** - Sistema mais complexo para manter
3. **Performance inicial** - Sistema de camadas pode ser mais lento

### Mitigações
1. **Migração gradual** - Manter compatibilidade com sistema antigo
2. **Documentação detalhada** - Documentar todas as mudanças
3. **Otimizações progressivas** - Implementar otimizações após funcionalidades básicas

## Conclusão

As correções propostas abordam todas as incoerências identificadas na auditoria, priorizando funcionalidades críticas para o jogo enquanto mantém a compatibilidade com o sistema existente. A implementação por fases permite validação progressiva e minimiza riscos de quebra de funcionalidades.