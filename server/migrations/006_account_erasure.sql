-- 006 — Eliminação de conta a pedido do titular (LGPD art. 18, VI). A linha do jogador permanece anonimizada
-- (status 'erased') porque a trilha de auditoria append-only a referencia; personagens são apagados.

ALTER TABLE players DROP CONSTRAINT players_status_check;
ALTER TABLE players
    ADD CONSTRAINT players_status_check CHECK (status IN ('active', 'banned', 'pending_verification', 'erased'));
