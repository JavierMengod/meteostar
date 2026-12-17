// Terremotos en Aragón y alrededores: resumen, mapa, los últimos y los más cercanos.
import "leaflet/dist/leaflet.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { Circle, CircleMarker, MapContainer, Popup, TileLayer, Tooltip, useMap } from "react-leaflet";
import type { CircleMarker as MarcadorCirculo } from "leaflet";
import type { RespuestaTerremotos, Terremoto } from "../../shared/tipos";
import { CabeceraSeccion, Cargando } from "../componentes/Piezas";
import SinPrefijo from "../componentes/SinPrefijo";
import { usePeticion } from "../datos";
import { diaHora, fechaCorta, hora, n } from "../formato";

const PERIODOS: [number, string][] = [
  [10, "10 días"],
  [30, "30 días"],
  [365, "1 año"],
];
const MAGNITUDES: [number, string][] = [
  [0, "Todos"],
  [2, "2 o más"],
  [3, "3 o más"],
];
/** Hasta cuántos días hace → color */
const EDADES: [number, string, string][] = [
  [1, "#d4502c", "Último día"],
  [3, "#e08a1e", "De 1 a 3 días"],
  [10, "#e3c03f", "De 3 a 10 días"],
  [Infinity, "#7d8a99", "Anteriores"],
];
/** Radio del círculo «cerca» (km) */
const CERCA = 50;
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

export default function Terremotos() {
  const [dias, setDias] = useState(10);
  const [minima, setMinima] = useState(0);
  const [elegido, setElegido] = useState<Terremoto | null>(null);
  const marcadores = useRef(new Map<string, MarcadorCirculo>()).current;
  const mapa = useRef<HTMLDivElement>(null);
  // Los 10 días salen de los 30: así solo hay dos consultas distintas
  const { datos: r, error } = usePeticion<RespuestaTerremotos>(`/api/terremotos?dias=${dias === 365 ? 365 : 30}`, 10 * 60_000);
  const ahora = Math.floor(Date.now() / 1000);
  const lista = useMemo(() => (r?.lista ?? []).filter((t) => t.t > ahora - dias * 86400 && t.mag >= minima), [r, dias, minima]);
  const cercanos = useMemo(() => [...lista].sort((a, b) => a.km - b.km).slice(0, POR_LISTA), [lista]);
  const mayor = lista.length ? lista.reduce((a, b) => (b.mag > a.mag ? b : a)) : null;
  const elegir = (t: Terremoto) => {
    // Copia: así vuelve a abrirse aunque sea el mismo de antes
    setElegido({ ...t });
    mapa.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  const lugar = r?.centro.nombre ?? "Villastar";

  return (
    <>
      <CabeceraSeccion titulo="Terremotos" nota="Aragón y alrededores, desde magnitud 1,5" />
      <div className="filtros-terremotos">
        <Opciones nombre="Periodo" opciones={PERIODOS} valor={dias} cambiar={setDias} />
        <Opciones nombre="Magnitud" opciones={MAGNITUDES} valor={minima} cambiar={setMinima} />
      </div>
      {!r ? (
        <Cargando error={error} />
      ) : (
        <>
          <div className="resumen-terremotos">
            <div className="tarjeta">
              <b>{lista.length}</b>
              <small>{lista.length === 1 ? "terremoto registrado" : "terremotos registrados"}</small>
            </div>
            <div className="tarjeta">
              <b>{lista.filter((t) => t.km <= CERCA).length}</b>
              <small>
                a {CERCA} km o menos de {lugar}
              </small>
            </div>
            <div className="tarjeta">
              <b>{mayor ? n(mayor.mag) : "—"}</b>
              <small>{mayor ? `el más fuerte. ${mayor.lugar}` : "sin terremotos"}</small>
            </div>
            <div className="tarjeta">
              <b>{cercanos.length ? `${cercanos[0].km} km` : "—"}</b>
              <small>{cercanos.length ? `el más cercano, de magnitud ${n(cercanos[0].mag)}` : "sin terremotos"}</small>
            </div>
          </div>

          <div className="mapa mapa-terremotos" ref={mapa}>
            <MapContainer bounds={r.zona} minZoom={6} maxZoom={12} scrollWheelZoom={false} style={{ height: "100%" }}>
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, <a href="https://www.seismicportal.eu">EMSC</a>'
                url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <Circle
                center={[r.centro.lat, r.centro.lon]}
                radius={CERCA * 1000}
                interactive={false}
                pathOptions={{ color: "#151a3d", weight: 1.5, dashArray: "5 5", fillOpacity: 0.04 }}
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
            <div className="rejilla-2 seccion">
              <Lista titulo="Los últimos" lista={lista.slice(0, POR_LISTA)} ahora={ahora} lugar={lugar} elegir={elegir} />
              <Lista titulo={`Los más cercanos a ${lugar}`} lista={cercanos} ahora={ahora} lugar={lugar} elegir={elegir} />
            </div>
          ) : (
            <p className="vacio">No hay ningún terremoto con estos filtros.</p>
          )}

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
              . Consultados el {diaHora(r.generado)}. Son provisionales y pueden cambiar tras revisarse. Esta página no es un sistema de alerta: en una
              emergencia, llama al 112.
            </p>
          </section>
        </>
      )}
    </>
  );
}
