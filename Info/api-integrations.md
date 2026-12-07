# API e Integrações

> **Revisão:** 2026-12-06 · Estado medido no código; arquitetura-alvo em [`../docs/central-system.md`](../docs/central-system.md).

## Integrações externas

| Integração | Onde | Estado | Observações |
|---|---|---|---|
| **Pixellab API v2** (geração de pixel art) | `src/lib/pixellab-client.ts`, `src/hooks/usePixellab.ts`, `src/app/pixellab-demo/page.tsx` | Ativa (cliente chama a API com a chave digitada pelo usuário) | Guia: [`../docs/pixellab-api-integration.md`](../docs/pixellab-api-integration.md) |
| Proxy Pixellab | `src/app/api/pixellab-proxy/route.ts` | Não usado pelo cliente | Endurecido: lista de endpoints permitidos, sem CORS aberto (ver `AGENTS.md` §6) |
| **Genkit + Google AI** (dicas e eventos narrativos) | `src/ai/`, `src/app/actions.ts` | Código morto: pacotes não declarados nem instalados; componentes consumidores não são usados | Decidir: remover ou declarar dependência (Fase II+) |
| Firebase | `package.json` | Declarado, não usado | Manifesto Cap. II canoniza PostgreSQL + Redis (DEC-05) |

## APIs internas (Next.js)

| Rota | Método | Função |
|---|---|---|
| `/api/user-sprites` | GET/POST/DELETE | Índice de sprites enviados pelo usuário em `public/sprites/user/` (id validado) |
| `/api/pixellab-proxy` | POST | Proxy restrito para a Pixellab |

## API do servidor de jogo (Fase I)

Contratos definidos na spec [`001-mvp-core-loop`](../.specify/specs/001-mvp-core-loop/spec.md).

## Variáveis de ambiente

| Variável | Uso | Lado |
|---|---|---|
| `PIXELLAB_API_KEY` | chave do proxy | servidor (nunca `NEXT_PUBLIC_`) |
| `DATABASE_URL`, `REDIS_URL` | servidor de jogo (Fase I) | servidor |
