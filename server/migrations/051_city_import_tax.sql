-- 051 — Imposto de importação da cidade, ajustável pelo Prefeito (spec 062; DEC-89 Q4; DEC-143).
ALTER TABLE cities ADD COLUMN import_tax_pct INTEGER NOT NULL DEFAULT 0 CHECK (import_tax_pct BETWEEN 0 AND 25);
