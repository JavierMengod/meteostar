// Terremotos en la provincia de Teruel desde 1998: catálogo del EMSC-CSEM (https://www.seismicportal.eu, CC BY 4.0),
// que en España recoge sobre todo las localizaciones de la Red Sísmica Nacional del IGN.
// Se guarda año a año en la base de datos: los años pasados ya no cambian, así que solo se piden de nuevo de tarde en
// tarde, y en cada petición se renuevan como mucho unos pocos (para no pasar de los 10 ms de CPU del plan gratuito).
import type { RespuestaTerremotos, Terremoto } from "../shared/tipos";
import { dentroDeTeruel, LIMITES_TERUEL } from "../shared/teruel";
import { MUNICIPIOS } from "./municipios-teruel";

type Ctx = { waitUntil(p: Promise<unknown>): void };

const API = "https://www.seismicportal.eu/fdsnws/event/1/query";
export const PRIMER_ANIO = 1998;
const MAGNITUD_MINIMA = 1.5;
/** Años que se renuevan como mucho en una petición */
const POR_PETICION = 3;
/**
 * Solo terremotos (también los inducidos). El EMSC marca aparte las voladuras de minas y canteras («km», «qb»…),
 * que en Teruel son muchas: las minas de carbón de Andorra y Utrillas, a mediodía y a 0 km de profundidad.
 */
const SON_TERREMOTOS = new Set(["ke", "se", "ki", "si", ""]);

const RUMBOS = ["norte", "noreste", "este", "sureste", "sur", "suroeste", "oeste", "noroeste"];
const RAD = Math.PI / 180;

/** Desplazamiento en km de un punto a otro (hacia el este y hacia el norte); a estas distancias basta con un plano. */
const desplazamiento = (lat1: number, lon1: number, lat2: number, lon2: number) => ({
  x: (lon2 - lon1) * 111.32 * Math.cos(((lat1 + lat2) / 2) * RAD),
  y: (lat2 - lat1) * 110.57,
});

