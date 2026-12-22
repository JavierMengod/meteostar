// Gráficas «día a día»: el resumen de cada día (máxima, mínima, media, lluvia, racha…) a lo largo de semanas, meses
// o años. Al pulsar un día se abre en «Consultar un día».
import { useState } from "react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { TIPOS_ESTACION, estacionesDelAnio, type EstacionAnio } from "../../shared/estaciones-anio";
import type { ResumenDiario, ResumenMes } from "../../shared/tipos";
import { capital, fechaCompleta, n, nombreMes } from "../formato";

/** Un día con sus medias calculadas, listo para las gráficas. */
export interface DiaGrafica extends ResumenDiario {
  temp_media: number | null;
  viento_medio: number | null;
  /** [mín, máx] para las bandas */
  rango_t: [number, number] | null;
  rango_p: [number, number] | null;
  rango_h: [number, number] | null;
  /** Lluvia acumulada desde el primer día del periodo */
  acumulado: number;
}

const r1 = (v: number) => Math.round(v * 10) / 10;

/** Temperatura media del día: la de todas las lecturas o, si no la hay, (máx + mín) / 2. */
export const mediaTemp = (d: ResumenDiario) =>
  d.temp_n ? r1((d.temp_suma ?? 0) / d.temp_n) : d.tmax !== null && d.tmin !== null ? r1((d.tmax + d.tmin) / 2) : null;

export function prepararDias(dias: ResumenDiario[]): DiaGrafica[] {
  let acumulado = 0;
  return dias.map((d) => {
    acumulado += d.lluvia ?? 0;
    return {
      ...d,
      temp_media: mediaTemp(d),
      viento_medio: d.viento_n ? r1((d.viento_suma ?? 0) / d.viento_n) : null,
      rango_t: d.tmin !== null && d.tmax !== null ? [d.tmin, d.tmax] : null,
      rango_p: d.presion_min !== null && d.presion_max !== null ? [d.presion_min, d.presion_max] : null,
      rango_h: d.hum_min !== null && d.hum_max !== null ? [d.hum_min, d.hum_max] : null,
      acumulado: r1(acumulado),
    };
  });
}

const ALTO = 220;
const margen = { top: 4, right: 4, bottom: 0, left: -6 };
const fmtCorto = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", timeZone: "UTC" });
const fmtMesCorto = new Intl.DateTimeFormat("es-ES", { month: "short", year: "numeric", timeZone: "UTC" });
/** En las gráficas por meses, «fecha» es "aaaa-mm" */
const esMes = (f: string) => f.length === 7;
const etiquetaFecha = (f: string) => (esMes(f) ? fmtMesCorto.format(Date.parse(`${f}-15T12:00:00Z`)) : fmtCorto.format(Date.parse(`${f}T12:00:00Z`)));

const ejeX = <XAxis dataKey="fecha" tickFormatter={etiquetaFecha} minTickGap={28} tick={{ className: "eje" }} stroke="var(--borde)" />;
const ejeY = (props: Record<string, unknown> = {}) => <YAxis width={44} tick={{ className: "eje" }} stroke="var(--borde)" domain={["auto", "auto"]} {...props} />;
const rejilla = <CartesianGrid stroke="var(--rejilla)" vertical={false} />;
const leyenda = <Legend verticalAlign="top" align="left" height={26} iconType="plainline" wrapperStyle={{ fontSize: 12 }} />;

/** Globo con el día completo: las bandas se enseñan como «mín – máx». */
function tooltip(unidades: Record<string, string>, decimales: Record<string, number> = {}) {
  return (
    <Tooltip
      labelFormatter={(f) => capital(esMes(String(f)) ? nombreMes(String(f)) : fechaCompleta(String(f)))}
      formatter={(v, nombre) => {
        const d = decimales[String(nombre)] ?? 1;
        const u = unidades[String(nombre)] ?? "";
        return [Array.isArray(v) ? `${n(v[0], d)} – ${n(v[1], d)} ${u}` : `${n(v as number, d)} ${u}`, nombre];
      }}
      contentStyle={{ background: "var(--superficie)", border: "1px solid var(--borde)", borderRadius: 10, fontSize: 13 }}
    />
  );
}

