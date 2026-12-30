// Prepara la cartografía ligera de app/cartografia/ a partir de datos libres.
// Uso: node cartografia.mjs CARPETA_NODE_MODULES CARPETA_NATURAL_EARTH DESTINO
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
const [mods, ne, destino] = process.argv.slice(2).map(r => resolve(r));
const req = createRequire(mods + "/x.js");
const topo = req("topojson-client");
const lee = r => JSON.parse(readFileSync(r, "utf8"));
const es = lee(`${mods}/es-atlas/es/municipalities.json`);
const m10 = lee(`${mods}/world-atlas/countries-10m.json`), m50 = lee(`${mods}/world-atlas/countries-50m.json`);
// Países con costa detallada: los que tienen destinos de ejemplo y los vecinos.
const DETALLE = ["620", "250", "504", "352", "392", "380", "040", "188", "372", "826", "756", "705"];
const red = (g, d) => JSON.parse(JSON.stringify(g, (k, v) => typeof v === "number" ? +v.toFixed(d) : v));
const sinRepetir = l => l.filter((p, i) => !i || p[0] !== l[i - 1][0] || p[1] !== l[i - 1][1]);
// Rusia y Fiyi cruzan el meridiano 180: sin esto, el mapamundi se llena de rayas.
const sinSalto = a => { let s = 0; return a.map(([x, y], i) => { if (i) { const d = x - a[i - 1][0]; if (d > 180) s -= 360; else if (d < -180) s += 360; } return [+(x + s).toFixed(3), y]; }); };
const limpia = g => {
  const pol = p => p.map(sinSalto).map(sinRepetir).filter(a => a.length > 3);
  if (g.type === "Polygon") return { ...g, coordinates: pol(g.coordinates) };
  if (g.type === "MultiPolygon") return { ...g, coordinates: g.coordinates.map(pol).filter(p => p.length) };
  if (g.type === "LineString") return { ...g, coordinates: sinRepetir(g.coordinates) };
  if (g.type === "MultiLineString") return { ...g, coordinates: g.coordinates.map(sinRepetir).filter(l => l.length > 1) };
  return g;
};
const f = (g, d, capa) => ({ type: "Feature", properties: { capa }, geometry: limpia(red(g, d)) });
const tierra = [f(topo.merge(es, es.objects.municipalities.geometries), 3, "tierra")];
for (const g of m50.objects.countries.geometries)
  if (g.id !== "724" && g.id !== "010" && !DETALLE.includes(g.id)) tierra.push(f(topo.feature(m50, g).geometry, 2, "tierra"));
for (const g of m10.objects.countries.geometries)
  if (DETALLE.includes(g.id)) tierra.push(f(topo.feature(m10, g).geometry, 3, "tierra"));
const gal = { type: "GeometryCollection", geometries: es.objects.municipalities.geometries.filter(g => /^(15|27|32|36)/.test(g.id)) };
const concellos = f(topo.mesh(es, gal, (a, b) => a !== b), 3, "concellos");
const prov = f(topo.mesh(es, es.objects.provinces, (a, b) => a !== b), 3, "provincias");
const dentro = (g, [o, s, e, n]) => {
  const l = g.type === "LineString" ? [g.coordinates] : g.type === "MultiLineString" ? g.coordinates : g.coordinates.flat(g.type === "MultiPolygon" ? 1 : 0);
  return l.some(a => a.some(([x, y]) => x > o && x < e && y > s && y < n));
};
const IBERIA = [-9.8, 40.4, -3.5, 44];
const MARCOS = [IBERIA, [-10, 30, -3, 33], [10, 45.8, 13.5, 47.5], [-25, 63, -13, 67], [134, 34, 141, 36.5], [-86, 8.5, -83, 11.5]];
const lineas = (archivo, capa, marcos, vale = () => true) => lee(`${ne}/${archivo}.json`).features
  .filter(x => x.geometry && vale(x.properties) && marcos.some(b => dentro(x.geometry, b))).map(x => f(x.geometry, 3, capa));
const rios = [...lineas("ne_10m_rivers_lake_centerlines", "rio", MARCOS), ...lineas("ne_10m_rivers_europe", "rio", MARCOS)];
const lagos = lineas("ne_10m_lakes", "lago", MARCOS), hielo = lineas("ne_10m_glaciated_areas", "hielo", [MARCOS[3]]);
const vias = lineas("ne_10m_roads", "via", MARCOS, p => p.type !== "Ferry Route" && p.type !== "Ferry, seasonal").map(x => x);
const guarda = (n, fs) => { const t = JSON.stringify({ type: "FeatureCollection", features: fs }); writeFileSync(`${destino}/${n}.json`, t); console.log(n, fs.length, (t.length / 1e3 | 0) + " KB"); };
guarda("tierra", tierra);
guarda("detalle", [concellos, prov, ...hielo, ...lagos, ...rios, ...vias]);
