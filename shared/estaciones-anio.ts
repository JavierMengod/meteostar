// Estaciones meteorológicas del año, a partir del resumen de cada mes.
// Invierno: diciembre, enero y febrero (el de 2025-26 empieza en diciembre de 2025); primavera: marzo a mayo;
// verano: junio a agosto; otoño: septiembre a noviembre.
import type { ResumenMes } from "./tipos";

export type TipoEstacion = "invierno" | "primavera" | "verano" | "otono";

export const TIPOS_ESTACION: { tipo: TipoEstacion; nombre: string; meses: string }[] = [
  { tipo: "invierno", nombre: "Invierno", meses: "diciembre a febrero" },
  { tipo: "primavera", nombre: "Primavera", meses: "marzo a mayo" },
  { tipo: "verano", nombre: "Verano", meses: "junio a agosto" },
  { tipo: "otono", nombre: "Otoño", meses: "septiembre a noviembre" },
];

export interface EstacionAnio {
  tipo: TipoEstacion;
  /** Año en que empieza (el invierno 2025-26 es 2025) */
  anio: number;
  /** «Invierno 2025-26», «Verano 2026» */
  nombre: string;
  /** Días con datos y días que tiene la estación */
  dias: number;
  diasTotales: number;
  /** "completa", "en curso" (la de hoy) o "incompleta" (le faltan datos) */
  estado: "completa" | "en curso" | "incompleta";
  /** Temperatura media, media de las máximas y de las mínimas (ponderadas por los días con datos de cada mes) */
  media: number | null;
  mediaMax: number | null;
  mediaMin: number | null;
  /** Máxima y mínima absolutas */
  tmax: number | null;
  tmin: number | null;
  lluvia: number;
  heladas: number;
  calor: number;
  /** Diferencia con la media de las demás estaciones completas del mismo tipo (null si no hay con qué comparar) */
  anomalia: number | null;
  /** La más cálida o la más fría de su tipo (solo entre completas, y si hay al menos tres) */
  record: "calida" | "fria" | null;
}

export interface MediaHabitual {
  tipo: TipoEstacion;
  /** Media de las estaciones completas de ese tipo, y cuántas son */
  media: number | null;
  anios: number;
}

/** Tipo de estación y año en que empieza, para un mes (1-12) de un año. */
export function estacionDeMes(anio: number, mes: number): { tipo: TipoEstacion; anio: number } {
  if (mes === 12) return { tipo: "invierno", anio };
  if (mes <= 2) return { tipo: "invierno", anio: anio - 1 };
  if (mes <= 5) return { tipo: "primavera", anio };
  if (mes <= 8) return { tipo: "verano", anio };
  return { tipo: "otono", anio };
}

/** Meses (año, mes) de una estación, en orden. */
function mesesDe(tipo: TipoEstacion, anio: number): [number, number][] {
  if (tipo === "invierno") return [[anio, 12], [anio + 1, 1], [anio + 1, 2]];
  const primero = { primavera: 3, verano: 6, otono: 9 }[tipo];
  return [0, 1, 2].map((i) => [anio, primero + i]);
}

function diasDelMes(anio: number, mes: number) {
  return new Date(Date.UTC(anio, mes, 0)).getUTCDate();
}

const redondear = (v: number) => Math.round(v * 10) / 10;

function nombreEstacion(tipo: TipoEstacion, anio: number) {
  const nombre = TIPOS_ESTACION.find((t) => t.tipo === tipo)!.nombre;
  return tipo === "invierno" ? `${nombre} ${anio}-${String((anio + 1) % 100).padStart(2, "0")}` : `${nombre} ${anio}`;
}

/** Media ponderada por días de un dato de los meses (solo los meses que lo tienen). */
function ponderada(meses: ResumenMes[], leer: (m: ResumenMes) => number | null): number | null {
  let suma = 0;
  let peso = 0;
  for (const m of meses) {
    const v = leer(m);
    if (v === null || !m.dias) continue;
    suma += v * m.dias;
    peso += m.dias;
  }
  return peso ? redondear(suma / peso) : null;
}

/**
 * Las estaciones del año con datos, de la más reciente a la más antigua, y la media habitual de cada tipo.
 * Una estación es completa si cada uno de sus tres meses tiene datos de al menos el 80 % de los días.
 */
