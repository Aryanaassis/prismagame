-- 035 — PvP direto, Santuário e Protocolo de Prioridade (spec 029; Manifesto IV Art. 1; DEC-92).
-- hex_tiles.sanctuary nasce FALSE em todo o mundo (emenda DEC-38/42); pronto para Prefeitos (III-4).
ALTER TABLE hex_tiles
    ADD COLUMN sanctuary BOOLEAN NOT NULL DEFAULT FALSE;

-- Recarga de 2 s do combate direto (Manifesto IV 1.2) persistida no personagem.
ALTER TABLE characters
    ADD COLUMN last_pvp_at BIGINT NOT NULL DEFAULT 0 CHECK (last_pvp_at >= 0);

-- Conservação de moeda (DEC-48): saque de 10% em derrota PvP lançado pelo livro-razão.
ALTER TABLE coin_ledger DROP CONSTRAINT coin_ledger_reason_check;
ALTER TABLE coin_ledger
    ADD CONSTRAINT coin_ledger_reason_check CHECK (reason IN ('SELL', 'BUY', 'FEE', 'CLAN', 'DEV_GRANT', 'PVP_LOOT'));
