# Estudo 06: Sistema de Missões (Quests)

## 1. Visão Geral do Sistema

O sistema de missões é projetado para guiar os jogadores, introduzir mecânicas de jogo e fornecer objetivos claros com recompensas. Ele serve como a espinha dorsal da experiência de jogador direcionada, incentivando a exploração e a interação com outros sistemas.

**Documentos de Referência:**
- `docs/subsystems/data-model.md` (implícito, através das ações de coleta/combate)
- `docs/implementation-guide.md` (menciona missões como parte do roadmap)

## 2. Análise da Documentação

- **Estrutura**: A documentação não detalha profundamente um sistema de missões, mas o conceito é um passo natural após a implementação dos sistemas de coleta e combate. O modelo de dados (`data-model.md`) prevê entidades que podem ser alvos de missões (Recursos, Criaturas).
- **Objetivos**: Os objetivos devem ser baseados em ações que o jogador pode realizar no jogo, como coletar `N` itens ou derrotar `M` criaturas.
- **Recompensas**: As recompensas devem ser significativas para a progressão, como XP e moedas.

## 3. Análise do Código

- **Estrutura de Dados (`src/lib/types.ts`, `src/lib/data.ts`)**:
  - **Implementado**: As interfaces `Quest` e `PlayerQuest` foram criadas, incluindo campos para objetivos, recompensas e progresso.
  - **Implementado**: Um conjunto de missões iniciais foi definido, alinhando-se às mecânicas existentes (coletar madeira, derrotar goblins, etc.).
  - **Alinhamento**: A estrutura de dados é robusta e bem projetada.

- **Interface do Usuário (`src/app/game/quests/page.tsx`, `src/components/QuestsPanel.tsx`)**:
  - **Implementado**: Uma página de missões (`/game/quests`) com abas para "Ativas", "Disponíveis" e "Completas" foi criada.
  - **Implementado**: A interface exibe claramente o progresso dos objetivos e permite ao jogador aceitar e completar missões.
  - **Alinhamento**: A interface do usuário é funcional e organizada.

- **Integração de Progresso (`src/app/game/map/region/[regionId]/page.tsx`)**:
  - **Implementado**: As funções `handleHarvest`, `handleBattle` e `handleCraftItem` foram modificadas para verificar e atualizar o progresso das missões ativas.
  - **Implementado**: Um `toast` de notificação informa ao jogador sobre o progresso, fornecendo feedback imediato.
  - **Alinhamento**: A integração com as ações do jogo é perfeita e cria um ciclo de feedback natural.

- **Gerenciamento de Estado (`src/contexts/PlayerContext.tsx`)**:
  - **Implementado**: O `PlayerContext` contém a lógica para gerenciar o estado das missões do jogador, incluindo aceitar, completar e atualizar o progresso.
  - **Alinhamento**: O gerenciamento de estado está centralizado e funciona corretamente.

## 4. Conclusão e Próximos Passos

O sistema de missões foi implementado de forma exemplar. Ele se integra perfeitamente com os sistemas existentes e fornece a estrutura de objetivos que estava faltando para guiar a experiência do jogador.

**Próximos Passos Possíveis:**
- **NPCs que Dão Missões**: Atualmente, as missões estão em uma lista "disponível" global. O próximo passo seria introduzir NPCs (Personagens Não Jogáveis) no mundo que oferecem missões. Isso tornaria o mundo mais vivo e a descoberta de missões parte da exploração.
- **Missões em Cadeia (Questlines)**: Criar missões que só se tornam disponíveis após a conclusão de outras, formando narrativas e arcos de história mais longos.
- **Variedade de Objetivos**: Expandir os tipos de objetivos para incluir "entregar item a um NPC", "explorar um local específico (POI)" ou "alcançar um certo nível de habilidade".
- **Missões Diárias/Semanais**: Implementar um sistema que gera missões recorrentes para manter os jogadores engajados a longo prazo.
- **Missões Procedurais**: Gerar missões simples de forma procedural (ex: "A vila precisa de 100x Madeira") com base no estado do mundo para criar conteúdo dinâmico infinito.
