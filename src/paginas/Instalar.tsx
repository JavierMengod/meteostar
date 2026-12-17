// Cómo poner Meteostar en la pantalla del móvil, explicado paso a paso y con letra grande (pensado para gente mayor).
import { useState, type ReactNode } from "react";
import { Logo } from "../componentes/Cabecera";
import { aparato, useInstalacion, type Aparato } from "../instalar";

const Compartir = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M8 9H6v11h12V9h-2M12 15V3M8.5 6.5 12 3l3.5 3.5" />
  </svg>
);
const Mas = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="4" y="4" width="16" height="16" rx="4" />
    <path d="M12 8v8M8 12h8" />
  </svg>
);
const Puntos = ({ horizontal = false }: { horizontal?: boolean }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="relleno">
    {[5, 12, 19].map((v) => (
      <circle key={v} cx={horizontal ? v : 12} cy={horizontal ? 12 : v} r="2" />
    ))}
  </svg>
);

/** Dibujo de lo que hay que buscar en la pantalla: icono y, si lo lleva, el texto que pone al lado. */
const Busca = ({ icono, texto }: { icono?: ReactNode; texto?: string }) => (
  <span className="busca">
    {icono}
    {texto && <b>{texto}</b>}
  </span>
);

function Pasos({ children }: { children: ReactNode[] }) {
  return (
    <ol className="pasos">
      {children.map((c, i) => (
        <li key={i} className="tarjeta">
          <span className="paso-numero" aria-hidden="true">
            {i + 1}
          </span>
          <div>{c}</div>
        </li>
      ))}
    </ol>
  );
}

const Ultimo = () => (
  <>
    <p>
      <b>Ya está.</b> Busca este dibujo entre tus aplicaciones y tócalo cuando quieras ver el tiempo:
    </p>
    <span className="icono-app">
      <Logo />
      <small>Meteostar</small>
    </span>
  </>
);

function PasosIphone() {
  return (
    <>
      <Pasos>
        <>
          <p>
            Abre esta página con <b>Safari</b>, el navegador del iPhone. Es el icono de la brújula azul.
          </p>
        </>
        <>
          <p>
            Toca el botón de <b>Compartir</b>: un cuadrado con una flecha hacia arriba. Suele estar abajo, en el centro.
          </p>
          <Busca icono={<Compartir />} />
          <p className="paso-ayuda">
            ¿No lo ves? Toca primero los tres puntos <Busca icono={<Puntos horizontal />} /> de abajo a la derecha y después <b>Compartir</b>.
          </p>
        </>
        <>
          <p>Se abre una lista. Súbela con el dedo hasta encontrar esto, y tócalo:</p>
          <Busca icono={<Mas />} texto="Añadir a pantalla de inicio" />
          <p className="paso-ayuda">Si no aparece, toca «Ver más» en esa misma lista.</p>
        </>
        <>
          <p>
            Toca <b>Añadir</b>, arriba a la derecha. No hace falta cambiar nada más.
          </p>
          <Busca texto="Añadir" />
        </>
        <Ultimo />
      </Pasos>
    </>
  );
}

