import { afterEach, describe, expect, it, vi } from "vitest";
import publica from "../worker/api/publica";
import { MUNICIPIOS } from "../worker/municipios-teruel";
import { dentroDeTeruel } from "../shared/teruel";
import { describirLugar, leerTerremotos, PRIMER_ANIO } from "../worker/terremotos";

const suceso = (id: string, time: string, lat: number, lon: number, mag: number, evtype = "ke", depth: number | null = 5) => ({
  id,
  properties: { time, lat, lon, mag, evtype, depth },
});
const VILLASTAR = { lat: 40.284, lon: -1.158 };
const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as any;
/** Base de datos de mentira: «filas» son las guardadas */
const env = (filas: { clave: string; valor: string }[] = []) => {
  const q: any = { bind: () => q, all: async () => ({ results: filas }), run: async () => ({}) };
  return { DB: { prepare: () => q }, RED_LAT: "40.284", RED_LON: "-1.158", RED_LUGAR: "Villastar" } as any;
};
const ACTUAL = new Date().getUTCFullYear();
const ahora = () => Math.floor(Date.now() / 1000);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("provincia de Teruel", () => {
  it("sabe qué queda dentro", () => {
    expect(dentroDeTeruel(40.302, -1.015)).toBe(true); // junto a Teruel
    expect(dentroDeTeruel(41.05, -0.15)).toBe(true); // Alcañiz
    expect(dentroDeTeruel(39.873, -1.564)).toBe(false); // Cuenca
    expect(dentroDeTeruel(41.65, -0.88)).toBe(false); // Zaragoza
    expect(dentroDeTeruel(40.4, 0.2)).toBe(false); // Castellón
  });
  it("dice dónde ha sido con el municipio más cercano", () => {
    expect(describirLugar(40.269, -1.168)).toBe("Junto a Villastar");
    expect(describirLugar(40.198, -0.881)).toMatch(/^A \d+ km al \w+ de /);
  });
  it("encuentra el mismo municipio que comparando con todos", () => {
    expect(MUNICIPIOS.length).toBe(236);
    expect(MUNICIPIOS.every((p, i) => !i || MUNICIPIOS[i - 1][1] <= p[1])).toBe(true);
    for (let lat = 39.9; lat <= 41.3; lat += 0.07) {
      for (let lon = -1.8; lon <= 0.25; lon += 0.09) {
        const d = (p: (typeof MUNICIPIOS)[number]) => Math.hypot((lat - p[1]) * 110.57, (lon - p[2]) * 111.32 * Math.cos((lat * Math.PI) / 180));
        const cerca = MUNICIPIOS.reduce((a, b) => (d(b) < d(a) ? b : a));
        expect(describirLugar(lat, lon)).toContain(cerca[0]);
      }
    }
  });
  it("deja fuera voladuras y lo de fuera de la provincia, del más reciente al más antiguo", () => {
    const l = leerTerremotos(
      [
        suceso("dentro-viejo", "2026-09-24T02:26:53Z", 40.198, -0.881, 3.4),
        suceso("mina", "2006-04-11T11:56:06Z", 41.026, -0.526, 1.7, "km", 0),
        suceso("cuenca", "2026-12-11T10:30:20Z", 39.873, -1.564, 1.9),
        suceso("dentro", "2026-12-16T20:13:22Z", 40.302, -1.015, 1.5, "ke", 0),
      ],
      VILLASTAR,
    );
    expect(l.map((t) => t.id)).toEqual(["dentro", "dentro-viejo"]);
    expect(l[0]).toMatchObject({ mag: 1.5, prof: 0, km: 12 });
  });
});

describe("/terremotos", () => {
  it("rellena el histórico poco a poco: primero el año actual y los más recientes", async () => {
    const pedidos: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      pedidos.push(new URL(url).searchParams.get("start")!.slice(0, 4));
      return new Response(null, { status: 204 });
    });
    const r: any = await (await publica.request("/terremotos", {}, env(), ctx)).json();
    expect(pedidos).toEqual([String(ACTUAL), String(ACTUAL - 1), String(ACTUAL - 2)]);
    expect(r.desde).toBe(ACTUAL - 2);
  });
  it("con todo guardado y al día, no pide nada fuera", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    const filas = Array.from({ length: ACTUAL - PRIMER_ANIO + 1 }, (_, i) => ({
      clave: `terremotos:te:${PRIMER_ANIO + i}`,
      valor: JSON.stringify({ t: ahora() - 60, datos: PRIMER_ANIO + i === 2006 ? leerTerremotos([suceso("a", "2006-07-23T18:59:11Z", 40.319, -1.093, 3.1)], VILLASTAR) : [] }),
    }));
    const r = await publica.request("/terremotos", {}, env(filas), ctx);
    const j: any = await r.json();
    expect(f).not.toHaveBeenCalled();
    expect([j.desde, j.lista.length, r.headers.get("cache-control")]).toEqual([PRIMER_ANIO, 1, "public, max-age=600"]);
  });
  it("si el EMSC falla pero hay datos del año guardados, los sirve; si no, error que no se queda en el navegador", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", async () => new Response("", { status: 503 }));
    const viejo = [{ clave: `terremotos:te:${ACTUAL}`, valor: JSON.stringify({ t: 1, datos: [] }) }];
    expect((await publica.request("/terremotos", {}, env(viejo), ctx)).status).toBe(200);
    const mal = await publica.request("/terremotos", {}, env(), ctx);
    expect([mal.status, mal.headers.get("cache-control")]).toEqual([502, "no-store"]);
  });
});