interface Props {
  dias: DiaGrafica[];
  /** Al pulsar un día */
  onDia?: (fecha: string) => void;
}

/** Contenedor común: al pulsar en la gráfica se elige el día. */
function Grafica({ dias, onDia, children }: Props & { children: React.ReactNode }) {
  return (
    <ResponsiveContainer width="100%" height={ALTO}>
      <ComposedChart
        data={dias}
        margin={margen}
        onClick={(s: any) => s?.activeLabel && !esMes(String(s.activeLabel)) && onDia?.(String(s.activeLabel))}
        style={onDia && !esMes(dias[0]?.fecha ?? "") ? { cursor: "pointer" } : undefined}
      >
        {rejilla}
        {ejeX}
        {children}
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/**
 * Los meses como puntos de las gráficas (para «Todo» con años de histórico): la franja va de la media de las mínimas a
 * la de las máximas, la lluvia es la del mes, la racha la máxima del mes…
 */
export function mesesComoDias(meses: ResumenMes[]): DiaGrafica[] {
  let acumulado = 0;
  return meses.map((m) => {
    acumulado += m.lluvia;
    const base: ResumenDiario = {
      fecha: m.mes,
      tmax: m.mediaMax,
      tmax_ts: null,
      tmin: m.mediaMin,
      tmin_ts: null,
      hum_max: m.humMax,
      hum_min: m.humMin,
      presion_max: m.presionMax,
      presion_min: m.presionMin,
      viento_max: null,
      racha_max: m.racha,
      racha_max_ts: null,
      lluvia: m.lluvia,
      intensidad_max: null,
      intensidad_max_ts: null,
      radiacion_max: null,
      uv_max: null,
      lecturas: 0,
      rayos: m.rayos,
      temp_suma: null,
      temp_n: null,
      viento_suma: null,
      viento_n: null,
      origen: null,
    } as ResumenDiario;
    return {
      ...base,
      temp_media: m.media,
      viento_medio: m.vientoMedio,
      rango_t: m.mediaMin !== null && m.mediaMax !== null ? [m.mediaMin, m.mediaMax] : null,
      rango_p: m.presionMin !== null && m.presionMax !== null ? [m.presionMin, m.presionMax] : null,
      rango_h: m.humMin !== null && m.humMax !== null ? [m.humMin, m.humMax] : null,
      acumulado: r1(acumulado),
    };
  });
}

export function DiariaTemp(p: Props) {
  // Escala ajustada a las mínimas y máximas del periodo (la automática se va muy por debajo)
  const v = p.dias.flatMap((d) => [d.tmin, d.tmax]).filter((x): x is number => x !== null);
  const dominio = v.length ? [Math.floor(Math.min(...v) / 5) * 5, Math.ceil(Math.max(...v) / 5) * 5] : ["auto", "auto"];
  return (
    <Grafica {...p}>
      {ejeY({ domain: dominio, allowDecimals: false })}
      {tooltip({ "Mínima – máxima": "°C", Media: "°C" })}
      {leyenda}
      <Area dataKey="rango_t" name="Mínima – máxima" stroke="var(--c-temp)" strokeOpacity={0.5} fill="var(--c-temp)" fillOpacity={0.18} isAnimationActive={false} />
      <Line dataKey="temp_media" name="Media" stroke="var(--c-temp)" dot={false} strokeWidth={2} isAnimationActive={false} />
    </Grafica>
  );
}

export function DiariaLluvia(p: Props) {
  return (
    <Grafica {...p}>
      {ejeY({ yAxisId: "d", domain: [0, (m: number) => Math.max(5, Math.ceil(m))] })}
      {ejeY({ yAxisId: "a", orientation: "right", domain: [0, (m: number) => Math.max(10, Math.ceil(m))] })}
      {tooltip({ "Lluvia del día": "mm", "Lluvia del mes": "mm", Acumulado: "mm" })}
      {leyenda}
      <Bar yAxisId="d" dataKey="lluvia" name={esMes(p.dias[0]?.fecha ?? "") ? "Lluvia del mes" : "Lluvia del día"} fill="var(--c-lluvia)" isAnimationActive={false} />
      <Line yAxisId="a" dataKey="acumulado" name="Acumulado" type="stepAfter" stroke="var(--c-intensidad)" dot={false} strokeWidth={1.8} isAnimationActive={false} />
    </Grafica>
  );
}

export function DiariaViento(p: Props) {
  return (
    <Grafica {...p}>
      {ejeY({ domain: [0, "auto"] })}
      {tooltip({ "Racha máxima": "km/h", "Viento medio máximo": "km/h", "Viento medio del día": "km/h", "Viento medio del mes": "km/h" })}
      {leyenda}
      <Bar dataKey="racha_max" name="Racha máxima" fill="var(--c-racha)" fillOpacity={0.55} isAnimationActive={false} />
      <Line dataKey="viento_max" name="Viento medio máximo" stroke="var(--c-viento)" dot={false} strokeWidth={1.6} isAnimationActive={false} />
      <Line dataKey="viento_medio" name={esMes(p.dias[0]?.fecha ?? "") ? "Viento medio del mes" : "Viento medio del día"} stroke="var(--c-viento)" strokeDasharray="4 3" dot={false} strokeWidth={1.4} isAnimationActive={false} />
    </Grafica>
  );
}

export function DiariaPresion(p: Props) {
  return (
    <Grafica {...p}>
      {ejeY({ width: 58 })}
      {tooltip({ "Mínima – máxima": "hPa" })}
      {leyenda}
      <Area dataKey="rango_p" name="Mínima – máxima" stroke="var(--c-presion)" fill="var(--c-presion)" fillOpacity={0.2} isAnimationActive={false} />
    </Grafica>
  );
}

export function DiariaHumedad(p: Props) {
  return (
    <Grafica {...p}>
      {ejeY({ domain: [0, 100], unit: "%" })}
      {tooltip({ "Mínima – máxima": "%" }, { "Mínima – máxima": 0 })}
      {leyenda}
      <Area dataKey="rango_h" name="Mínima – máxima" stroke="var(--c-hum)" fill="var(--c-hum)" fillOpacity={0.2} isAnimationActive={false} />
    </Grafica>
  );
}

export function DiariaSol(p: Props) {
  return (
    <Grafica {...p}>
      {ejeY({ yAxisId: "r", domain: [0, (m: number) => Math.max(100, Math.ceil(m / 100) * 100)] })}
      {ejeY({ yAxisId: "u", orientation: "right", domain: [0, (m: number) => Math.max(4, Math.ceil(m))] })}
      {tooltip({ "Radiación máxima": "W/m²", "UV máximo": "" }, { "Radiación máxima": 0, "UV máximo": 0 })}
      {leyenda}
      <Bar yAxisId="r" dataKey="radiacion_max" name="Radiación máxima" fill="var(--c-sol)" fillOpacity={0.6} isAnimationActive={false} />
      <Line yAxisId="u" dataKey="uv_max" name="UV máximo" stroke="var(--c-uv)" dot={false} strokeWidth={1.6} isAnimationActive={false} />
    </Grafica>
  );
}

export function DiariaRayos(p: Props) {
  return (
    <Grafica {...p}>
      {ejeY({ allowDecimals: false, domain: [0, "auto"] })}
      {tooltip({ Rayos: "" }, { Rayos: 0 })}
      {leyenda}
      <Bar dataKey="rayos" name="Rayos" fill="var(--c-rayos)" isAnimationActive={false} />
    </Grafica>
  );
}

// ----- Histórico por mes (récords de cada mes del calendario, entre todos los años) -----

const MESES_CORTOS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

/** Filas: título, unidad, valor de un mes, si gana el más alto y el color (clase) de la fila */
const FILAS_HISTORICO: { titulo: string; unidad: string; leer: (m: ResumenMes) => number | null; alto: boolean; clase: string }[] = [
  { titulo: "Temperatura máxima absoluta", unidad: "°C", leer: (m) => m.tmax, alto: true, clase: "calor" },
  { titulo: "Temperatura mínima absoluta", unidad: "°C", leer: (m) => m.tmin, alto: false, clase: "frio" },
  { titulo: "Temperatura media más alta", unidad: "°C", leer: (m) => m.media, alto: true, clase: "calor" },
  { titulo: "Temperatura media más baja", unidad: "°C", leer: (m) => m.media, alto: false, clase: "frio" },
  { titulo: "Media de las máximas más alta", unidad: "°C", leer: (m) => m.mediaMax, alto: true, clase: "calor" },
  { titulo: "Media de las mínimas más baja", unidad: "°C", leer: (m) => m.mediaMin, alto: false, clase: "frio" },
  { titulo: "Mínima más alta", unidad: "°C", leer: (m) => m.tminMax, alto: true, clase: "calor" },
  { titulo: "Máxima más baja", unidad: "°C", leer: (m) => m.tmaxMin, alto: false, clase: "frio" },
  { titulo: "Lluvia máxima en un día", unidad: "mm", leer: (m) => m.lluviaMax, alto: true, clase: "lluvia" },
  { titulo: "Mes más lluvioso", unidad: "mm", leer: (m) => (m.dias ? m.lluvia : null), alto: true, clase: "lluvia" },
  { titulo: "Mes más seco", unidad: "mm", leer: (m) => (m.dias ? m.lluvia : null), alto: false, clase: "seco" },
  { titulo: "Racha máxima", unidad: "km/h", leer: (m) => m.racha, alto: true, clase: "viento" },
];

/**
 * «Histórico por mes»: para cada mes del calendario, el récord de cada dato y el año en que se dio. El más extremo
 * de los doce (el récord de la estación en ese dato) va resaltado. Sin tabla ancha: cada dato es una fila de doce
 * casillas que, en pantallas estrechas, pasa a 6 o 4 por línea (nunca se corta ni hace falta desplazarse de lado).
 */
export function TablaHistoricoMeses({ meses }: { meses: ResumenMes[] }) {
  const porMes = MESES_CORTOS.map((_, i) => meses.filter((m) => Number(m.mes.slice(5, 7)) === i + 1));
  return (
    <div className="tarjeta historico-meses">
      <p className="hm-leyenda">
        <span className="hm-muestra" aria-hidden="true">★</span> Récord de la estación: el valor más extremo de los doce meses
      </p>
      {FILAS_HISTORICO.map(({ titulo, unidad, leer, alto, clase }) => {
        // El récord de cada mes del calendario (y el mes del año en que se dio)
        const celdas = porMes.map((lista) => {
          let mejor: { v: number; anio: string } | null = null;
          for (const m of lista) {
            const v = leer(m);
            if (v !== null && (!mejor || (alto ? v > mejor.v : v < mejor.v))) mejor = { v, anio: m.mes.slice(0, 4) };
          }
          return mejor;
        });
        const valores = celdas.filter((c): c is { v: number; anio: string } => c !== null).map((c) => c.v);
        const record = valores.length ? (alto ? Math.max(...valores) : Math.min(...valores)) : null;
        return (
          <section key={titulo} className={`hm-fila hm-${clase}`}>
            <h4 className="hm-titulo">
              {titulo} <small className="suave">{unidad}</small>
            </h4>
            <ol className="hm-meses">
              {celdas.map((c, i) => {
                const esRecord = c !== null && c.v === record;
                return (
                  <li
                    key={i}
                    className={esRecord ? "hm-celda hm-record" : "hm-celda"}
                    title={c ? `${MESES_CORTOS[i]} de ${c.anio}: ${n(c.v)} ${unidad}${esRecord ? " · récord de la estación" : ""}` : undefined}
                  >
                    {esRecord && (
                      <span className="hm-estrella" aria-label="récord de la estación">
                        ★
                      </span>
                    )}
                    <span className="hm-mes">{MESES_CORTOS[i]}</span>
                    <b>{c ? n(c.v) : "—"}</b>
                    <small>{c?.anio ?? " "}</small>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

// ----- Tabla por meses -----

/** Tabla «Mes a mes» de un año (el que se elija; por defecto, el último con datos). */
export function TablaMeses({ meses: todos }: { meses: ResumenMes[] }) {
  const anios = [...new Set(todos.map((m) => m.mes.slice(0, 4)))].sort().reverse();
  const [anio, setAnio] = useState(anios[0] ?? "");
  const meses = todos.filter((m) => m.mes.startsWith(anio)).reverse();
  const conRayos = meses.some((m) => m.rayos !== null);
  const conPresion = meses.some((m) => m.presionMaxAbs != null || m.presionMinAbs != null);
  return (
    <div className="tarjeta tabla-meses">
      {anios.length > 1 && (
        <label className="tabla-meses-anio">
          Año{" "}
          <select value={anio} onChange={(e) => setAnio(e.target.value)}>
            {anios.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </label>
      )}
      <table>
        <thead>
          <tr>
            <th>Mes</th>
            <th title="Temperatura más alta del mes">Máxima</th>
            <th title="Temperatura más baja del mes">Mínima</th>
            <th title="Media de las máximas de cada día">Media máx.</th>
            <th title="Media de las mínimas de cada día">Media mín.</th>
            <th title="Temperatura media">Media</th>
            <th>Lluvia</th>
            <th title="Días con 0,2 mm o más">Días de lluvia</th>
            <th>Racha máx.</th>
            {conPresion && <th title="Presión más alta del mes (reducida al nivel del mar)">Presión máx.</th>}
            {conPresion && <th title="Presión más baja del mes (reducida al nivel del mar)">Presión mín.</th>}
            <th title="Días con mínima bajo 0 °C">Heladas</th>
            <th title="Días con máxima de 30 °C o más">Días ≥ 30°</th>
            {conRayos && <th>Rayos</th>}
          </tr>
        </thead>
        <tbody>
          {meses.map((m) => (
            <tr key={m.mes}>
              <th>
                {capital(nombreMes(m.mes))}
                <small className="suave"> · {m.dias} d</small>
              </th>
              <td className="calor">{n(m.tmax)}°</td>
              <td className="frio">{n(m.tmin)}°</td>
              <td className="calor">{n(m.mediaMax)}°</td>
              <td className="frio">{n(m.mediaMin)}°</td>
              <td>{n(m.media)}°</td>
              <td className="lluvia">{n(m.lluvia)} mm</td>
              <td>{m.diasLluvia}</td>
              <td>{n(m.racha, 0)} km/h</td>
              {conPresion && <td>{m.presionMaxAbs != null ? `${n(m.presionMaxAbs)} hPa` : "—"}</td>}
              {conPresion && <td>{m.presionMinAbs != null ? `${n(m.presionMinAbs)} hPa` : "—"}</td>}
              <td>{m.heladas}</td>
              <td>{m.calor}</td>
              {conRayos && <td>{m.rayos ?? "—"}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ----- Estaciones del año (meteorológicas) -----

/** Diferencia con lo habitual: «+1,2°» / «−0,8°» */
function diferencia(v: number | null) {
  if (v === null) return "";
  return `${v > 0 ? "+" : v < 0 ? "−" : "±"}${n(Math.abs(v))}°`;
}

/** Fila de la cuadrícula: el año en que empieza (el invierno 2026-27, al final de la fila de 2026, tras el otoño) */
const filaDe = (e: EstacionAnio) => e.anio;
/** Columnas en el orden del año: primavera, verano, otoño e invierno (que empieza en diciembre) */
const COLUMNAS_ESTACION = [...TIPOS_ESTACION.slice(1), TIPOS_ESTACION[0]];
/** Años de la cuadrícula a la vez; con más, un selector de periodos */
const ANIOS_POR_PERIODO = 5;

/** Color de fondo según la diferencia con lo habitual (tope a ±2,5°) */
function tinte(a: number | null) {
  if (a === null || a === 0) return undefined;
  const f = Math.min(Math.abs(a) / 2.5, 1);
  return `color-mix(in srgb, var(${a > 0 ? "--calor" : "--frio"}) ${Math.round(6 + f * 22)}%, transparent)`;
}

/**
 * Estaciones meteorológicas (invierno dic–feb, primavera mar–may, verano jun–ago, otoño sep–nov) en una cuadrícula:
 * una fila por año y una columna por estación, para comparar el mismo verano entre años de un vistazo. Cada casilla,
 * la temperatura media y la diferencia con lo habitual; al pulsarla, todos sus datos. Sale del resumen mensual.
 */
export function TablaEstacionesAnio({ meses, hoy }: { meses: ResumenMes[]; hoy: string }) {
  const { lista, habituales } = estacionesDelAnio(meses, hoy);
  const [elegida, setElegida] = useState<string | null>(null);
  const [periodo, setPeriodo] = useState(0);
  if (!lista.length) return null;
  const todas = [...new Set(lista.map(filaDe))].sort((a, b) => b - a);
  // Como mucho 5 años a la vista: periodos de 5 contando desde el último año con datos (2022–2026, 2017–2021…)
  const periodos: { desde: number; hasta: number }[] = [];
  for (let hasta = todas[0]; hasta >= todas[todas.length - 1]; hasta -= ANIOS_POR_PERIODO) {
    periodos.push({ desde: Math.max(hasta - ANIOS_POR_PERIODO + 1, todas[todas.length - 1]), hasta });
  }
  // Si al final sobran 1 o 2 años sueltos, van con el periodo anterior (que queda de 6 o 7)
  const ultimo = periodos[periodos.length - 1];
  if (periodos.length > 1 && ultimo.hasta - ultimo.desde < 2) {
    periodos.pop();
    periodos[periodos.length - 1].desde = ultimo.desde;
  }
  const actual = periodos[Math.min(periodo, periodos.length - 1)];
  const filas = todas.filter((a) => a >= actual.desde && a <= actual.hasta);
  const visibles = lista.filter((e) => filas.includes(filaDe(e)));
  const sel =
    visibles.find((e) => e.nombre === elegida) ?? visibles.find((e) => e.estado !== "incompleta") ?? visibles[0] ?? lista[0];
  const habitualSel = habituales.find((h) => h.tipo === sel.tipo)!;
  const nombreTipo = TIPOS_ESTACION.find((t) => t.tipo === sel.tipo)!.nombre.toLowerCase();

  return (
    <div className="tarjeta estaciones-anio">
      {periodos.length > 1 && (
        <label className="tabla-meses-anio ea-periodo">
          Años{" "}
          <select
            value={periodo}
            onChange={(ev) => {
              setPeriodo(Number(ev.target.value));
              setElegida(null);
            }}
          >
            {periodos.map((p, i) => (
              <option key={p.hasta} value={i}>
                {p.desde === p.hasta ? p.desde : `${p.desde}–${p.hasta}`}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="ea-rejilla" role="grid" aria-label="Temperatura media de cada estación del año">
        <div className="ea-cabecera" role="row">
          <span role="columnheader" />
          {COLUMNAS_ESTACION.map((t) => (
            <span key={t.tipo} role="columnheader" className={`ea-tipo estacion-${t.tipo}`}>
              {t.nombre}
            </span>
          ))}
        </div>
        {filas.map((anio) => (
          <div key={anio} className="ea-fila" role="row">
            <span role="rowheader" className="ea-anio">
              {anio}
            </span>
            {COLUMNAS_ESTACION.map(({ tipo }) => {
              const e = lista.find((x) => x.tipo === tipo && filaDe(x) === anio);
              if (!e) return <span key={tipo} role="gridcell" className="ea-vacia" />;
              const marca = e.estado === "en curso" ? "en curso" : e.estado === "incompleta" ? "incompleta" : null;
              return (
                <button
                  key={tipo}
                  role="gridcell"
                  type="button"
                  className={`ea-celda${e === sel ? " ea-elegida" : ""}${e.estado === "incompleta" ? " ea-incompleta" : ""}`}
                  style={{ background: e.estado === "incompleta" ? undefined : tinte(e.anomalia) }}
                  aria-pressed={e === sel}
                  aria-label={`${e.nombre}: media ${n(e.media)} grados${e.anomalia !== null ? `, ${diferencia(e.anomalia)} frente a lo habitual` : ""}${marca ? `, ${marca}` : ""}`}
                  onClick={() => setElegida(e.nombre)}
                >
                  <b>{n(e.media)}°</b>
                  {e.anomalia !== null && <small className={e.anomalia > 0 ? "calor" : e.anomalia < 0 ? "frio" : ""}>{diferencia(e.anomalia)}</small>}
                  {marca && <i>{marca}</i>}
                </button>
              );
            })}
          </div>
        ))}
        <div className="ea-fila ea-habitual" role="row">
          <span role="rowheader" className="ea-anio" title="Media de las estaciones completas">
            Habitual
          </span>
          {COLUMNAS_ESTACION.map(({ tipo }) => habituales.find((x) => x.tipo === tipo)!).map((h) => (
            <span key={h.tipo} role="gridcell" className="ea-celda-fija">
              <b>{h.media !== null ? `${n(h.media)}°` : "—"}</b>
              <small className="suave">{h.anios ? `${h.anios} ${h.anios === 1 ? "año" : "años"}` : "sin datos"}</small>
            </span>
          ))}
        </div>
      </div>

      <section className="ea-detalle" aria-live="polite">
        <h4>
          {sel.nombre}
          {sel.estado !== "completa" && (
            <small className="suave">
              {" "}
              · {sel.estado === "en curso" ? "en curso" : "faltan datos"}: {sel.dias} de {sel.diasTotales} días
            </small>
          )}
        </h4>
        <p className="ea-resumen">
          Media de <b>{n(sel.media)} °C</b>
          {sel.anomalia !== null ? (
            <>
              ,{" "}
              <span className={sel.anomalia > 0 ? "calor" : sel.anomalia < 0 ? "frio" : ""}>
                {sel.anomalia === 0 ? "igual que" : `${n(Math.abs(sel.anomalia))}° ${sel.anomalia > 0 ? "más cálido que" : "más frío que"}`}
              </span>{" "}
              lo habitual ({n(habitualSel.media)} °C)
            </>
          ) : sel.estado === "incompleta" ? (
            ". Le faltan días, así que no se compara."
          ) : (
            `. Aún no hay otro ${nombreTipo} completo con el que compararlo.`
          )}
        </p>
        <dl className="ea-datos">
          <div><dt>Media de máximas</dt><dd className="calor">{n(sel.mediaMax)}°</dd></div>
          <div><dt>Media de mínimas</dt><dd className="frio">{n(sel.mediaMin)}°</dd></div>
          <div><dt>Máxima</dt><dd className="calor">{n(sel.tmax)}°</dd></div>
          <div><dt>Mínima</dt><dd className="frio">{n(sel.tmin)}°</dd></div>
          <div><dt>Lluvia</dt><dd className="lluvia">{n(sel.lluvia)} mm</dd></div>
          <div><dt>Heladas</dt><dd>{sel.heladas} días</dd></div>
          <div><dt>Días de 30° o más</dt><dd>{sel.calor}</dd></div>
        </dl>
      </section>
      <p className="ea-nota suave">
        Pulsa una casilla para ver sus datos. «Habitual» es la media de todas las estaciones completas que tiene la estación,
        de todos los años{todas.length < 10 ? "; con tan pocos años de datos, es solo orientativa" : ""}.
      </p>
    </div>
  );
}
