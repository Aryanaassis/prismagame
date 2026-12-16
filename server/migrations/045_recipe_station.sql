-- Spec 054 (Forja e fogueira; DEC-120, DEC-123): a receita pode exigir um objeto a até 1 hexágono (a estação).
-- Nulo = sem estação; o validador de conteúdo garante que alguma obra coloca o objeto.
ALTER TABLE recipe_definitions ADD COLUMN IF NOT EXISTS station VARCHAR(30);
