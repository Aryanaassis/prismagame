# Sistema de Sprites - Prismma Game 2

## 📋 Visão Geral

Implementamos um sistema completo de gerenciamento de sprites para o Prismma Game 2, incluindo:

- ✅ **Estrutura de pastas organizada** para diferentes categorias de sprites
- ✅ **Sistema TypeScript** para gerenciamento e carregamento de sprites
- ✅ **Componentes React** para visualização e demonstração
- ✅ **Sprites placeholder** em SVG para desenvolvimento
- ✅ **Página dedicada** para visualização de todos os sprites
- ✅ **Integração preparada** para PixelLab MCP

## 🗂️ Estrutura de Arquivos

```
public/sprites/
├── map/                    # Tilesets do mapa
│   └── placeholder-tiles.svg
├── items/                  # Itens e recursos
│   └── placeholder-items.svg
├── characters/             # Personagens e NPCs
│   └── placeholder-characters.svg
└── ui/                     # Elementos de interface (futuro)

src/
├── lib/sprites.ts          # Sistema principal de gerenciamento
├── components/game/SpriteDemo.tsx  # Componente de demonstração
└── app/sprites/page.tsx    # Página de visualização
```

## 🎮 Como Usar

### 1. Acessando a Página de Sprites

Visite `/sprites` no navegador para ver todos os sprites organizados por categoria.

### 2. Usando no Código

```typescript
import { SpriteManager, getSprite } from '@/lib/sprites';

// Carregar um sprite específico
const spriteManager = SpriteManager.getInstance();
const playerSprite = await spriteManager.loadSprite('character-player');

// Obter informações de um sprite
const spriteInfo = getSprite('tile-grass');
console.log(spriteInfo.description); // "Tile de grama verde"

// Listar sprites por categoria
const mapSprites = spriteManager.listSpritesByCategory('map');
```

### 3. Componente React

```tsx
import SpriteDemo from '@/components/game/SpriteDemo';

// Mostrar sprites de uma categoria específica
<SpriteDemo category="items" />

// Mostrar todos os sprites do mapa (padrão)
<SpriteDemo />
```

## 🎨 Especificações Técnicas

### Resolução e Formato
- **Tamanho base**: 32x32 pixels
- **Formato atual**: SVG (placeholder para desenvolvimento)
- **Formato futuro**: PNG/Pixel Art (quando PixelLab estiver disponível)
- **Paleta**: Limitada a cores consistentes

### Categorias Implementadas

#### Map Tiles (8 sprites)
- Oceano, Praia, Grama, Floresta
- Montanha, Deserto, Pedra, Água

#### Items (8 sprites)
- Recursos: Madeira, Pedra, Ferro, Ouro, Comida
- Equipamentos: Espada, Escudo, Poção

#### Characters (8 sprites)
- Jogador, Comerciante, Guerreiro, Mago
- Animal, Monstro, Aldeão, Real

## 🔧 Integração com PixelLab

### Status Atual
- ❌ **MCP não configurado** - Usando sprites placeholder SVG
- ✅ **Sistema preparado** para integração futura

### Quando PixelLab Estiver Disponível

```typescript
// Exemplo de uso futuro com PixelLab
const oceanTileset = await create_topdown_tileset(
  "ocean water deep blue",
  "sandy beach with shells",
  transition_size: 0.25
);

const playerCharacter = await create_character(
  description: "heroic adventurer with leather armor",
  n_directions: 8,
  size: 48
);
```

## 🚀 Próximos Passos

1. **Configurar MCP do PixelLab**
   - Obter API token em https://pixellab.ai/vibe-coding
   - Configurar servidor MCP no ambiente de desenvolvimento

2. **Gerar Sprites Pixel Art**
   - Tilesets top-down para biomas
   - Personagens com 8 direções + animações
   - Itens isométricos para inventário

3. **Otimizar Performance**
   - Sprite sheets combinados
   - Compressão e cache
   - Lazy loading

4. **Expandir Sistema**
   - Sprites animados
   - Efeitos visuais
   - Transições dinâmicas

## 📊 Status do Projeto

| Componente | Status | Detalhes |
|------------|--------|----------|
| Estrutura | ✅ Completo | Pastas organizadas |
| Sistema TS | ✅ Completo | Gerenciamento TypeScript |
| Componentes | ✅ Completo | React components |
| Sprites | 🟡 Placeholder | SVG para desenvolvimento |
| PixelLab | ❌ Pendente | MCP não configurado |
| Performance | 🟡 Básico | Carregamento simples |

## 🔗 Links Úteis

- [Documentação PixelLab](docs/pixellab_docs.md)
- [Sistema de Sprites](docs/sprite_system.md)
- [Página de Sprites](http://localhost:9002/sprites)
- [Página Principal](/)

## 🎯 Considerações de Design

- **Consistência visual**: Todos os sprites seguem mesma resolução e estilo
- **Performance**: Sprites otimizados para carregamento rápido
- **Manutenibilidade**: Sistema modular e extensível
- **Acessibilidade**: Nomenclatura clara e documentação completa

---

**Prismma Game 2** - Sistema de Sprites implementado com sucesso! 🎮