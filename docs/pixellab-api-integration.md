# Integração com API Pixellab v2

Esta documentação explica como usar a API v2 da Pixellab para gerar assets de pixel art diretamente no projeto Prismma Game 2.

## 🔗 Links da API

- **Documentação Oficial**: https://api.pixellab.ai/v2/llms.txt
- **Documentação Interativa**: https://api.pixellab.ai/v2/docs
- **Documentação v1 (legado)**: https://api.pixellab.ai/v1/docs
- **Site Principal**: https://pixellab.ai
- **Obter Chave API**: https://pixellab.ai/account
- **Discord**: https://discord.gg/pBeyTBF8T7

##  Visão Geral

A API Pixellab v2 permite gerar:
- **Personagens** com múltiplas direções e animações
- **Tilesets** para mapas top-down com transições perfeitas
- **Tiles isométricos** para jogos 2.5D
- **Animações** para personagens existentes
- **Inpainting** e rotação de imagens

## 🚀 Configuração Rápida

### 1. Obter Chave da API

1. Acesse https://pixellab.ai/account
2. Crie uma conta ou faça login
3. Obtenha sua chave da API

### 2. Configurar no Projeto

```typescript
import { setupPixellab } from '../lib/pixellab-utils';

// Inicializar cliente
const client = setupPixellab('sua-chave-api-aqui');

// Verificar saldo
const balance = await client.getBalance();
console.log(`Créditos: ${balance.data.credits}`);
```

## 📚 Exemplos de Uso

### Criar um Personagem

```typescript
import { createCompleteCharacter, CharacterPresets } from '../lib/pixellab-utils';

const result = await createCompleteCharacter(
  client,
  {
    description: 'brave knight with shining armor',
    name: 'Sir Gallant',
    n_directions: 8,
    size: 48,
    proportions: '{"type": "preset", "name": "heroic"}'
  },
  ['walking', 'breathing-idle', 'fight-stance-idle-8-frames']
);

console.log(`Personagem criado: ${result.characterId}`);
console.log(`Download: ${result.downloadUrl}`);
```

### Criar Cadeia de Biomas

```typescript
import { createConnectedTilesets } from '../lib/pixellab-utils';

const biomes = await createConnectedTilesets(client, [
  {
    lower_description: 'deep ocean water with waves',
    upper_description: 'sandy beach with shells',
    transition_description: 'wet sand with foam'
  },
  {
    lower_description: 'sandy beach',
    upper_description: 'green grass with flowers',
    transition_description: 'dunes with sparse grass'
  }
]);

biomes.forEach(biome => {
  console.log(`Tileset: ${biome.downloadUrl}`);
});
```

### Usar Hook React

```typescript
import { usePixellab } from '../hooks/usePixellab';

function CharacterCreator() {
  const { 
    characterJob, 
    createCharacter, 
    checkBalance 
  } = usePixellab({ apiKey: 'sua-chave' });

  const handleCreateKnight = async () => {
    await createCharacter({
      description: 'brave knight with armor',
      n_directions: 8,
      size: 48
    });
  };

  return (
    <div>
      <button onClick={handleCreateKnight} disabled={characterJob.loading}>
        {characterJob.loading ? 'Criando...' : 'Criar Cavaleiro'}
      </button>
      
      {characterJob.data?.download_url && (
        <a href={characterJob.data.download_url} download>
          Baixar Personagem
        </a>
      )}
    </div>
  );
}
```

## 🎨 Presets Disponíveis

### Personagens

```typescript
import { CharacterPresets } from '../lib/pixellab-utils';

// Cavaleiro heróico
CharacterPresets.knight

// Mago sábio  
CharacterPresets.wizard

// Ladino furtivo
CharacterPresets.rogue

// Goblin
CharacterPresets.goblin

// Dragão
CharacterPresets.dragon
```

### Tilesets

```typescript
import { TilesetPresets } from '../lib/pixellab-utils';

// Oceano → Praia
TilesetPresets.oceanBeach

// Praia → Grama
TilesetPresets.beachGrass

// Grama → Floresta
TilesetPresets.grassForest

// Lava → Rocha
TilesetPresets.lavaRock

// Gelo → Neve
TilesetPresets.snowIce
```

### Tiles Isométricos

```typescript
import { IsometricTilePresets } from '../lib/pixellab-utils';

// Bloco de grama
IsometricTilePresets.grassBlock

// Parede de pedra
IsometricTilePresets.stoneWall

// Baú do tesouro
IsometricTilePresets.treasureChest

// Cristal mágico
IsometricTilePresets.crystal
```

## 🔧 API Completa

### Cliente Principal

```typescript
import { PixellabClient } from '../lib/pixellab-client';

const client = new PixellabClient({
  apiKey: 'sua-chave',
  baseUrl: 'https://api.pixellab.ai/v2',
  timeout: 30000
});

// Métodos disponíveis
await client.createCharacter(params);
await client.getCharacter(characterId);
await client.animateCharacter(params);
await client.createTileset(params);
await client.getTileset(tilesetId);
await client.createIsometricTile(params);
await client.getIsometricTile(tileId);
await client.inpaint(params);
await client.rotate(params);
```

