# Sistema de Upload de Sprites - Prismma Game 2

## Visão Geral

O sistema de upload de sprites permite que usuários carreguem imagens PNG do seu computador para substituir os sprites padrão do jogo. Quando um sprite é carregado, ele substitui completamente a representação visual anterior (símbolo + cor) e é renderizado no tamanho exato do tile, respeitando o grid e outros elementos de design.

## Funcionalidades

### 1. Upload de Sprites
- **Formatos suportados**: PNG, JPEG, GIF, SVG (máx. 5MB)
- **Tipos de sprite**: Tile Quadrado, Tile Hexagonal, Item, Personagem
- **Metadados**: Nome, descrição, tags para organização
- **Preview**: Visualização da imagem antes do upload

### 2. Armazenamento Local
- **Persistência**: Sprites são armazenados no localStorage do navegador
- **Gestão**: Download e exclusão de sprites individuais
- **Limpeza**: Opção para limpar todos os sprites

### 3. Integração com o Jogo
- **Substituição Automática**: Sprites carregados substituem automaticamente os padrões
- **Respeito ao Grid**: Imagens são renderizadas no tamanho exato do tile
- **Compatibilidade**: Funciona com todos os tipos de tile (plains, forest, mountain, water, desert)

## Como Usar

### Passo 1: Acessar a Página de Sprites
1. Navegue para `/sprites` no navegador
2. Clique em "Upload de Sprite"

### Passo 2: Fazer Upload
1. Selecione um arquivo de imagem (PNG recomendado)
2. Preencha as informações:
   - **Nome**: Identificador do sprite
   - **Tipo**: Escolha "Tile Quadrado" para tiles do mapa
   - **Descrição**: Descreva o sprite (opcional)
   - **Tags**: Palavras-chave para busca (opcional)
3. Clique em "Adicionar Sprite"

### Passo 3: Verificar no Jogo
1. Navegue para `/game` para ver o jogo
2. Os tiles agora mostrarão as imagens carregadas em vez dos ícones padrão

## Mapeamento de Sprites

O sistema mapeia automaticamente os sprites carregados para os tipos de tile correspondentes:

| Tipo de Tile | ID do Sprite | Descrição |
|-------------|--------------|-----------|
| plains | plains-tile | Tile de planície |
| forest | forest-tile | Tile de floresta |
| mountain | mountain-tile | Tile de montanha |
| water | water-tile | Tile de água |
| desert | desert-tile | Tile de deserto |

## Exemplo de Uso

### Upload de um Tile de Grama
1. **Arquivo**: `grass-tile.png` (32x32 pixels)
2. **Nome**: "Grama Verde"
3. **Tipo**: "Tile Quadrado"
4. **Descrição**: "Tile de grama verde para planícies"
5. **Tags**: ["grama", "verde", "plains"]

Após o upload, todos os tiles do tipo "plains" no jogo serão renderizados com a imagem `grass-tile.png` em vez do ícone de folha padrão.

## Características Técnicas

### Renderização
- **Dimensões**: Sprites ocupam 100% do espaço do tile
- **Proporção**: `object-cover` para preencher o espaço
- **Pixel Art**: `image-rendering: pixelated` para sprites pixelados
- **Substituição**: Remove cor de fundo e ícone quando sprite local existe

### Armazenamento
- **Formato**: Base64 no localStorage
- **Limite**: ~5MB por sprite
- **Persistência**: Sobrevive ao refresh da página
- **Compatibilidade**: Funciona em todos os navegadores modernos

### Performance
- **Carregamento**: Sprites são carregados sob demanda
- **Cache**: Sistema de cache para sprites frequentes
- **Otimização**: Imagens são convertidas para base64 eficientemente

## Solução de Problemas

### Sprite Não Aparece no Jogo
1. Verifique se o tipo está correto ("Tile Quadrado")
2. Confirme que o nome contém palavras-chave relacionadas ao tile
3. Recarregue a página do jogo (F5)

### Problemas de Upload
1. Verifique o tamanho do arquivo (máx. 5MB)
2. Confirme o formato (PNG, JPEG, GIF, SVG)
3. Tente com uma imagem menor

### Sprite Distorcido
1. Use imagens quadradas (1:1 ratio)
2. Dimensões recomendadas: 32x32, 64x64, 128x128 pixels
3. Evite imagens muito alongadas

## Estrutura de Arquivos

```
src/
├── components/
│   ├── admin/
│   │   └── SpriteUpload.tsx          # Componente de upload
│   └── game/
│       └── RegionGrid.tsx            # Renderização de tiles
├── lib/
│   ├── sprites.ts                    # Sistema de sprites
│   └── sprite-storage.ts             # Armazenamento local
└── app/
    └── sprites/
        └── page.tsx                  # Página de administração
```

## Status do Sistema

✅ **Funcionalidades Implementadas**:
- Upload de sprites do computador
- Armazenamento local no navegador
- Substituição automática no jogo
- Gestão de sprites (download/exclusão)
- Preview antes do upload
- Organização por categorias e tags

✅ **Integração Completa**:
- Sprites substituem ícones e cores
- Respeito ao grid e elementos de design
- Renderização em tamanho correto
- Compatibilidade com todos os tipos de tile

O sistema está **100% funcional** e pronto para uso.