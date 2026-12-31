import { GEMA, crearMapa, icono } from "./mapa.js";
import { alCambiar, esJoya, estado, foto, iniciar, marcar, misMarcas, otros, sincronizar, ubicar } from "./datos.js";
import { abrirAjustes, esc, porRevisar, textos } from "./ajustes.js";
import { TIEMPOS, TIPOS, cerca, edadNinos, elDia, filtrar, situadas, textoIA, trayecto } from "./logica.js";
import { activar, desactivar, repasar } from "./avisos.js";
import { portada } from "./portadas.js";

const $ = s => document.querySelector(s);
const movil = matchMedia("(max-width:759px)");
const f = { tiempo: "", ganas: [], horas: 0, texto: "", ninos: false }, mias = { apetece: false, nuevas: false, joyas: false, recientes: false };
const de = id => estado.escapadas.find(e => e.id === id);
const guardado = (k, v) => { try { return v === undefined ? JSON.parse(localStorage.getItem("escapadas-" + k)) : localStorage.setItem("escapadas-" + k, JSON.stringify(v)); } catch { return null; } };
let plan = guardado("plan") ?? [], elegida = null, previa = null, destacada = 0, soloVistas = true;
const VER = "M8 5v14l11-7z", MAS = "M11 4h2v7h7v2h-7v7h-2v-7H4v-2h7z", OK = "M9 16.200l-4.2-4.2-1.8 1.800L9 19.8 21 7.8 19.2 6z", ATRAS = "M15.5 4l1.8 1.800L11 12l6.3 6.2-1.8 1.800L7.5 12z", CORAZON = "M12 21C5 15 2 11.5 2 8a5 5 0 0110-1.500A5 5 0 0122 8c0 3.5-3 7-10 13z", IA = "M12 2l2 7 7 3-7 3-2 7-2-7-7-3 7-3z", IR = "M12 2l9 9.5-1.5 1.500L13 6.500V22h-2V6.500L4.5 13 3 11.500z";

// --- Portadas: se piden al acercarse a la pantalla. Sin portada, un cartel ilustrado según el tipo.
const CARTEL = { naturaleza: "bosque", playa: "arcos", historia: "torre", atracciones: "acuario", restaurante: "tortilla", senderismo: "canon", bici: "sendabici", ciudad: "oporto", pueblo: "oporto", miradores: "acantilado", alojamiento: "picos" };
const imagen = (e, entera) => `<img data-foto="${e.id}"${entera ? " data-entera" : ""} alt="">`;
const vigia = new IntersectionObserver(l => l.forEach(({ isIntersecting: si, target: n }) => { if (si) { vigia.unobserve(n); ponerFoto(n); } }), { rootMargin: "300px" });
async function ponerFoto(n) {
  const id = n.dataset.foto, mini = await foto(id, true).catch(() => null);
  n.src = mini ?? portada(CARTEL[de(id)?.tipos[0]] ?? "bosque");
  if (mini && "entera" in n.dataset) foto(id).then(u => { if (u) n.src = u; }).catch(() => {});
}
const fotos = (raiz = document) => raiz.querySelectorAll("img[data-foto]:not([src])").forEach(n => vigia.observe(n));
const camino = e => e.aprox && e.horas ? trayecto(e.horas).replace(" de casa", " aprox.") : trayecto(e.horas);
const todasFiltradas = () => filtrar(estado.escapadas, f).filter(e => { const x = misMarcas(e.id); return !x.oculta && (!mias.apetece || x.apetece) && (!mias.nuevas || !x.fuimos) && (!mias.joyas || esJoya(e)) && (!mias.recientes || e.nueva); }).sort((a, b) => b.orden.localeCompare(a.orden));

