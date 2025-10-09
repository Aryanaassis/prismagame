# Súmula Canônica 06: Roadmap de Desenvolvimento

**Fonte:** Manifesto do Mundo Vindouro - Capítulo VI

## 1. Produto Mínimo Viável (MVP)
O objetivo do MVP é validar o **core loop**: "Agir -> Progredir -> Desbloquear Novas Ações". Qualquer funcionalidade que não sirva a este propósito é excisada.

### Componentes do MVP:
- **Backend:**
    - Autenticação de `Player` e criação de `Character`.
    - Ciclo de Ação completo para timers.
    - Persistência de `Character` (posição, inventário, skills).
- **Ferramentas Admin:**
    - Editor Cartográfico e Editor de Itens para que os devs possam popular o mundo do MVP.
- **Sistemas de Jogo (Simplificados):**
    - **Criação:** Apenas coleta de recursos (ex: Madeira, Pedra). Sem crafting complexo.
    - **Economia & Combate:** Inexistentes no MVP.
- **Interface (UI/UX):**
    - Tela Principal (Visão do Mapa).
    - Menu Contextual para ações de coleta.
    - Tela de Inventário.
    - Tela de Skills.
- **Conteúdo:**
    - Um continente pequeno com 3 biomas.
    - 3 tipos de recursos coletáveis.

## 2. Roadmap Faseado

-   **Fase I: Alfa Interna (3 meses)**
    -   **Objetivo:** Validar tecnicamente o core loop. Construir 100% do MVP.
    -   **Critérios de Saída:** Ciclo de Ação 100% confiável, ferramentas de criação funcionais, alta cobertura de testes.

-   **Fase II: Beta Fechado (4 meses)**
    -   **Objetivo:** Balancear sistemas e expandir funcionalidades.
    -   **Features Adicionadas:** Sistema de Criação (Crafting) completo, Combate PvE (abstrato), Economia (NPCs mercadores), Clãs (básico).
    -   **Critérios de Saída:** Progressão de skills justa, economia estável, servidor estável com 200 jogadores. *Data wipe esperado no final.*

-   **Fase III: Beta Aberto (2 meses)**
    -   **Objetivo:** Teste de carga e estabilidade da economia.
    -   **Features Adicionadas:** Combate PvP (tempo real), Sistema Político (posse de tile).
    -   **Critérios de Saída:** Arquitetura escala para milhares de jogadores, economia de mercado não colapsa. *Data wipe final antes do lançamento.*

-   **Fase IV: Lançamento (Dia Zero)**
    -   O mundo canônico é iniciado. A máquina vive.

## 3. Fluxo de Trabalho e Equipe

-   **Estrutura da Equipe:** Arquiteto de Sistemas, Engenheiros de Backend (2), Engenheiro de Frontend (1), Designer de Sistemas/Conteúdo (1).
-   **Fluxo de Trabalho:** `Git Flow` (`master`, `develop`, `feature/` branches). Pull Requests são obrigatórios para merge em `develop`.
-   **CI/CD (GitHub Actions):** Testes automatizados em cada push. Merge para `develop` implanta em um servidor de *Staging*. Implantação para Produção é um ato manual, deliberado, ao se fazer merge de `develop` para `master`.
