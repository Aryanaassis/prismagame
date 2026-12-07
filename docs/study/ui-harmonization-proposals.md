# Propostas de Harmonização/Unificação de Design (UI/UX)

Este documento propõe um framework de unificação para linguagem, gráficos e técnica, visando consistência em desktop e mobile.

## Princípios

- Clareza antes de complexidade.
- Consistência e previsibilidade.
- Acessibilidade e performance como requisitos, não opcionais.
- Responsividade first: mobile, tablet, desktop.

## Linguagem (i18n e Microcopy)

- Padrão `pt-BR` com fallback `en-US` via biblioteca i18n (ex.: `next-intl` ou `react-intl`).
- Tabela de tom e voz: instrucional, acolhedor, objetivo. Evitar jargões.
- Centralização de mensagens em `/src/i18n/messages`.
- Convenções de rótulos: verbos no infinitivo, títulos em “Título Capitalizado”, botões em “ação direta”.

## Gráfico (Design System)

- Tokens de cor: `--color-primary`, `--color-accent`, `--color-muted`, `--color-bg`, `--color-fg`, alto contraste.
- Tipografia: escala 12, 14, 16, 18, 24, 32, 48; `font-headline` para H1/H2; `body` consistente.
- Espaçamento: escala 4, 8, 12, 16, 24, 32 (Tailwind `p-2..p-8`).
- Ícones: `lucide-react` com tamanhos padronizados (12 badge, 16 dentro, 20 label, 24 ação primária).
- Componentes: usar `shadcn/ui`; evitar `inline style` se possível; criar util classes para padrões do jogo.

## Técnica (Arquitetura)

- App Router com rotas claras: `/`, `/game`, `/admin`, `/unified`.
- Camada de layout responsivo com `container` e `grid/flex` consistente.
- Acessibilidade: roles, labels, `aria-*`, foco gerenciado; checagem automática com `jest-axe` (futuro).
- Performance: memoização leve de grids, evitar re-render de centenas de tiles.
- CSS: mover renderizações dinâmicas repetidas para classes utilitárias (e.g., `.road-line`, `.road-segment`).

## Padrões de Componentes

- `Header`: título, navegação, tema; responsivo com hambúrguer no mobile.
- `BottomBar`: ações contextuais no jogo; botões grandes com alvos de toque adequados.
- `Card` e `Tabs`: organizar painéis (`Admin`, `Faction`).
- `Grid` do jogo: classes utilitárias para as estradas e overlays, sem `style` inline.

## Fluxos

- Home: CTA principal para `Game`, secundário `Admin`, novo CTA “Interface Unificada”.
- Unified: showcase dos padrões e playground para validar interações.

## Roadmap de Implementação

1. Criar página `/unified` com layout base e exemplos.
2. Introduzir tokens e util classes para elementos do jogo (estradas, overlays).
3. Iniciar i18n e migrar labels principais para `pt-BR` (com fallback).
4. Revisar componentes responsivos: `BottomBar`, `MobileSheet`.
5. Checklist de acessibilidade; instrumentar testes.

## Métricas de Sucesso

- Diminuição de `inline style` nas views de jogo.
- Consistência visual em mobile e desktop.
- Aumento de cobertura de testes de acessibilidade e UI.

—
Este plano é iterativo e pode ser ajustado conforme feedback.