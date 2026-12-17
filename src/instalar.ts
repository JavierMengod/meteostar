// Instalación en el móvil (PWA): el aviso del navegador (solo Android y ordenador) y en qué aparato estamos.
import { useEffect, useState } from "react";

interface AvisoInstalacion extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

// El navegador lo lanza una sola vez, al poco de abrir la web: se guarda para cuando se pulse el botón
let aviso: AvisoInstalacion | null = null;
let instaladaAhora = false;
const avisar = () => dispatchEvent(new Event("instalacion"));
addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  aviso = e as AvisoInstalacion;
  avisar();
});
addEventListener("appinstalled", () => {
  aviso = null;
  instaladaAhora = true;
  avisar();
});

export type Aparato = "iphone" | "android" | "ordenador";

export function aparato(): Aparato {
  const ua = navigator.userAgent;
  // El iPad se presenta como un Mac, pero con pantalla táctil
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "iphone";
  return /Android/.test(ua) ? "android" : "ordenador";
}

/** ¿Está abierta desde su icono, y no en el navegador? */
export const abiertaComoApp = () =>
  matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

export function useInstalacion() {
  const [, repintar] = useState(0);
  useEffect(() => {
    const cambio = () => repintar((v) => v + 1);
    addEventListener("instalacion", cambio);
    return () => removeEventListener("instalacion", cambio);
  }, []);
  return {
    instalada: instaladaAhora || abiertaComoApp(),
    /** Abre la pregunta del navegador; null si no la ofrece (iPhone, o ya instalada) */
    instalar: aviso
      ? async () => {
          const a = aviso;
          if (!a) return;
          aviso = null;
          await a.prompt();
          await a.userChoice;
          avisar();
        }
      : null,
  };
}
