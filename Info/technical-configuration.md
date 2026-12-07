# Configuração Técnica e APIs

## Visão Geral

Esta documentação descreve a configuração técnica do projeto, incluindo dependências, APIs, estrutura de arquivos e instruções de desenvolvimento.

## Stack Tecnológica

### Frontend
- **Framework**: Next.js 14+ (App Router)
- **Linguagem**: TypeScript
- **Estilização**: Tailwind CSS
- **UI Components**: shadcn/ui
- **Estado**: React Context + useState/useReducer
- **Testes**: Jest + React Testing Library

### Backend (API Routes)
- **Runtime**: Node.js (via Next.js API Routes)
- **Banco de Dados**: Local Storage (persistência no cliente)
- **APIs Externas**: Pixellab API (via proxy local)

### Ferramentas de Desenvolvimento
- **Package Manager**: npm
- **Build Tool**: Next.js
- **Linting**: ESLint
- **Formatting**: Prettier
- **Version Control**: Git

## Estrutura de Projeto

### Diretórios Principais

```
src/
├── app/                    # Next.js App Router
│   ├── actions.ts         # Server Actions
│   ├── layout.tsx         # Layout principal
│   ├── page.tsx           # Página inicial
│   ├── game/              # Páginas do jogo
│   ├── admin/             # Páginas administrativas
│   └── sprites/           # Sistema de sprites
├── components/            # Componentes React
│   ├── ui/               # Componentes de interface
│   ├── game/             # Componentes do jogo
│   ├── admin/            # Componentes administrativos
│   └── layout/           # Componentes de layout
├── lib/                  # Utilitários e dados
│   ├── data.ts           # Dados do jogo
│   ├── types.ts          # Tipos TypeScript
│   ├── utils.ts          # Funções utilitárias
│   ├── sprites.ts        # Sistema de sprites
│   └── pixellab.ts       # Integração com API
├── hooks/                # Custom hooks
│   ├── usePixellab.ts    # Hook da API Pixellab
│   ├── useToast.ts       # Sistema de notificações
│   └── useMobile.tsx     # Detecção de mobile
└── contexts/             # Context providers
    └── PlayerContext.tsx # Estado global do jogador
```

## Configuração do Next.js

### next.config.ts
```typescript
/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverActions: true,
  },
  images: {
    domains: ['api.pixellab.ai'],
    unoptimized: true, // Para sprites customizados
  },
  async rewrites() {
    return [
      {
        source: '/api/pixellab-proxy/:path*',
        destination: 'https://api.pixellab.ai/v2/:path*',
      },
    ];
  },
};

export default nextConfig;
```

### Tailwind Config
```typescript
// tailwind.config.ts
import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        border: 'hsl(var(--border))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        // ... outras cores do shadcn/ui
      },
      animation: {
        'fade-in': 'fadeIn 0.5s ease-in-out',
        'slide-up': 'slideUp 0.3s ease-out',
      },
    },
  },
  plugins: [],
};

export default config;
```

## Configuração da API Pixellab

### Variáveis de Ambiente
```bash
# .env.local
PIXELLAB_API_KEY=your_api_key_here
NEXT_PUBLIC_PIXELLAB_BASE_URL=https://api.pixellab.ai/v2
```

### Cliente da API
```typescript
// src/lib/pixellab-client.ts
export class PixellabClient {
  private baseUrl: string;
  private apiKey: string;

  constructor() {
    this.baseUrl = process.env.NEXT_PUBLIC_PIXELLAB_BASE_URL || 'https://api.pixellab.ai/v2';
    this.apiKey = process.env.PIXELLAB_API_KEY || '';
  }

  async createCharacter(params: CharacterCreationParams): Promise<CharacterJob> {
    const response = await fetch('/api/pixellab-proxy/create-character', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ...params,
        api_key: this.apiKey,
      }),
    });

    if (!response.ok) {
      throw new Error(`API Error: ${response.statusText}`);
    }

    return response.json();
  }

  // ... outros métodos
}
```

