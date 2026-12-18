// Botón de la cabecera para elegir el tema, con o sin cuenta. El cambio es inmediato y se guarda en el
// dispositivo (también en la aplicación instalada); con cuenta, además, en la cuenta.
import { useEffect, useRef, useState } from "react";
import { TEMAS } from "../../shared/temas";
import { useSesion, useTemaActual } from "../datos";

export default function BotonTema() {
  const { tema, poner } = useTemaActual();
  const sesion = useSesion();
  const [abierto, setAbierto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Se cierra al pulsar fuera o con Escape
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setAbierto(false);
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setAbierto(false);
    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("keydown", tecla);
    };
  }, [abierto]);

  return (
    <div className="desplegable boton-tema-caja" ref={ref}>
      <button className="boton-tema" aria-label="Elegir el tema de colores" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.4-.7-.4-1.1 0-.9.7-1.7 1.7-1.7H16a5 5 0 0 0 5-5C21 6.4 17 3 12 3Z" />
          <circle cx="7.5" cy="11" r="1.4" />
          <circle cx="10" cy="7" r="1.4" />
          <circle cx="14.5" cy="7" r="1.4" />
        </svg>
      </button>
      {abierto && (
        <div className="submenu derecha panel-tema" role="radiogroup" aria-label="Tema">
          <p className="panel-tema-titulo">
            Tema <small>{sesion.usuario ? "se guarda en tu cuenta" : "se guarda en este dispositivo"}</small>
          </p>
          <div className="panel-tema-opciones">
            {TEMAS.map((t) => (
              <button
                key={t.id}
                role="radio"
                aria-checked={tema === t.id}
                className={tema === t.id ? "tema-mini elegida" : "tema-mini"}
                onClick={() => void poner(t.id)}
                title={t.detalle}
              >
                <span
                  className="muestra-tema"
                  aria-hidden="true"
                  style={{ background: `linear-gradient(135deg, ${t.muestra[0]} 50%, ${t.muestra[1]} 50%)` }}
                >
                  <i style={{ background: t.muestra[2] }} />
                </span>
                {t.nombre}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
