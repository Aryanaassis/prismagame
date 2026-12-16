-- Spec 053 (Baú; DEC-120, DEC-122): itens guardados num hexágono, por item e qualidade.
-- A pilha que zera é apagada; o peso é conferido pela aplicação contra a capacidade do baú.
CREATE TABLE IF NOT EXISTS chest_items (
    level     SMALLINT    NOT NULL,
    q_coord   INTEGER     NOT NULL,
    r_coord   INTEGER     NOT NULL,
    item_id   VARCHAR(50) NOT NULL,
    quality   VARCHAR(20) NOT NULL,
    quantity  INTEGER     NOT NULL CHECK (quantity > 0),
    PRIMARY KEY (level, q_coord, r_coord, item_id, quality)
);
