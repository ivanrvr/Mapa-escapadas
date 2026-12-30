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
export const normal = t => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export const trayecto = h => h == null ? "En avión" : h < 1 ? `A ${Math.round(h * 60 / 5) * 5} min de casa` : (m => `A ${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""} de casa`)(Math.round(h * 60 / 5) * 5);
export function filtrar(lista, { tiempo = "", ganas = [], horas = 0, texto = "" } = {}) {
  const palabras = normal(texto).split(/\s+/).filter(Boolean);
  return lista.filter(e => (!tiempo || e.cabe.includes(tiempo)) && (!ganas.length || ganas.some(g => e.tipos.includes(g)))
    && (!horas || (e.horas != null && e.horas <= horas))
    && (!palabras.length || (t => palabras.every(p => t.includes(p)))(normal([e.titulo, e.zona, e.resumen, ...e.tipos.map(k => TIPOS[k][0]), ...e.paradas.map(p => p[0])].join(" ")))));
}
export function km([, a, b], [, c, d]) {
  const r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}
export const cerca = (e, lista, maximo = 70) => lista.filter(o => o !== e)
  .map(o => [Math.min(...e.paradas.flatMap(p => o.paradas.map(q => km(p, q)))), o]).filter(([d]) => d <= maximo).sort((a, b) => a[0] - b[0]);
export function textoIA(elegidas, tiempo, todas, origen) {
  return `Ayúdanos a preparar una escapada en familia, con niños, saliendo de ${origen}.
Tiempo disponible: ${tiempo ? TIEMPOS[tiempo].toLowerCase() : "dinos cuánto hace falta"}.

${elegidas.length > 1 ? "Estamos dudando entre estas opciones, que guardamos de vídeos de Instagram:" : "Partimos de esta idea, que guardamos de un vídeo de Instagram:"}
${elegidas.map(e => `
- ${e.titulo} (${e.zona})
  Paradas: ${e.paradas.map(p => p[0]).join(" > ")}
  ${trayecto(e.horas)}. Duración orientativa: ${e.dura.toLowerCase()}.${e.ninos ? `\n  Niños: ${e.ninos}` : ""}${e.avisos.length ? `\n  Avisos: ${e.avisos.join(" ")}` : ""}${(c => c.length ? `\n  También guardado cerca: ${c.map(([, o]) => o.titulo).join("; ")}` : "")(cerca(e, todas).slice(0, 3))}`).join("\n")}

${elegidas.length > 1 ? "1. Recomiéndanos una y explica por qué.\n2. Prepara" : "1. Prepara"} un itinerario por días, con horarios realistas para niños.
${elegidas.length > 1 ? "3" : "2"}. Añade dónde comer y un plan B por si llueve.
${elegidas.length > 1 ? "4" : "3"}. Comprueba en fuentes actuales horarios, precios, reservas y cortes. El vídeo puede estar anticuado: di qué no has podido confirmar.`;
}