export function estacionesDelAnio(meses: ResumenMes[], hoy: string): { lista: EstacionAnio[]; habituales: MediaHabitual[] } {
  const porMes = new Map(meses.map((m) => [m.mes, m]));
  const hoyAnio = Number(hoy.slice(0, 4));
  const hoyMes = Number(hoy.slice(5, 7));
  const actual = estacionDeMes(hoyAnio, hoyMes);

  // Qué estaciones aparecen (por los meses con datos)
  const claves = new Map<string, { tipo: TipoEstacion; anio: number }>();
  for (const m of meses) {
    if (!m.dias) continue;
    const e = estacionDeMes(Number(m.mes.slice(0, 4)), Number(m.mes.slice(5, 7)));
    claves.set(`${e.tipo}-${e.anio}`, e);
  }

  const lista: EstacionAnio[] = [];
  for (const { tipo, anio } of claves.values()) {
    const fechas = mesesDe(tipo, anio);
    const suyos = fechas
      .map(([a, m]) => porMes.get(`${a}-${String(m).padStart(2, "0")}`))
      .filter((m): m is ResumenMes => !!m && m.dias > 0);
    const enCurso = tipo === actual.tipo && anio === actual.anio;
    const completa = fechas.every(([a, m]) => {
      const r = porMes.get(`${a}-${String(m).padStart(2, "0")}`);
      return !!r && r.dias >= 0.8 * diasDelMes(a, m);
    });
    const maximo = (leer: (m: ResumenMes) => number | null, alto: boolean) => {
      const v = suyos.map(leer).filter((x): x is number => x !== null);
      return v.length ? (alto ? Math.max(...v) : Math.min(...v)) : null;
    };
    lista.push({
      tipo,
      anio,
      nombre: nombreEstacion(tipo, anio),
      dias: suyos.reduce((s, m) => s + m.dias, 0),
      diasTotales: fechas.reduce((s, [a, m]) => s + diasDelMes(a, m), 0),
      estado: enCurso ? "en curso" : completa ? "completa" : "incompleta",
      media: ponderada(suyos, (m) => m.media),
      mediaMax: ponderada(suyos, (m) => m.mediaMax),
      mediaMin: ponderada(suyos, (m) => m.mediaMin),
      tmax: maximo((m) => m.tmax, true),
      tmin: maximo((m) => m.tmin, false),
      lluvia: redondear(suyos.reduce((s, m) => s + (m.lluvia ?? 0), 0)),
      heladas: suyos.reduce((s, m) => s + (m.heladas ?? 0), 0),
      calor: suyos.reduce((s, m) => s + (m.calor ?? 0), 0),
      anomalia: null,
      record: null,
    });
  }
  lista.sort((a, b) => inicio(b) - inicio(a));

  // Media habitual, anomalía (contra las demás completas del mismo tipo) y la más cálida y más fría de cada tipo
  const habituales: MediaHabitual[] = TIPOS_ESTACION.map(({ tipo }) => {
    const completas = lista.filter((e) => e.tipo === tipo && e.estado === "completa" && e.media !== null);
    for (const e of lista) {
      if (e.tipo !== tipo || e.estado === "incompleta" || e.media === null) continue;
      const otras = completas.filter((o) => o !== e);
      if (otras.length) e.anomalia = redondear(e.media - redondear(otras.reduce((s, o) => s + o.media!, 0) / otras.length));
    }
    if (completas.length >= 3) {
      const medias = completas.map((e) => e.media!);
      const alta = Math.max(...medias);
      const baja = Math.min(...medias);
      if (alta !== baja) for (const e of completas) e.record = e.media === alta ? "calida" : e.media === baja ? "fria" : null;
    }
    return {
      tipo,
      media: completas.length ? redondear(completas.reduce((s, e) => s + e.media!, 0) / completas.length) : null,
      anios: completas.length,
    };
  });

  return { lista, habituales };
}

/** Mes en que empieza, contado desde el año 0 (para ordenar: el invierno 2025-26 va después del otoño 2025) */
function inicio(e: { tipo: TipoEstacion; anio: number }) {
  return e.anio * 12 + { invierno: 12, primavera: 3, verano: 6, otono: 9 }[e.tipo];
}
