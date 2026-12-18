# 083 — Painel do Guardião e Cetro da Justiça — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-18 · **Status:** concluída em 2026-12-18 — roteiro autorizado pelo PO; decisão provisória `DEC-168`
> **Fontes:** [estudo 40](../../../docs/study/40-painel-do-guardiao-e-moderacao.md); Manifesto V, Artigo 1 (1.1, 1.2 e 1.3).

## User Stories

- **US-1:** como Guardião, vejo num painel a saúde do mundo, a balança econômica, os alertas e as denúncias.
- **US-2:** como Guardião, encontro um personagem, vejo tudo sobre ele e aplico, com confirmação dupla, silenciar, congelar, prender, convocar, desconectar e banir.
- **US-3:** como jogador, denuncio quem me prejudica, e o Guardião fica sabendo.

## Acceptance Scenarios

- **Given** um personagem silenciado, **When** ele fala no chat ou manda carta, **Then** a recusa é `MUTED`; ler continua livre.
- **Given** um personagem congelado ou preso, **When** ele tenta qualquer escrita, **Then** a recusa é `FROZEN`; a ação em curso foi cancelada.
- **Given** uma prisão de 60 minutos, **When** a pena vence, **Then** o personagem volta ao lugar de onde saiu; retirar a prisão antes também o devolve.
- **Given** o nome digitado errado, **When** o Guardião confirma, **Then** nada acontece (`NOT_CONFIRMED`).
- **Given** a conta banida, **Then** as sessões caem, o WebSocket fecha e o login é recusado; desbanir devolve o acesso.
- **Given** moedas que não batem com o livro-razão, **Then** o painel mostra alerta vermelho com o nome.
- **Given** uma denúncia, **When** a mesma pessoa denuncia o mesmo alvo de novo no mesmo dia, **Then** a recusa é `REPORT_COOLDOWN`.

## Functional Requirements

- **FR-001:** painel com métricas vitais (conexões, online, contas novas, ativos, CPU, memória, laço, latência), balança (massa monetária, trocas, fontes e sumidouros por motivo) e alertas (moeda sem lançamento, transação acima de 10.000, IP com mais de 30 recusas em 10 min, denúncias abertas).
- **FR-002:** visualizador do personagem (busca por nome, ficha, sanções, eventos e atos do Livro).
- **FR-003:** MUTE, FREEZE e JAIL com prazo de 1 minuto a 30 dias e motivo; SUMMON; FORCE_DISCONNECT; BAN e desbanir; todos no Livro dos Atos e com o nome digitado como segunda confirmação.
- **FR-004:** aplicação sem leitura do banco por requisição: mapa dos sancionados por processo, relido a cada 5 s e pelo barramento.
- **FR-005:** denúncia pelo menu Pessoas, uma por alvo a cada 24 h; o Guardião fecha.

## Success Criteria

- [x] **SC-001:** cenários com teste (domínio, fluxo, contrato com PostgreSQL, HTTP, cliente).
- [x] **SC-002:** suítes verdes, `tsc` 0, Gauntlet PASS.
- [x] **SC-003:** prova ao vivo com contas de teste e foto do painel.
