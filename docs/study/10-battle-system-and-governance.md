# Estudo de Conteúdo 10: Sistema de Batalha e Governança

## 1. Visão Geral

Este documento canoniza as regras para a conquista e controle de território. Ele se baseia no princípio de que cada hexágono do mapa-múndi é um território conquistável, mas a batalha por ele ocorre em um ponto focal estratégico dentro da `RegionView`: a **Fortaleza Central**.

## 2. A Fortaleza Central

-   **Geração:** Conforme definido no Estudo 09, uma Fortaleza Central (`Stronghold`) é um Ponto de Interesse (POI) único que sempre é gerado no tile central `(0,0)` de cada `RegionView`.
-   **Ponto de Interação:** Este tile é o único local onde as ações de governança (Reivindicar, Desafiar) podem ser iniciadas.
-   **Benefícios do Controle:** A facção que controla a Fortaleza controla todo o hexágono correspondente. O principal benefício é a **arrecadação de impostos** sobre todas as transações de mercado realizadas por jogadores de outras facções dentro daquela região.

## 3. O Ciclo de Vida da Conquista

### A. Reivindicação (Claiming)

-   **Condição:** Um hexágono não controlado por nenhuma facção (neutro).
-   **Ação:** Um líder de facção deve viajar para a Fortaleza Central da região e usar a ação "Reivindicar Fortaleza".
-   **Custo:** A reivindicação tem um custo em ouro, retirado do tesouro da facção.
-   **Resultado:** A facção assume o controle imediato do hexágono.

### B. Desafio e Batalha (Challenge & Battle)

Esta é a mecânica para tomar um território já controlado por outra facção.

#### **Fase 1: A Declaração de Desafio**

-   **Condição:** Um hexágono controlado por uma facção rival.
-   **Ação:** Um líder da facção desafiante deve ir até a Fortaleza Central e iniciar a ação "Desafiar Fortaleza".
-   **Custo:** O desafio tem um custo significativo em ouro, retirado do tesouro da facção desafiante.
-   **Resultado:**
    -   Um estado de `battle` é ativado no `StrongholdClaim` do hexágono.
    -   A batalha não começa imediatamente. Há um período de **preparação de 1 hora**, permitindo que ambas as facções reúnam seus membros.
    -   Após o período de preparação, a **fase de batalha ativa começa e dura 24 horas**.

#### **Fase 2: A Batalha Ativa**

-   **Objetivo:** Acumular mais "Pontos de Batalha" do que a facção adversária antes que o tempo acabe.
-   **Como Contribuir:**
    -   Membros de ambas as facções (desafiante e defensora) devem viajar até a Fortaleza Central na `RegionView`.
    -   No tile da Fortaleza, eles terão uma ação contextual disponível: **"Lutar pela Facção"**.
    -   Executar esta ação concede um número fixo de pontos (ex: 10 pontos) ao placar de sua facção.
    -   A ação tem um *cooldown* individual por jogador (ex: 5 minutos) para evitar spam e incentivar a participação contínua de múltiplos membros.
-   **Interface:** Durante a batalha, um componente `BattleStatus` é visível para todos os jogadores na região, mostrando o placar ao vivo e o tempo restante.

#### **Fase 3: A Resolução**

-   **Condição:** O temporizador de 24 horas da batalha termina.
-   **Resultado:**
    -   **Vitória do Atacante:** Se a facção desafiante tiver mais pontos, ela se torna a nova dona do hexágono.
    -   **Vitória do Defensor:** Se a facção defensora tiver mais pontos (ou em caso de empate), ela mantém o controle do território.
    -   O estado de `battle` é removido, e o hexágono entra em um **período de paz de 3 dias**, durante o qual não pode ser desafiado novamente, dando tempo para a facção vitoriosa se recuperar.

## 4. Governança e Impostos

-   **Taxa de Imposto:** O líder da facção que controla o território pode definir uma taxa de imposto (ex: de 1% a 10%) sobre as transações de mercado.
-   **Arrecadação:** Quando um jogador que **não** pertence à facção governante realiza uma compra ou venda no mercado daquela região, a porcentagem definida é deduzida do valor da transação e depositada automaticamente no tesouro da facção governante.
-   **Incentivo Estratégico:** Isso cria um incentivo econômico claro para controlar hexágonos com alta atividade comercial, tornando a escolha de quais territórios conquistar uma decisão estratégica.