// --- Piezas
const etiquetas = e => e.tipos.map(t => `<span class="tipo" style="--c:${TIPOS[t][1]}">${icono(TIPOS[t][2], 15)}${TIPOS[t][0]}</span>`).join("");
const sellos = e => (e.nueva ? `<span class="sello nueva">Nuevo</span>` : "") + (esJoya(e) ? `<span class="sello">${icono(GEMA, 15)}Poco conocido</span>` : "");
const linea = e => `${camino(e)} · ${e.dura}`;
const pasos = e => !e.lista && e.paradas.length > 1 ? `${e.ruta === "a pie" ? "Ruta a pie" : `Ruta en ${e.ruta}`}, ${e.paradas.length} paradas` : "";
const botonPlan = (e, texto) => { const si = plan.includes(e.id); return `<button class="plan" data-plan="${e.id}" aria-pressed="${si}" aria-label="${si ? "Quitar del plan" : "Añadir al plan"}: ${esc(e.titulo)}">${icono(si ? OK : MAS)}${texto ? `<span>${si ? "En el plan" : "Al plan"}</span>` : ""}</button>`; };
const grande = e => `<article class="cartel" data-id="${e.id}">${imagen(e, true)}<button class="abrir" data-abrir="${e.id}"><small>${linea(e)}</small><b>${esc(e.titulo)}</b><span>${esc(e.zona)}</span></button><div class="sellos">${sellos(e)}</div>${botonPlan(e)}</article>`;
const ficha = e => `<article class="ficha" data-id="${e.id}">${imagen(e)}<button class="abrir" data-abrir="${e.id}"><b>${esc(e.titulo)}</b><span>${linea(e)}</span>${pasos(e) ? `<span class="pasos">${pasos(e)}</span>` : ""}</button><div class="tipos">${sellos(e)}${etiquetas(e)}</div>${botonPlan(e)}</article>`;

// --- Mapa
const m = crearMapa($("#mapa"), { esJoya,
  alElegir: id => abrir(id), alMover: () => { if (!elegida) lista(); },
  alSenalar: id => { m.senalar(id); document.querySelectorAll("#lista [data-id]").forEach(n => n.classList.toggle("senalada", n.dataset.id === id)); },
});
m.mapa.setView([43.05, -8.25], 8.5);
m.listo.catch(() => { $("#aviso-mapa").hidden = false; });

// --- Lista
function lista() {
  const todas = todasFiltradas(), vistas = soloVistas ? [...todas.filter(m.ver), ...todas.filter(e => !situadas(e).length)] : todas, fuera = todas.length - vistas.length;
  const d = vistas.length ? vistas[destacada % vistas.length] : null, resto = vistas.filter(e => e !== d);
  $("#cuenta").textContent = !todas.length ? (estado.escapadas.length ? "Nada guardado con estos filtros" : estado.sincronizando ? "Cargando escapadas…" : "Aún no hay escapadas") : !vistas.length ? "Nada en esta parte del mapa" : `${vistas.length} ${vistas.length === 1 ? "escapada" : "escapadas"}`;
  $("#otra").hidden = vistas.length < 2;
  $("#lista").innerHTML = (d ? grande(d) : `<div class="vacio"><p>${!estado.escapadas.length ? "Aparecerán aquí en cuanto GitHub procese los vídeos." : todas.length ? "Mueve el mapa o salta a donde sí hay escapadas." : "Prueba con más tiempo, más distancia u otras ganas."}</p>${todas.length || !estado.escapadas.length ? "" : `<button class="boton" id="limpiar">Quitar los filtros</button>`}</div>`)
    + resto.map(ficha).join("") + (fuera ? `<button class="fuera" id="fuera">Hay ${fuera} más fuera del mapa <b>Verlas</b></button>` : "");
  fotos($("#lista"));
}
/** Las novedades se ven siempre, caigan donde caigan, salvo que se esté filtrando. */
function novedades() {
  const l = estado.escapadas.filter(e => e.nueva && !misMarcas(e.id).oculta).sort((a, b) => b.agregada.localeCompare(a.agregada) || b.orden.localeCompare(a.orden));
  $("[data-filtro=recientes]").hidden = !l.length && !mias.recientes;
  const libre = !f.tiempo && !f.ganas.length && !f.horas && !f.texto && !f.ninos && !Object.values(mias).some(Boolean);
  $("#novedades").hidden = !l.length || !libre;
  if ($("#novedades").hidden) return;
  const ultima = l.filter(e => e.agregada === l[0].agregada).length;
  $("#novedades p").textContent = `${ultima} ${ultima === 1 ? "añadido" : "añadidos"} ${elDia(l[0].agregada)}${l.length > ultima ? ` y ${l.length - ultima} de la semana anterior` : ""}`;
  $("#novedades div").innerHTML = l.map(e => `<button data-abrir="${e.id}" data-id="${e.id}">${imagen(e)}<b>${esc(e.titulo)}</b><span>${camino(e)}</span></button>`).join("");
  fotos($("#novedades"));
}
function aplicar(encuadra = true) {
  document.querySelectorAll("[data-tiempo]").forEach(b => b.setAttribute("aria-pressed", b.dataset.tiempo === f.tiempo));
  document.querySelectorAll("[data-gana]").forEach(b => b.setAttribute("aria-pressed", f.ganas.includes(b.dataset.gana)));
  document.querySelectorAll("[data-filtro]").forEach(b => b.setAttribute("aria-pressed", b.dataset.filtro === "ninos" ? f.ninos : mias[b.dataset.filtro]));
  destacada = 0;
  const todas = todasFiltradas();
  if (elegida) cerrar(false);
  m.pintar(todas);
  if (encuadra && todas.length) m.encuadrarLista(todas);
  novedades(); lista();
}

