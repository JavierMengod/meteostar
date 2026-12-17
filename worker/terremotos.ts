// Terremotos en Aragón y alrededores: catálogo en tiempo real del EMSC-CSEM (https://www.seismicportal.eu, CC BY 4.0),
// que en España recoge sobre todo las localizaciones de la Red Sísmica Nacional del IGN.
// Solo se pregunta fuera cuando caduca lo guardado: los últimos 30 días cada media hora y el año cada 12 horas.
import type { RespuestaTerremotos, Terremoto } from "../shared/tipos";
import { conRespaldo } from "./cache";
import { PUEBLOS } from "./pueblos";

type Ctx = { waitUntil(p: Promise<unknown>): void };

const API = "https://www.seismicportal.eu/fdsnws/event/1/query";
/** Aragón con un margen: de Cuenca y Valencia a los Pirineos, y de Navarra y Guadalajara al Delta del Ebro */
export const ZONA_TERREMOTOS: [[number, number], [number, number]] = [
  [39.3, -2.8],
  [43.1, 1.3],
];
const MAGNITUD_MINIMA = 1.5;
/** Días que se pueden pedir → segundos que vale lo guardado */
export const PERIODOS_TERREMOTOS: Record<number, number> = { 30: 1800, 365: 12 * 3600 };
const RESPALDO = 7 * 86400;

const RUMBOS = ["norte", "noreste", "este", "sureste", "sur", "suroeste", "oeste", "noroeste"];
const RAD = Math.PI / 180;

/** Desplazamiento en km de un punto a otro (hacia el este y hacia el norte); a estas distancias basta con un plano. */
const desplazamiento = (lat1: number, lon1: number, lat2: number, lon2: number) => ({
  x: (lon2 - lon1) * 111.32 * Math.cos(((lat1 + lat2) / 2) * RAD),
  y: (lat2 - lat1) * 110.57,
});

/** «A 6 km al este de Cella», con el pueblo más cercano. */
export function describirLugar(lat: number, lon: number): string {
  // Los pueblos van ordenados por latitud: se parte del más próximo en latitud y se avanza hacia los dos lados hasta que
  // solo esa diferencia ya supera la distancia del mejor. Así un año entero cabe en los 10 ms de CPU del plan gratuito
  const porGrado = 111.32 * Math.cos(lat * RAD);
  let ini = 0;
  let fin = PUEBLOS.length;
  while (ini < fin) {
    const medio = (ini + fin) >> 1;
    if (PUEBLOS[medio][1] < lat) ini = medio + 1;
    else fin = medio;
  }
  let mejor = PUEBLOS[0];
  let distancia = Infinity;
  for (const paso of [1, -1]) {
    for (let i = paso === 1 ? ini : ini - 1; i >= 0 && i < PUEBLOS.length; i += paso) {
      const p = PUEBLOS[i];
      const y = (lat - p[1]) * 110.57;
      if (y * y >= distancia) break;
      const x = (lon - p[2]) * porGrado;
      const d = x * x + y * y;
      if (d < distancia) {
        distancia = d;
        mejor = p;
      }
    }
  }
  const km = Math.round(Math.sqrt(distancia));
  const nombre = mejor[3] ? `${mejor[0]} (Francia)` : mejor[0];
  if (km < 2) return `Junto a ${nombre}`;
  const { x, y } = desplazamiento(mejor[1], mejor[2], lat, lon);
  const rumbo = RUMBOS[Math.round((((Math.atan2(x, y) / RAD) + 360) % 360) / 45) % 8];
  return `A ${km} km al ${rumbo} de ${nombre}`;
}

/** Convierte la respuesta de texto del EMSC (una línea por terremoto, campos separados por «|»). */
export function leerTerremotos(texto: string, centro: { lat: number; lon: number }): Terremoto[] {
  const lista: Terremoto[] = [];
  for (const linea of texto.split("\n")) {
    if (!linea || linea.startsWith("#")) continue;
    const c = linea.split("|");
    const [t, lat, lon, prof, mag] = [Date.parse(c[1]) / 1000, Number(c[2]), Number(c[3]), Number(c[4]), Number(c[10])];
    if (![t, lat, lon, mag].every(Number.isFinite)) continue;
    const { x, y } = desplazamiento(centro.lat, centro.lon, lat, lon);
    lista.push({
      id: c[0],
      t: Math.floor(t),
      lat: Math.round(lat * 1000) / 1000,
      lon: Math.round(lon * 1000) / 1000,
      mag: Math.round(mag * 10) / 10,
      prof: Number.isFinite(prof) ? Math.round(Math.abs(prof)) : null,
      lugar: describirLugar(lat, lon),
      km: Math.round(Math.hypot(x, y)),
    });
  }
  return lista.sort((a, b) => b.t - a.t);
}

async function pedir(dias: number, centro: { lat: number; lon: number }): Promise<Terremoto[]> {
  const [[sur, oeste], [norte, este]] = ZONA_TERREMOTOS;
  const p = new URLSearchParams({
    format: "text",
    minlat: String(sur),
    maxlat: String(norte),
    minlon: String(oeste),
    maxlon: String(este),
    minmag: String(MAGNITUD_MINIMA),
    start: new Date(Date.now() - dias * 86400_000).toISOString().slice(0, 19),
    limit: "1000",
    orderby: "time",
  });
  const r = await fetch(`${API}?${p}`, { signal: AbortSignal.timeout(15_000) });
  // 204: no ha habido ninguno
  if (r.status === 204) return [];
  if (!r.ok) throw new Error(`EMSC HTTP ${r.status}`);
  return leerTerremotos(await r.text(), centro);
}

export async function terremotos(env: Env, dias: number, ctx: Ctx): Promise<RespuestaTerremotos> {
  const centro = { lat: Number(env.RED_LAT), lon: Number(env.RED_LON) };
  const { t, datos } = await conRespaldo(env.DB, `terremotos:${dias}`, PERIODOS_TERREMOTOS[dias], RESPALDO, () => pedir(dias, centro), ctx);
  return { generado: t, centro: { nombre: env.RED_LUGAR, ...centro }, zona: ZONA_TERREMOTOS, lista: datos };
}
