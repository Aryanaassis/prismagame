-- 027 — Ranks próprios com permissões finas (spec 022 FR-002; DEC-83). A lista ordenada fica no clã, em triplas
-- [id, nome, permissões] (permissões num inteiro, um bit cada; a ordem dos bits é a do domínio). O membro aponta o id.
-- Os clãs da spec 021 ganham os três ranks de então: Líder (0, tudo), Oficial (1: convidar, aceitar, expulsar,
-- Mensagem do Dia) e Membro (2, o padrão).
ALTER TABLE clans
    ADD COLUMN ranks JSONB NOT NULL DEFAULT '[[0, "Líder", 511], [1, "Oficial", 15], [2, "Membro", 0]]',
    ADD COLUMN default_rank SMALLINT NOT NULL DEFAULT 2;
ALTER TABLE clans ALTER COLUMN ranks DROP DEFAULT, ALTER COLUMN default_rank DROP DEFAULT;
ALTER TABLE clans ADD CONSTRAINT clans_ranks_check CHECK (jsonb_typeof(ranks) = 'array' AND jsonb_array_length(ranks) BETWEEN 1 AND 10);

ALTER TABLE clan_members ADD COLUMN rank_id SMALLINT;
UPDATE clan_members SET rank_id = CASE clan_rank WHEN 'LEADER' THEN 0 WHEN 'OFFICER' THEN 1 ELSE 2 END;
ALTER TABLE clan_members ALTER COLUMN rank_id SET NOT NULL;
DROP INDEX clan_members_one_leader;
ALTER TABLE clan_members DROP COLUMN clan_rank;
-- um Fundador só por clã
CREATE UNIQUE INDEX clan_members_one_leader ON clan_members (clan_id) WHERE rank_id = 0;

ALTER TABLE admin_audit DROP CONSTRAINT admin_audit_action_check;
ALTER TABLE admin_audit
    ADD CONSTRAINT admin_audit_action_check CHECK (action IN ('TILE_UPSERT', 'TILE_DELETE', 'ITEM_UPSERT', 'RECIPE_UPSERT', 'CREATURE_UPSERT', 'CRAFT_MASTERWORK',
        'CLAN_FOUND', 'CLAN_JOIN', 'CLAN_LEAVE', 'CLAN_KICK', 'CLAN_RANK', 'CLAN_TRANSFER', 'CLAN_DISSOLVE', 'CLAN_RANKS'));
