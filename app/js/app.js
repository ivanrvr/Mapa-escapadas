import { crearMapa, icono } from "./mapa.js";
import { CASA, ESCAPADAS, ORIGEN } from "./ejemplos.js";
import { TIEMPOS, TIPOS, cerca, filtrar, textoIA, trayecto } from "./logica.js";
import { portada } from "./portadas.js";

const $ = s => document.querySelector(s), esc = t => String(t).replace(/[&<>"']/g, x => `&#${x.charCodeAt()};`);
const movil = matchMedia("(max-width:759px)");
const f = { tiempo: "", ganas: [], horas: 0, texto: "" };
const de = id => ESCAPADAS.find(e => e.id === id);
const guardado = (k, v) => { try { return v === undefined ? JSON.parse(localStorage.getItem("escapadas-" + k)) : localStorage.setItem("escapadas-" + k, JSON.stringify(v)); } catch { return null; } };
let plan = (guardado("plan") ?? []).filter(de), marcas = guardado("marcas") ?? {}, elegida = null, previa = null, destacada = 0, soloVistas = true;
const VER = "M8 5v14l11-7z", MAS = "M11 4h2v7h7v2h-7v7h-2v-7H4v-2h7z", OK = "M9 16.200l-4.2-4.2-1.8 1.800L9 19.8 21 7.8 19.2 6z", ATRAS = "M15.5 4l1.8 1.800L11 12l6.3 6.2-1.8 1.800L7.5 12z", CORAZON = "M12 21C5 15 2 11.5 2 8a5 5 0 0110-1.500A5 5 0 0122 8c0 3.5-3 7-10 13z", IA = "M12 2l2 7 7 3-7 3-2 7-2-7-7-3 7-3z", IR = "M12 2l9 9.5-1.5 1.500L13 6.500V22h-2V6.500L4.5 13 3 11.500z";

// --- Piezas
const etiquetas = e => e.tipos.map(t => `<span class="tipo" style="--c:${TIPOS[t][1]}">${icono(TIPOS[t][2], 15)}${TIPOS[t][0]}</span>`).join("");
const linea = e => `${trayecto(e.horas)} · ${e.dura}`;
const pasos = e => e.paradas.length > 1 ? `${e.ruta === "a pie" ? "Ruta a pie" : `Ruta en ${e.ruta}`}, ${e.paradas.length} paradas` : "";
const botonPlan = (e, texto) => { const si = plan.includes(e.id); return `<button class="plan" data-plan="${e.id}" aria-pressed="${si}" aria-label="${si ? "Quitar del plan" : "Añadir al plan"}: ${esc(e.titulo)}">${icono(si ? OK : MAS)}${texto ? `<span>${si ? "En el plan" : "Al plan"}</span>` : ""}</button>`; };
const grande = e => `<article class="cartel" data-id="${e.id}"><img src="${portada(e.escena)}" alt=""><button class="abrir" data-abrir="${e.id}"><small>${linea(e)}</small><b>${esc(e.titulo)}</b><span>${esc(e.zona)}</span></button>${botonPlan(e)}</article>`;
const ficha = e => `<article class="ficha" data-id="${e.id}"><img src="${portada(e.escena)}" alt="" loading="lazy"><button class="abrir" data-abrir="${e.id}"><b>${esc(e.titulo)}</b><span>${linea(e)}</span>${pasos(e) ? `<span class="pasos">${pasos(e)}</span>` : ""}</button><div class="tipos">${etiquetas(e)}</div>${botonPlan(e)}</article>`;

// --- Mapa
const m = crearMapa($("#mapa"), {
  casa: CASA, alElegir: id => abrir(id), alMover: () => { if (!elegida) lista(); },
  alSenalar: id => { m.senalar(id); document.querySelectorAll("#lista [data-id]").forEach(n => n.classList.toggle("senalada", n.dataset.id === id)); },
});
m.mapa.setView([43.05, -8.25], 8.5);
m.listo.catch(() => { $("#aviso-mapa").hidden = false; });

// --- Lista
function lista() {
  const todas = filtrar(ESCAPADAS, f), vistas = soloVistas ? todas.filter(m.ver) : todas, fuera = todas.length - vistas.length;
  const d = vistas.length ? vistas[destacada % vistas.length] : null, resto = vistas.filter(e => e !== d);
  $("#cuenta").textContent = !todas.length ? "Nada guardado con estos filtros" : !vistas.length ? "Nada en esta parte del mapa" : `${vistas.length} ${vistas.length === 1 ? "escapada" : "escapadas"}${soloVistas ? " en el mapa" : ""}`;
  $("#otra").hidden = vistas.length < 2;
  $("#lista").innerHTML = (d ? grande(d) : `<div class="vacio"><p>${todas.length ? "Mueve el mapa o salta a donde sí hay escapadas." : "Prueba con más tiempo, más distancia u otras ganas."}</p>${todas.length ? "" : `<button class="boton" id="limpiar">Quitar los filtros</button>`}</div>`)
    + resto.map(ficha).join("") + (fuera ? `<button class="fuera" id="fuera">Hay ${fuera} más fuera del mapa <b>Verlas</b></button>` : "");
}
function aplicar(encuadra = true) {
  document.querySelectorAll("[data-tiempo]").forEach(b => b.setAttribute("aria-pressed", b.dataset.tiempo === f.tiempo));
  document.querySelectorAll("[data-gana]").forEach(b => b.setAttribute("aria-pressed", f.ganas.includes(b.dataset.gana)));
  destacada = 0;
  const todas = filtrar(ESCAPADAS, f);
  if (elegida) cerrar(false);
  m.pintar(todas);
  if (encuadra && todas.length) m.encuadrarLista(todas);
  lista();
}

// --- Detalle
function abrir(id, foco = true) {
  const e = de(id);
  if (!e) return;
  if (!elegida) previa = { vista: m.posicion(), alto: $("#panel-lista").scrollTop, id };
  elegida = id;
  const n = cerca(e, ESCAPADAS), mia = marcas[id] ?? {};
  $("#detalle").innerHTML = `
    <header class="portada"><img src="${portada(e.escena)}" alt=""><button class="volver" id="volver">${icono(ATRAS)}<span>Volver</span></button>
      <div><p>${linea(e)}</p><h2 tabindex="-1">${esc(e.titulo)}</h2><p>${esc(e.zona)}</p></div></header>
    <div class="cuerpo">
      <div class="acciones"><button class="boton" data-video>${icono(VER)}Ver el vídeo</button><a class="boton claro" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${e.paradas[0][1]},${e.paradas[0][2]}">${icono(IR)}Cómo llegar</a>${botonPlan(e, true)}</div>
      <p class="entrada">${esc(e.resumen)}</p>
      <div class="tipos">${etiquetas(e)}${e.dato ? `<span class="dato">${esc(e.dato)}</span>` : ""}</div>
      ${e.paradas.length > 1 ? `<section><h3>${e.ruta === "a pie" ? "La ruta a pie" : `La ruta en ${e.ruta}`}</h3><ol class="paradas" style="--c:${TIPOS[e.tipos[0]][1]}">${e.paradas.map((p, i) => `<li><button data-ir="${i}">${esc(p[0])}</button></li>`).join("")}</ol></section>` : ""}
      ${e.ninos ? `<section class="consejo ninos"><h3>Con niños</h3><p>${esc(e.ninos)}</p></section>` : ""}
      ${e.epoca ? `<section><h3>Cuándo ir</h3><p>${esc(e.epoca)}</p></section>` : ""}
      ${e.avisos.length ? `<section class="consejo antes"><h3>Antes de salir</h3><ul>${e.avisos.map(a => `<li>${esc(a)}</li>`).join("")}</ul></section>` : ""}
      <div class="nuestras"><button data-marca="apetece" aria-pressed="${!!mia.apetece}">${icono(CORAZON)}Me apetece</button><button data-marca="fuimos" aria-pressed="${!!mia.fuimos}">${icono(OK)}Ya fuimos</button></div>
      ${n.length ? `<section><h3>Ya que estáis por allí</h3><div class="cercanas">${n.slice(0, 4).map(([k, o]) => `<button data-abrir="${o.id}" data-id="${o.id}"><img src="${portada(o.escena)}" alt=""><b>${esc(o.titulo)}</b><span>${k < 1 ? "Al lado" : `A ${Math.round(k)} km`}</span></button>`).join("")}</div></section>` : ""}
      <p class="origen">Del reel de @${esc(e.autor)}, ${esc(e.fecha)}. Compruébalo antes de ir.</p>
    </div>`;
  $("#panel").classList.add("en-detalle"); $("#detalle").hidden = false; $("#panel-lista").inert = true; $("#detalle").scrollTop = 0;
  if (movil.matches) hoja("media"); else plegar(false);
  m.elegir(id);
  m.encuadrar(e.paradas.map(p => [p[1], p[2]]), 10.5);
  if (foco) $("#detalle h2").focus({ preventScroll: true });
}
function cerrar(vuelve = true) {
  elegida = null; m.elegir(null); m.senalar(null);
  $("#panel").classList.remove("en-detalle"); $("#detalle").hidden = true; $("#panel-lista").inert = false;
  if (!vuelve || !previa) return;
  m.volver(previa.vista); $("#panel-lista").scrollTop = previa.alto;
  document.querySelector(`#lista [data-abrir="${previa.id}"]`)?.focus({ preventScroll: true });
}

// --- Plan
function pintarPlan() {
  guardado("plan", plan);
  $("#bandeja").hidden = !plan.length;
  $("#bandeja-fotos").innerHTML = plan.slice(0, 4).map(id => `<img src="${portada(de(id).escena)}" alt="">`).join("");
  $("#bandeja-texto").textContent = plan.length === 1 ? "1 en el plan" : `${plan.length} en el plan`;
  $("#preparar").textContent = plan.length === 1 ? "Preparar" : "Comparar";
  document.querySelectorAll("[data-plan]").forEach(b => { const si = plan.includes(b.dataset.plan); b.setAttribute("aria-pressed", si); b.innerHTML = icono(si ? OK : MAS) + (b.querySelector("span") ? `<span>${si ? "En el plan" : "Al plan"}</span>` : ""); b.setAttribute("aria-label", `${si ? "Quitar del plan" : "Añadir al plan"}: ${de(b.dataset.plan).titulo}`); });
}
function dialogo() {
  const es = plan.map(de);
  if (!es.length) return $("#ia").close();
  $("#ia-titulo").textContent = es.length === 1 ? "Preparar la escapada" : "¿Cuál elegimos?";
  $("#comparar").innerHTML = es.map(e => `<article><img src="${portada(e.escena)}" alt=""><h3>${esc(e.titulo)}</h3><dl><dt>Trayecto</dt><dd>${trayecto(e.horas)}</dd><dt>Duración</dt><dd>${esc(e.dura)}</dd><dt>Época</dt><dd>${esc(e.epoca)}</dd><dt>Niños</dt><dd>${esc(e.ninos ?? "El vídeo no lo dice")}</dd></dl><button data-plan="${e.id}" class="quitar" aria-label="Quitar ${esc(e.titulo)}">Quitar</button></article>`).join("");
  $("#texto-ia").value = textoIA(es, f.tiempo, ESCAPADAS, ORIGEN);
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

// --- Sucesos
$("#tiempos").innerHTML = Object.entries({ "": "Todo", ...TIEMPOS }).map(([k, t]) => `<button data-tiempo="${k}">${t}</button>`).join("");
$("#ganas").innerHTML = Object.entries(TIPOS).map(([k, [t, c, d]]) => `<button data-gana="${k}" style="--c:${c}">${icono(d, 18)}${t}</button>`).join("");
document.addEventListener("click", async ev => {
  const b = ev.target.closest("button"); if (!b) return; const d = b.dataset;
  if ("tiempo" in d) { f.tiempo = d.tiempo; aplicar(); }
  else if (d.gana) { f.ganas = f.ganas.includes(d.gana) ? f.ganas.filter(x => x !== d.gana) : [...f.ganas, d.gana]; aplicar(); }
  else if (d.plan) { plan = plan.includes(d.plan) ? plan.filter(x => x !== d.plan) : [...plan, d.plan]; pintarPlan(); if ($("#ia").open) dialogo(); }
  else if (d.abrir) abrir(d.abrir);
  else if (d.ir) { const p = de(elegida).paradas[d.ir]; m.encuadrar([[p[1], p[2]]], Math.max(10, m.mapa.getZoom())); m.parada(+d.ir); }
  else if (d.marca) { const o = marcas[elegida] ??= {}; o[d.marca] = !o[d.marca]; b.setAttribute("aria-pressed", o[d.marca]); guardado("marcas", marcas); }
  else if ("video" in d) avisar("En la app, este botón abre el reel en Instagram.");
  else if (d.vista) { if (elegida) cerrar(false); m.encuadrar({ cerca: [[42.15, -9.25], [43.75, -7.1]], norte: [[41, -9.3], [43.8, -4.5]], mundo: [[8, -86], [66, 141]] }[d.vista], 11); }
  else if (b.id === "volver") cerrar();
  else if (b.id === "otra") { destacada++; lista(); $("#panel-lista").scrollTo({ top: 0 }); }
  else if (b.id === "fuera") m.encuadrarLista(filtrar(ESCAPADAS, f));
  else if (b.id === "limpiar") { Object.assign(f, { tiempo: "", ganas: [], horas: 0, texto: "" }); $("#buscar").value = ""; $("#horas").value = "0"; aplicar(); }
  else if (b.id === "plegar") plegar(!document.body.classList.contains("plegado"));
  else if (b.id === "preparar") dialogo();
  else if (b.id === "vaciar") { plan = []; pintarPlan(); }
  else if (b.id === "cerrar-ia") $("#ia").close();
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
  if ($("#ia").open) return;
  if (e.key === "Escape" && elegida) cerrar();
  if ((e.key === "ArrowDown" || e.key === "ArrowUp") && e.target.closest?.("#lista")) {
    const l = [...document.querySelectorAll("#lista .abrir")], i = l.findIndex(x => x.closest("[data-id]").contains(e.target)), s = l[i + (e.key === "ArrowDown" ? 1 : -1)];
    if (s) { e.preventDefault(); s.focus(); }
  }
});
hoja("media"); m.encuadrar(movil.matches ? [[42.85, -9.1], [43.7, -7.6]] : [[42.15, -9.25], [43.75, -7.1]], 11, false); plan = plan.slice(0, 6); aplicar(false); pintarPlan();
window.escapadas = { m, abrir };
