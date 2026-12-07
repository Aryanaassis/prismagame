# Estudo de Uniformização e Harmonização da Interface

Este documento registra observações sobre a UI atual do projeto, cobrindo linguagem, gráficos e técnica, com foco em identificar inconsistências e oportunidades de unificação.

## Visão Geral Atual

- Framework: `Next.js` (App Router) com `src/app/*`.
- Estilo: `Tailwind CSS` com tokens (e.g., `bg-background`, `text-foreground`) e tema dark suportado.
- Componentes: `shadcn/ui` sobre Radix (`button`, `card`, `tabs`, `sheet`, `tooltip`, etc.).
- Ícones: `lucide-react` padronizado.
- Estado: `PlayerContext` e provedores, com páginas para `game`, `admin`, e `region` (redirect).
- Layout: home minimalista com CTA; `game` usa componentes próprios (`GameView`, `RegionView`, `BottomBar`).

## Linguagem (Texto e Microcopy)

- Mistura de inglês e português em labels: exemplos como “Enter World”, “Admin Panel”, “Back to Map”.
- Nomes e descrições de biomas e entidades em inglês predominante.
- Mensagens de sistema e tooltips escassos, pouca orientação contextual.

Riscos: fricção cultural e cognitiva; dificuldade de internacionalização; inconsistência em tom e voz.

## Gráfico (Visual e Layout)

- Paleta: tokens utilitários (`primary`, `muted`, `accent`) sem guia de aplicações por contexto.
- Tipografia: uso de `font-headline` em títulos, sem escala tipográfica documentada.
- Espaçamento: maior parte por utilitários Tailwind; ausência de sistema de espaçamento (8px scale) documentado.
- Componentização: UI base consistente (shadcn), porém views de jogo usam muitos `style` inline (e.g., `RegionGrid` para estradas), dificultando manutenção e responsividade.
- Ícones: lucide com tamanhos variados (12, 16, 18, 24) sem tabela de tamanhos por hierarquia.
- Responsivo: páginas usam `container` e `md:*`, mas o `game` prioriza absoluto e porcentagens; mobile tem `MobileSheet` porém sem diretrizes de interação (gestos, foco, espaçamento mínimo).

## Técnica (Arquitetura e Boas Práticas)

- App Router organizado, porém algumas rotas intermediárias (region/[id]) apenas redirecionam.
- Padrões mistos: Tailwind predominante com blocos de `inline style` para renderização de elementos interativos.
- Acessibilidade: shadcn/radix provê base sólida, mas as views de jogo carecem de roles, nomes acessíveis e foco.
- Testes: existem para UI base (`Button`) e para `RegionGrid` render, mas cobertura limitada para fluxos avançados.
- Theming: suporte a dark/light, sem documentação de tokens e sem modo alto-contraste.

## Pontos Específicos Observados

- `src/app/page.tsx`: home com CTA “Enter World” e “Admin”; linguagem em inglês; composição simples com Tailwind.
- `src/app/game/page.tsx`: view principal do jogo; usa `Skeleton` condicionais para mount; `BottomBar` e `MobileSheet` para mobile.
- `src/components/game/RegionGrid.tsx`: renderização de estradas por `div` absolutas com `transform`; uso de regras visuais ad-hoc (espessura, ângulos, offsets); ícones por tile.
- `src/components/ui/*`: componentes consistentes do shadcn (calendar, chart, sheet, tabs, tooltip, separator); alta coerência.

## Oportunidades de Melhoria

- Definir linguagem única com suporte i18n (`pt` como padrão) e fallback `en`.
- Criar design tokens tipográficos, de cores, espaçamento e tamanhos de ícone.
- Migrar renderizações com `inline style` críticos para `className` e utilitários CSS customizados.
- Padronizar responsividade com grid/flex, `container`, e breakpoints claros.
- Aumentar acessibilidade: roles ARIA, foco, navegação via teclado, e contraste.
- Centralizar microcopy e nomenclaturas em arquivo de mensagens.

## Restrições e Considerações

- Manter compatibilidade com App Router e o contexto do jogo.
- Não quebrar o fluxo de `game` atual enquanto introduzimos a interface unificada opcional.
- Evitar mudanças disruptivas em componentes do shadcn; estender via tokens.

—
Este estudo serve como base para as propostas de harmonização a seguir.