-- 060 — O Tear do Destino (spec 078; DEC-163): missões como dado, editadas pelo Guardião, e o progresso de cada personagem.
CREATE TABLE quests (
    id         VARCHAR(40) PRIMARY KEY,
    def        JSONB NOT NULL CHECK (jsonb_typeof(def) = 'object'),
    updated_at BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE character_quests (
    character_id UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    quest_id     VARCHAR(40) NOT NULL REFERENCES quests(id) ON DELETE CASCADE,
    step         INT NOT NULL CHECK (step >= 0),
    kills        INT NOT NULL DEFAULT 0 CHECK (kills >= 0),
    started_at   BIGINT NOT NULL,
    completed_at BIGINT,
    times_done   INT NOT NULL DEFAULT 0 CHECK (times_done >= 0),
    PRIMARY KEY (character_id, quest_id)
);
CREATE INDEX character_quests_open ON character_quests (quest_id) WHERE completed_at IS NULL;

ALTER TABLE coin_ledger DROP CONSTRAINT coin_ledger_reason_check;
ALTER TABLE coin_ledger
    ADD CONSTRAINT coin_ledger_reason_check CHECK (
        reason IN ('SELL', 'BUY', 'FEE', 'CLAN', 'DEV_GRANT', 'PVP_LOOT', 'LAND_CLAIM', 'LAND_TAX', 'CITY_FOUND', 'MAYOR_FEE', 'P2P_TRADE', 'LAND_BID', 'LAND_REFUND', 'CONTRACT', 'QUEST')
    );

ALTER TABLE admin_audit DROP CONSTRAINT admin_audit_action_check;
ALTER TABLE admin_audit
    ADD CONSTRAINT admin_audit_action_check CHECK (action IN ('TILE_UPSERT', 'TILE_DELETE', 'ITEM_UPSERT', 'RECIPE_UPSERT', 'CREATURE_UPSERT', 'CRAFT_MASTERWORK',
        'CLAN_FOUND', 'CLAN_JOIN', 'CLAN_LEAVE', 'CLAN_KICK', 'CLAN_RANK', 'CLAN_TRANSFER', 'CLAN_DISSOLVE', 'CLAN_RANKS', 'CLAN_TREASURY', 'CLAN_DIPLOMACY', 'DEV_GRANT',
        'TILE_OWNER', 'PVP_DEFEAT', 'MARKET_TRADE', 'QUEST_UPSERT'));
