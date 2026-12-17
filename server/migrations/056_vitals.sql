-- 056 — Vigor e mana (spec 073; Manifesto II 1.2; DEC-158). As colunas existem desde a 001 e nada as usava; falta a hora da
-- gravação, de onde sai a regeneração, como na vida (013). Zero: nunca gastou.
ALTER TABLE characters
    ADD COLUMN stamina_at BIGINT NOT NULL DEFAULT 0 CHECK (stamina_at >= 0),
    ADD COLUMN mana_at    BIGINT NOT NULL DEFAULT 0 CHECK (mana_at >= 0),
    ADD CONSTRAINT characters_stamina_range CHECK (stamina_current BETWEEN 0 AND stamina_max),
    ADD CONSTRAINT characters_mana_range CHECK (mana_current BETWEEN 0 AND mana_max);
