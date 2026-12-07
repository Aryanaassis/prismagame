# Guia de Implementação — do Protótipo ao MMO

> **Status:** ATIVO · **Revisão:** 2026-12-06 · **Fonte canônica:** Manifesto Cap. VI (MVP e fases), Cap. II (arquitetura), Cap. IV (leis)
> Arquitetura: [`central-system.md`](central-system.md). Regras de trabalho: [`AGENTS.md`](../AGENTS.md).

---

## 1. Ponto de partida medido (2026-12-06)

| Medida | Valor | Evidência |
|---|---|---|
| Testes do cliente | 201/201 verdes, 37 suítes | `jest --ci` (Node 22.23.5) |
| Tipagem | 66 erros `tsc --noEmit` | `tsc --noEmit` |
| Gauntlet | 74 itens de dívida (baseline), 0 regressões | `gauntlet.baseline.json` |
| Servidor | inexistente | — |
| Multiplayer, auth, persistência em servidor | inexistentes | — |

## 2. Fases e portões (cada fase só abre quando a anterior passa no portão)

### Fase 0 — Fundação de engenharia (pré-Alfa)
| Entrega | Portão de saída |
|---|---|
| Governança Gaunlet, baseline, diretriz de engenharia | `npm run ci` executável; `validate` PASS |
| Correção dos 3 achados críticos de segurança | testes de regressão verdes |
| Pacote `server/` com camadas e CI | Gauntlet PASS em `server/` sem baseline |
| Pipeline GitHub Actions (lint, typecheck, test, gauntlet, validate) | pipeline verde no branch |

### Fase I — Alfa Interna = MVP (Manifesto Cap. VI Art. 1)
Spec: [`001-mvp-core-loop`](../.specify/specs/001-mvp-core-loop/spec.md).

| Trilha | Conteúdo |
|---|---|
| Domínio | coordenadas axiais, validação de início de ação, duração, resolução de coleta, ganho de skill com trava, peso |
| Aplicação | `CreateAccount`, `Login`, `CreateCharacter`, `StartAction`, `ResolveAction`, `GetViewport`, `GetInventory`, `GetSkills` |
| Persistência | migrações Postgres do esquema canônico (Cap. II Art. 1) + `action_job`, `session`, `event_outbox` |
| Fila | gatilho atrasado em Redis + reconciliador sobre Postgres |
| Tempo real | WebSocket autenticado para notificações |
| Admin | Editor Cartográfico (região de teste) e Editor de Itens |
| Cliente | Mapa, menu contextual de coleta, Inventário com peso, Skills — consumindo o servidor |
| Conteúdo | 1 continente pequeno, 3 biomas (Floresta, Planície, Montanha), 3 recursos (Madeira, Pedra, Frutas), 1 ferramenta (Machado Primitivo) |

**Portão de saída (Cap. VI):** ciclo de ação 100% confiável (0 perdas, 0 duplicações sob teste de concorrência e falha induzida); editores usados para criar o mundo da Alfa; **cobertura > 80%**; loop "coletar → skill sobe → coleta mais rápida" observado.

### Fase II — Beta Fechado
Crafting (Lei da Forja), combate PvE abstrato (Lei da Espada 1.1/1.3), NPCs mercadores (faucets/sinks), clãs básicos. Portão: economia estável, 200 simultâneos estáveis, 0 bugs críticos.
Reaproveitar do protótipo: catálogos de itens/receitas/ervas, UI de crafting e alquimia — **reconciliando valores com o Cap. IV** (ver divergências no `AGENTS.md`).

### Fase III — Beta Aberto
PvP em tempo real (tick 2 s, Protocolo de Prioridade 1.4), posse de tiles, santuário, prefeitura, guerra de clãs. Portão: milhares de simultâneos, economia de mercado estável, 1 semana sem bug bloqueante.

### Fase IV — Lançamento
Wipe final, mundo canônico.

## 3. Normas de execução (resumo — íntegra no `AGENTS.md` §0)

- Toda feature: spec aprovada → plano → tasks → TDD → PR revisado → CI verde → merge.
- Toda decisão de arquitetura: registro em `.mom/memory/decisions.json`.
- Marcos (fim de cada fase): auditoria M360 ≥ 95% e 0 críticos.

## 4. Riscos principais

| Risco | Mitigação |
|---|---|
| Fórmulas de jogo não definidas no manifesto (coleta, ganho de skill, peso máx.) | Parâmetros em dados de conteúdo, valores provisórios marcados, decisão do PO antes da Beta |
| Divergência protótipo × manifesto | Manifesto vence; protótipo é referência de UX |
| Equipe de 1 pessoa vs. topologia de 5 do Cap. VI | Automação de portões substitui revisão humana onde possível; revisão por agente adversário |
| Infra local sem Docker/Postgres/Redis | Testes de persistência com Postgres real em WASM (PGlite); Redis via contêiner no CI |
