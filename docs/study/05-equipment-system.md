# Estudo 05: Sistema de Equipamento

## 1. Visão Geral do Sistema

Este sistema permite que os jogadores personalizem seus atributos e aparência equipando armas e armaduras que eles fabricaram ou encontraram. É a manifestação visual e mecânica da progressão de um jogador.

**Documentos de Referência:**
- `docs/subsystems/inventory-crafting.md`
- `docs/subsystems/data-model.md`

## 2. Análise da Documentação

- **Slots de Equipamento**: O plano define slots de equipamento claros: mão principal (`mainHand`), mão secundária (`offHand`) e corpo (`body`).
- **Atributos**: Itens equipáveis devem possuir atributos (`stats`), como ataque (`attack`) e defesa (`defense`), que modificam o desempenho do jogador em combate.
- **Interação**: O jogador deve ser capaz de mover itens entre seu inventário e seus slots de equipamento de forma fácil e intuitiva.

## 3. Análise do Código

- **Estrutura de Dados (`src/lib/types.ts`, `docs/backend.json`)**:
  - **Implementado**: A interface `Player` em `types.ts` contém uma propriedade opcional `equipment`, que é um objeto mapeando os slots (`mainHand`, `offHand`, `body`) para um objeto `Item`.
  - **Implementado**: A interface `Item` inclui propriedades opcionais `slot` e `stats`, permitindo que definamos itens como equipáveis e atribuamos bônus de ataque/defesa a eles.
  - **Alinhamento**: A estrutura de dados está perfeitamente alinhada com a documentação.

- **Página de Equipamento (`src/app/game/equipment/page.tsx`)**:
  - **Implementado**: Uma nova página dedicada (`/game/equipment`) foi criada e está acessível através de um ícone de `Swords` na barra de navegação principal.
  - **Implementado**: A página exibe claramente os três slots de equipamento, mostrando o item equipado em cada um ou um estado "Vazio".
  - **Implementado**: Uma lista de "Itens Equipáveis" é renderizada, mostrando todos os itens do inventário do jogador que possuem uma propriedade `slot` definida.
  - **Alinhamento**: A interface do usuário é clara, intuitiva e cumpre todos os requisitos visuais.

- **Lógica de Equipar/Desequipar**:
  - **Implementado**: A função `handleEquip` é chamada quando o jogador clica em "Equipar". Ela executa as seguintes ações:
    1.  Verifica se há um item no slot de destino. Se houver, chama `handleUnequip` para devolvê-lo ao inventário.
    2.  Atualiza o documento do jogador no Firestore, colocando o novo item no slot `equipment` correspondente.
    3.  Decrementa ou remove o item do inventário do jogador.
  - **Implementado**: A função `handleUnequip` é chamada quando o jogador clica em "Desequipar". Ela executa o processo inverso:
    1.  Adiciona (ou incrementa) o item de volta ao inventário.
    2.  Remove o item do slot `equipment` no Firestore usando `deleteField`.
  - **Implementado**: Todas as atualizações no Firestore são feitas de forma otimista e não bloqueante (`updateDocumentNonBlocking`, `deleteDocumentNonBlocking`), garantindo uma experiência de usuário fluida.
  - **Alinhamento**: A lógica é robusta e implementada corretamente.

- **Integração com o Combate (`src/app/game/map/region/[regionId]/page.tsx`)**:
  - **Implementado**: A lógica de combate lê corretamente os atributos `attack` e `defense` dos itens em `playerData.equipment` e os utiliza para calcular o dano.
  - **Alinhamento**: O sistema de equipamento está totalmente integrado ao sistema de combate, tornando-o mecanicamente significativo.

## 4. Conclusão e Próximos Passos

O sistema de equipamento está em um estado excelente: completo, funcional e totalmente integrado com os outros sistemas principais do jogo (inventário, fabricação e combate). Ele fornece aos jogadores um ciclo de recompensa tangível e uma maneira clara de medir sua progressão.

**Próximos Passos Possíveis:**
- **Mais Slots de Equipamento**: Adicionar mais slots, como "Cabeça", "Pernas", "Pés", "Anel" ou "Amuleto", para permitir uma personalização ainda maior.
- **Requisitos de Nível/Habilidade**: Implementar requisitos para equipar itens. Por exemplo, uma "Espada de Aço" pode exigir Nível 10 ou 20 pontos em "Maestria em Armas". Isso criaria uma progressão de equipamento mais estruturada.
- **Aparência Visual do Personagem**: No futuro, o item equipado poderia alterar a aparência do avatar do jogador, fornecendo um feedback visual direto da sua progressão.
- **Conjuntos de Itens (Set Bonuses)**: Introduzir bônus especiais que são ativados quando um jogador equipa múltiplos itens do mesmo conjunto (ex: Armadura de Ferro Completa).