### Proxy Local
```typescript
// src/app/api/pixellab-proxy/route.ts
export async function POST(request: Request) {
  try {
    const { endpoint, data } = await request.json();
    
    const pixellabResponse = await fetch(`https://api.pixellab.ai/v2/${endpoint}`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.PIXELLAB_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    });

    if (!pixellabResponse.ok) {
      return Response.json(
        { error: 'Pixellab API error' },
        { status: pixellabResponse.status }
      );
    }

    const result = await pixellabResponse.json();
    return Response.json(result);
  } catch (error) {
    return Response.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
```

## Sistema de Sprites

### Configuração do SpriteManager
```typescript
// src/lib/sprites.ts
export class SpriteManager {
  private static instance: SpriteManager;
  private sprites: Map<string, Sprite> = new Map();
  private categories: SpriteCategory[] = [];

  static getInstance(): SpriteManager {
    if (!SpriteManager.instance) {
      SpriteManager.instance = new SpriteManager();
    }
    return SpriteManager.instance;
  }

  initialize(): void {
    this.loadDefaultSprites();
    this.loadCustomSprites();
    this.organizeCategories();
  }

  private loadDefaultSprites(): void {
    // Carregar sprites padrão do jogo
    const defaultSprites: Sprite[] = [
      {
        id: 'plains',
        name: 'Planície',
        category: 'world',
        subcategory: 'biomes',
        url: '/sprites/world/plains.png',
        size: { width: 64, height: 64 },
        isCustom: false,
      },
      // ... mais sprites
    ];

    defaultSprites.forEach(sprite => this.sprites.set(sprite.id, sprite));
  }

  private loadCustomSprites(): void {
    // Carregar sprites customizados do localStorage
    if (typeof window !== 'undefined') {
      const customSprites = localStorage.getItem('customSprites');
      if (customSprites) {
        const sprites: Sprite[] = JSON.parse(customSprites);
        sprites.forEach(sprite => this.sprites.set(sprite.id, sprite));
      }
    }
  }

  // ... outros métodos
}
```

### Categorias Organizadas
```typescript
export const spriteCategories: SpriteCategory[] = [
  {
    id: 'world',
    name: 'Mundo',
    subcategories: [
      { id: 'biomes', name: 'Biomas' },
      { id: 'structures', name: 'Estruturas' },
      { id: 'effects', name: 'Efeitos' },
    ],
  },
  {
    id: 'region',
    name: 'Região',
    subcategories: [
      { id: 'tiles', name: 'Tiles' },
      { id: 'npcs', name: 'NPCs' },
      { id: 'resources', name: 'Recursos' },
    ],
  },
  {
    id: 'items',
    name: 'Itens',
    subcategories: [
      { id: 'weapons', name: 'Armas' },
      { id: 'armor', name: 'Armaduras' },
      { id: 'consumables', name: 'Consumíveis' },
      { id: 'resources', name: 'Recursos' },
    ],
  },
  {
    id: 'creatures',
    name: 'Criaturas',
    subcategories: [
      { id: 'animals', name: 'Animais' },
      { id: 'monsters', name: 'Monstros' },
      { id: 'bosses', name: 'Bosses' },
    ],
  },
];
```

## Sistema de Estado

### Player Context
```typescript
// src/contexts/PlayerContext.tsx
interface PlayerState {
  player: Player;
  inventory: InventoryItem[];
  equipment: EquipmentSlots;
  skills: Skill[];
  quests: Quest[];
  location: Location;
}

interface PlayerActions {
  updateStats: (stats: Partial<PlayerStats>) => void;
  addItem: (item: Item, quantity: number) => void;
  removeItem: (itemId: string, quantity: number) => void;
  equipItem: (item: Item, slot: EquipmentSlot) => void;
  unequipItem: (slot: EquipmentSlot) => void;
  learnSkill: (skill: Skill) => void;
  completeQuest: (questId: string) => void;
  moveTo: (location: Location) => void;
}

export const PlayerContext = createContext<
  PlayerState & PlayerActions & { loading: boolean }
>({} as any);
```

### Persistência de Dados
```typescript
// src/hooks/usePlayerPersistance.ts
export function usePlayerPersistence() {
  const { player, inventory, equipment, skills, quests, location } = useContext(PlayerContext);

  // Salvar automaticamente quando o estado mudar
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const gameState = {
        player,
        inventory,
        equipment,
        skills,
        quests,
        location,
        lastSaved: new Date().toISOString(),
      };
      localStorage.setItem('gameState', JSON.stringify(gameState));
    }
  }, [player, inventory, equipment, skills, quests, location]);

  // Carregar estado salvo
  const loadSavedGame = useCallback(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('gameState');
      if (saved) {
        return JSON.parse(saved);
      }
    }
    return null;
  }, []);

  return { loadSavedGame };
}
```

## Configuração de Testes

### Jest Config
```javascript
// jest.config.js
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'jsdom',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  moduleNameMapping: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  transform: {
    '^.+\\.(ts|tsx)$': 'ts-jest',
  },
};
```

### Test Setup
```javascript
// jest.setup.js
import '@testing-library/jest-dom';

