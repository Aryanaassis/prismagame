# Guia de Upload de Sprites - Prismma Game 2

## Visão Geral

O sistema de upload de sprites permite que os usuários carreguem seus próprios sprites do computador para o armazenamento local do navegador. Esses sprites ficam disponíveis para uso no jogo e podem substituir os sprites padrão.

## Funcionalidades

### 1. Upload de Sprites
- **Formatos suportados**: PNG, JPEG, GIF, SVG
- **Tamanho máximo**: 5MB
- **Tipos de sprite**: Tiles quadrados, tiles hexagonais, itens, personagens

### 2. Armazenamento Local
- Sprites são salvos no localStorage do navegador
- Persistem entre sessões (até limpar dados do navegador)
- Organização por categorias e tags

### 3. Gerenciamento
- Visualização de preview antes do upload
- Download dos sprites carregados
- Exclusão individual ou em lote
- Busca por nome, descrição ou tags

## Como Usar

### Acessando a Página de Sprites
1. Navegue para `/sprites` no navegador
2. Clique em "Upload de Sprite" para abrir o formulário

### Fazendo Upload de um Sprite
1. **Selecione o arquivo**: Clique em "Escolher arquivo" e selecione uma imagem
2. **Preencha as informações**:
   - **Nome**: Identificador único do sprite
   - **Tipo**: Categoria do sprite (Tile, Item, Personagem, etc.)
   - **Descrição**: Descrição opcional para busca
   - **Tags**: Palavras-chave para organização
3. **Clique em "Adicionar Sprite"**

### Visualizando Sprites Carregados
- Os sprites aparecem na seção "Sprites Carregados"
- Cada sprite mostra:
  - Preview da imagem
  - Nome e tipo
  - Data de criação
  - Tags
  - Botões de ação (Download, Excluir)

### Usando Sprites no Jogo
- Os sprites carregados automaticamente aparecem nas visualizações do jogo
- São identificados com prefixo `local-` no sistema
- Podem substituir sprites padrão baseados no tipo e categoria

## Integração Técnica

### Sistema de Armazenamento
```typescript
// Acessando sprites carregados
import { getLocalSprites, getAllSpritesWithLocal } from '@/lib/sprites';

// Todos os sprites incluindo os locais
const allSprites = getAllSpritesWithLocal();

// Apenas sprites locais
const localSprites = getLocalSprites();
```

### Estrutura de Dados
```typescript
interface StoredSprite {
  id: string;
  name: string;
  description: string;
  type: 'tile' | 'hexatile' | 'item' | 'character';
  size: number;
  style: string;
  imageData: string; // Base64
  filePath?: string;
  createdAt: Date;
  tags: string[];
}
```

### Mapeamento de Categorias
- `tile` → `map`
- `hexatile` → `map` 
- `item` → `items`
- `character` → `characters`

## Limitações e Considerações

### Armazenamento
- Depende do localStorage do navegador (limite de ~5-10MB)
- Dados são específicos do navegador/dispositivo
- Não sincroniza entre dispositivos

### Performance
- Sprites em base64 ocupam mais espaço que URLs
- Recomendado para uso com sprites pequenos (até 64x64px)
- Para sprites maiores, considere usar CDN ou servidor

### Segurança
- Uploads são processados apenas no cliente
- Validação de tipos de arquivo e tamanho
- Sem upload para servidor (privacidade preservada)

## Solução de Problemas

### Sprite Não Aparece
- Verifique se o arquivo foi carregado com sucesso
- Confirme que o tipo está correto
- Recarregue a página se necessário

### Erro de Upload
- Verifique o formato do arquivo (PNG, JPEG, GIF, SVG)
- Confirme que o tamanho é menor que 5MB
- Tente com uma imagem diferente

### Sprites Sumiram
- localStorage pode ser limpo pelo usuário
- Diferentes navegadores têm armazenamentos separados
- Extensões de limpeza podem remover os dados

## Próximos Passos

### Melhorias Futuras
- [ ] Export/import de coleções de sprites
- [ ] Sincronização com nuvem
- [ ] Editor de sprites integrado
- [ ] Suporte a spritesheets
- [ ] Animações para sprites de personagens

### Integração com API Pixellab
- Upload pode ser combinado com geração por IA
- Sprites gerados automaticamente salvos localmente
- Sistema híbrido: IA + upload manual

## Exemplos de Uso

### Criando um Tile Personalizado
1. Crie ou baixe uma imagem 32x32px
2. Faça upload como tipo "Tile Quadrado"
3. Use tags como "grama", "floresta", "deserto"
4. O tile aparecerá automaticamente no mapa do jogo

### Adicionando um Item Único
1. Desenhe um ícone 32x32px para seu item
2. Faça upload como tipo "Item"
3. Adicione tags descritivas
4. O item estará disponível no inventário do jogo