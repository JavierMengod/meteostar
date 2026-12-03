import { describe, expect, it } from "vitest";
import { contadorDelDia, type Anterior } from "../worker/contadores";

// 2 de diciembre: medianoche de Madrid = 23:00 UTC del día 1; la consola (hora de Londres) reinicia a las 00:00 UTC
const utc = (s: string) => Date.parse(`${s}Z`) / 1000;
const ant = (ts: number, lluvia: number | null, bruta: number | null): Anterior => ({ ts, lluvia_dia: lluvia, lluvia_bruta: bruta, rayos: null, rayos_bruto: null });

describe("contadorDelDia", () => {
  it("entre las 0:00 y la 1:00 de Madrid no arrastra la lluvia de ayer", () => {
    const t = utc("2026-12-01T23:03:00");
    expect(contadorDelDia(0.2, t, "lluvia_dia", ant(utc("2026-12-01T22:57:00"), 0.2, 0.2))).toBe(0);
  });
  it("sigue en cero cuando la consola reinicia a la 1:00", () => {
    const t = utc("2026-12-02T00:01:00");
    expect(contadorDelDia(0, t, "lluvia_dia", ant(utc("2026-12-01T23:59:00"), 0, 0.2))).toBe(0);
  });
  it("cuenta la lluvia caída entre las 0:00 y la 1:00 y la que cae después del reinicio", () => {
    let a = ant(utc("2026-12-01T22:59:00"), 1, 1);
    const pasos: [string, number][] = [["2026-12-01T23:30:00", 1.4], ["2026-12-02T00:02:00", 0.2], ["2026-12-02T03:00:00", 1.0]];
    const salidas: (number | null)[] = [];
    for (const [h, bruto] of pasos) {
      const v = contadorDelDia(bruto, utc(h), "lluvia_dia", a);
      salidas.push(v);
      a = ant(utc(h), v, bruto);
    }
    expect(salidas).toEqual([0.4, 0.6, 1.4]);
  });
  it("a lo largo del día suma lo que sube", () => {
    expect(contadorDelDia(3.1, utc("2026-12-02T12:00:00"), "lluvia_dia", ant(utc("2026-12-02T11:58:00"), 2.6, 2.8))).toBe(2.9);
  });
  it("una bajada pequeña (ruido entre fuentes) no se toma como reinicio", () => {
    expect(contadorDelDia(2.7, utc("2026-12-02T12:00:00"), "lluvia_dia", ant(utc("2026-12-02T11:58:00"), 2.8, 2.8))).toBe(2.8);
  });
  it("lecturas antiguas sin valor bruto usan su valor guardado", () => {
    expect(contadorDelDia(0.5, utc("2026-12-02T12:00:00"), "lluvia_dia", ant(utc("2026-12-02T11:58:00"), 0.3, null))).toBe(0.5);
  });
  it("sin lectura anterior se toma el valor tal cual", () => {
    expect(contadorDelDia(0.7, utc("2026-12-02T12:00:00"), "lluvia_dia", null)).toBe(0.7);
    expect(contadorDelDia(null, utc("2026-12-02T12:00:00"), "lluvia_dia", null)).toBe(null);
  });
});
