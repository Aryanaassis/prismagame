-- 063 — O Cetro da Justiça e o Painel do Guardião (spec 083; DEC-168): sanções por personagem, denúncias e os
-- índices das leituras de 24 h do painel.
ALTER TABLE characters
    ADD COLUMN muted_until  BIGINT,
    ADD COLUMN frozen_until BIGINT,
    ADD COLUMN jailed_until BIGINT,
    ADD COLUMN jail_from    JSONB;
-- só os sancionados: o mapa de cada processo é lido por aqui a cada 5 s
CREATE INDEX characters_sanctioned ON characters (id) WHERE muted_until IS NOT NULL OR frozen_until IS NOT NULL OR jailed_until IS NOT NULL;

CREATE TABLE player_reports (
    id          BIGSERIAL PRIMARY KEY,
    reporter_id UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    target_id   UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    reason      VARCHAR(200) NOT NULL,
    created_at  BIGINT NOT NULL,
    closed_at   BIGINT,
    closed_by   UUID,
    CHECK (reporter_id <> target_id)
);
CREATE INDEX player_reports_open ON player_reports (id DESC) WHERE closed_at IS NULL;
CREATE INDEX player_reports_pair ON player_reports (reporter_id, target_id, created_at DESC);

CREATE INDEX coin_ledger_time ON coin_ledger (occurred_at);
CREATE INDEX event_outbox_character ON event_outbox (character_id, id DESC);

ALTER TABLE admin_audit DROP CONSTRAINT admin_audit_action_check;
ALTER TABLE admin_audit
    ADD CONSTRAINT admin_audit_action_check CHECK (action IN ('TILE_UPSERT', 'TILE_DELETE', 'ITEM_UPSERT', 'RECIPE_UPSERT', 'CREATURE_UPSERT', 'CRAFT_MASTERWORK',
        'CLAN_FOUND', 'CLAN_JOIN', 'CLAN_LEAVE', 'CLAN_KICK', 'CLAN_RANK', 'CLAN_TRANSFER', 'CLAN_DISSOLVE', 'CLAN_RANKS', 'CLAN_TREASURY', 'CLAN_DIPLOMACY', 'DEV_GRANT',
        'TILE_OWNER', 'PVP_DEFEAT', 'MARKET_TRADE', 'QUEST_UPSERT', 'DIALOG_UPSERT',
        'SANCTION', 'SANCTION_LIFT', 'SUMMON', 'KICK', 'BAN', 'UNBAN', 'REPORT_CLOSE'));
