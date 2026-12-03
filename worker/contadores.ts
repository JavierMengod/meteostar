// Contadores del día de las consolas (lluvia de hoy, rayos de hoy) llevados a la medianoche de Madrid.
//
// Cada consola pone a cero sus contadores a la medianoche de SU zona horaria (Villastar, la de Londres: la 1:00 de
// Madrid en invierno). Si se guardara el valor tal cual, entre las 0:00 y la 1:00 el día nuevo se quedaría con la lluvia
// del anterior. Por eso se guarda el valor bruto de la consola y, aparte, lo que ha subido desde la medianoche de Madrid:
// se suman las subidas de lectura a lectura y, si el contador baja de golpe, es que la consola lo ha puesto a cero.
import { fechaLocal } from "./fechas";

/** Las fuentes cuyo contador del día lo pone a cero la consola (las demás ya lo calculan por la medianoche de Madrid). */
export const FUENTES_CON_CONTADOR = new Set(["directo", "push", "ecowitt_api", "wunderground"]);

export type Contador = "lluvia_dia" | "rayos";
export const CONTADORES: Contador[] = ["lluvia_dia", "rayos"];
export const COLUMNA_BRUTA: Record<Contador, "lluvia_bruta" | "rayos_bruto"> = { lluvia_dia: "lluvia_bruta", rayos: "rayos_bruto" };

/** La lectura anterior de la estación: su hora, lo contado desde medianoche y el valor bruto de la consola. */
export interface Anterior {
  ts: number;
  lluvia_dia: number | null;
  lluvia_bruta: number | null;
  rayos: number | null;
  rayos_bruto: number | null;
}

/** ¿El contador se ha puesto a cero? Baja a cero o a menos de la mitad (una bajada pequeña es ruido entre fuentes). */
const reinicio = (bruto: number, antes: number) => bruto < antes && (bruto === 0 || bruto < antes / 2);

/**
 * Lo contado desde la medianoche de Madrid para el valor bruto `bruto` de la consola en el instante `ts`,
 * sabiendo la lectura anterior. Sin lectura anterior se toma el valor bruto tal cual.
 */
export function contadorDelDia(bruto: number | null, ts: number, campo: Contador, ant: Anterior | null): number | null {
  if (bruto === null || bruto === undefined) return null;
  if (!ant) return bruto;
  // Las lecturas guardadas antes de este cambio no tienen el bruto: entonces eran el mismo valor
  const brutoAntes = ant[COLUMNA_BRUTA[campo]] ?? ant[campo];
  const base = fechaLocal(ant.ts) === fechaLocal(ts) ? (ant[campo] ?? 0) : 0;
  if (brutoAntes === null) return base + bruto;
  const subida = reinicio(bruto, brutoAntes) ? bruto : Math.max(0, bruto - brutoAntes);
  return Math.round((base + subida) * 100) / 100;
}
