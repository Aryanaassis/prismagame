# App Next.js/React (Mobile First)

Arquitetura do cliente web e base para o app mobile, priorizando UX mobile-first.

## Objetivo
- Fornecer uma UI responsiva e performática com acesso ao mundo e seus sistemas.

## Decisões
- Next.js (App Router), React Server Components para dados cacheáveis.
- TanStack Query para estados remotos e revalidação.
- PWA com `workbox` e cache offline não crítico.
- UI: componentes acessíveis, tema claro/escuro, tipografia legível.
- Mapa: Canvas/WebGL para hex-grid e tiles quadrados (region).

## Estrutura
- Páginas: `map/world`, `map/region`, `inventory`, `market`, `crafting`, `profile`.
- Layouts: barras de progresso de viagem, HUD compacto, controles gestuais.

## Estado
- Local: UI (filtros, seleção de tile, tooltip).
- Remoto: posição, inventário, energia, ordens de mercado via Query/WebSocket.

## Performance
- Code-splitting por página e lazy loading de mapas.
- Imagens e sprites otimizados; compressão de payloads.
 - Orçamentos mobile: payload < 100KB por atualização crítica; FPS estável; CPU/GPU limitados.
 - Streaming adaptativo de assets; degradação graciosa em redes ruins.
 - Cache inteligente: prefetch de vizinhos; limpeza por LRU.

### Notas de Unidades (UX/Net)
- Latência de interação: `ms` por ação crítica; metas p95.
- FPS: `frames/second` estável; quedas monitoradas em `ms` por frame.
- Payloads: `KB` por atualização; imagens/sprites em `KB/MB`.
- Cache: `cache_ttl_minutes` para dados não críticos; tamanho `MB` por storage.
- Fila offline: capacidade em `items` e taxa de escoamento `items/min`.
- Retries: backoff em `seconds` com máximo `N` tentativas.
- Ping/heartbeat: intervalo `seconds`; timeout `seconds` alinhado ao Tempo Real.
- Jitter: variação aceitável em `ms` para UX; degradar animações acima do limiar.

## Acessibilidade
- Navegação por teclado, contrastes, ARIA.

## Dependências
- [Mapas e Locomoção](./map-and-movement.md)
- [Sincronização em Tempo Real](./real-time-and-sync.md)
- [Autenticação e Contas](./authentication-and-accounts.md)

## Backlog Inicial (MVP)
- Scaffold Next.js e PWA.
- World Map com hex-grid e seleção de região.
- Region Map com tiles quadrados e ações básicas (colher/craftar).
- HUD com barra de progresso de viagem e feedback em tempo real.
  - Exibição em minutos (`min`) e ETA estimado.

## Referências
- Veja [Guia de Implementação](../implementation-guide.md) para etapas.

## MVP Minimalista
- Páginas: `map/world`, `map/region`, `inventory`.
- Sem mercado e construções no MVP (pós-MVP).
- Integração: WebSocket para posição, inventário e deltas de região.