-- 031 — Tesouraria do clã e manutenção semanal (spec 022 I4; Manifesto IV 3.2 e V).
-- Conservação (DEC-48): depósitos e saques lançam no livro-razão do personagem e no extrato da tesouraria na mesma transação.
ALTER TABLE clans
    ADD COLUMN treasury         BIGINT NOT NULL DEFAULT 0 CHECK (treasury >= 0),
    ADD COLUMN arrears          BIGINT NOT NULL DEFAULT 0 CHECK (arrears >= 0),
    ADD COLUMN last_upkeep_week INTEGER NOT NULL DEFAULT 0;

CREATE TABLE clan_treasury_ledger (
    id             BIGSERIAL PRIMARY KEY,
    clan_id        UUID NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
    kind           VARCHAR(10) NOT NULL CHECK (kind IN ('DEPOSIT', 'WITHDRAW', 'UPKEEP')),
    delta          BIGINT NOT NULL CHECK (delta <> 0),
    character_id   UUID REFERENCES characters(id) ON DELETE SET NULL,
    character_name VARCHAR(50) NOT NULL DEFAULT '',
    occurred_at    TIMESTAMPTZ NOT NULL
);
CREATE INDEX clan_treasury_ledger_clan ON clan_treasury_ledger (clan_id, id DESC);

ALTER TABLE admin_audit DROP CONSTRAINT admin_audit_action_check;
ALTER TABLE admin_audit
    ADD CONSTRAINT admin_audit_action_check CHECK (action IN ('TILE_UPSERT', 'TILE_DELETE', 'ITEM_UPSERT', 'RECIPE_UPSERT', 'CREATURE_UPSERT', 'CRAFT_MASTERWORK',
        'CLAN_FOUND', 'CLAN_JOIN', 'CLAN_LEAVE', 'CLAN_KICK', 'CLAN_RANK', 'CLAN_TRANSFER', 'CLAN_DISSOLVE', 'CLAN_RANKS', 'DEV_GRANT', 'CLAN_TREASURY'));