// --- Detalle
function abrir(id, foco = true) {
  const e = de(id);
  if (!e) return;
  if (!elegida) previa = { vista: m.posicion(), alto: $("#panel-lista").scrollTop, id };
  elegida = id;
  const n = cerca(e, estado.escapadas), mia = misMarcas(id), s = situadas(e), tambien = otros(id, "apetece"), p0 = s[0] ?? e.paradas[0], hermanas = e.tambien.map(de).filter(Boolean);
  const destino = p0 && (p0[1] != null && ["alta", "corregida"].includes(p0[3].confianza) ? `${p0[1]},${p0[2]}` : [p0[0], p0[3].municipio, p0[3].region, p0[3].pais].filter(Boolean).join(", "));
  $("#detalle").innerHTML = `
    <header class="portada">${imagen(e, true)}<button class="volver" id="volver">${icono(ATRAS)}<span>Volver</span></button></header>
    <div class="rotulo"><p>${linea(e)}</p><h2 tabindex="-1">${esc(e.titulo)}</h2><p>${esc(e.zona)}</p></div>
    <div class="cuerpo">
      <div class="acciones"><a class="boton" target="_blank" rel="noopener" href="${esc(e.enlace)}">${icono(VER)}Ver el vídeo</a>${destino ? `<a class="boton claro" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destino)}">${icono(IR)}Cómo llegar</a>` : ""}${botonPlan(e, true)}</div>
      <p class="entrada">${esc(e.resumen)}</p>
      <div class="tipos">${sellos(e)}${etiquetas(e)}${e.dato ? `<span class="dato">${esc(e.dato)}</span>` : ""}</div>
      ${e.paradas.length > 1 ? `<section><h3>${e.lista ? "Los sitios" : e.ruta === "a pie" ? "La ruta a pie" : `La ruta en ${e.ruta}`}</h3><ol class="paradas${e.lista ? " sueltos" : ""}" style="--c:${TIPOS[e.tipos[0]][1]}">${e.paradas.map((p, i) => `<li><button data-ir="${i}"><span>${esc(p[0])}${nota(p)}</span></button></li>`).join("")}</ol></section>` : ""}
      ${esJoya(e) ? `<section class="consejo joya"><h3>Poco conocido</h3><p>${esc(e.joya && e.porque || "Lo habéis marcado vosotros.")}</p></section>` : ""}
      ${e.ninos ? `<section class="consejo ninos"><h3>Con niños</h3><p>${esc(e.ninos)}${e.ninosVideo ? "" : " <small>Estimado: el vídeo no lo dice.</small>"}</p></section>` : ""}
      ${e.epoca ? `<section><h3>Cuándo ir</h3><p>${esc(e.epoca)}</p></section>` : ""}
      ${e.avisos.length ? `<section class="consejo antes"><h3>Antes de salir</h3><ul>${e.avisos.map(a => `<li>${esc(a)}</li>`).join("")}</ul></section>` : ""}
      ${["a pie", "bici"].includes(e.ruta) ? `<p><a target="_blank" rel="noopener" href="https://www.google.com/search?q=${encodeURIComponent(`site:wikiloc.com ${e.titulo}`)}">Buscar el recorrido en Wikiloc</a></p>` : ""}
      <div class="nuestras"><button data-marca="apetece" aria-pressed="${!!mia.apetece}">${icono(CORAZON)}Me apetece</button><button data-marca="fuimos" aria-pressed="${!!mia.fuimos}">${icono(OK)}Ya fuimos</button><button data-joya aria-pressed="${!!esJoya(e)}">${icono(GEMA)}Poco conocido</button></div>
      ${tambien.length ? `<p class="coincide">${icono(CORAZON, 18)} A ${esc(tambien.join(" y "))} también le apetece.</p>` : ""}
      <label class="notas">Vuestras notas<textarea id="nota" rows="2" maxlength="2000" placeholder="Dónde aparcar, qué repetiríais…">${esc(mia.nota)}</textarea></label>
      ${n.length ? `<section><h3>Ya que estáis por allí</h3><div class="cercanas">${n.slice(0, 4).map(([k, o]) => `<button data-abrir="${o.id}" data-id="${o.id}">${imagen(o)}<b>${esc(o.titulo)}</b><span>${k < 1 ? "Al lado" : `A ${Math.round(k)} km`}</span></button>`).join("")}</div></section>` : ""}
      ${hermanas.length ? `<section><h3>Otro vídeo del mismo sitio</h3>${hermanas.map(o => `<button class="enlace" data-abrir="${o.id}">${esc(o.titulo)}</button>`).join("")}</section>` : ""}
      <p class="origen">Del reel de @${esc(e.autor)}${e.fecha ? `, ${esc(e.fecha)}` : ""}. Compruébalo antes de ir.</p><button class="enlace" data-ocultar>No me interesa: quitarla del mapa</button>
    </div>`;
  fotos($("#detalle"));
  $("#panel").classList.add("en-detalle"); $("#detalle").hidden = false; $("#panel-lista").inert = true; $("#detalle").scrollTop = 0;
  if (movil.matches) hoja("media"); else plegar(false);
  m.elegir(id);
  m.encuadrar(s.map(p => [p[1], p[2]]), s.length > 1 ? 14 : 11);
  if (foco) $("#detalle h2").focus({ preventScroll: true });
}
function cerrar(vuelve = true) {
  elegida = null; m.elegir(null); m.senalar(null);
  $("#panel").classList.remove("en-detalle"); $("#detalle").hidden = true; $("#panel-lista").inert = false;
  if (!vuelve || !previa) return;
  m.volver(previa.vista); $("#panel-lista").scrollTop = previa.alto;
  document.querySelector(`#lista [data-abrir="${previa.id}"]`)?.focus({ preventScroll: true });
}

