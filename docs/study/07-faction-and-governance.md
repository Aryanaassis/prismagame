# Estudo 07: Sistema de Facções e Governança

## 1. Visão Geral do Sistema

Este é o sistema social e político do jogo. Ele permite que os jogadores se organizem em facções (guildas), reivindiquem territórios, disputem o controle desses territórios e gerenciem sua comunidade interna.

**Documentos de Referência:**
- `docs/subsystems/governance-and-social.md`
- `docs/subsystems/data-model.md`
- `docs/backend.json`

## 2. Análise da Documentação

- **Facções**: Os jogadores podem criar e se juntar a facções, que têm nome, tag e líder.
- **Reivindicação de Território (`StrongholdClaim`)**: Facções podem reivindicar o controle de "fortalezas" (hexágonos especiais) no mapa. O controle concede benefícios, como a coleta de impostos.
- **Disputa Territorial (Desafio)**: Uma facção pode desafiar a facção que controla um forte. Isso inicia um período de batalha, onde a vitória é decidida por algum tipo de contribuição dos membros.
- **Gerenciamento**: Líderes devem ter ferramentas para gerenciar membros (promover, expulsar, transferir liderança).

## 3. Análise do Código

- **Criação e Junção de Facções (`src/app/game/faction/page.tsx`)**:
  - **Implementado**: A página de Facção permite que um jogador sem facção escolha entre criar uma nova ou se juntar a uma existente.
  - **Implementado**: O formulário de criação funciona e cria os documentos `Faction` e `PlayerFactionStatus` corretamente no Firestore.
  - **Implementado**: A lógica para se juntar e sair de uma facção está funcional.
  - **Alinhamento**: A base do sistema de facções está sólida e alinhada.

- **Reivindicação e Disputa de Território (`src/app/game/map/world/page.tsx`)**:
  - **Implementado**: O hexágono central (0,0) é designado como uma "Fortaleza" (`hasCastle`).
  - **Implementado**: A interface permite que o líder de uma facção reivindique um forte não reclamado ou desafie o forte de outra facção.
  - **Implementado**: A ação de desafiar cria corretamente um objeto `challenge` no documento `StrongholdClaim`, definindo um temporizador para o início da batalha.
  - **Alinhamento**: O sistema de reivindicação e desafio está implementado conforme o plano.

- **Batalha pelo Forte (`src/app/game/map/region/[regionId]/page.tsx`, `src/components/battle-status.tsx`)**:
  - **Implementado**: Se uma batalha está ativa, um "Ponto de Batalha" especial aparece no centro do mapa da região correspondente ao forte.
  - **Implementado**: Membros das facções envolvidas podem clicar neste ponto para "Lutar pela Facção", incrementando a pontuação de seu time no Firestore.
  - **Implementado**: O componente `BattleStatus` exibe um placar ao vivo da batalha e um cronômetro regressivo.
  - **Implementado**: Quando o tempo acaba, a lógica em `BattleStatus` corretamente determina o vencedor com base na pontuação, atualiza o dono do forte (se o atacante vencer) e limpa o estado de desafio.
  - **Alinhamento**: A mecânica de batalha, embora simples, está completa, funcional e cria um evento de jogo competitivo e engajante.

- **Gerenciamento de Membros (`src/app/game/faction/page.tsx`)**:
  - **Implementado**: A página de facção agora exibe uma lista de membros com seus respectivos papéis.
  - **Implementado**: O líder da facção tem acesso a um menu de ações para cada membro, permitindo promover/rebaixar para "Oficial", transferir a liderança e expulsar membros.
  - **Implementado**: As ações são executadas através de transações `writeBatch` no Firestore, garantindo a atomicidade das operações.
  - **Alinhamento**: As ferramentas essenciais de governança estão implementadas, dando poder e responsabilidade aos líderes.

## 4. Conclusão e Próximos Passos

O sistema de facções e governança evoluiu para uma das características mais complexas e interessantes do jogo. Ele cobre com sucesso a criação, gerenciamento, reivindicação de território e a resolução de conflitos, criando uma base sólida para o jogo social e competitivo.

**Próximos Passos Possíveis:**
- **Tesouro da Facção**: A mecânica de imposto de mercado (`taxRate` em `StrongholdClaim`) já existe, mas os fundos não são coletados. O próximo passo óbvio é implementar o `treasury` no documento da facção. O valor arrecadado com os impostos seria depositado lá, e os líderes (ou oficiais) poderiam usar esses fundos para o bem da facção.
- **Permissões de Oficial**: A função de "Oficial" existe, mas não tem permissões especiais. Poderíamos permitir que oficiais convidem novos membros ou gastem fundos do tesouro para comprar melhorias para a facção.
- **Melhorias de Forte**: O tesouro da facção poderia ser usado para comprar melhorias para o forte, como defesas mais fortes (dando um bônus de pontuação passiva aos defensores em uma batalha) ou mercados mais eficientes (reduzindo o imposto para membros da facção).
- **Diplomacia**: Implementar um sistema onde as facções podem declarar alianças ou guerras umas com as outras, com implicações mecânicas (por exemplo, aliados não podem se atacar).