function PasosAndroid({ instalar }: { instalar: (() => Promise<void>) | null }) {
  return (
    <>
      {instalar && (
        <section className="tarjeta instalar-directo">
          <p>
            <b>En tu móvil es muy fácil.</b> Toca este botón y, cuando te pregunte, toca «Instalar»:
          </p>
          <button className="boton-grande" onClick={instalar}>
            Instalar Meteostar
          </button>
          <p className="paso-ayuda">Si el botón no funciona, sigue estos pasos:</p>
        </section>
      )}
      <Pasos>
        <>
          <p>
            Abre esta página con <b>Chrome</b>, el navegador de Google. Es el círculo rojo, amarillo y verde con el centro azul.
          </p>
        </>
        <>
          <p>
            Toca los <b>tres puntos</b> de arriba a la derecha.
          </p>
          <Busca icono={<Puntos />} />
        </>
        <>
          <p>Se abre una lista. Busca una de estas dos frases y tócala:</p>
          <Busca icono={<Mas />} texto="Añadir a pantalla de inicio" />
          <Busca icono={<Mas />} texto="Instalar aplicación" />
        </>
        <>
          <p>
            Cuando te pregunte, toca <b>Instalar</b>.
          </p>
          <Busca texto="Instalar" />
        </>
        <Ultimo />
      </Pasos>
      <details className="tarjeta ayuda-extra">
        <summary>Tengo un Samsung y no uso Chrome</summary>
        <p>
          En el navegador «Internet» de Samsung, toca las <b>tres rayas</b> de abajo a la derecha, después <b>Añadir página a</b> y, por último,{" "}
          <b>Pantalla de inicio</b>.
        </p>
      </details>
    </>
  );
}

export default function Instalar() {
  const { instalada, instalar } = useInstalacion();
  const mio = aparato();
  const [elegido, setElegido] = useState<Exclude<Aparato, "ordenador">>(mio === "iphone" ? "iphone" : "android");
  return (
    <div className="pagina-instalar">
      <div className="titulo-pagina">
        <h1>Meteostar en tu móvil</h1>
        <p>Pon Meteostar en la pantalla de tu teléfono, como una aplicación más. Se abre tocando su dibujo, sin buscarla en internet.</p>
      </div>

      <ul className="ventajas">
        <li>Es gratis</li>
        <li>No pide contraseña ni datos</li>
        <li>Se quita cuando quieras</li>
      </ul>

      {instalada && (
        <p className="tarjeta ya-instalada" role="status">
          <b>Ya la tienes instalada.</b> No tienes que hacer nada más. Puedes usar esta página para ayudar a otra persona.
        </p>
      )}
      {mio === "ordenador" && (
        <p className="tarjeta ya-instalada">
          Estás en un ordenador. Abre esta misma página en el móvil, escribiendo: <b className="direccion">{location.host}/instalar</b>
        </p>
      )}

      <h2 id="que-movil">¿Qué móvil tienes?</h2>
      <div className="elige-movil" role="group" aria-labelledby="que-movil">
        <button aria-pressed={elegido === "android"} onClick={() => setElegido("android")}>
          <b>Android</b>
          <small>Samsung, Xiaomi, Oppo, Motorola…</small>
        </button>
        <button aria-pressed={elegido === "iphone"} onClick={() => setElegido("iphone")}>
          <b>iPhone</b>
          <small>Lleva una manzana detrás</small>
        </button>
      </div>

      {elegido === "iphone" ? <PasosIphone /> : <PasosAndroid instalar={instalar} />}

      <section className="tarjeta ayuda-extra">
        <h2>Si algo no sale</h2>
        <p>
          <b>¿Has llegado desde WhatsApp o Facebook?</b> A veces la página se abre dentro de esa aplicación y no deja instalar. Abre Chrome o Safari y
          escribe arriba <b className="direccion">{location.host}</b>
        </p>
        <p>
          <b>¿Te has equivocado?</b> No pasa nada, no se puede estropear nada. Cierra y empieza otra vez por el paso 1.
        </p>
        <p>
          <b>¿Quieres quitarla?</b> Deja el dedo apoyado sobre el dibujo de Meteostar y elige «Eliminar» o «Desinstalar».
        </p>
      </section>
    </div>
  );
}

/** Invitación en la portada: solo en el móvil y si aún no está instalada. */
export function InvitacionInstalar() {
  const { instalada } = useInstalacion();
  if (instalada || aparato() === "ordenador") return null;
  return (
    <a href="/instalar" className="tarjeta invitacion-instalar seccion">
      <Logo />
      <span>
        <b>Pon Meteostar en tu móvil</b>
        <small>Te lo explicamos paso a paso</small>
      </span>
      <span className="acceso-flecha">›</span>
    </a>
  );
}