const nota = p => { const { nota: n, confianza: c, centro } = p[3]; return (n ? `<small>${esc(n)}</small>` : "") + (c === "dudosa" ? "<small>Sin colocar en el mapa</small>" : centro ? "<small>Punto en el centro del municipio</small>" : ["aproximada", "pendiente"].includes(c) && p[1] != null ? "<small>Ubicación aproximada</small>" : ""); };

// --- Plan
function pintarPlan() {
  plan = plan.filter(de); guardado("plan", plan);
  $("#bandeja").hidden = !plan.length;
  $("#bandeja-fotos").innerHTML = plan.slice(0, 4).map(id => imagen(de(id))).join(""); fotos($("#bandeja"));
  $("#bandeja-texto").textContent = plan.length === 1 ? "1 en el plan" : `${plan.length} en el plan`;
  $("#preparar").textContent = plan.length === 1 ? "Preparar" : "Comparar";
  document.querySelectorAll("[data-plan]").forEach(b => { const si = plan.includes(b.dataset.plan); b.setAttribute("aria-pressed", si); b.innerHTML = icono(si ? OK : MAS) + (b.querySelector("span") ? `<span>${si ? "En el plan" : "Al plan"}</span>` : ""); b.setAttribute("aria-label", `${si ? "Quitar del plan" : "Añadir al plan"}: ${de(b.dataset.plan).titulo}`); });
}
function dialogo() {
  const es = plan.map(de);
  if (!es.length) return $("#ia").close();
  $("#ia-titulo").textContent = es.length === 1 ? "Preparar la escapada" : "¿Cuál elegimos?";
  $("#comparar").innerHTML = es.map(e => `<article>${imagen(e)}<h3>${esc(e.titulo)}</h3><dl><dt>Trayecto</dt><dd>${camino(e)}</dd><dt>Duración</dt><dd>${esc(e.dura)}</dd><dt>Época</dt><dd>${esc(e.epoca || "Sin indicar")}</dd><dt>Niños</dt><dd>${esc(e.ninos || "Sin indicar")}</dd></dl><button data-plan="${e.id}" class="quitar" aria-label="Quitar ${esc(e.titulo)}">Quitar</button></article>`).join("");
  $("#texto-ia").value = textoIA(es, f.tiempo, estado.escapadas, estado.config.casa?.nombre ?? "casa", edadNinos(estado.config));
  fotos($("#comparar"));
  if (!$("#ia").open) $("#ia").showModal();
}
let reloj;
function avisar(t) { const a = $("#aviso"); a.textContent = t; a.classList.add("ver"); clearTimeout(reloj); reloj = setTimeout(() => a.classList.remove("ver"), 3200); }

