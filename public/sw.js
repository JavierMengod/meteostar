// Service worker de Meteostar: hace la web instalable y permite abrirla sin conexión.
//  - Páginas: primero la red; sin conexión, la última copia guardada de la aplicación.
//  - Ficheros de la aplicación (/assets/, con huella en el nombre), iconos y tipografías: de la caché, que no cambian.
//  - Datos (/api/): siempre de la red, nunca se guardan aquí (el tiempo tiene que ser el de ahora).
// Al cambiar la versión se borra la caché anterior (v2: limpia los HTML guardados por error como si fueran ficheros)
const VERSION = "meteostar-v2";
const INICIO = ["/", "/manifest.webmanifest", "/favicon.svg", "/iconos/icono-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(INICIO)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((claves) => Promise.all(claves.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  // Navegación: red primero, y la aplicación guardada si no hay conexión
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((r) => {
          if (r.ok) {
            const copia = r.clone();
            caches.open(VERSION).then((c) => c.put("/", copia));
          }
          return r;
        })
        .catch(() => caches.match("/").then((r) => r || Response.error())),
    );
    return;
  }

  // Ficheros estáticos: caché primero; lo que se descarga se guarda para la próxima vez.
  // Nunca se guarda (ni se usa) un HTML en su lugar: durante un despliegue, un fichero que aún no está publicado
  // llega como la página de la aplicación (con 200), y guardarlo dejaría la web en blanco hasta borrar la caché.
  if (/^\/(assets|iconos)\/|\.(woff2?|png|svg|webmanifest)$/.test(url.pathname)) {
    const esHtml = (r) => (r.headers.get("content-type") || "").includes("text/html");
    e.respondWith(
      caches.match(req).then((guardada) => {
        if (guardada && !esHtml(guardada)) return guardada;
        return fetch(req).then((r) => {
          if (r.ok && !esHtml(r)) {
            const copia = r.clone();
            caches.open(VERSION).then((c) => c.put(req, copia));
          }
          return r;
        });
      }),
    );
  }
});
