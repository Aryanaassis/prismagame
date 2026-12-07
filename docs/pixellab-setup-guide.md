# Guia de Configuração da API Pixellab

## 📋 Pré-requisitos

1. **Conta Pixellab**: Crie uma conta em [pixellab.ai](https://pixellab.ai)
2. **Chave de API**: Obtenha sua chave de API do dashboard da Pixellab

## 🔑 Configuração da Chave de API

### Método 1: Arquivo .env.local (Recomendado)

1. Abra o arquivo `.env.local` na raiz do projeto
2. Adicione sua chave de API:
   ```env
   PIXELLAB_API_KEY=sua_chave_aqui   # só servidor: NUNCA com prefixo NEXT_PUBLIC_ (iria para o bundle do navegador)
   ```
3. Reinicie o servidor de desenvolvimento

### Método 2: Interface Web

1. Acesse `http://localhost:9003/admin`
2. Na aba "Sprites", clique em "Configuração da API Pixellab"
3. Cole sua chave de API no campo indicado
4. Clique em "Salvar Configuração"

## 🎮 Como Usar o Criador de Sprites

### 1. Selecionar Elemento do Jogo
- **Tiles do Region View**: Plains, Forest, Mountain, Water
- **Hexatiles do World View**: Desert, Tundra, Jungle  
- **Itens do Inventário**: Healing Potion, Iron Sword, Wooden Shield
- **Personagens**: Hero, Goblin, Merchant

### 2. Configurar Geração
- O formulário é pre-preenchido automaticamente
- Ajuste a descrição se necessário
- Defina tags para organização
- Escolha o tamanho apropriado

### 3. Gerar Sprite
- Clique em "Gerar Sprite"
- Aguarde 10-30 segundos para processamento
- O sprite será exibido automaticamente quando pronto

## 🎨 Tipos de Sprites Suportados

### Tiles Quadrados (32px)
- Para mapas regionais
- Bordas perfeitas para tilesets
- Vista top-down

### Hexatiles (64px)  
- Para mapas mundiais
- Bordas hexagonais limpas
- Vista estratégica

### Itens (16-32px)
- Ícones de inventário
- Silhueta clara
- Detalhes visíveis em tamanhos pequenos

### Personagens (48-64px)
- Sprites expressivos
- Múltiplas direções (opcional)
- Animação (futuro)

## 💾 Armazenamento e Gerenciamento

### Armazenamento Local
- Sprites são salvos no localStorage do navegador
- Persistem entre sessões
- Podem ser exportados/importados

### Funcionalidades
- ✅ **Visualização**: Preview imediato após geração
- ✅ **Download**: Baixe sprites como PNG
- ✅ **Busca**: Encontre sprites por nome ou tags
- ✅ **Regeneração**: Gere novamente com novos parâmetros
- ✅ **Deleção**: Remova sprites indesejados

## 🚨 Solução de Problemas

### Erro: "API não configurada"
- Verifique se a chave está correta no `.env.local`
- Ou configure via interface web

### Erro: "Falha na geração"
- Verifique a descrição do sprite
- Tente uma descrição mais específica
- Verifique sua cota de API

### Sprite não aparece
- Aguarde o processamento completo
- Verifique o console do navegador
- Recarregue a página se necessário

## 💡 Dicas de Uso

### Para Melhores Resultados
1. **Descrições Específicas**: "green grass plains with small flowers" vs "grass"
2. **Tamanho Apropriado**: Use 32px para tiles, 64px para hexatiles
3. **Tags Organizacionais**: "biome", "item", "character"
4. **Estilo Consistente**: "pixel art, game asset, clean lines"

### Exemplos de Descrições
- **Tile Plains**: "green grass plains with small flowers, flat terrain, game map tile"
- **Hexatile Desert**: "sandy desert with dunes, arid landscape, hexagonal game tile"
- **Item Healing Potion**: "red healing potion in glass bottle, magical liquid, game item icon"

## 🔄 Recursos da API

### Endpoints Utilizados
- `create-isometric-tile`: Para tiles e hexatiles
- `create-character-with-4-directions`: Para personagens (futuro)
- `create-tileset`: Para tilesets (futuro)

### Limitações
- Processamento assíncrono (10-30 segundos)
- Cota de uso baseada no plano Pixellab
- Tamanhos específicos por tipo de sprite

## 📞 Suporte

- **Documentação Pixellab**: [api.pixellab.ai/v1/docs](https://api.pixellab.ai/v1/docs)
- **Dashboard Pixellab**: [pixellab.ai/dashboard](https://pixellab.ai/dashboard)
- **Problemas Técnicos**: Verifique o console do navegador