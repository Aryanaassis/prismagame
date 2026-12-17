-- 055 — Embarcações (spec 070; DEC-22, DEC-155): o barco tem dono, lugar, melhorias e porão.
-- Sem lugar (q e r nulos), o dono está a bordo: a posição é a do personagem, e navegar não grava nada aqui.
CREATE TABLE vessels (
    id       UUID PRIMARY KEY,
    owner_id UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    kind     VARCHAR(30) NOT NULL,
    q_coord  INTEGER,
    r_coord  INTEGER,
    refits   JSONB NOT NULL DEFAULT '{}',
    CHECK ((q_coord IS NULL) = (r_coord IS NULL))
);
CREATE INDEX vessels_owner ON vessels (owner_id);
CREATE UNIQUE INDEX vessels_aboard ON vessels (owner_id) WHERE q_coord IS NULL;
CREATE INDEX vessels_moored ON vessels (q_coord, r_coord) WHERE q_coord IS NOT NULL;

CREATE TABLE vessel_items (
    vessel_id UUID        NOT NULL REFERENCES vessels(id) ON DELETE CASCADE,
    item_id   VARCHAR(50) NOT NULL,
    quality   VARCHAR(20) NOT NULL,
    quantity  INTEGER     NOT NULL CHECK (quantity > 0),
    PRIMARY KEY (vessel_id, item_id, quality)
);
