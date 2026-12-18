// Terremotos en la provincia de Teruel desde 1998: resumen, mapa, cuántos por año y las listas.
import "leaflet/dist/leaflet.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { Circle, CircleMarker, MapContainer, Polygon, Popup, TileLayer, Tooltip, useMap } from "react-leaflet";
import type { CircleMarker as MarcadorCirculo } from "leaflet";
import type { RespuestaTerremotos, Terremoto } from "../../shared/tipos";
import { CONTORNO_TERUEL } from "../../shared/teruel";
import { CabeceraSeccion, Cargando } from "../componentes/Piezas";
import SinPrefijo from "../componentes/SinPrefijo";
import { usePeticion } from "../datos";
import { diaHora, fechaCorta, hora, n } from "../formato";

const PRIMER_ANIO = 1998;
/** Días hacia atrás (0 = todo) */
const PERIODOS: [number, string][] = [
  [30, "30 días"],
  [365, "1 año"],
  [3650, "10 años"],
  [0, `Desde ${PRIMER_ANIO}`],
];
const MAGNITUDES: [number, string][] = [
  [0, "Todos"],
  [2, "2 o más"],
  [3, "3 o más"],
];
/** Hasta cuántos días hace → color */
const EDADES: [number, string, string][] = [
  [7, "#d4502c", "Última semana"],
  [30, "#e08a1e", "Último mes"],
  [365, "#e3c03f", "Último año"],
  [Infinity, "#7d8a99", "Antes"],
];
/** Radio del círculo «cerca» (km) */
const CERCA = 25;
const POR_LISTA = 10;

const color = (t: Terremoto, ahora: number) => EDADES.find(([dias]) => ahora - t.t < dias * 86400)![1];
const radio = (mag: number) => 3 + mag * mag * 0.9;
const cuando = (t: number, ahora: number) =>
  ahora - t < 6 * 86400 ? diaHora(t) : `${fechaCorta(new Date(t * 1000).toISOString().slice(0, 10), ahora - t > 300 * 86400)}, ${hora(t)}`;

function Opciones({ nombre, opciones, valor, cambiar }: { nombre: string; opciones: [number, string][]; valor: number; cambiar: (v: number) => void }) {
  return (
    <div className="periodos" role="tablist" aria-label={nombre}>
      {opciones.map(([v, t]) => (
        <button key={v} role="tab" aria-selected={valor === v} onClick={() => cambiar(v)}>
          {t}
        </button>
      ))}
    </div>
  );
}

function Detalle({ t, ahora, lugar }: { t: Terremoto; ahora: number; lugar: string }) {
  return (
    <>
      {cuando(t.t, ahora)} · a {t.km} km de {lugar}
      {t.prof !== null && ` · ${t.prof ? `${t.prof} km de profundidad` : "muy superficial"}`}
    </>
  );
}

/** Lleva el mapa al terremoto elegido en la lista y abre su ficha. */
function IrA({ elegido, marcadores }: { elegido: Terremoto | null; marcadores: Map<string, MarcadorCirculo> }) {
  const mapa = useMap();
  useEffect(() => {
    if (!elegido) return;
    mapa.setView([elegido.lat, elegido.lon], Math.max(mapa.getZoom(), 9));
    marcadores.get(elegido.id)?.openPopup();
  }, [elegido, mapa, marcadores]);
  return null;
}

