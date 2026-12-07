# Sistema de Sprites - Prismma Game 2

## Estrutura de Pastas

```
public/
├── sprites/
│   ├── map/           # Tilesets e elementos do mapa
│   ├── items/         # Itens, recursos e equipamentos
│   ├── characters/    # Personagens e NPCs
│   └── ui/            # Elementos de interface
```

## Especificações Técnicas

### Resolução e Formato
- **Tamanho base**: 32x32 pixels
- **Formato**: PNG com transparência
- **Paleta de cores**: Limitada a 16-32 cores por sprite
- **Estilo**: Pixel art consistente

### Categorias de Sprites

#### Map Tilesets
- **Biomas**: Oceano, Praia, Grama, Floresta, Montanha, Deserto
- **Transições**: Bordas suaves entre biomas
- **Estruturas**: Edifícios, pontes, ruínas
- **Recursos**: Árvores, rochas, fontes de água

#### Itens
- **Recursos**: Madeira, pedra, minérios, plantas
- **Equipamentos**: Armas, armaduras, ferramentas
- **Consumíveis**: Poções, alimentos, itens especiais

#### Personagens
- **Jogador**: 8 direções + animações
- **NPCs**: Comerciantes, aliados, inimigos
- **Criaturas**: Animais, monstros, seres mágicos

#### UI Elements
- **Botões**: Menu, ações, interações
- **Ícones**: Status, habilidades, recursos
- **Frames**: Janelas, painéis, barras

## Workflow de Criação

1. **Design**: Definição de conceito e paleta
2. **Geração**: Criação via PixelLab ou ferramentas similares
3. **Otimização**: Redução de cores e compressão
4. **Integração**: Importação no projeto Next.js
5. **Teste**: Verificação de performance e qualidade

## Integração com PixelLab

Quando o MCP estiver configurado, usaremos as seguintes ferramentas:

### Tilesets Top-Down
```javascript
// Exemplo de criação de tileset encadeado
const oceanBeach = await create_topdown_tileset(
  "ocean water deep blue",
  "sandy beach with shells",
  transition_size: 0.25
);

const beachGrass = await create_topdown_tileset(
  "sandy beach", 
  "green grass",
  lower_base_tile_id: oceanBeach.beach_base_id
);
```

### Personagens
```javascript
// Personagem principal com 8 direções
const player = await create_character(
  description: "heroic adventurer with leather armor",
  n_directions: 8,
  size: 48
);
```

### Itens Isométricos
```javascript
// Itens de recursos
const wood = await create_isometric_tile(
  "wood log with bark texture",
  size: 32,
  tile_shape: "block"
);
```

## Próximos Passos

1. Configurar MCP do PixelLab (se necessário)
2. Criar sprites placeholder para desenvolvimento
3. Implementar sistema de carregamento de sprites
4. Criar gerador procedural de tilesets
5. Otimizar performance de renderização

## Referências

- [Documentação PixelLab](pixellab_docs.md)
- [Especificações de UI](study/ui-harmonization-study.md)
- [Sistema de Mapas](subsystems/map-and-movement.md)