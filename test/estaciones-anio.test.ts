import { describe, expect, it } from "vitest";
import type { ResumenMes } from "../shared/tipos";
import { estacionDeMes, estacionesDelAnio } from "../shared/estaciones-anio";

function mes(m: string, media: number | null, dias?: number, extra: Partial<ResumenMes> = {}): ResumenMes {
  const [a, mm] = m.split("-").map(Number);
  return {
    mes: m,
    dias: dias ?? new Date(Date.UTC(a, mm, 0)).getUTCDate(),
    mediaMax: media === null ? null : media + 6,
    mediaMin: media === null ? null : media - 6,
    media,
    tmax: media === null ? null : media + 15,
    tmin: media === null ? null : media - 12,
    lluvia: 10,
    diasLluvia: 3,
    racha: 50,
    heladas: 1,
    calor: 0,
    rayos: null,
    vientoMedio: null,
    presionMax: null,
    presionMin: null,
    humMax: null,
    humMin: null,
    lluviaMax: 5,
    tminMax: null,
    tmaxMin: null,
    ...extra,
  } as ResumenMes;
}

describe("estaciones meteorológicas", () => {
  it("el invierno empieza en diciembre y se cuenta por el año en que empieza", () => {
    expect(estacionDeMes(2025, 12)).toEqual({ tipo: "invierno", anio: 2025 });
    expect(estacionDeMes(2026, 2)).toEqual({ tipo: "invierno", anio: 2025 });
    expect(estacionDeMes(2026, 3)).toEqual({ tipo: "primavera", anio: 2026 });
    expect(estacionDeMes(2026, 8)).toEqual({ tipo: "verano", anio: 2026 });
    expect(estacionDeMes(2026, 11)).toEqual({ tipo: "otono", anio: 2026 });
  });

  it("media ponderada por días, estados, anomalía y récords", () => {
    const meses = [
      // Invierno 2024-25 completo: dic 2, ene 0, feb 4 → (2·31 + 0·31 + 4·28) / 90
      mes("2024-12", 2), mes("2025-01", 0), mes("2025-02", 4),
      // Verano 2025 completo
      mes("2025-06", 20), mes("2025-07", 24), mes("2025-08", 23),
      // Otoño 2025 con un mes a medias → incompleta
      mes("2025-09", 18), mes("2025-10", 13, 10), mes("2025-11", 8),
      // Invierno 2025-26 completo (más frío) y verano 2026 completo (más cálido)
      mes("2025-12", 1), mes("2026-01", -1), mes("2026-02", 2),
      mes("2026-06", 22), mes("2026-07", 26), mes("2026-08", 25),
      // Invierno 2026-27, en curso
      mes("2026-12", 3, 18),
    ];
    const { lista, habituales } = estacionesDelAnio(meses, "2026-12-18");
    expect(lista.map((e) => e.nombre)).toEqual([
      "Invierno 2026-27", "Verano 2026", "Invierno 2025-26", "Otoño 2025", "Verano 2025", "Invierno 2024-25",
    ]);
    const inv = lista.find((e) => e.nombre === "Invierno 2024-25")!;
    expect(inv.media).toBe(Math.round(((2 * 31 + 4 * 28) / 90) * 10) / 10);
    expect(inv.diasTotales).toBe(90);
    expect(inv.estado).toBe("completa");
    expect(inv.heladas).toBe(3);
    expect(inv.lluvia).toBe(30);
    expect(inv.tmax).toBe(19);
    expect(inv.tmin).toBe(-12);
    expect(inv.record).toBeNull(); // con solo dos inviernos no se marca récord

    expect(lista.find((e) => e.nombre === "Otoño 2025")!.estado).toBe("incompleta");
    expect(lista.find((e) => e.nombre === "Otoño 2025")!.anomalia).toBeNull();

    const ahora = lista[0];
    expect(ahora.estado).toBe("en curso");
    expect(ahora.dias).toBe(18);
    // Contra la media de los dos inviernos completos
    const invMedia = habituales.find((h) => h.tipo === "invierno")!;
    expect(invMedia.anios).toBe(2);
    expect(ahora.anomalia).toBe(Math.round((3 - invMedia.media!) * 10) / 10);

    const v26 = lista.find((e) => e.nombre === "Verano 2026")!;
        expect(v26.anomalia).toBeGreaterThan(0);
    const tres = estacionesDelAnio([...meses, mes("2024-06", 21), mes("2024-07", 23), mes("2024-08", 22)], "2026-12-18").lista;
    expect(tres.find((e) => e.nombre === "Verano 2026")!.record).toBe("calida");
    expect(tres.find((e) => e.nombre === "Verano 2024")!.record).toBe("fria");
    expect(tres.find((e) => e.nombre === "Verano 2025")!.record).toBeNull();
    expect(habituales.find((h) => h.tipo === "primavera")).toEqual({ tipo: "primavera", media: null, anios: 0 });
  });

  it("una sola estación completa de un tipo no tiene con qué compararse", () => {
    const { lista } = estacionesDelAnio([mes("2025-03", 10), mes("2025-04", 12), mes("2025-05", 16)], "2026-12-18");
    expect(lista[0].anomalia).toBeNull();
    expect(lista[0].record).toBeNull();
  });
});
