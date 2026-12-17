-- 058 — Correio e amigos (spec 076; DEC-161). Cartas só de texto; a caixa guarda as 100 mais novas (podadas ao gravar).
CREATE TABLE letters (
    id        BIGSERIAL PRIMARY KEY,
    from_id   UUID REFERENCES characters(id) ON DELETE SET NULL,
    from_name VARCHAR(50) NOT NULL,
    to_id     UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    subject   VARCHAR(60) NOT NULL,
    body      VARCHAR(1000) NOT NULL,
    sent_at   BIGINT NOT NULL,
    read_at   BIGINT
);
CREATE INDEX letters_to_id ON letters (to_id, id DESC);
-- o intervalo entre cartas vale pelo envio, guardado ou não (a descartada por bloqueio também conta, para não revelar o bloqueio)
ALTER TABLE characters ADD COLUMN last_letter_at BIGINT;

-- Pedido de amizade de `from_id` para `to_id`; aceito, `accepted_at` preenchido. Um par só, em qualquer direção.
CREATE TABLE friendships (
    from_id     UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    to_id       UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    created_at  BIGINT NOT NULL,
    accepted_at BIGINT,
    PRIMARY KEY (from_id, to_id),
    CHECK (from_id <> to_id)
);
CREATE UNIQUE INDEX friendships_pair ON friendships (LEAST(from_id, to_id), GREATEST(from_id, to_id));
CREATE INDEX friendships_to ON friendships (to_id);

CREATE TABLE blocks (
    owner_id   UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    target_id  UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    created_at BIGINT NOT NULL,
    PRIMARY KEY (owner_id, target_id),
    CHECK (owner_id <> target_id)
);
