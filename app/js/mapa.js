// Mapa: cartografía propia, puntos agrupados, rutas y paradas. No conoce filtros ni paneles.
import { TIPOS, situadas } from "./logica.js";
const L = window.L;
const CIUDADES = [["A Coruña", 43.375, -8.45, 8, "izquierda"], ["Santiago", 42.88, -8.545, 8], ["Ferrol", 43.49, -8.225, 9], ["Lugo", 43.01, -7.556, 8], ["Vigo", 42.23, -8.72, 8], ["Pontevedra", 42.433, -8.645, 9], ["Ourense", 42.336, -7.864, 8], ["Oviedo", 43.361, -5.85, 7], ["León", 42.599, -5.571, 7], ["Santander", 43.462, -3.81, 7], ["Braga", 41.55, -8.42, 8], ["Madrid", 40.417, -3.704, 5], ["Lisboa", 38.722, -9.139, 5], ["Osaka", 34.69, 135.5, 7], ["Nagoya", 35.18, 136.9, 7], ["Venecia", 45.44, 12.33, 7], ["Innsbruck", 47.265, 11.393, 7], ["Fez", 34.03, -5, 6], ["Casablanca", 33.57, -7.59, 6], ["San José", 9.93, -84.08, 7]];
const PAISES = [["España", 40.2, -3.9], ["Portugal", 39.6, -8.2], ["Francia", 46.8, 2.4], ["Marruecos", 32.4, -6.2], ["Italia", 43, 12.4], ["Islandia", 64.9, -18.6], ["Japón", 36.6, 138.2], ["Costa Rica", 10.1, -84.2], ["Brasil", -10, -52], ["Estados Unidos", 39.5, -99], ["Canadá", 58, -105], ["China", 34, 103], ["India", 22, 79], ["Australia", -25, 134], ["Argentina", -36, -65]];
const MARES = [["Océano Atlántico", 43.9, -9.4, 7, 9], ["Océano Atlántico", 38, -38, 2, 5], ["Mar Cantábrico", 44.3, -5, 6, 8], ["Océano Pacífico", 10, -150, 2, 4], ["Océano Índico", -18, 78, 2, 4]];
export const GEMA = "M6.5 4h11L22 10 12 21 2 10zM7.6 6l-2 3h12.800l-2-3z";
export const icono = (d, t = 20) => `<svg viewBox="0 0 24 24" width="${t}" height="${t}" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${d}"/></svg>`;
const esc = t => String(t).replace(/[&<>"']/g, x => `&#${x.charCodeAt()};`);
const suave = () => !matchMedia("(prefers-reduced-motion:reduce)").matches;

export function crearMapa(nodo, { teselas = true, esJoya = () => false, alElegir, alSenalar, alMover }) {
  const mapa = L.map(nodo, { zoomControl: false, minZoom: 2, maxZoom: teselas ? 17 : 13, zoomSnap: .5, worldCopyJump: true, maxBounds: [[-75, -260], [84, 260]], attributionControl: false });
  L.control.attribution({ prefix: false }).addAttribution('Natural Earth · © IGN España').addTo(mapa);
  L.control.zoom({ position: "bottomright", zoomInTitle: "Acercar", zoomOutTitle: "Alejar" }).addTo(mapa);
  for (const [n, z] of [["tierra", 200], ["detalle", 210], ["rutas", 410], ["nombres", 420], ["casa", 590], ["paradas", 640]]) { mapa.createPane(n).style.zIndex = z; }
  mapa.getPane("nombres").style.pointerEvents = "none";

  // --- Cartografía. De lejos, la propia; al acercarse, OpenStreetMap. El topográfico del IGN solo cubre España.
  const CERCA = 10;
  mapa.createPane("teselas").style.zIndex = 220;
  const fondos = teselas && {
    mapa: L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { pane: "teselas", minZoom: CERCA, maxZoom: 17, maxNativeZoom: 17, className: "osm", attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }),
    topo: L.tileLayer("https://www.ign.es/wmts/mapa-raster?service=WMTS&request=GetTile&version=1.0.0&layer=MTN&style=default&format=image/jpeg&tilematrixset=GoogleMapsCompatible&tilematrix={z}&tilerow={y}&tilecol={x}", { pane: "teselas", minZoom: 6, maxZoom: 17, bounds: [[27.5, -18.3], [43.9, 4.4]], attribution: "Topográfico © IGN España" }),
  };
  let fondo = "mapa";
  const ponerFondo = n => { if (!fondos) return; Object.values(fondos).forEach(t => t.remove()); fondos[fondo = n].addTo(mapa); ajustaCapas(); };
  const css = getComputedStyle(document.documentElement), c = n => css.getPropertyValue(n).trim();
  const lienzo = pane => L.canvas({ pane, padding: .3 });
  const ESTILO = {
    concellos: { color: c("--linde"), weight: .7, desde: 9 }, provincias: { color: c("--provincia"), weight: 1.2, dashArray: "5 4", desde: 7 },
    rio: { color: c("--agua-linea"), weight: 1.4, desde: 7 }, lago: { fill: true, fillColor: c("--mar"), fillOpacity: 1, stroke: false, desde: 6 },
    hielo: { fill: true, fillColor: "#fff", fillOpacity: .9, stroke: false, desde: 5 }, via: { color: c("--via"), weight: 2, desde: 8 },
  };
  const capas = [], lee = n => fetch(`cartografia/${n}.json`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
  const ajustaCapas = () => {
    const z = mapa.getZoom(), topo = teselas && fondo === "topo" && z >= 7;
    for (const { capa, desde, hasta = 99 } of capas) (z >= desde && z <= hasta && !topo) ? capa.addTo(mapa) : capa.remove();
  };
  const listo = Promise.all([lee("tierra"), lee("detalle")]).then(([tierra, detalle]) => {
    L.geoJSON(tierra, { pane: "tierra", interactive: false, renderer: lienzo("tierra"), style: { fillColor: c("--tierra"), fillOpacity: 1, color: c("--costa"), weight: 1 } }).addTo(mapa);
    const r = lienzo("detalle");
    for (const [k, { desde, ...style }] of Object.entries(ESTILO))
      capas.push({ desde, capa: L.geoJSON(detalle, { pane: "detalle", interactive: false, renderer: r, filter: x => x.properties.capa === k, style }) });
    ajustaCapas();
  });
  const nombre = (t, lat, lon, clase, desde, hasta) => capas.push({ desde, hasta: hasta ?? (teselas ? CERCA - .5 : undefined), capa: L.marker([lat, lon], { pane: "nombres", interactive: false, keyboard: false, icon: L.divIcon({ className: `nombre ${clase}`, html: `<span>${t}</span>`, iconSize: [0, 0] }) }) });
  CIUDADES.forEach(([t, a, b, z, lado = ""]) => nombre(t, a, b, `ciudad ${lado}`, z));
  PAISES.forEach(([t, a, b]) => nombre(t, a, b, "pais", 3, 6.5));
  MARES.forEach(([t, a, b, z, y]) => nombre(t, a, b, "mar", z, y));
  let puntoCasa;
  const ponerCasa = casa => { puntoCasa?.remove(); puntoCasa = casa && L.marker(casa, { interactive: false, keyboard: false, pane: "casa", icon: L.divIcon({ className: "casa", html: icono("M12 3l9 8h-2v9h-5v-6h-4v6H5v-9H3z", 17), iconSize: [28, 28] }) }).addTo(mapa); };

  // --- Escapadas
  const grupo = L.markerClusterGroup({
    maxClusterRadius: 34, showCoverageOnHover: false, spiderfyOnMaxZoom: true, zoomToBoundsOnClick: true, animate: suave(),
    iconCreateFunction: g => L.divIcon({ className: "grupo", html: `<b>${g.getChildCount()}</b>`, iconSize: [44, 44] }),
  }).addTo(mapa);
  const rutas = L.layerGroup().addTo(mapa), detalle = L.layerGroup().addTo(mapa), pintor = L.svg({ pane: "rutas", padding: .5 });
  let puntos = new Map(), elegida = null, senalada = null;
  const latlon = e => situadas(e).map(p => [p[1], p[2]]);

  function pintar(lista) {
    grupo.clearLayers(); rutas.clearLayers(); puntos = new Map();
    for (const e of lista) {
      const [, color, d] = TIPOS[e.tipos[0]], gema = esJoya(e) ? `<i class="gema">${icono(GEMA, 13)}</i>` : "", sitios = latlon(e), linea = [];
      if (!sitios.length) continue;
      // Una lista son sitios sueltos: un punto por sitio. Una ruta sale de su primera parada.
      const ms = (e.lista ? sitios : sitios.slice(0, 1)).map(p => L.marker(p, { title: e.titulo, alt: e.titulo, riseOnHover: true, icon: L.divIcon({ className: "punto", html: `<span style="--c:${color}">${icono(d, 19)}</span>${gema}`, iconSize: [40, 40] }) }));
      const sucesos = o => o.on("click", () => alElegir(e.id)).on("mouseover", () => alSenalar(e.id)).on("mouseout", () => alSenalar(null));
      ms.forEach(sucesos);
      if (!e.lista && sitios.length > 1) {
        const base = { renderer: pintor, pane: "rutas", lineCap: "round", lineJoin: "round" };
        linea.push(L.polyline(latlon(e), { ...base, color: "#fff", weight: 7, className: "ruta halo", interactive: false }),
          L.polyline(latlon(e), { ...base, color, weight: 3, dashArray: "1 7", className: "ruta trazo", interactive: false }),
          sucesos(L.polyline(latlon(e), { ...base, color: "#000", opacity: 0, weight: 26, className: "ruta zona" })));
        linea.forEach(l => l.addTo(rutas));
      }
      puntos.set(e.id, { e, ms, linea, color });
      if (e.id !== elegida) grupo.addLayers(ms);
    }
    marcar();
  }
  function marcar() {
    nodo.classList.toggle("con-elegida", !!elegida);
    nodo.querySelectorAll(".punto,.grupo").forEach(n => n.classList.remove("activo"));
    for (const [id, { ms, linea }] of puntos) {
      const activo = id === elegida || id === senalada;
      for (const l of linea) { const n = l.getElement(); n?.classList.toggle("activo", activo); if (activo && l.options.className !== "ruta zona") l.bringToFront(); }
      if (id === senalada && id !== elegida) for (const m of ms) grupo.getVisibleParent(m)?.getElement?.()?.classList.add("activo");
    }
  }
  function elegir(id) {
    const antes = puntos.get(elegida);
    if (antes) grupo.addLayers(antes.ms);
    detalle.clearLayers(); elegida = id;
    const p = puntos.get(id);
    if (p) {
      grupo.removeLayers(p.ms);
      p.e.paradas.forEach(([n, a, b, x], i) => a != null && L.marker([a, b], { pane: "paradas", keyboard: false, interactive: false, icon: L.divIcon({
        className: `parada${x?.centro || ["aproximada", "pendiente"].includes(x?.confianza) ? " dudosa" : ""}`, iconSize: [34, 34], html: `<span style="--c:${p.color}" data-parada="${i}">${p.e.paradas.length > 1 ? i + 1 : icono(TIPOS[p.e.tipos[0]][2], 18)}</span><em>${esc(n)}</em>` }) }).addTo(detalle));
    }
    marcar();
  }
  let margen = 0;
  const encuadrar = (pts, max = 11, vuela = true) => {
    if (!pts.length) return;
    // A la derecha se deja sitio para los nombres de las paradas; abajo, para la hoja del móvil.
    const o = { paddingTopLeft: [48, margen ? 108 : 84], paddingBottomRight: [elegida ? 150 : 64, 48 + margen], maxZoom: max };
    if (vuela && suave()) mapa.flyToBounds(L.latLngBounds(pts), { ...o, duration: .7 }); else mapa.fitBounds(L.latLngBounds(pts), { ...o, animate: false });
  };
  mapa.on("zoomend", ajustaCapas).on("moveend", () => { marcar(); alMover(); });
  grupo.on("animationend spiderfied", marcar);
  ponerFondo("mapa");
  return {
    mapa, listo, ponerCasa, ponerFondo, pintar, elegir, encuadrar,
    senalar(id) { senalada = id; marcar(); },
    parada(i) { nodo.querySelectorAll("[data-parada]").forEach(n => n.classList.toggle("activo", +n.dataset.parada === i)); },
    // En el móvil no cuenta lo que tapa la hoja.
    ver(e) { const t = mapa.getSize(); return latlon(e).some(p => { const q = mapa.latLngToContainerPoint(p); return q.x >= 0 && q.x <= t.x && q.y >= 0 && q.y <= t.y - margen; }); },
    encuadrarLista: l => encuadrar(l.flatMap(latlon)), margen: v => { margen = v; },
    posicion: () => [mapa.getCenter(), mapa.getZoom()], volver: ([p, z]) => mapa.flyTo(p, z, { duration: .5, animate: suave() }),
  };
}
