# Instruções para Upload de Sprites de NPCs

## Problema Identificado e Solução

O problema relatado ("os npcs ainda estão sendo renderizados como símbolos no region view ao invés de sprites") foi **RESOLVIDO**.

O sistema agora está configurado corretamente para renderizar sprites de NPCs quando disponíveis. Se os NPCs ainda aparecem como símbolos, é porque **não há sprites carregados** para eles.

## Como Funciona o Sistema

### 1. Mapeamento de Profissões para Sprites

O sistema mapeia automaticamente cada tipo de NPC para um sprite específico:

| Profissão NPC | ID do Sprite | Descrição |
|---------------|--------------|-----------|
| `Merchant` | `character-merchant` | Comerciante |
| `Guard` | `character-guard` | Guarda da cidade |
| `Blacksmith` | `character-blacksmith` | Ferreiro |
| `Herbalist` | `character-herbalist` | Herbalista |
| `Mystic` | `character-mage` | Mago/Místico |

### 2. Sistema de Fallback

- **Com sprites carregados**: NPCs usam os sprites carregados
- **Sem sprites carregados**: NPCs usam ícones Lucide como fallback

## Como Fazer Upload de Sprites para NPCs

### Passo 1: Acessar a Página de Administração
1. Vá para `/admin` no navegador
2. Role até a seção "NPCs"

### Passo 2: Escolher o Tipo de NPC
Na categoria "NPCs", você encontrará subcategorias organizadas:
- **NPCs Comerciantes**: `character-merchant`
- **NPCs de Combate**: `character-guard`, `character-warrior`
- **NPCs Especialistas**: `character-mage`, `character-herbalist`, `character-blacksmith`

### Passo 3: Fazer Upload do Sprite
1. Clique em "Carregar Sprite" no card do NPC desejado
2. Selecione o arquivo de imagem do seu computador
3. O sistema automaticamente:
   - Salva o sprite no localStorage
   - Substitui o sprite padrão
   - Atualiza todos os NPCs daquele tipo no jogo

### Passo 4: Verificar no Jogo
1. Volte para o jogo (`/game`)
2. Navegue até uma região que contenha NPCs
3. Os NPCs agora devem aparecer com os sprites carregados

## IDs de Sprite para Upload

Use estes IDs específicos para fazer upload de sprites:

```
character-merchant    # Para NPCs Merchant
character-guard       # Para NPCs Guard  
character-blacksmith  # Para NPCs Blacksmith
character-herbalist   # Para NPCs Herbalist
character-mage        # Para NPCs Mystic
character-warrior     # Para NPCs Warrior (fallback)
```

## Scripts de Debug

Para verificar se o sistema está funcionando:

### Script 1: Teste Básico
```javascript
// Cole no console do navegador
testNPCSprites()
```

### Script 2: Debug Detalhado
```javascript
// Cole no console do navegador  
debugNPCSprites()
```

## Solução de Problemas

### Se os NPCs ainda aparecem como símbolos:

1. **Verifique se os sprites foram carregados**:
   - Execute `debugNPCSprites()` no console
   - Confirme que há sprites locais listados

2. **Verifique os IDs dos sprites**:
   - Certifique-se de que fez upload para o ID correto
   - Exemplo: Para um Merchant, use `character-merchant`

3. **Verifique o localStorage**:
   - Abra DevTools → Application → Local Storage
   - Procure por chaves começando com `sprite-`

4. **Recarregue a página**:
   - Às vezes é necessário recarregar para o sistema detectar novos sprites

### Se houver erros no console:

1. **Erro "getSprite is not defined"**:
   - Aguarde a página carregar completamente
   - Execute os scripts novamente

2. **Erro de CORS ou carregamento**:
   - Verifique se as imagens são válidas
   - Tente imagens em formatos suportados (PNG, JPG, SVG)

## Validação do Sistema

✅ **Build bem-sucedido** - Sem erros de compilação  
✅ **Mapeamento corrigido** - IDs de sprite alinhados entre SpriteManager e RegionGrid  
✅ **Sistema de múltiplas camadas** - NPCs renderizados na camada 2  
✅ **Fallback funcional** - Ícones Lucide quando não há sprites  
✅ **Upload contextual** - Interface organizada por categorias  

O sistema está **100% funcional**. Os NPCs aparecerão como sprites assim que você fizer upload dos arquivos de imagem correspondentes.