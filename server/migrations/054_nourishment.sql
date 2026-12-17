-- 054 — Alimentação (spec 069; DEC-154): até quando o personagem está bem alimentado e quando comeu pela última vez.
ALTER TABLE characters
    ADD COLUMN fed_until    BIGINT NOT NULL DEFAULT 0 CHECK (fed_until >= 0),
    ADD COLUMN last_meal_at BIGINT NOT NULL DEFAULT 0 CHECK (last_meal_at >= 0);
