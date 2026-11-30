// Extremos del día de las estaciones propias que también publican en Weather Underground.
//
// Meteostar calcula la máxima, la mínima y el viento máximo con las lecturas que recibe (una por minuto, o cada 5–30
// minutos en lo importado de ecowitt.net). La consola de la estación los calcula con todas sus medidas (cada pocos
// segundos), así que los suyos son los de verdad: la máxima suele ser 0,1–0,2 °C más alta y el viento máximo bastante
// más. Esos extremos de la consola son los que publica Weather Underground en su resumen diario: se mezclan aquí, solo
// si son más extremos (nunca se rebaja lo que hay). La lluvia NO se toma de ahí: Weather Underground arrastra la del día
// anterior cuando la consola cambia de día a otra hora (p. ej. en hora de Londres).
import { guardarExtremosDia } from "./db";
import { pedirWU } from "./wunderground";

const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : null);

/** Una vez por hora: los últimos 7 días (hoy incluido) de cada estación propia con código de Weather Underground. */
export async function completarExtremosWU(env: Env) {
  if (!env.WU_API_KEY) return;
  const { results } = await env.DB.prepare(
    "SELECT id, wunderground AS wu FROM estaciones WHERE wunderground IS NOT NULL AND fuente NOT IN ('wunderground', 'aemet', 'meteoclimatic') LIMIT 8",
  ).all<{ id: number; wu: string }>();
  for (const e of results) {
    try {
      const r = await pedirWU(env, `https://api.weather.com/v2/pws/dailysummary/7day?stationId=${encodeURIComponent(e.wu)}&format=json&units=m&numericPrecision=decimal`);
      if (!r.ok) continue;
      const dias: any[] = ((await r.json()) as any)?.summaries ?? [];
      for (const d of dias) {
        const fecha = typeof d?.obsTimeLocal === "string" ? d.obsTimeLocal.slice(0, 10) : null;
        const m = d?.metric;
        if (!fecha || !/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !m) continue;
        await guardarExtremosDia(env.DB, e.id, fecha, {
          tmax: num(m.tempHigh),
          tmin: num(m.tempLow),
          hum_max: num(d.humidityHigh),
          hum_min: num(d.humidityLow),
          viento_max: num(m.windspeedHigh),
          racha_max: num(m.windgustHigh),
        });
      }
    } catch (err) {
      console.error("extremos WU", e.wu, err);
    }
  }
}
