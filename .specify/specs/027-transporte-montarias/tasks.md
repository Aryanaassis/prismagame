# Tasks — Spec 027 (Transporte: montarias e veículos)

- [x] **T-001:** Criar domínio puro `server/src/domain/transport.ts` (regras de montaria/veículo, velocidade, capacidade e validador).
- [x] **T-002:** Integrar `transports` em `server/src/domain/game-content.ts` e `server/content/alpha.json` (`pack-mule`, `riding-horse`, `wooden-cart` + ofertas nos mercadores).
- [x] **T-003:** Integrar `effectiveTransport` em `server/src/application/start-move.ts`, `server/src/application/trade.ts` e `server/src/main/runtime.ts`.
- [x] **T-004:** Escrever testes de domínio e caso de uso em `server/test/domain/transport.test.ts` (provando SC-001) e validar todos os portões.
