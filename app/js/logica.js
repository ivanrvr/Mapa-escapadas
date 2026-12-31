// Reglas sin pantalla: filtros, distancias y texto para la IA.
export const TIEMPOS = { dia: "Un día", finde: "Un finde", puente: "Un puente", varios: "Varios días" };
export const TIPOS = {
  naturaleza: ["Naturaleza", "#1f7a4d", "M12 3l6 8h-3l4 6h-6v4h-2v-4H5l4-6H6z"],
  playa: ["Playa", "#0086a8", "M4 12a8 8 0 0116 0zM11 12h2v7h-2zM3 19h18v2H3z"],
  historia: ["Historia", "#94501c", "M12 3l9 5v2H3V8zM5 11h2v7H5zM11 11h2v7h-2zM17 11h2v7h-2zM3 19h18v2H3z"],
  atracciones: ["Atracciones", "#c0246f", "M12 2l3 6.5 7 .8-5.2 4.7 1.4 7L12 17.5 5.8 21l1.4-7L2 9.300l7-.8z"],
  restaurante: ["Comer", "#c23a1a", "M6 3h1.500v6H9V3h1.500v7a2.5 2.5 0 01-2 2.400V21H6.500v-8.600a2.5 2.5 0 01-2-2.400V3H6zM15 3c3 1 4 4 4 8h-2v10h-2z"],
  senderismo: ["Senderismo", "#5b6b10", "M13 2.500a2 2 0 110 4 2 2 0 010-4zM10 8l3-.5 2 3 3 1v2l-4-1-1-1-.8 3 2.8 3V22h-2v-4l-3-3-1.5 7H6.500L9 11l-1.5 1v3h-2v-4z"],
  bici: ["Bici", "#6a35c0", "M6 12a4.5 4.5 0 110 9 4.5 4.5 0 010-9zm0 2a2.5 2.5 0 100 5 2.5 2.5 0 000-5zM18 12a4.5 4.5 0 110 9 4.5 4.5 0 010-9zm0 2a2.5 2.5 0 100 5 2.5 2.5 0 000-5zM14 3.500a1.7 1.7 0 110 3.4 1.7 1.7 0 010-3.400zM12.5 7l2 3H18v2h-4.600l-1.2-1.700L10.5 12l2.5 2v5h-2v-4l-3.5-3z"],
  ciudad: ["Ciudad", "#34506b", "M3 9h6v12H3zM10 3h6v18h-6zM17 11h4v10h-4zM5 11v2h2v-2zM5 15v2h2v-2zM12 6v2h2V6zM12 10v2h2v-2zM12 14v2h2v-2z"],
};
Object.assign(TIPOS, {
  pueblo: ["Pueblos", "#a8322d", "M3 21V11l5-4 5 4v2l4-3 4 3v8h-6v-4h-3v4zM7 12v3h2v-3zM7 17v2h2v-2z"],
  miradores: ["Miradores", "#0b6e76", "M12 5c5 0 8.500 4 10 7-1.500 3-5 7-10 7S3.500 15 2 12c1.500-3 5-7 10-7zm0 3a4 4 0 100 8 4 4 0 000-8zm0 2a2 2 0 110 4 2 2 0 010-4z"],
  alojamiento: ["Dormir", "#7a4a9e", "M3 5h2v8h6V8h7a3 3 0 013 3v8h-2v-3H5v3H3zM8 8a2 2 0 110 4 2 2 0 010-4z"],
});
// El color del punto es el del tipo que mejor distingue el plan: casi todo es también «naturaleza».
const PRINCIPAL = ["bici", "senderismo", "alojamiento", "restaurante", "playa", "atracciones", "pueblo", "historia", "miradores", "ciudad", "naturaleza"];
const DE_VARIOS = ["bici", "senderismo", "atracciones", "pueblo", "historia", "restaurante", "playa", "miradores", "ciudad", "naturaleza", "alojamiento"];
const MESES = "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split(" ");
const EPOCAS = { primavera: "primavera", verano: "verano", otono: "otoño", invierno: "invierno", todo_el_ano: "todo el año" };
const PAIS = c => { try { return new Intl.DisplayNames("es", { type: "region" }).of(c); } catch { return c; } };
const unir = l => l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} y ${l.at(-1)}`;
const distintos = l => [...new Set(l.filter(Boolean))];
const num = n => String(n).replace(".", ",");
export const situadas = e => e.paradas.filter(p => p[1] != null);
export const aplicarOp = (o, { clave, valor }) => ({ ...o, [clave]: { ...o[clave], ...valor } });

function duracion(e) {
  const dicho = e.duracion ?? {}, d = dicho.horas || dicho.dias ? dicho : e.estimado ?? {};
  return { horas: d.horas || null, dias: d.dias || (d.horas ? (d.horas > 10 ? 2 : d.horas > 4.5 ? 1 : .5) : null) };
}
/** Para qué escapadas sirve, según el trayecto (horas, null = avión, undefined = no se sabe) y lo que dura. */
export function encaja(h, dias, lista) {
  const d = lista ? null : dias, hasta = n => h === undefined || (h !== null && h <= n), r = [];
  if (hasta(1.5) && (d ?? 1) <= 1) r.push("dia");
  if (hasta(4) && (d ?? 2) <= 2 && (lista || d > 1 || h > 1)) r.push("finde");
  if (hasta(7) && (d ?? 3) <= 4 && (lista || d >= 2 || h > 2.5)) r.push("puente");
  if (h === null || h > 4 || d >= 4) r.push("varios");
  return r.length ? r : ["varios"];
}
function zona(ps) {
  const paises = distintos(ps.map(p => p.pais)), regiones = distintos(ps.map(p => p.region)), municipios = distintos(ps.map(p => p.municipio));
  const fuera = paises.length === 1 && paises[0] !== "ES" ? PAIS(paises[0]) : "";
  if (paises.length > 1) return unir(paises.slice(0, 3).map(PAIS));
  if (municipios.length === 1) return distintos([municipios[0], regiones[0], fuera]).join(", ");
  return distintos([regiones.length > 3 ? "Varias zonas" : unir(regiones), fuera]).join(", ") || "Sin sitio claro";
}
/** Edad actual del más pequeño, a partir de config.ninos = { edades: [n], en: "AAAA-MM" }. */
export function edadNinos({ ninos } = {}, hoy = new Date()) {
  if (!Array.isArray(ninos?.edades) || !ninos.edades.length) return null;
  const [a, m] = String(ninos.en ?? "").split("-").map(Number);
  return Math.min(...ninos.edades) + (a && m ? Math.max(0, Math.floor((hoy.getFullYear() * 12 + hoy.getMonth() + 1 - a * 12 - m) / 12)) : 0);
}
const DIAS_NUEVA = 14;
/** Añadida hace poco. config.novedades_desde deja fuera la carga inicial. */
export function esNueva(agregada, { novedades_desde: desde } = {}, hoy = new Date()) {
  if (!agregada || !desde || agregada < desde) return false;
  return (hoy - new Date(`${agregada}T00:00:00`)) / 864e5 < DIAS_NUEVA;
}
/** «el domingo 3 de enero» */
export const elDia = f => { const d = new Date(`${f}T12:00:00`); return `el ${"domingo lunes martes miércoles jueves viernes sábado".split(" ")[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}`; };
// Igual que en procesador/distancias.py.
const enBaleares = p => p.lat > 38.6 && p.lat < 40.15 && p.lon > 1.1 && p.lon < 4.4;
/** Convierte una entrada del índice en lo que pintan el mapa, la lista y la ficha. */
export function adaptar(e, config = {}, ubicaciones = {}) {
  const casa = config.casa && [0, config.casa.lat, config.casa.lon];
  const paradas = e.paradas.map(p => {
    const mia = ubicaciones[p.clave];
    const q = mia ? { ...p, lat: mia.lat, lon: mia.lon, confianza: "corregida", centro: false, minutos: mia.lat === p.lat && mia.lon === p.lon ? p.minutos : null } : p;
    let min = q.minutos, aprox = q.minutos_aprox;
    if (min == null && q.lat != null) {
      const recta = casa ? km(casa, [0, q.lat, q.lon]) : null;
      min = recta === null ? undefined : recta > 1100 || enBaleares(q) ? null : Math.round(recta * 1.35 / 72 * 60) + 5; aprox = true;
    }
    return [q.nombre, q.lat, q.lon, { ...q, minutos: q.lat == null ? undefined : min, aprox }];
  });
  const min = paradas.map(p => p[3]).filter(p => p.minutos !== undefined), porTierra = min.filter(p => p.minutos !== null).sort((a, b) => a.minutos - b.minutos);
  const horas = porTierra.length ? porTierra[0].minutos / 60 : min.length ? null : undefined;
  const lista = e.formato === "lista" && paradas.length > 1, d = duracion(e), r = e.ruta ?? {}, n = e.ninos ?? {}, edad = edadNinos(config), pronto = edad !== null && n.edad_minima > edad;
  const dias = d.horas && d.horas <= 10 ? `Unas ${num(d.horas)} h` : d.dias === .5 ? "Medio día" : d.dias ? `${num(d.dias)} ${d.dias === 1 ? "día" : "días"}` : "Duración sin indicar";
  const tipos = (paradas.length > 1 ? DE_VARIOS : PRINCIPAL).filter(t => e.tipos.includes(t));
  return {
    id: e.codigo, coleccion: e.coleccion, titulo: e.titulo, zona: zona(e.paradas), tipos: tipos.length ? tipos : ["naturaleza"], horas, aprox: !!porTierra[0]?.aprox,
    dura: lista ? `${paradas.length} sitios` : dias, cabe: encaja(horas, d.dias, lista), lista, ruta: lista ? "" : { senderismo: "a pie", bici: "bici" }[e.actividad] ?? "coche",
    dato: [r.km && `${num(r.km)} km`, r.desnivel && `${num(r.desnivel)} m de desnivel`, r.dificultad && `dificultad ${{ facil: "fácil", media: "media", dificil: "alta" }[r.dificultad] ?? r.dificultad}`, r.circular && "circular"].filter(Boolean).join(" · "),
    resumen: e.resumen ?? "", apto: pronto ? false : n.apto ?? null, ninos: [n.apto === false && "Mejor sin niños pequeños.", n.edad_minima && `A partir de ${n.edad_minima} años.${pronto ? ` Los vuestros tienen ${edad}: mejor más adelante.` : ""}`, n.motivo].filter(Boolean).join(" "), ninosVideo: n.fuente === "video",
    epoca: (t => t && t[0].toUpperCase() + t.slice(1))(unir((e.epoca ?? []).map(x => EPOCAS[x] ?? x))), avisos: e.avisos ?? [], autor: e.autor ?? "", enlace: e.enlace,
    joya: e.joya?.es === true, porque: e.joya?.motivo ?? "", agregada: e.agregada ?? "", nueva: esNueva(e.agregada, config),
    fecha: e.fecha_reel ? `${MESES[+e.fecha_reel.slice(5, 7) - 1]} de ${e.fecha_reel.slice(0, 4)}` : "", orden: e.fecha_reel ?? "", paradas, tambien: e.tambien ?? [], revisar: e.revisar ?? [],
  };
}
export const normal = t => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export const trayecto = h => h === undefined ? "Distancia por calcular" : h === null ? "En avión" : h < 1 ? `A ${Math.round(h * 60 / 5) * 5} min de casa` : (m => `A ${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""} de casa`)(Math.round(h * 60 / 5) * 5);
export function filtrar(lista, { tiempo = "", ganas = [], horas = 0, texto = "", ninos = false } = {}) {
  const palabras = normal(texto).split(/\s+/).filter(Boolean);
  return lista.filter(e => (!tiempo || e.cabe.includes(tiempo)) && (!ganas.length || ganas.some(g => e.tipos.includes(g)))
    && (!ninos || e.apto === true) && (!horas || (e.horas != null && e.horas <= horas))
    && (!palabras.length || (t => palabras.every(p => t.includes(p)))(normal([e.titulo, e.zona, e.resumen, ...e.tipos.map(k => TIPOS[k][0]), ...e.paradas.map(p => p[0])].join(" ")))));
}
export function km([, a, b], [, c, d]) {
  const r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}
export const cerca = (e, lista, maximo = 70) => lista.filter(o => o !== e)
  .map(o => [Math.min(...situadas(e).flatMap(p => situadas(o).map(q => km(p, q)))), o]).filter(([d]) => d <= maximo).sort((a, b) => a[0] - b[0]);
export function textoIA(elegidas, tiempo, todas, origen, edad = null) {
  return `Ayúdanos a preparar una escapada en familia, con niños${edad === null ? "" : ` de ${edad} años`}, saliendo de ${origen}.
Tiempo disponible: ${tiempo ? TIEMPOS[tiempo].toLowerCase() : "dinos cuánto hace falta"}.

${elegidas.length > 1 ? "Estamos dudando entre estas opciones, que guardamos de vídeos de Instagram:" : "Partimos de esta idea, que guardamos de un vídeo de Instagram:"}
${elegidas.map(e => `
- ${e.titulo} (${e.zona})
  ${e.lista ? "Sitios sueltos" : "Paradas"}: ${e.paradas.map(p => p[0]).join(e.lista ? ", " : " > ")}
  Trayecto en coche: ${trayecto(e.horas).toLowerCase()}. Duración orientativa: ${e.dura.toLowerCase()}.${e.ninos ? `\n  Niños: ${e.ninos}` : ""}${e.avisos.length ? `\n  Avisos: ${e.avisos.join(" ")}` : ""}${(c => c.length ? `\n  También guardado cerca: ${c.map(([, o]) => o.titulo).join("; ")}` : "")(cerca(e, todas).slice(0, 3))}`).join("\n")}

${elegidas.length > 1 ? "1. Recomiéndanos una y explica por qué.\n2. Prepara" : "1. Prepara"} un itinerario por días, con horarios realistas para niños.
${elegidas.length > 1 ? "3" : "2"}. Añade dónde comer y un plan B por si llueve.
${elegidas.length > 1 ? "4" : "3"}. Comprueba en fuentes actuales horarios, precios, reservas y cortes. El vídeo puede estar anticuado: di qué no has podido confirmar.`;
}
