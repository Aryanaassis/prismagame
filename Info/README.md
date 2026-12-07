# Prismma Eternal - Documentação Completa

## Visão Geral do Projeto

**Prismma Eternal** é um jogo de RPG tático com sistema de mundo aberto, combate por turnos, sistema de facções, construção de territórios e economia complexa. O jogo utiliza Next.js 14, TypeScript, React e uma arquitetura baseada em componentes modulares.

## Status Atual do Desenvolvimento

### ✅ Sistemas Implementados
- [x] Sistema de movimento e navegação (World View + Region View)
- [x] Sistema de inventário e equipamentos
- [x] Sistema de crafting completo
- [x] Sistema de alquimia/herbalismo
- [x] Sistema de facções e territórios
- [x] Sistema de batalha por turnos
- [x] Sistema de construção e estradas
- [x] Sistema de companheiros e NPCs
- [x] Sistema de sprites e upload de assets
- [x] Interface responsiva com layout dockable
- [x] Persistência via localStorage
- [x] Sistema de quests e progressão

### 🚧 Próximos Passos
- [ ] Sistema de multiplayer
- [ ] Sistema de eventos dinâmicos
- [ ] Sistema de magia avançado
- [ ] Sistema de comércio entre jogadores
- [ ] Sistema de dungeons procedurais

## Estrutura Técnica

### Tecnologias Utilizadas
- **Frontend**: Next.js 14, React, TypeScript
- **Estilização**: Tailwind CSS, CSS Modules
- **Gerenciamento de Estado**: Context API + useState
- **Persistência**: localStorage
- **Testes**: Jest, React Testing Library
- **Build**: Vite (configurado via Next.js)

### Arquitetura de Pastas
```
src/
├── app/                    # Páginas Next.js (App Router)
├── components/            # Componentes React
│   ├── game/             # Componentes específicos do jogo
│   ├── ui/               # Componentes de interface reutilizáveis
│   └── layout/           # Componentes de layout
├── contexts/             # Contextos React
├── hooks/                # Hooks customizados
├── lib/                  # Lógica de negócio e dados
└── public/               # Assets estáticos
```

## Documentação Detalhada

Esta documentação está organizada nos seguintes arquivos:

1. **[Sistema de Jogador e Estatísticas](player-system.md)** - Atributos, habilidades, progressão
2. **[Sistema de Itens e Inventário](items-inventory.md)** - Catálogo completo de itens
3. **[Sistema de Alquimia](alchemy-system.md)** - Ervas, poções, processos
4. **[Sistema de Crafting](crafting-system.md)** - Receitas e estações
5. **[Sistema de Facções](factions-system.md)** - Facções, territórios, batalhas
6. **[Sistema de Combate](combat-system.md)** - Mecânicas de batalha
7. **[Sistema de Construção](building-system.md)** - Construções e estradas
8. **[Sistema de Sprites](sprites-system.md)** - Upload e gerenciamento de assets
9. **[API e Integrações](api-integrations.md)** - APIs externas e integrações
10. **[Configuração Técnica](technical-configuration.md)** - Configurações e setup

## Como Continuar o Desenvolvimento

### Setup Inicial
```bash
npm install
npm run dev
```

### Comandos Disponíveis
- `npm run dev` - Servidor de desenvolvimento
- `npm run build` - Build de produção
- `npm run test` - Executar testes
- `npm run lint` - Verificar código

### Estrutura de Dados
O jogo utiliza TypeScript para type safety. Os principais tipos estão definidos em `src/lib/types.ts` e `src/lib/alchemy-types.ts`.

### Persistência
Todos os dados do jogador são salvos automaticamente no localStorage. Para resetar o estado, limpe o localStorage do navegador.

### Customização
- Sprites: Use a página `/sprites` para upload de assets
- Configurações: Modifique `src/lib/data.ts` para ajustar balanceamento
- Interface: Componentes em `src/components/ui/` seguem design system consistente

## Contato e Suporte

Esta documentação serve como referência completa para continuar o desenvolvimento do Prismma Eternal. Para dúvidas técnicas, consulte os comentários no código e os tipos TypeScript.