// Mock do localStorage
const localStorageMock = {
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
  clear: jest.fn(),
};
global.localStorage = localStorageMock;

// Mock do fetch
global.fetch = jest.fn();
```

### Exemplo de Teste
```typescript
// src/components/__tests__/PlayerProfilePanel.test.tsx
import { render, screen } from '@testing-library/react';
import { PlayerContext } from '@/contexts/PlayerContext';
import { PlayerProfilePanel } from '../game/PlayerProfilePanel';

const mockPlayer = {
  name: 'Test Player',
  level: 5,
  experience: 250,
  health: 100,
  mana: 50,
  stats: {
    strength: 10,
    dexterity: 8,
    intelligence: 12,
    constitution: 14,
    speed: 9,
    luck: 7,
  },
};

test('renders player profile with correct information', () => {
  render(
    <PlayerContext.Provider value={{ player: mockPlayer, loading: false } as any}>
      <PlayerProfilePanel />
    </PlayerContext.Provider>
  );

  expect(screen.getByText('Test Player')).toBeInTheDocument();
  expect(screen.getByText('Level 5')).toBeInTheDocument();
  expect(screen.getByText('100/100')).toBeInTheDocument(); // Health
});
```

## Scripts de Desenvolvimento

### package.json Scripts
```json
{
  "scripts": {
    "dev": "next dev -p 9003",
    "build": "next build",
    "start": "next start",
    "lint": "next lint",
    "test": "jest",
    "test:watch": "jest --watch",
    "test:coverage": "jest --coverage",
    "type-check": "tsc --noEmit"
  }
}
```

### Scripts de Utilidade
```javascript
// scripts/generate-sprites.js
// Script para gerar sprites de placeholder
const fs = require('fs');
const path = require('path');

function generatePlaceholderSprites() {
  const categories = ['world', 'items', 'characters', 'creatures'];
  
  categories.forEach(category => {
    const dir = path.join(__dirname, '../public/sprites', category);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    
    // Gerar SVG placeholder
    const svgContent = generateSVGPlaceholder(category);
    fs.writeFileSync(path.join(dir, `placeholder-${category}.svg`), svgContent);
  });
}