/** «A 6 km al este de Cella», con el municipio cuyo centro queda más cerca. */
export function describirLugar(lat: number, lon: number): string {
  // Los municipios van ordenados por latitud: se parte del más próximo en latitud y se avanza hacia los dos lados
  // hasta que solo esa diferencia ya supera la distancia del mejor
  const porGrado = 111.32 * Math.cos(lat * RAD);
  let ini = 0;
  let fin = MUNICIPIOS.length;
  while (ini < fin) {
    const medio = (ini + fin) >> 1;
    if (MUNICIPIOS[medio][1] < lat) ini = medio + 1;
    else fin = medio;
  }
  let mejor = MUNICIPIOS[0];
  let distancia = Infinity;
  for (const paso of [1, -1]) {
    for (let i = paso === 1 ? ini : ini - 1; i >= 0 && i < MUNICIPIOS.length; i += paso) {
      const p = MUNICIPIOS[i];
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
  if (km < 2) return `Junto a ${mejor[0]}`;
  const { x, y } = desplazamiento(mejor[1], mejor[2], lat, lon);
  const rumbo = RUMBOS[Math.round(((Math.atan2(x, y) / RAD + 360) % 360) / 45) % 8];
  return `A ${km} km al ${rumbo} de ${mejor[0]}`;
}

interface Suceso {
  id: string;
  properties: { time: string; lat: number; lon: number; depth: number | null; mag: number; evtype?: string; unid?: string };
}

/** Se queda con los terremotos de dentro de la provincia, del más reciente al más antiguo. */
export function leerTerremotos(sucesos: Suceso[], centro: { lat: number; lon: number }): Terremoto[] {
  const lista: Terremoto[] = [];
  for (const s of sucesos) {
    const p = s.properties;
    const [t, lat, lon, mag] = [Date.parse(p.time) / 1000, Number(p.lat), Number(p.lon), Number(p.mag)];
    if (!SON_TERREMOTOS.has(p.evtype ?? "") || ![t, lat, lon, mag].every(Number.isFinite) || !dentroDeTeruel(lat, lon)) continue;
    const { x, y } = desplazamiento(centro.lat, centro.lon, lat, lon);
    const prof = Number(p.depth);
    lista.push({
      id: s.id ?? p.unid,
      t: Math.floor(t),
      lat: Math.round(lat * 1000) / 1000,
      lon: Math.round(lon * 1000) / 1000,
      mag: Math.round(mag * 10) / 10,
      prof: p.depth === null || !Number.isFinite(prof) ? null : Math.round(Math.abs(prof)),
      lugar: describirLugar(lat, lon),
      km: Math.round(Math.hypot(x, y)),
    });
  }
  return lista.sort((a, b) => b.t - a.t);
}

async function pedirAnio(anio: number, centro: { lat: number; lon: number }): Promise<Terremoto[]> {
  const [[sur, oeste], [norte, este]] = LIMITES_TERUEL;
  const p = new URLSearchParams({
    format: "json",
    minlat: String(sur),
    maxlat: String(norte),
    minlon: String(oeste),
    maxlon: String(este),
    minmag: String(MAGNITUD_MINIMA),
    start: `${anio}-01-01T00:00:00`,
    end: `${anio + 1}-01-01T00:00:00`,
    limit: "5000",
  });
  const r = await fetch(`${API}?${p}`, { signal: AbortSignal.timeout(15_000) });
  // 204: ese año no hubo ninguno
  if (r.status === 204) return [];
  if (!r.ok) throw new Error(`EMSC HTTP ${r.status} (${anio})`);
  const j = (await r.json()) as { features?: Suceso[] };
  return leerTerremotos(j.features ?? [], centro);
}

/** Segundos que vale lo guardado de un año: el actual, media hora; el anterior aún se revisa; los demás ya no cambian. */
const vigencia = (anio: number, actual: number) => (anio === actual ? 1800 : anio === actual - 1 ? 86400 : 30 * 86400);
const CLAVE = "terremotos:te:";

export async function terremotos(env: Env, ctx: Ctx): Promise<RespuestaTerremotos> {
  const centro = { lat: Number(env.RED_LAT), lon: Number(env.RED_LON) };
  const ahora = Math.floor(Date.now() / 1000);
  const actual = new Date().getUTCFullYear();
  const filas = await env.DB.prepare("SELECT clave, valor FROM cache WHERE clave >= ?1 AND clave < ?2")
    .bind(CLAVE, "terremotos:te;")
    .all<{ clave: string; valor: string }>();
  const anios = new Map<number, { t: number; datos: Terremoto[] }>();
  for (const f of filas.results ?? []) anios.set(Number(f.clave.slice(CLAVE.length)), JSON.parse(f.valor));

  // Primero el año actual; después los que faltan, de más reciente a más antiguo; por último los caducados
  const todos = Array.from({ length: actual - PRIMER_ANIO + 1 }, (_, i) => actual - i);
  const pendientes = [
    ...todos.filter((a) => a === actual && (!anios.has(a) || ahora - anios.get(a)!.t >= vigencia(a, actual))),
    ...todos.filter((a) => a !== actual && !anios.has(a)),
    ...todos.filter((a) => a !== actual && anios.has(a) && ahora - anios.get(a)!.t >= vigencia(a, actual)),
  ].slice(0, POR_PETICION);
  const nuevos = await Promise.allSettled(pendientes.map((a) => pedirAnio(a, centro)));
  nuevos.forEach((r, i) => {
    const anio = pendientes[i];
    if (r.status === "rejected") return console.error(`terremotos ${anio}: ${r.reason}`);
    const valor = { t: ahora, datos: r.value };
    anios.set(anio, valor);
    ctx.waitUntil(
      env.DB.prepare("INSERT INTO cache (clave, valor, caduca) VALUES (?, ?, ?) ON CONFLICT (clave) DO UPDATE SET valor = excluded.valor, caduca = excluded.caduca")
        .bind(CLAVE + anio, JSON.stringify(valor), ahora + 20 * 365 * 86400)
        .run()
        .catch((e: unknown) => console.error(`guardar terremotos ${anio}: ${e}`)),
    );
  });
  if (!anios.has(actual)) throw new Error("terremotos: sin datos del año actual");

  // Desde qué año está todo cargado (la primera vez se completa en varias visitas)
  let desde = actual;
  while (desde > PRIMER_ANIO && anios.has(desde - 1)) desde--;
  const lista: Terremoto[] = [];
  for (const a of todos) if (a >= desde) lista.push(...anios.get(a)!.datos);
  return { generado: anios.get(actual)!.t, centro: { nombre: env.RED_LUGAR, ...centro }, zona: LIMITES_TERUEL, desde, lista };
}
