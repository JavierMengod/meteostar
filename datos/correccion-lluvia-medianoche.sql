-- Villastar: la consola pone a cero la lluvia del día a la 1:00 de Madrid (medianoche de Londres). Entre las 0:00 y la 1:00
-- el día nuevo se quedaba con la lluvia del anterior. Días afectados (desde que hay datos en directo): sin lluvia real.
UPDATE resumen_diario SET lluvia = 0 WHERE estacion_id = 1 AND fecha IN ('2026-11-26', '2026-12-02');
UPDATE lecturas SET lluvia_dia = 0 WHERE estacion_id = 1 AND lluvia_dia > 0
  AND ((ts >= strftime('%s', '2026-11-25 23:00') AND ts < strftime('%s', '2026-11-26 00:00'))
    OR (ts >= strftime('%s', '2026-12-01 23:00') AND ts < strftime('%s', '2026-12-02 00:00')));
DELETE FROM cache WHERE clave LIKE 'extremos/1/%' OR clave LIKE 'meses/1/%' OR clave LIKE 'meses/1';
