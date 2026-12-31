// Guarda la app para abrirla sin conexión. Los datos se guardan aparte (js/almacen.js) y el fondo detallado del mapa, no.
const CACHE = "escapadas-v2";
const ARCHIVOS = ["./", "manifest.webmanifest", "css/estilos.css", "fuentes/archivo.woff2", "fuentes/source-sans.woff2", "iconos/icono-192.png",
  "lib/leaflet.js", "lib/leaflet.css", "lib/leaflet.markercluster.js", "cartografia/tierra.json", "cartografia/detalle.json",
  "js/app.js", "js/mapa.js", "js/logica.js", "js/portadas.js", "js/ajustes.js", "js/datos.js", "js/github.js", "js/almacen.js", "js/avisos.js",
  "muse/formato.txt", "muse/2-tanda.txt", "muse/3-semanal.txt"];

self.addEventListener("install", e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(ARCHIVOS.map(a => new Request(a, { cache: "reload" })))).then(() => self.skipWaiting())));

self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("escapadas-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));

self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const guardado = await cache.match(e.request, { ignoreSearch: true });
    const red = fetch(e.request, { cache: "no-cache" }).then(r => {
      if (r.ok) cache.put(e.request, r.clone());
      return r;
    });
    if (!guardado) return red;
    // Con mala cobertura no se espera más de 3 segundos.
    return Promise.race([red, new Promise(r => setTimeout(r, 3000, guardado))]).catch(() => guardado);
  })());
});

// El iPhone exige enseñar siempre un aviso por cada mensaje que llega.
self.addEventListener("push", e => {
  let m = {};
  try { m = e.data.json(); } catch { /* mensaje vacío */ }
  e.waitUntil(self.registration.showNotification(m.titulo || "Mapa de escapadas", { body: m.cuerpo || "Hay novedades.", icon: "iconos/icono-192.png", tag: m.tipo || "nuevos" }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async l => {
    if (!l.length) return self.clients.openWindow("./");
    l[0].postMessage("sincronizar");
    return l[0].focus();
  }));
});
