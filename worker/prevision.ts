// Previsión de Open-Meteo (https://open-meteo.com, CC BY 4.0), guardada 30 minutos (y 12 horas de respaldo).
import type { PrevisionDia, PrevisionHora, RespuestaPrevision } from "../shared/tipos";

const HORARIAS = [
  "temperature_2m",
  "relative_humidity_2m",
  "precipitation",
  "precipitation_probability",
  "weather_code",
  "wind_speed_10m",
  "wind_gusts_10m",
  "wind_direction_10m",
  "is_day",
];
const DIARIAS = [
  "weather_code",
  "temperature_2m_max",
  "temperature_2m_min",
  "precipitation_sum",
  "precipitation_probability_max",
  "wind_speed_10m_max",
  "wind_gusts_10m_max",
  "wind_direction_10m_dominant",
  "sunrise",
  "sunset",
];

export function urlOpenMeteo(lat: number, lon: number, altitud: number): string {
  const p = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    elevation: String(altitud),
    hourly: HORARIAS.join(","),
    daily: DIARIAS.join(","),
    timezone: "Europe/Madrid",
    timeformat: "unixtime",
    forecast_days: "14",
    wind_speed_unit: "kmh",
  });
  return `https://api.open-meteo.com/v1/forecast?${p}`;
}

const r1 = (v: number | null | undefined) => (v === null || v === undefined ? 0 : Math.round(v * 10) / 10);

/** Convierte la respuesta de Open-Meteo al formato compacto de la web. */
export function adaptarOpenMeteo(j: any, ahora: number): RespuestaPrevision {
  const h = j.hourly;
  const horas: PrevisionHora[] = [];
  for (let i = 0; i < h.time.length; i++) {
    // Desde la hora en curso hasta 48 h después
    if (h.time[i] <= ahora - 3600 || h.time[i] > ahora + 48 * 3600) continue;
    if (h.temperature_2m[i] === null) continue;
    horas.push({
      t: h.time[i],
      temp: r1(h.temperature_2m[i]),
      hum: Math.round(h.relative_humidity_2m[i] ?? 0),
      lluvia: r1(h.precipitation[i]),
      prob: Math.round(h.precipitation_probability[i] ?? 0),
      codigo: h.weather_code[i] ?? 0,
      viento: Math.round(h.wind_speed_10m[i] ?? 0),
      racha: Math.round(h.wind_gusts_10m[i] ?? 0),
      dir: Math.round(h.wind_direction_10m[i] ?? 0),
      dia: h.is_day[i] === 1,
    });
  }
  const d = j.daily;
  const fecha = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" });
  const dias: PrevisionDia[] = [];
  for (let i = 0; i < d.time.length; i++) {
    if (d.temperature_2m_max[i] === null) continue;
    dias.push({
      fecha: fecha.format(d.time[i] * 1000),
      codigo: d.weather_code[i] ?? 0,
      tmax: r1(d.temperature_2m_max[i]),
      tmin: r1(d.temperature_2m_min[i]),
      lluvia: r1(d.precipitation_sum[i]),
      prob: Math.round(d.precipitation_probability_max[i] ?? 0),
      viento: Math.round(d.wind_speed_10m_max[i] ?? 0),
      racha: Math.round(d.wind_gusts_10m_max[i] ?? 0),
      dir: Math.round(d.wind_direction_10m_dominant[i] ?? 0),
      salida: d.sunrise[i],
      puesta: d.sunset[i],
    });
  }
  return { generado: ahora, horas, dias };
}

/** Segundos que vale una previsión antes de volver a pedirla */
const VIGENCIA = 1800;
/** Segundos que se conserva la última previsión buena, por si Open-Meteo falla */
const RESPALDO = 12 * 3600;
/** Como mucho tantos lugares guardados (la ruta es pública: cualquiera puede pedir cualquier punto) */
const MAX_GUARDADAS = 200;

/** Pide la previsión a Open-Meteo. Si falla la conexión o el servidor (5xx), lo intenta una vez más. */
export async function pedirOpenMeteo(url: string, espera = 400): Promise<any> {
  for (let intento = 1; ; intento++) {
    let fallo: string;
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(6_000) });
      if (r.ok) return await r.json();
      fallo = `Open-Meteo HTTP ${r.status}`;
      // 4xx (p. ej. 429, demasiadas peticiones): repetir enseguida no sirve de nada
      if (r.status < 500) intento = 2;
    } catch (e) {
      fallo = `Open-Meteo: ${e instanceof Error ? e.message : String(e)}`;
    }
    if (intento >= 2) throw new Error(fallo);
    await new Promise((listo) => setTimeout(listo, espera));
  }
}

async function leerGuardada(db: D1Database, clave: string): Promise<{ t: number; j: any } | null> {
  try {
    const valor = await db.prepare("SELECT valor FROM cache WHERE clave = ? AND caduca > unixepoch()").bind(clave).first<string>("valor");
    return valor ? JSON.parse(valor) : null;
  } catch (e) {
    console.error(`previsión guardada: ${e}`);
    return null;
  }
}

async function guardar(db: D1Database, clave: string, t: number, j: any) {
  try {
    await db
      .prepare(
        `INSERT INTO cache (clave, valor, caduca) SELECT ?1, ?2, ?3
         WHERE (SELECT count(*) FROM cache WHERE clave >= 'prevision:' AND clave < 'prevision;' AND clave <> ?1) < ${MAX_GUARDADAS}
         ON CONFLICT (clave) DO UPDATE SET valor = excluded.valor, caduca = excluded.caduca`,
      )
      .bind(clave, JSON.stringify({ t, j }), t + RESPALDO)
      .run();
  } catch (e) {
    console.error(`guardar previsión: ${e}`);
  }
}

/**
 * Previsión de un punto (coordenadas redondeadas a ~1 km para aprovechar lo guardado). Se guarda en la base de datos
 * (la caché de Cloudflare puede no funcionar en las *.workers.dev): vale 30 minutos y, si Open-Meteo falla, se sirve
 * la última buena hasta 12 horas («generado» dice de cuándo es).
 */
export async function obtenerPrevision(
  db: D1Database,
  lugar: { lat: number; lon: number; altitud: number },
  ctx: { waitUntil(p: Promise<unknown>): void },
): Promise<RespuestaPrevision> {
  const r = (v: number) => Math.round(v * 100) / 100;
  const [lat, lon, altitud] = [r(lugar.lat), r(lugar.lon), Math.round(lugar.altitud)];
  const clave = `prevision:${lat}:${lon}:${altitud}`;
  const ahora = Math.floor(Date.now() / 1000);
  const guardada = await leerGuardada(db, clave);
  if (guardada && ahora - guardada.t < VIGENCIA) return { ...adaptarOpenMeteo(guardada.j, ahora), generado: guardada.t };
  try {
    const j = await pedirOpenMeteo(urlOpenMeteo(lat, lon, altitud));
    const prevision = adaptarOpenMeteo(j, ahora);
    ctx.waitUntil(guardar(db, clave, ahora, j));
    return prevision;
  } catch (e) {
    if (!guardada) throw e;
    console.warn(`${e instanceof Error ? e.message : e}: se sirve la previsión de hace ${Math.round((ahora - guardada.t) / 60)} min`);
    return { ...adaptarOpenMeteo(guardada.j, ahora), generado: guardada.t };
  }
}