### Utilitários Avançados

```typescript
import { 
  createCompleteCharacter,
  createConnectedTilesets, 
  createIsometricTileSet,
  checkAccountBalance
} from '../lib/pixellab-utils';

// Criar personagem com animações automáticas
const character = await createCompleteCharacter(client, params, animations);

// Criar cadeia de tilesets conectados
const tilesets = await createConnectedTilesets(client, biomeChain);

// Criar conjunto de tiles
const tiles = await createIsometricTileSet(client, tileDescriptions);

// Verificar saldo
const balance = await checkAccountBalance(client);
```

## ⚡ Exemplos Práticos

### Exemplo 1: Grupo de Aventureiros

```typescript
import { exampleCreatePartyMembers } from '../lib/pixellab-examples';

const party = await exampleCreatePartyMembers('sua-chave-api');
// Cria cavaleiro, mago e ladino com animações
```

### Exemplo 2: Dungeon Completa

```typescript
import { exampleCreateDungeonTiles } from '../lib/pixellab-examples';

const dungeonTiles = await exampleCreateDungeonTiles('sua-chave-api');
// Cria piso, paredes, pilares, baús e tochas
```

### Exemplo 3: Mundo Conectado

```typescript
import { exampleCreateBiomeChain } from '../lib/pixellab-examples';

const world = await exampleCreateBiomeChain('sua-chave-api');
// Cria oceano → praia → grama → floresta → montanha
```

## 🛠️ Configuração de Ambiente

### Variáveis de Ambiente

Recomendado: usar variáveis de ambiente para a chave da API:

```bash
# .env.local
PIXELLAB_API_KEY=sua-chave-api-aqui
```

```typescript
// No código
const apiKey = process.env.PIXELLAB_API_KEY;
const client = setupPixellab(apiKey);
```

### Configuração de Desenvolvimento

Para desenvolvimento, você pode usar:

```typescript
// src/lib/pixellab-config.ts
export const PIXELLAB_CONFIG = {
  apiKey: process.env.PIXELLAB_API_KEY || 'sua-chave-de-teste',
  baseUrl: 'https://api.pixellab.ai/v2',
  timeout: 30000
};
```

## 🎯 Melhores Práticas

### 1. Gerenciamento de Créditos

```typescript
// Sempre verifique o saldo antes de criar assets
const balance = await client.getBalance();
if (balance.data.credits < 10) {
  console.warn('⚠️ Créditos baixos!');
}
```

### 2. Tratamento de Erros

```typescript
try {
  const result = await createCompleteCharacter(client, params);
} catch (error) {
  console.error('❌ Erro ao criar personagem:', error);
  // Mostrar feedback para o usuário
}
```

### 3. Cache de Resultados

```typescript
// Cache local para evitar regeneração
const cache = new Map();

async function getOrCreateCharacter(description: string) {
  if (cache.has(description)) {
    return cache.get(description);
  }
  
  const result = await createCompleteCharacter(client, { description });
  cache.set(description, result);
  return result;
}
```

### 4. Progresso em Tempo Real

```typescript
// Com o hook React
const { characterJob } = usePixellab({ apiKey });

useEffect(() => {
  if (characterJob.data?.status === 'completed') {
    // Personagem pronto!
  }
}, [characterJob.data]);
```

## 🔍 Solução de Problemas

### Erros Comuns

**"Invalid API token"**
- Verifique se a chave da API está correta
- Confirme que a conta está ativa

**"Insufficient credits"**  
- Compre mais créditos em https://pixellab.ai/account
- Verifique seu plano atual

**"Rate limit exceeded"**
- Aguarde alguns minutos antes de fazer novas requisições
- Implemente retry com backoff exponencial

**"Job timed out"**
- Aumente o timeout padrão (padrão: 30 segundos)
- Verifique se o job realmente falhou ou está apenas lento

### Debug

```typescript
// Ative logs detalhados
const client = setupPixellab(apiKey);

// Ou use o exemplo de teste rápido
import { quickTest } from '../lib/pixellab-examples';
const testResult = await quickTest(apiKey);
```

## 📞 Suporte

- **Documentação Oficial**: https://api.pixellab.ai/v2/llms.txt
- **Discord**: https://discord.gg/pBeyTBF8T7
- **Email**: support@pixellab.ai

## 🎉 Próximos Passos

1. **Teste com uma chave de API** - Comece com o exemplo de teste rápido
2. **Explore os presets** - Use os exemplos pré-configurados
3. **Personalize** - Adapte os parâmetros para suas necessidades
4. **Integre no jogo** - Use os assets gerados nos componentes do jogo

Agora você está pronto para gerar assets de pixel art incríveis para o Prismma Game 2! 🚀