function Lista({ titulo, lista, ahora, lugar, elegir }: { titulo: string; lista: Terremoto[]; ahora: number; lugar: string; elegir: (t: Terremoto) => void }) {
  return (
    <section className="tarjeta">
      <h3>{titulo}</h3>
      <ul className="lista-terremotos">
        {lista.map((t) => (
          <li key={t.id}>
            <button onClick={() => elegir(t)}>
              <span className={`magnitud ${t.mag >= 3 ? "fuerte" : t.mag >= 2 ? "media" : ""}`}>{n(t.mag)}</span>
              <span>
                <b>{t.lugar}</b>
                <small>
                  <Detalle t={t} ahora={ahora} lugar={lugar} />
                </small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Barras con cuántos hubo cada año (con el filtro de magnitud). */
function PorAnio({ lista, desde, actual }: { lista: Terremoto[]; desde: number; actual: number }) {
  const cuenta = new Map<number, number>();
  for (const t of lista) {
    const a = new Date(t.t * 1000).getUTCFullYear();
    cuenta.set(a, (cuenta.get(a) ?? 0) + 1);
  }
  const anios = Array.from({ length: actual - desde + 1 }, (_, i) => desde + i);
  const max = Math.max(1, ...cuenta.values());
  return (
    <section className="tarjeta seccion">
      <h3>Terremotos por año</h3>
      <div className="por-anio" role="img" aria-label={anios.map((a) => `${a}: ${cuenta.get(a) ?? 0}`).join(", ")}>
        {anios.map((a) => (
          <div key={a} title={`${a}: ${cuenta.get(a) ?? 0}`}>
            <small>{cuenta.get(a) || ""}</small>
            <i style={{ height: `${((cuenta.get(a) ?? 0) / max) * 100}%` }} />
            <span>{a % 5 === 0 || a === actual ? `'${String(a).slice(2)}` : ""}</span>
          </div>
        ))}
      </div>
      {actual > desde && <p className="suave pequeno">El año {actual} va hasta hoy. Los primeros años el catálogo recoge menos terremotos pequeños.</p>}
    </section>
  );
}

export default function Terremotos() {
  const [dias, setDias] = useState(365);
  const [minima, setMinima] = useState(0);
  const [elegido, setElegido] = useState<Terremoto | null>(null);
  const marcadores = useRef(new Map<string, MarcadorCirculo>()).current;
  const mapa = useRef<HTMLDivElement>(null);
  const { datos: r, error, recargar } = usePeticion<RespuestaTerremotos>("/api/terremotos", 10 * 60_000);
  // La primera vez el histórico se completa en varias peticiones: se vuelve a pedir hasta tenerlo entero
  useEffect(() => {
    if (!r || r.desde <= PRIMER_ANIO) return;
    const id = setTimeout(recargar, 3000);
    return () => clearTimeout(id);
  }, [r, recargar]);
  const ahora = Math.floor(Date.now() / 1000);
  const actual = new Date().getUTCFullYear();
  const conMagnitud = useMemo(() => (r?.lista ?? []).filter((t) => t.mag >= minima), [r, minima]);
  const lista = useMemo(() => (dias ? conMagnitud.filter((t) => t.t > ahora - dias * 86400) : conMagnitud), [conMagnitud, dias]);
  const cercanos = useMemo(() => [...lista].sort((a, b) => a.km - b.km || b.t - a.t).slice(0, POR_LISTA), [lista]);
  const fuertes = useMemo(() => [...lista].sort((a, b) => b.mag - a.mag || b.t - a.t).slice(0, POR_LISTA), [lista]);
  const elegir = (t: Terremoto) => {
    // Copia: así vuelve a abrirse aunque sea el mismo de antes
    setElegido({ ...t });
    mapa.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  const lugar = r?.centro.nombre ?? "Villastar";
  const periodo = PERIODOS.find(([d]) => d === dias)![1].toLowerCase();

  return (
    <>
      <CabeceraSeccion titulo="Terremotos" nota={`Provincia de Teruel, desde magnitud 1,5 y desde ${PRIMER_ANIO}`} />
      <div className="filtros-terremotos">
        <Opciones nombre="Periodo" opciones={PERIODOS} valor={dias} cambiar={setDias} />
        <Opciones nombre="Magnitud" opciones={MAGNITUDES} valor={minima} cambiar={setMinima} />
      </div>
      {!r ? (
        <Cargando error={error} />
      ) : (
        <>
          {r.desde > PRIMER_ANIO && (
            <p className="tarjeta aviso-sin-historico" role="status">
              Cargando el histórico: por ahora hay datos desde {r.desde}…
            </p>
          )}
          <div className="resumen-terremotos">
            <div className="tarjeta">
              <b>{lista.length}</b>
              <small>{dias ? `en ${dias === 365 ? "el último año" : `los últimos ${periodo}`}` : `desde ${r.desde}`}</small>
            </div>
            <div className="tarjeta">
              <b>{lista.filter((t) => t.km <= CERCA).length}</b>
              <small>
                a {CERCA} km o menos de {lugar}
              </small>
            </div>
            <div className="tarjeta">
              <b>{fuertes.length ? n(fuertes[0].mag) : "—"}</b>
              <small>{fuertes.length ? `el más fuerte. ${fuertes[0].lugar}, ${cuando(fuertes[0].t, ahora)}` : "ninguno"}</small>
            </div>
            <div className="tarjeta">
              <b>{cercanos.length ? `${cercanos[0].km} km` : "—"}</b>
              <small>{cercanos.length ? `el más cercano, de magnitud ${n(cercanos[0].mag)}` : "ninguno"}</small>
            </div>
          </div>

          <div className="mapa mapa-terremotos" ref={mapa}>
            <MapContainer bounds={r.zona} minZoom={7} maxZoom={12} scrollWheelZoom={false} preferCanvas style={{ height: "100%" }}>
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, <a href="https://www.seismicportal.eu">EMSC</a>, IGN'
                url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <Polygon positions={CONTORNO_TERUEL} interactive={false} pathOptions={{ color: "#151a3d", weight: 2, fillOpacity: 0.03 }} />
              <Circle
                center={[r.centro.lat, r.centro.lon]}
                radius={CERCA * 1000}
                interactive={false}
                pathOptions={{ color: "#151a3d", weight: 1.5, dashArray: "5 5", fill: false }}
              />
              {/* De más antiguo a más reciente: los últimos quedan encima */}
              {[...lista].reverse().map((t) => (
                <CircleMarker
                  key={t.id}
                  ref={(m) => {
                    if (m) marcadores.set(t.id, m);
                    else marcadores.delete(t.id);
                  }}
                  center={[t.lat, t.lon]}
                  radius={radio(t.mag)}
                  pathOptions={{ color: "#fff", weight: 1, fillColor: color(t, ahora), fillOpacity: 0.85 }}
                >
                  <Popup>
                    <b>
                      Magnitud {n(t.mag)}. {t.lugar}
                    </b>
                    <br />
                    <Detalle t={t} ahora={ahora} lugar={lugar} />
                  </Popup>
                </CircleMarker>
              ))}
              <CircleMarker center={[r.centro.lat, r.centro.lon]} radius={5} pathOptions={{ color: "#fff", weight: 2, fillColor: "#151a3d", fillOpacity: 1 }}>
                <Tooltip permanent direction="left" offset={[-8, 0]}>
                  {lugar}
                </Tooltip>
              </CircleMarker>
              <IrA elegido={elegido} marcadores={marcadores} />
              <SinPrefijo />
            </MapContainer>
          </div>
          <p className="leyenda-terremotos">
            {EDADES.map(([, c, texto]) => (
              <span key={texto}>
                <i style={{ background: c }} /> {texto}
              </span>
            ))}
            <span>Cuanto más grande, más fuerte</span>
          </p>

          {lista.length ? (
            <div className="rejilla-3 seccion listas-terremotos">
              <Lista titulo="Los últimos" lista={lista.slice(0, POR_LISTA)} ahora={ahora} lugar={lugar} elegir={elegir} />
              <Lista titulo="Los más fuertes" lista={fuertes} ahora={ahora} lugar={lugar} elegir={elegir} />
              <Lista titulo={`Los más cercanos a ${lugar}`} lista={cercanos} ahora={ahora} lugar={lugar} elegir={elegir} />
            </div>
          ) : (
            <p className="vacio">No hay ningún terremoto con estos filtros.</p>
          )}

          <PorAnio lista={conMagnitud} desde={r.desde} actual={actual} />

          <section className="tarjeta seccion">
            <h3>Cómo entender la magnitud</h3>
            <p>
              Por debajo de 2,5 casi nunca se nota. Entre 3 y 4 se suele sentir cerca del epicentro, normalmente sin daños. Cada punto más libera unas 32
              veces más energía. Cuanto más superficial, más se nota.
            </p>
            <p className="suave pequeno">
              Datos del{" "}
              <a href="https://www.seismicportal.eu" target="_blank" rel="noreferrer">
                EMSC-CSEM
              </a>{" "}
              (CC BY 4.0), en su mayoría localizados por la{" "}
              <a href="https://www.ign.es/web/ign/portal/ultimos-terremotos" target="_blank" rel="noreferrer">
                Red Sísmica Nacional del IGN
              </a>
              , sin las voladuras de minas y canteras. Consultados el {diaHora(r.generado)}. Son provisionales y pueden cambiar tras revisarse. Esta página no
              es un sistema de alerta: en una emergencia, llama al 112.
            </p>
          </section>
        </>
      )}
    </>
  );
}
