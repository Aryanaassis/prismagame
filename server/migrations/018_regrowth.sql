-- 018 — Coleta por objeto e renascimento (spec 010 FR-003).
-- Hora (ms desde a época, como o relógio da aplicação) em que o objeto do hexágono renasce; nula se não renasce.
-- O índice parcial cobre só os hexágonos que esperam renascer: o processo periódico não varre o mundo.
ALTER TABLE hex_tiles ADD COLUMN regrows_at BIGINT;
CREATE INDEX hex_tiles_regrows_at ON hex_tiles (regrows_at) WHERE regrows_at IS NOT NULL;
