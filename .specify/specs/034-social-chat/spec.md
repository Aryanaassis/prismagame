# Spec 034 — Social: Chat Local, Chat de Clã e Moderação (Fase III, Item III-6)

**Status:** concluída em 2026-12-11 (`DEC-97`, decisão provisória sob `DEC-65`)
**Decisões relacionadas:** DEC-55 (tela única), DEC-65, DEC-80 (retenção limitada), DEC-83 (clãs), DEC-97
**Fonte canônica:** Manifesto Capítulo III (barra de navegação com aba Social) e Capítulo VI (Fase III — Beta Aberto)

## Contexto

A aba **Social** existe na navegação do jogo desde a Spec 004, marcada como "em breve". Esta spec entrega os dois canais essenciais de convivência: **Chat da Região** (`local`, restrito à célula de Região atual do personagem) e **Chat do Clã** (`clan`, exclusivo para membros do mesmo clã), com proteção contra flood, sanitização de texto, retenção limitada às 100 mensagens mais recentes por canal e a tela **Social** ativa no cliente.

## Perguntas abertas (decisão do PO — valores provisórios na DEC-97)

1. **Q1 (Retenção):** Máximo de `100` mensagens guardadas por canal (as mais antigas são podadas automaticamente ao enviar novas).
2. **Q2 (Moderação e anti-flood):** Texto de `1` a `300` caracteres (sem caracteres de controle invisíveis) e intervalo mínimo de `2.000 ms` entre envios do mesmo personagem (`CHAT_COOLDOWN`).

## User Stories

### US-1 — Conversar com jogadores na mesma região
Como jogador explorando ou negociando numa região, quero abrir a aba Social e trocar mensagens no canal da Região com quem estiver por perto.

### US-2 — Conversar no canal privado do clã
Como membro de um clã, quero alternar para o canal Clã na aba Social e conversar em tempo real apenas com meus companheiros de clã.

## Acceptance Scenarios

```gherkin
Scenario: Mensagem local fica visível na mesma célula de Região e isolada de regiões distantes
  Given dois personagens na mesma região e um terceiro em região distante
  When o primeiro envia "Olá vizinhos!" no canal local
  Then o segundo lê a mensagem em GET /v1/characters/:id/chat?channel=local
  And o terceiro em região distante não vê a mensagem

Scenario: Canal de clã exige pertencimento e anti-flood limita envios rápidos
  Given um personagem sem clã
  When tenta enviar ou ler no canal clan
  Then recebe NOT_IN_CLAN (422)
  And dois envios em menos de 2.000 ms no canal local resultam em CHAT_COOLDOWN (429)
```

## Functional Requirements

- **FR-001 (Domínio puro):** `server/src/domain/chat.ts` implementa `CHAT` (máx. 300 chars, cooldown 2 s, retenção 100), `sanitizeChatBody`, `localChannelKey(pos, level)` e `clanChannelKey(clanId)`.
- **FR-002 (Migração):** `040_social_chat.sql` cria `chat_messages` com índice em `(channel_key, id DESC)`.
- **FR-003 (Portas e adaptadores):** `ChatStore` (`chat-ports.ts`, `memory-chat.ts`, `pg-chat-store.ts`) poda automaticamente acima de 100 mensagens por canal e passa no contrato Memória + PGlite.
- **FR-004 (Casos de uso e HTTP):** `sendChatMessage` e `listChatMessages` em `server/src/application/chat.ts` + rotas `GET/POST /v1/characters/:characterId/chat` em `chat-routes.ts`.
- **FR-005 (Cliente):** Tela `SocialScreen.tsx` conectada à aba **Social** (habilitada em `DesktopDock` e `BottomNav`), com seletor Região/Clã, lista rolável interna (DEC-55) e envio de mensagens.

## Success Criteria

- [x] **SC-001:** Testes unitários, de aplicação, contrato (Memória + PGlite) e HTTP validam isolamento regional, isolamento de clã, poda de 100 mensagens, sanitização e anti-flood.
- [x] **SC-002:** Todos os portões passam (servidor, cliente com `Social` ativo, Gauntlet, `tsc-ratchet`, `validate.mjs`, `next build`) e prova ao vivo em `prismma_live`.
