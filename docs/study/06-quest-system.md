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
  - **Implementado**: As interfaces `Quest` (definição da missão) e `PlayerQuest` (progresso do jogador) foram criadas em `types.ts`. Elas incluem campos para objetivos, recompensas, status e progresso.
  - **Implementado**: Um conjunto de missões iniciais (`mockQuests`) foi definido em `data.ts`, com objetivos que se alinham perfeitamente às mecânicas existentes (coletar madeira, derrotar goblins, etc.).
  - **Alinhamento**: A estrutura de dados é robusta e bem projetada para suportar o sistema.

- **Página de Missões (`src/app/game/quests/page.tsx`)**:
  - **Implementado**: Uma página `/game/quests` foi criada e está acessível através de um ícone na barra de navegação.
  - **Implementado**: A página usa um sistema de abas para separar missões "Ativas", "Disponíveis" e "Completas", fornecendo uma interface clara e organizada.
  - **Implementado**: Na aba "Disponíveis", o jogador pode aceitar novas missões. A ação de aceitar cria corretamente um documento `PlayerQuest` no Firestore.
  - **Implementado**: Na aba "Ativas", o progresso de cada objetivo é exibido visualmente com uma barra de progresso.
  - **Implementado**: Um botão "Completar Missão" aparece quando todos os objetivos são cumpridos. A função `handleCompleteQuest` concede as recompensas (XP e moedas), lida com a lógica de subida de nível e atualiza o status da missão para "completed".
  - **Alinhamento**: A interface do usuário e a lógica de gerenciamento de missões estão completas e funcionais.

- **Integração de Progresso (`src/app/game/map/region/[regionId]/page.tsx`)**:
  - **Implementado**: As funções `handleHarvest` e `handleBattle` foram modificadas para interagir com o sistema de missões.
  - **Implementado**: Após uma coleta ou vitória em combate bem-sucedida, o código verifica se a ação corresponde a um objetivo de uma missão ativa. Se corresponder, o campo `progress` no documento `PlayerQuest` relevante é incrementado no Firestore.
  - **Implementado**: Um `toast` de notificação informa ao jogador sobre o progresso da missão, fornecendo feedback imediato.
  - **Alinhamento**: A integração com as ações do jogo é perfeita e cria um ciclo de feedback natural.

## 4. Conclusão e Próximos Passos

O sistema de missões foi implementado de forma exemplar. Ele se integra perfeitamente com os sistemas existentes e fornece a estrutura de objetivos que estava faltando para guiar a experiência do jogador. A separação entre a definição da missão e o progresso do jogador é um bom design que permitirá expandir o sistema facilmente.

**Próximos Passos Possíveis:**
- **NPCs que Dão Missões**: Atualmente, as missões estão em uma lista "disponível" global. O próximo passo seria introduzir NPCs (Personagens Não Jogáveis) no mundo que oferecem missões aos jogadores. Isso tornaria o mundo mais vivo e a descoberta de missões parte da exploração.
- **Missões em Cadeia (Questlines)**: Criar missões que só se tornam disponíveis após a conclusão de outras, formando narrativas e arcos de história.
- **Variedade de Objetivos**: Expandir os tipos de objetivos para incluir "entregar item a um NPC", "explorar um local específico (POI)" ou "fabricar um item específico".
- **Missões Diárias/Semanais**: Implementar um sistema que gera missões recorrentes para manter os jogadores engajados a longo prazo.