// --- Panel: plegar en ordenador, arrastrar en móvil
function plegar(si) { document.body.classList.toggle("plegado", si); $("#plegar").setAttribute("aria-expanded", !si); $("#plegar").setAttribute("aria-label", si ? "Mostrar la lista" : "Ver el mapa entero"); setTimeout(() => m.mapa.invalidateSize({ pan: false }), 260); }
const ALTOS = { baja: () => 132, media: () => innerHeight * .5, alta: () => innerHeight - 118 };
let postura = "media";
function hoja(p) { postura = p; const h = ALTOS[p](); $("#panel").style.setProperty("--alto", h + "px"); m.margen(movil.matches ? Math.min(h, innerHeight * .5) : 0); $("#asa").setAttribute("aria-label", p === "alta" ? "Bajar la lista" : "Subir la lista"); if (!elegida && $("#lista").children.length) lista(); }
{
  const asa = $("#asa"), panel = $("#panel"); let y0 = 0, h0 = 0, movido = false;
  asa.addEventListener("pointerdown", e => { y0 = e.clientY; h0 = panel.offsetHeight; movido = false; asa.setPointerCapture(e.pointerId); panel.classList.add("arrastra"); });
  asa.addEventListener("pointermove", e => { if (!panel.classList.contains("arrastra")) return; const d = y0 - e.clientY; if (Math.abs(d) > 5) movido = true; panel.style.setProperty("--alto", Math.max(110, Math.min(innerHeight - 100, h0 + d)) + "px"); });
  const suelta = () => { if (!panel.classList.contains("arrastra")) return; panel.classList.remove("arrastra"); if (!movido) return; const h = panel.offsetHeight; hoja(Object.keys(ALTOS).sort((a, b) => Math.abs(ALTOS[a]() - h) - Math.abs(ALTOS[b]() - h))[0]); };
  asa.addEventListener("pointerup", suelta); asa.addEventListener("pointercancel", suelta);
  asa.addEventListener("click", () => { if (movido) { movido = false; return; } hoja({ baja: "media", media: "alta", alta: "baja" }[postura]); });
  const cambia = () => { hoja(movil.matches ? "media" : postura); m.mapa.invalidateSize({ pan: false }); };
  movil.addEventListener("change", cambia); addEventListener("resize", () => movil.matches && hoja(postura));
}

// --- Colocar a mano un sitio dudoso
let colocando = null;
function colocar(clave) {
  const p = porRevisar().find(x => x.clave === clave);
  colocando = clave; $("#ajustes").close(); if (elegida) cerrar(false);
  document.body.classList.add("colocando"); $("#mira").hidden = false;
  $("#mira p").textContent = `Mueve el mapa hasta ${p.nombre}`;
  setTimeout(() => { m.mapa.invalidateSize({ pan: false }); const c = p.candidatos?.[0]; if (c) m.mapa.setView([c.lat, c.lon], 11, { animate: false }); }, 280);
}

