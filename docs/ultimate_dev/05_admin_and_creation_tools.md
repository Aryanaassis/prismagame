# Súmula Canônica 05: Ferramentas de Administração e Criação

**Fonte:** Manifesto do Mundo Vindouro - Capítulo V

## 1. Filosofia
As ferramentas de administração e criação de conteúdo são a base para a evolução controlada do mundo. A criação de conteúdo não deve ser feita por inserções diretas no banco de dados, mas através de interfaces visuais seguras que garantam a integridade dos dados e das regras do jogo.

## 2. Ecossistema de Moderação (A Lei da Ordem)

-   **Painel do Guardião (Dashboard):** Visão analítica em tempo real da saúde do universo.
    -   Métricas Vitais (Jogadores Online, Carga do Servidor).
    -   Balança Econômica (Massa monetária, fontes/sumidouros).
    -   Feed de Alertas (Contas sinalizadas, transações atípicas).

-   **Livro dos Atos (Auditoria):** Sistema de logs imutáveis para toda ação de consequência (trocas, mortes, chats). Permite reconstruir a história de qualquer disputa com precisão.

-   **Cetro da Justiça (Gerenciamento):** Ferramentas de intervenção cirúrgica sobre personagens.
    -   **Visualizador de Personagem:** Visão "divina" completa de um personagem (inventário, logs, skills).
    -   **Ações:** `MUTE`, `FREEZE`, `JAIL`, `SUMMON`, `BAN`. Cada ação exige confirmação dupla.

## 3. Conjunto de Ferramentas de Criação (A Forja da Realidade)

-   **Editor Cartográfico:** Interface web para criar e editar o mapa mundial.
    -   Renderiza o grid hexagonal.
    -   Permite "pintar" terrenos, editar recursos e adicionar melhorias via formulários estruturados, não texto JSON puro.

-   **Compêndio de Entidades:** Interface de formulários para gerenciar protótipos de `Items`, `Skills`, e `NPCs`.
    -   **Editor de Efeitos de Item:** Interface para adicionar pares `chave:valor` a partir de uma lista pré-definida de efeitos, garantindo que apenas efeitos válidos sejam criados.

-   **Tear do Destino (Construtor de Narrativas):** Ferramenta para criar missões, diálogos e eventos sem código.
    -   **Editor de Diálogo:** Interface de árvore visual para fluxos de conversa.
    -   **Construtor de Missões:** Define um "Objeto Missão" com Gatilhos, Objetivos (`FETCH`, `KILL`, `REACH`), Condições e Recompensas.
