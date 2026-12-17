import { afterEach, describe, expect, it, vi } from "vitest";
import publica from "../worker/api/publica";
import { PUEBLOS } from "../worker/pueblos";
import { describirLugar, leerTerremotos } from "../worker/terremotos";

const TEXTO = `#EventID|Time|Latitude|Longitude|Depth/km|Author|Catalog|Contributor|ContributorID|MagType|Magnitude|MagAuthor|EventLocationName
20261214_0000239|2026-12-14T21:38:27.39Z|42.8586|0.6433|11.0|IGN|EMSC-RTS|IGN|2104364|ml|1.7|IGN|PYRENEES
20261216_0000267|2026-12-16T20:13:22.71Z|40.3019|-1.0153|0.0|IGN|EMSC-RTS|IGN|2105269|ml|1.5|IGN|SPAIN
roto|no-es-fecha|x|y|0|||||ml|1|IGN|SPAIN
`;
const VILLASTAR = { lat: 40.284, lon: -1.158 };
const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as any;
const env = (valor: string | null) => {
  const q: any = { bind: () => q, first: async () => valor, run: async () => ({}) };
  return { DB: { prepare: () => q }, RED_LAT: "40.284", RED_LON: "-1.158", RED_LUGAR: "Villastar" } as any;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("terremotos", () => {
  it("lee el texto del EMSC, del más reciente al más antiguo, y descarta lo ilegible", () => {
    const l = leerTerremotos(TEXTO, VILLASTAR);
    expect(l.map((t) => t.id)).toEqual(["20261216_0000267", "20261214_0000239"]);
    expect(l[0]).toMatchObject({ mag: 1.5, prof: 0, km: 12, t: Date.UTC(2026, 11, 16, 20, 13, 22) / 1000 });
  });
  it("dice dónde ha sido con el pueblo más cercano", () => {
    expect(describirLugar(40.281, -1.151)).toBe("Junto a Villastar");
    expect(describirLugar(40.4456, -1.10646)).toMatch(/^A \d+ km al \w+ de \S/);
    expect(describirLugar(43.05, -0.45)).toContain("(Francia)");
  });
  it("encuentra el mismo pueblo que comparando con todos", () => {
    expect(PUEBLOS.every((p, i) => !i || PUEBLOS[i - 1][1] <= p[1])).toBe(true);
    for (let lat = 39.3; lat <= 43.1; lat += 0.19) {
      for (let lon = -2.8; lon <= 1.3; lon += 0.23) {
        const d = (p: (typeof PUEBLOS)[number]) => Math.hypot((lat - p[1]) * 110.57, (lon - p[2]) * 111.32 * Math.cos((lat * Math.PI) / 180));
        const cerca = PUEBLOS.reduce((a, b) => (d(b) < d(a) ? b : a));
        expect(describirLugar(lat, lon)).toContain(cerca[0]);
      }
    }
  });
  it("sin terremotos (204) devuelve una lista vacía", async () => {
    vi.stubGlobal("fetch", async () => new Response(null, { status: 204 }));
    const r = await publica.request("/terremotos?dias=30", {}, env(null), ctx);
    expect(await r.json()).toMatchObject({ centro: { nombre: "Villastar" }, lista: [] });
  });
  it("si el EMSC falla, sirve lo guardado; sin nada guardado, error que no se queda en el navegador", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", async () => new Response("", { status: 503 }));
    const bien: any = await (await publica.request("/terremotos", {}, env(JSON.stringify({ t: 1, datos: leerTerremotos(TEXTO, VILLASTAR) })), ctx)).json();
    expect(bien.generado).toBe(1);
    expect(bien.lista.length).toBe(2);
    const mal = await publica.request("/terremotos", {}, env(null), ctx);
    expect([mal.status, mal.headers.get("cache-control")]).toEqual([502, "no-store"]);
  });
  it("solo admite los periodos previstos", async () => {
    expect((await publica.request("/terremotos?dias=7", {}, env(null), ctx)).status).toBe(400);
  });
});