// --- Sucesos
$("#tiempos").innerHTML = Object.entries({ "": "Todo", ...TIEMPOS }).map(([k, t]) => `<button data-tiempo="${k}">${t}</button>`).join("");
$("#ganas").innerHTML = Object.entries(TIPOS).map(([k, [t, c, d]]) => `<button data-gana="${k}" style="--c:${c}">${icono(d, 18)}${t}</button>`).join("");
document.addEventListener("click", async ev => {
  const b = ev.target.closest("button"); if (!b) return; const d = b.dataset;
  if ("tiempo" in d) { f.tiempo = d.tiempo; aplicar(); }
  else if (d.gana) { f.ganas = f.ganas.includes(d.gana) ? f.ganas.filter(x => x !== d.gana) : [...f.ganas, d.gana]; aplicar(); }
  else if (d.plan) { plan = plan.includes(d.plan) ? plan.filter(x => x !== d.plan) : [...plan, d.plan]; pintarPlan(); if ($("#ia").open) dialogo(); }
  else if (d.abrir) { $("#ajustes").close(); abrir(d.abrir); }
  else if (d.ir) { const p = de(elegida).paradas[d.ir]; if (p[1] == null) return avisar("Este sitio aún no está en el mapa. Colócalo desde Ajustes."); m.encuadrar([[p[1], p[2]]], Math.max(12, m.mapa.getZoom())); m.parada(+d.ir); }
  else if (d.marca) { const v = !misMarcas(elegida)[d.marca]; b.setAttribute("aria-pressed", v); marcar(elegida, { [d.marca]: v }); }
  else if ("joya" in d) { const v = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", v); marcar(elegida, { joya: v }); avisar(v ? "Marcado como poco conocido." : "Ya no sale como poco conocido."); }
  else if (d.filtro) { if (d.filtro === "ninos") f.ninos = !f.ninos; else mias[d.filtro] = !mias[d.filtro]; aplicar(d.filtro === "recientes" && mias.recientes); }
  else if (b.id === "avisos-si" || b.id === "avisos-no") {
    const si = b.id === "avisos-si"; b.disabled = true;
    try { await (si ? activar() : desactivar()); avisar(si ? "Activados. En un par de minutos llegará uno de prueba." : "Avisos desactivados."); } catch (e) { avisar(e.message || "No se ha podido. Inténtalo otra vez."); }
    abrirAjustes();
  }
  else if (b.id === "ver-novedades") { mias.recientes = true; aplicar(); }
  else if ("ocultar" in d) { marcar(elegida, { oculta: true }); aplicar(false); avisar("Quitada del mapa."); }
  else if (d.muse) { const t = textos[d.muse], fm = textos.formato; if (!t || !fm) return avisar("El texto aún no ha cargado. Prueba en unos segundos."); try { await navigator.clipboard.writeText(`${t}\n${fm}`); avisar("Copiado. Pégalo en Muse."); } catch { avisar("No he podido copiarlo. Inténtalo otra vez."); } }
  else if (d.candidato) { const c = porRevisar().find(x => x.clave === d.clave).candidatos[d.candidato]; await ubicar(d.clave, c.lat, c.lon); abrirAjustes(); }
  else if (d.colocar) colocar(d.colocar)
  else if (d.vista) { if (elegida) cerrar(false); m.encuadrar({ cerca: [[42.15, -9.25], [43.75, -7.1]], norte: [[41, -9.3], [43.8, -4.5]], mundo: [[8, -86], [66, 141]] }[d.vista], 11); }
  else if (b.id === "volver") cerrar();
  else if (b.id === "otra") { destacada++; lista(); $("#panel-lista").scrollTo({ top: 0 }); }
  else if (b.id === "fuera") m.encuadrarLista(todasFiltradas());
  else if (b.id === "limpiar") { Object.assign(f, { tiempo: "", ganas: [], horas: 0, texto: "", ninos: false }); for (const k in mias) mias[k] = false; $("#buscar").value = ""; $("#horas").value = "0"; aplicar(); }
  else if (b.id === "plegar") plegar(!document.body.classList.contains("plegado"));
  else if (b.id === "preparar") dialogo();
  else if (b.id === "vaciar") { plan = []; pintarPlan(); }
  else if ("cerrar" in d) b.closest("dialog").close();
  else if (b.id === "abrir-ajustes") abrirAjustes();
  else if (b.id === "fondo") { const si = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", si); m.ponerFondo(si ? "topo" : "mapa"); }
  else if (b.id === "mira-no" || b.id === "mira-si") { if (b.id === "mira-si") { const c = m.mapa.getCenter(); await ubicar(colocando, c.lat, c.lng); avisar("Guardado. Así queda para siempre."); } colocando = null; $("#mira").hidden = true; document.body.classList.remove("colocando"); aplicar(false); if (porRevisar().length) abrirAjustes(); }
  else if (b.id === "copiar") { const t = $("#texto-ia"); try { await navigator.clipboard.writeText(t.value); avisar("Copiado. Pégalo en Claude, Muse o ChatGPT."); $("#ia").close(); } catch { t.focus(); t.select(); $("#copia-manual").hidden = false; } }
});
$("#buscar").addEventListener("input", e => { f.texto = e.target.value; aplicar(); });
$("#horas").addEventListener("change", e => { f.horas = +e.target.value; aplicar(); });
$("#solo-vistas").addEventListener("change", e => { soloVistas = e.target.checked; lista(); });
for (const [entra, sale] of [["mouseover", "mouseout"], ["focusin", "focusout"]]) {
  $("#panel").addEventListener(entra, e => { const n = e.target.closest("[data-id]"), p = e.target.closest("[data-ir]"); if (n && n.dataset.id !== elegida) m.senalar(n.dataset.id); if (p) m.parada(+p.dataset.ir); });
  $("#panel").addEventListener(sale, e => { if (e.target.closest("[data-id]")) m.senalar(null); if (e.target.closest("[data-ir]")) m.parada(-1); });
}
document.addEventListener("keydown", e => {
  if (document.querySelector("dialog[open]") || colocando) return;
  if (e.key === "Escape" && elegida) cerrar();
  if ((e.key === "ArrowDown" || e.key === "ArrowUp") && e.target.closest?.("#lista")) {
    const l = [...document.querySelectorAll("#lista .abrir")], i = l.findIndex(x => x.closest("[data-id]").contains(e.target)), s = l[i + (e.key === "ArrowDown" ? 1 : -1)];
    if (s) { e.preventDefault(); s.focus(); }
  }
});
hoja("media"); m.encuadrar(movil.matches ? [[42.85, -9.1], [43.7, -7.6]] : [[42.15, -9.25], [43.75, -7.1]], 11, false); 
$("#detalle").addEventListener("change", e => { if (e.target.id === "nota") marcar(elegida, { nota: e.target.value.trim() }); });

// --- Datos
let firma = "", casa = "";
function refrescar() {
  $("#punto-ajustes").hidden = !estado.error;
  const c = estado.config.casa, k = JSON.stringify(c ?? null);
  if (k !== casa) { casa = k; m.ponerCasa(c && [c.lat, c.lon]); }
  // Solo se repinta si han cambiado los datos, para no mover lo que se está mirando.
  const nueva = JSON.stringify([estado.escapadas, estado.todasMarcas]);
  if (nueva === firma && estado.escapadas.length) return;
  firma = nueva;
  const todas = todasFiltradas();
  m.pintar(todas); novedades(); lista(); pintarPlan();
}
alCambiar(refrescar);
await iniciar().catch(() => {});
aplicar(false); refrescar();
if (estado.conexion) sincronizar(); else abrirAjustes();
addEventListener("online", sincronizar);
document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - (estado.actualizado ?? 0) > 3e5) sincronizar(); });
if ("serviceWorker" in navigator) { navigator.serviceWorker.register("sw.js").catch(() => {}); navigator.serviceWorker.addEventListener("message", e => { if (e.data === "sincronizar") sincronizar(); }); repasar().catch(() => {}); }
