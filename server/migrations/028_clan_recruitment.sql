-- 028 — Recrutamento e textos do clã (spec 022 I2): aberto ou fechado para candidaturas, texto interno só para os
-- membros, e as candidaturas pendentes. Uma por personagem (a chave é o personagem): para tentar outro clã, retira-se
-- a primeira. Entrar num clã, por qualquer caminho, apaga a candidatura.
ALTER TABLE clans
    ADD COLUMN recruiting    BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN internal_text VARCHAR(500) NOT NULL DEFAULT '';

CREATE TABLE clan_applications (
    character_id UUID PRIMARY KEY REFERENCES characters(id) ON DELETE CASCADE,
    clan_id      UUID NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
    message      VARCHAR(200) NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL
);
CREATE INDEX clan_applications_clan ON clan_applications (clan_id);
