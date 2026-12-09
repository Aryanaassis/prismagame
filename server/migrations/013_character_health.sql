-- 013 — Vida (spec 006 FR-006): hora da última gravação da vida, base da regeneração sem timer por ponto
-- (DEC-59 Q5). health_current e health_max existem desde a migração 001.
ALTER TABLE characters
    ADD COLUMN health_updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
