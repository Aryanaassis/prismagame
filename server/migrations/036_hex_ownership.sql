-- 036 — Posse de HexTiles e Imposto sobre a Terra (spec 030; Manifesto IV 3.2 e 4.1; DEC-93).
ALTER TABLE hex_tiles
    ADD COLUMN owner_character_id UUID REFERENCES characters(id) ON DELETE SET NULL,
    ADD COLUMN owner_clan_id      UUID REFERENCES clans(id) ON DELETE SET NULL,
    ADD COLUMN claimed_at         BIGINT NOT NULL DEFAULT 0 CHECK (claimed_at >= 0),
    ADD COLUMN last_tax_week      INTEGER NOT NULL DEFAULT 0 CHECK (last_tax_week >= 0);

-- Índices parciais enxutos (DEC-80): só indexam hexes possuídos.
CREATE INDEX hex_tiles_owner_char ON hex_tiles (owner_character_id) WHERE owner_character_id IS NOT NULL;
CREATE INDEX hex_tiles_owner_clan ON hex_tiles (owner_clan_id) WHERE owner_clan_id IS NOT NULL;

ALTER TABLE coin_ledger DROP CONSTRAINT coin_ledger_reason_check;
ALTER TABLE coin_ledger
    ADD CONSTRAINT coin_ledger_reason_check CHECK (reason IN ('SELL', 'BUY', 'FEE', 'CLAN', 'DEV_GRANT', 'PVP_LOOT', 'LAND_CLAIM', 'LAND_TAX'));
