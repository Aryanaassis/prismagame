# 023 — Commodities regionais e mercados locais — Tarefas

> Spec: [spec.md](spec.md) · DEC-84, DEC-85, DEC-89 · TDD: cada tarefa começa por um teste vermelho.

- [x] I1 — Domínio puro (`domain/commodities.ts`): 12 commodities por bioma/atividade, preço por escassez (distância + volume + imposto de importação) e validação; SC-001.
- [x] I2 — Conteúdo (`alpha.json` + `game-content.ts`): 12 commodities regionais e segundo mercado distante para arbitragem.
- [x] I3 — Cotação local por mercado (`GET /v1/characters/:id/markets/:merchantId`, exige presença no local — SC-002) e catálogo com commodities.
- [x] I4 — Cliente (`protocol.ts`, `api.ts`) e portões finais (testes, Gauntlet, ratchet, `validate.mjs`, `next build`).
