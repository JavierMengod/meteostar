// Qué pasa cuando fallan los servicios de fuera (Open-Meteo, MapasDeEmbalses) y lectura de las teselas del radar.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import publica from "../worker/api/publica";
import { pedirOpenMeteo } from "../worker/prevision";
import { deHex } from "../worker/radar";
import { actualizarSatelite, imagenSatelite, leerIndice } from "../worker/seguimiento";

const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as any;
/** Base de datos de mentira: responde siempre lo mismo */
const db = (valor: unknown) => {
  const consulta: any = { bind: () => consulta, first: async () => valor, run: async () => ({}), all: async () => ({ results: [] }) };
  return { prepare: () => consulta };
};
const ahora = Math.floor(Date.now() / 1000);
const hora = ahora - (ahora % 3600);
const openMeteo = {
  hourly: {
    time: [hora, hora + 3600],
    ...Object.fromEntries(
      ["temperature_2m", "relative_humidity_2m", "precipitation", "precipitation_probability", "weather_code", "wind_speed_10m", "wind_gusts_10m", "wind_direction_10m", "is_day"].map((k) => [k, [1, 1]]),
    ),
  },
  daily: { time: [] },
};
const pedir = (ruta: string, DB: unknown) => publica.request(ruta, {}, { DB } as any, ctx);
const responder = (...estados: number[]) => {
  const f = vi.fn(async () => {
    const estado = estados.length > 1 ? estados.shift()! : estados[0];
    return new Response(estado === 200 ? JSON.stringify(openMeteo) : "", { status: estado });
  });
  vi.stubGlobal("fetch", f);
  return f;
};

beforeEach(() => {
  vi.stubGlobal("caches", { default: { match: async () => undefined, put: async () => {} } });
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const RUTA = "/prevision?lat=40.284&lon=-1.158&alt=935";

describe("previsión cuando falla Open-Meteo", () => {
  it("reintenta una vez si el servidor falla", async () => {
    const f = responder(503, 200);
    expect(await pedirOpenMeteo("https://x/", 0)).toEqual(openMeteo);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("no insiste si le dicen que hay demasiadas peticiones", async () => {
    const f = responder(429);
    await expect(pedirOpenMeteo("https://x/", 0)).rejects.toThrow("Open-Meteo HTTP 429");
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("sirve la última buena, con su hora", async () => {
    responder(429);
    const r = await pedir(RUTA, db(JSON.stringify({ t: ahora - 7200, j: openMeteo })));
    expect(r.status).toBe(200);
    const p: any = await r.json();
    expect(p.generado).toBe(ahora - 7200);
    expect(p.horas.length).toBe(2);
  });
  it("si es reciente, no pide nada fuera", async () => {
    const f = responder(200);
    expect((await pedir(RUTA, db(JSON.stringify({ t: ahora - 60, j: openMeteo })))).status).toBe(200);
    expect(f).not.toHaveBeenCalled();
  });
  it("sin respaldo da error, pero el navegador no lo guarda", async () => {
    responder(429);
    const r = await pedir(RUTA, db(null));
    expect(r.status).toBe(502);
    expect(r.headers.get("cache-control")).toBe("no-store");
  });
  it("si va bien, sí se guarda en el navegador", async () => {
    responder(200);
    expect((await pedir(RUTA, db(null))).headers.get("cache-control")).toBe("public, max-age=600");
  });
});

describe("embalse cuando falla MapasDeEmbalses", () => {
  it("sirve lo guardado", async () => {
    responder(500);
    const r = await pedir("/embalses/santolea", db(JSON.stringify({ slug: "santolea", porcentaje: 60 })));
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ slug: "santolea", porcentaje: 60, historico: [] });
  });
  it("caída no es lo mismo que no existir", async () => {
    responder(500);
    expect((await pedir("/embalses/otro", db(null))).status).toBe(503);
    responder(404);
    expect((await pedir("/embalses/otro", db(null))).status).toBe(404);
  });
});

describe("teselas del radar", () => {
  it("convierte todos los bytes", () => {
    const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
    expect(deHex([...bytes].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase())).toEqual(bytes);
  });
  it("la imagen llega entera", async () => {
    const r = await pedir("/radar/tesela/1/7/63/48", db({ png: "89504E470D0A1A0A" }));
    expect(r.headers.get("content-type")).toBe("image/png");
    expect([...new Uint8Array(await r.arrayBuffer())]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  });
});

describe("satélite y cupo de escrituras de KV", () => {
  const imagen = () => new Response("jpg", { headers: { "content-type": "image/jpeg" } });
  it("si no se puede guardar, la imagen se sirve igual", async () => {
    vi.stubGlobal("fetch", async () => imagen());
    const IMAGENES = { get: async () => null, put: async () => { throw new Error("KV put() limit exceeded for the day"); } };
    expect((await imagenSatelite({ IMAGENES } as any, "color", "2026-12-01T10:00:00Z"))?.byteLength).toBe(3);
  });
  it("cada pasada escribe un solo índice y conserva el antiguo", async () => {
    const ultima = "2026-12-17T18:00:00Z";
    const antigua = "2026-12-17T17:50:00Z";
    const kv = new Map<string, any>([
      ["sat-indice:color", { ok: [antigua], fallos: {} }],
      ["sat-indice:infrarrojo", { ok: [antigua], fallos: {} }],
    ]);
    const escritas: string[] = [];
    const env = {
      IMAGENES: {
        get: async (k: string) => kv.get(k) ?? null,
        put: async (k: string, v: any) => { escritas.push(k); kv.set(k, typeof v === "string" ? JSON.parse(v) : v); },
      },
    } as any;
    vi.stubGlobal("fetch", async (url: string) =>
      url.includes("GetCapabilities") ? new Response(`<Dimension name="time" default="x">2026-12-01T00:00:00Z/${ultima}/PT10M</Dimension>`) : imagen(),
    );
    await actualizarSatelite(env, ctx, 2);
    expect(escritas.sort()).toEqual([`sat:color:${ultima}`, `sat:infrarrojo:${ultima}`, "sat-indice"].sort());
    expect((await leerIndice(env, "color")).ok).toEqual([antigua, ultima]);
    expect((await leerIndice(env, "infrarrojo")).ok).toEqual([antigua, ultima]);
  });
});
