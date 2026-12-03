-- Valor bruto de los contadores del día de la consola (se ponen a cero a la medianoche de su zona horaria).
-- lluvia_dia y rayos pasan a ser lo contado desde la medianoche de Madrid (ver worker/contadores.ts).
ALTER TABLE lecturas ADD COLUMN lluvia_bruta REAL;
ALTER TABLE lecturas ADD COLUMN rayos_bruto REAL;
