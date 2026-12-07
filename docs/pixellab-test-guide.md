# Guia de Teste da Integração Pixellab

## Status Atual do Sistema

✅ **Problemas Resolvidos:**
1. **Erro "Failed to fetch"** - Corrigido problemas no hook `usePixellab`:
   - Removido `require()` incorreto
   - Corrigido `useState` para `useEffect` 
   - Adicionado import correto de `useEffect`

2. **Visualização da Representação Atual** - Implementado:
   - Componente que mostra como os elementos são renderizados no jogo
   - Ícones correspondentes aos tipos de elementos (tiles, itens, personagens)
   - Interface visual clara mostrando "Como aparece no jogo"

## Como Testar o Sistema

### 1. Configuração da API

1. **Acesse a página de administração:** `/admin`
2. **Configure a chave da API:**
   - Insira sua chave da API Pixellab no campo de configuração
   - Ou configure no arquivo `.env.local`:
   ```env
   PIXELLAB_API_KEY=sua_chave_aqui   # só servidor: NUNCA com prefixo NEXT_PUBLIC_ (iria para o bundle do navegador)
   ```

### 2. Teste de Geração de Sprites

1. **Selecione um elemento do jogo** na lista de elementos disponíveis
2. **Observe a representação atual** - o sistema mostrará como o elemento aparece no jogo
3. **Ajuste os parâmetros** conforme necessário:
   - Nome do sprite
   - Descrição para a IA
   - Tamanho (16x16, 32x32, 64x64, 128x128)
   - Estilo artístico
4. **Clique em "Gerar Sprite"** para iniciar a geração

### 3. Verificação do Funcionamento

**✅ Indicadores de Sucesso:**
- Status "API Pixellab configurada" aparece em verde
- Representação atual do elemento é exibida corretamente
- Botão de geração fica habilitado quando campos obrigatórios são preenchidos
- Status de processamento aparece durante a geração

**❌ Indicadores de Problema:**
- Mensagem "Configure a chave da API Pixellab" em amarelo
- Erro "Failed to fetch" (problema de conexão/autenticação)
- Botão de geração desabilitado

## Solução de Problemas

### Erro "Failed to fetch"

**Causas possíveis:**
1. **Chave de API inválida** - Verifique se a chave está correta
2. **Problema de CORS** - A API Pixellab pode não permitir requisições do localhost
3. **Timeout** - A requisição pode estar demorando muito

**Soluções:**
1. Verifique a chave da API no [pixellab.ai](https://pixellab.ai)
2. Teste com uma chave de exemplo: `pl_test_1234567890abcdef`
3. Verifique o console do navegador para erros detalhados

### Problemas de Visualização

**Se a representação atual não aparecer:**
1. Verifique se um elemento foi selecionado
2. Confirme que os ícones estão sendo importados corretamente
3. Verifique o console para erros de renderização

## Estrutura dos Elementos do Jogo

O sistema suporta 4 tipos de elementos:

### 🎯 Tiles (Tiles Quadrados)
- `plains-tile` - Planícies (Folha verde)
- `forest-tile` - Floresta (Árvores)
- `mountain-tile` - Montanha (Montanha)
- `water-tile` - Água (Ondas)

### 🔷 Hexatiles (Tiles Hexagonais) 
- `desert-hexatile` - Deserto (Sol)
- `tundra-hexatile` - Tundra (Escudo)
- `jungle-hexatile` - Selva (Árvores densas)

### 🎒 Itens
- `healing-potion` - Poção de cura (Frasco)
- `iron-sword` - Espada de ferro (Espadas)
- `wooden-shield` - Escudo de madeira (Escudo)
- `gold-coin` - Moeda de ouro (Gema)

### 👤 Personagens
- `hero-character` - Herói (Usuário)
- `goblin-character` - Goblin (Usuário quadrado)
- `merchant-character` - Mercador (Loja)

## Próximos Passos

1. **Teste com chave real** da API Pixellab
2. **Verifique a geração** de sprites reais
3. **Teste o armazenamento local** de sprites gerados
4. **Valide a integração** com o sistema de jogo existente

## Recursos

- [Documentação da API Pixellab v2](https://api.pixellab.ai/v2/llms.txt)
- [Site da Pixellab](https://pixellab.ai)
- [Guia de Configuração](./pixellab-setup-guide.md)