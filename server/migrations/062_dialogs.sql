-- 062 — O Editor de Diálogo do Tear do Destino (spec 082; DEC-167): a conversa com o NPC como dado, e os presentes já dados.
CREATE TABLE dialogs (
    id         VARCHAR(40) PRIMARY KEY,
    def        JSONB NOT NULL CHECK (jsonb_typeof(def) = 'object'),
    updated_at BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE dialog_gifts (
    character_id UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    dialog_id    VARCHAR(40) NOT NULL,
    gift_key     VARCHAR(90) NOT NULL,
    given_at     BIGINT NOT NULL,
    PRIMARY KEY (character_id, dialog_id, gift_key)
);

ALTER TABLE admin_audit DROP CONSTRAINT admin_audit_action_check;
ALTER TABLE admin_audit
    ADD CONSTRAINT admin_audit_action_check CHECK (action IN ('TILE_UPSERT', 'TILE_DELETE', 'ITEM_UPSERT', 'RECIPE_UPSERT', 'CREATURE_UPSERT', 'CRAFT_MASTERWORK',
        'CLAN_FOUND', 'CLAN_JOIN', 'CLAN_LEAVE', 'CLAN_KICK', 'CLAN_RANK', 'CLAN_TRANSFER', 'CLAN_DISSOLVE', 'CLAN_RANKS', 'CLAN_TREASURY', 'CLAN_DIPLOMACY', 'DEV_GRANT',
        'TILE_OWNER', 'PVP_DEFEAT', 'MARKET_TRADE', 'QUEST_UPSERT', 'DIALOG_UPSERT'));
