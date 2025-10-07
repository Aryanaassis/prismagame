# Súmula Canônica 03: Filosofia de UI/UX

**Fonte:** Manifesto do Mundo Vindouro - Capítulo III

## 1. Princípios Fundamentais

1.  **Mobile First, Universe Centric:** O design primário é para dispositivos móveis, forçando disciplina e foco no essencial. A natureza do jogo (timers) se adapta a interações curtas. O desktop expande a visão, mas sem quebrar a paridade de funcionalidades.
2.  **O Repouso do Olhar (Dark Theme Canônico):** Um tema escuro é decretado para reduzir a fadiga ocular.
    - **Fundo Primário:** Carvão muito escuro (`#1a1a1a`).
    - **Fundo Secundário:** Cinza escuro (`#2a2a2a`).
    - **Texto Principal:** Branco-acinzentado (`#e0e0e0`).
    - **Cor de Destaque (Accent):** Âmbar (`#ffae42`), usada com moderação para ações importantes.
3.  **Clareza Acima de Estética:** O design é denso em informação. A regra é **texto primeiro, ícones como suporte**. Menus contextuais em cascata são a chave para evitar sobrecarga de informação.
4.  **O Fluxo Ininterrupto:** A interface deve fornecer feedback visual e de estado imediato para todas as ações do usuário, mesmo para operações assíncronas baseadas em timers.

## 2. Anatomia da Interface (Wireframes Conceituais)

-   **Tela Principal (O "Cockpit"):**
    -   **Topo:** Barra de status (Nome, Localização, Barras de HP/MP/Vigor).
    -   **Centro:** Viewport principal renderizando o mapa.
    -   **Direita (Dinâmico):** Painel que exibe "Ações Ativas" ou se transforma no "Menu Contextual" ao selecionar um alvo.
    -   **Inferior:** Barra de navegação principal fixa com 5 ícones canônicos (Mapa, Inventário, Skills, Clã, Social).

-   **Tela de Inventário:**
    -   Exibe proeminentemente a carga (`Peso Atual / Máximo`).
    -   Lista de itens com filtros e um painel de detalhes com ações contextuais.

-   **Tela de Skills:**
    -   Exibe o total de pontos de skill e o limite.
    -   Lista de skills com valor numérico, barra de progresso e um botão de "trava" para cada uma.

## 3. Jornada Inaugural
A experiência do novo jogador é um ritual de descoberta guiada, não um tutorial forçado. Em menos de um minuto, o jogador deve experienciar o ciclo completo: **Observar -> Decidir -> Agir -> Receber Feedback -> Progredir**, usando dicas visuais sutis (brilhos, piscadas de ícone) para guiá-lo.
