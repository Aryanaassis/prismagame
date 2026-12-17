# 076 — Correio e amigos — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-17 · **Status:** concluída em 2026-12-17 — pedido do PO; decisão provisória `DEC-161`
> **Fontes:** Manifesto III 2.1; `DEC-84`, `DEC-97`, `DEC-152`; [estudo 34](../../../docs/study/34-correio-e-amigos.md); spec [034](../034-social-chat/spec.md).

## User Stories

- **US-1:** como jogador, escrevo uma carta a qualquer personagem pelo nome e leio as que recebo.
- **US-2:** como jogador, tenho uma lista de amigos e vejo quem está conectado.
- **US-3:** como jogador, bloqueio quem me incomoda e deixo de receber cartas e pedidos dele.

## Acceptance Scenarios

- **Given** Ana e Bia, **When** Ana escreve a Bia, **Then** Bia vê a carta não lida e recebe um aviso.
- **Given** Bia bloqueou Ana, **When** Ana escreve ou pede amizade, **Then** Ana vê "enviada" e Bia não recebe nada.
- **Given** duas cartas em menos de 10 s, **Then** a segunda é recusada (`MAIL_COOLDOWN`).
- **Given** 100 cartas na caixa, **When** chega outra, **Then** a mais antiga sai.
- **Given** Bia pediu amizade a Ana, **When** Ana pede a Bia, **Then** as duas viram amigas.
- **Given** amigas, **When** uma bloqueia a outra, **Then** a amizade some.
- **Given** um personagem no mapa, **When** abro o menu dele, **Then** posso escrever carta ou pedir amizade.

## Functional Requirements

- **FR-001:** domínio puro `domain/mail.ts` (limites, higiene, intervalo).
- **FR-002:** migração 058: `letters`, `friendships`, `blocks`.
- **FR-003:** `SocialStore` nos dois adaptadores, sob contrato.
- **FR-004:** casos de uso e rotas: caixa, enviar, ler, apagar; amigos, pedir, aceitar, desfazer; bloquear e desbloquear.
- **FR-005:** evento `SOCIAL_CHANGED` para carta nova, pedido e aceite.
- **FR-006:** tela Social com Correio e Amigos; menu do personagem no mapa com carta e amizade.

## Success Criteria

- [x] **SC-001:** cenários com teste (domínio, fluxo, contrato nos dois adaptadores, HTTP, cliente).
- [x] **SC-002:** suítes verdes com PostgreSQL real, cobertura no portão, `tsc` 0, Gauntlet PASS.
- [x] **SC-003:** prova ao vivo com duas contas de teste e fotos (log de 2026-12-17).