function generateSVGPlaceholder(category) {
  return `
    <svg width="64" height="64" xmlns="http://www.w3.org/2000/svg">
      <rect width="100%" height="100%" fill="#f0f0f0"/>
      <text x="50%" y="50%" text-anchor="middle" dy=".3em" fill="#666" font-size="10">
        ${category}
      </text>
    </svg>
  `;
}
```

## Deployment e Produção

### Configuração de Build
```typescript
// next.config.ts (produção)
const nextConfig = {
  output: 'standalone',
  compress: true,
  poweredByHeader: false,
  generateEtags: false,
  
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
        ],
      },
    ];
  },
};
```

### Variáveis de Ambiente de Produção
```bash
# .env.production
NODE_ENV=production
PIXELLAB_API_KEY=your_production_api_key
NEXT_PUBLIC_APP_URL=https://your-domain.com
```

## Monitoramento e Logs

### Configuração de Logs
```typescript
// src/lib/logger.ts
export class Logger {
  static info(message: string, data?: any): void {
    console.log(`[INFO] ${message}`, data || '');
  }

  static warn(message: string, data?: any): void {
    console.warn(`[WARN] ${message}`, data || '');
  }

  static error(message: string, error?: Error): void {
    console.error(`[ERROR] ${message}`, error || '');
  }

  static debug(message: string, data?: any): void {
    if (process.env.NODE_ENV === 'development') {
      console.debug(`[DEBUG] ${message}`, data || '');
    }
  }
}
```

### Monitoramento de Performance
```typescript
// src/hooks/usePerformance.ts
export function usePerformance() {
  const [metrics, setMetrics] = useState<PerformanceMetrics>({
    fps: 0,
    memory: 0,
    loadTime: 0,
  });

  useEffect(() => {
    const measurePerformance = () => {
      if ('memory' in performance) {
        setMetrics(prev => ({
          ...prev,
          memory: (performance as any).memory.usedJSHeapSize,
        }));
      }
    };

    const interval = setInterval(measurePerformance, 1000);
    return () => clearInterval(interval);
  }, []);

  return metrics;
}
```

## Timers e Constantes (Atuais)

- Economia:
  - `SELLING_CONFIG`: `BASE_SELL_RATE = 0.75`, `MARKET_TAX_RATE = 0.01`, `MAX_FACTION_TAX = 0.10`.
  - `calculateSellBreakdown`: aplica `floor` por etapa; ordem: bruto → imposto de mercado → imposto de facção → líquido.
- Manutenção de Facções:
  - `MAINTENANCE_COST_PER_TERRITORY = 250` coins por território.
  - `MAINTENANCE_INTERVAL = 5 * 60 * 1000` ms (5min, ambiente de teste/dev).
- Estradas:
  - `ROAD_FOUNDATION_TTL_MS = 15 * 24 * 60 * 60 * 1000` (15 dias) para expiração de fundações não finalizadas.
  - Fundação (linha): custo `ROAD_KIT_GOLD_COST = 24000`; tempo base `60000ms` (ou `1000ms` em testes).
  - Finalização por tile: `FINALIZE_GOLD_COST = 5000`; tempo base `30000ms` (ou `1000ms` em testes).
  - Bônus de movimento: `getRoadMultiplier` retorna `1.4` apenas para `road-segment`.
- Movimento e Terreno:
  - `getTerrainCost`: `forest = 1.5`, `mountain = 2.0`, outros `1.0`.
  - `getSpeedMultiplier(player)`: agrega equipamentos, atributos, modo (montaria/navegação/veículo), buffs e penalidade de carga.
- UI/Dev helpers:
  - Destaque de obstáculos: `highlightObstacles(..., durationMs = 1500)`.
  - Concessão de kits de estrada para teste: `9x kit-road-foundation` usando `localStorage` (`dev:grantedRoadKits9`).

### Referências
- `src/lib/economy.ts`: `SELLING_CONFIG`, `calculateSellBreakdown`.
- `src/components/game/GameProvider.tsx`: manutenção, TTLs, custos/durações de obra e finalização.
- `src/components/game/movement.ts`: `getTerrainCost`, `getRoadMultiplier`.
- `src/lib/player-speed.ts`: `getSpeedMultiplier` e sub-multiplicadores.