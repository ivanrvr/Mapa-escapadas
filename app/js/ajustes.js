// Conexión, ayuda y ubicaciones por revisar. Devuelve HTML; los sucesos los atiende app.js.
import { situacion } from "./avisos.js";
import { errores, estado, conectar, desconectar, marcar, misMarcas, sincronizar } from "./datos.js";

const REPO = "ivanrvr/Mapa-escapadas-datos";
export const esc = t => String(t ?? "").replace(/[&<>"']/g, x => `&#${x.charCodeAt()};`);
const $ = s => document.querySelector(s), externo = (u, t) => `<a href="${esc(u)}" target="_blank" rel="noopener">${t}</a>`;
const cabecera = (t, cierra = true) => `<header><h2 id="ajustes-titulo" tabindex="-1">${t}</h2>${cierra ? `<button class="cerrar" data-cerrar>Cerrar</button>` : ""}</header>`;

function pantallaConectar() {
  const instalada = matchMedia("(display-mode: standalone)").matches || navigator.standalone, iphone = /iPhone|iPad/.test(navigator.userAgent);
  return `${cabecera("Todos vuestros viajes guardados, en un mapa", false)}<p>Conéctalo una vez con tu repositorio privado y ya está.</p><ol class="guia">
    ${iphone && !instalada ? `<li><h3>Instálala en el iPhone</h3><p>En Safari, pulsa Compartir y «Añadir a pantalla de inicio». Ábrela desde el icono nuevo antes de seguir.</p></li>` : ""}
    <li><h3>Crea la clave</h3><p>Abre ${externo("https://github.com/settings/personal-access-tokens/new", "la página de claves de GitHub")} y rellena:</p>
      <ul><li><b>Expiration:</b> un año.</li><li><b>Repository access:</b> Only select repositories, y elige solo Mapa-escapadas-datos.</li><li><b>Permissions:</b> añade Contents con Read and write.</li></ul></li>
    <li><h3>Pégala aquí</h3><p>Se guarda solo en este dispositivo. No la envíes por chat.</p>
      <form id="conectar"><label>Tu nombre<input name="persona" autocomplete="given-name" required></label><label>Repositorio<input name="repo" value="${REPO}" autocapitalize="off" spellcheck="false" required></label>
      <label>Clave de GitHub<input name="token" type="password" autocomplete="off" placeholder="github_pat_…" required></label><p class="error" role="alert"></p><button class="boton">Conectar</button></form></li></ol>`;
}
export const porRevisar = () => {
  const vistos = new Map();
  for (const e of estado.escapadas) for (const p of e.paradas) if (p[3].confianza === "dudosa" && !vistos.has(p[3].clave)) vistos.set(p[3].clave, { ...p[3], de: e.titulo, id: e.id });
  const cerca = d => estado.escapadas.find(e => e.id === d.id)?.coleccion === "coruna" ? 0 : 1;
  return [...vistos.values()].sort((a, b) => cerca(a) - cerca(b));
};
const quitadas = () => estado.escapadas.filter(e => misMarcas(e.id).oculta);
const avisos = () => ({
  si: `<p>Este dispositivo te avisa cuando hay planes nuevos.</p><button class="boton claro" id="avisos-no">Desactivar los avisos</button>`,
  no: `<p>Recibe un aviso en este dispositivo cuando se añadan planes nuevos.</p><button class="boton claro" id="avisos-si">Activar los avisos</button>`,
  bloqueados: `<p>Los avisos están bloqueados. Permítelos en los ajustes del dispositivo, en las notificaciones de esta app, y vuelve aquí.</p>`,
  instalar: `<p>En el iPhone solo funcionan con la app instalada. En Safari, pulsa Compartir y «Añadir a pantalla de inicio»; después abre la app desde su icono y vuelve a Ajustes.</p>`,
  imposible: `<p>Este navegador no admite avisos. En el iPhone hace falta iOS 16.4 o posterior.</p>`,
})[situacion()];
function pantallaAjustes() {
  const { totales = {}, codigos = {} } = estado.procesados, n = Object.keys(codigos).length, total = (totales.total_coruna ?? 0) + (totales.total_travel ?? 0), dudas = porRevisar(), ocultas = quitadas();
  const cola = Object.keys(estado.arbol).filter(r => /^entrada\/[^/]+\.json$/.test(r) && !r.endsWith("estado.json")).length;
  return `${cabecera("Ajustes")}
    <p>${estado.escapadas.length} escapadas${total ? `. Muse ha revisado ${n} de ${total} vídeos${n < total && !cola ? `; ${total - n === 1 ? "el otro es nuevo o ya no está" : `los otros ${total - n} son nuevos o ya no están`} en Instagram` : ""}` : ""}.${cola ? ` Hay ${cola} vídeos esperando a que GitHub los procese.` : ""}${estado.pendientes.length ? ` ${estado.pendientes.length === 1 ? "Falta un cambio tuyo" : `Faltan ${estado.pendientes.length} cambios tuyos`} por enviar.` : ""}</p>
    ${total && n < total * .95 ? `<progress max="${total}" value="${Math.min(n, total)}" aria-label="Vídeos revisados"></progress>` : ""}
    <p class="error" role="alert">${esc(estado.error)}</p><button class="boton" id="actualizar">Buscar escapadas nuevas</button><div id="fallos"></div>
    <h3>Avisos</h3>${avisos()}
    <h3>Añadir escapadas</h3><p>Guarda vídeos en tus dos colecciones de Instagram y pega en Muse el texto que necesites.</p>
    <div class="fila"><button class="boton claro" data-muse="2-tanda">Copiar siguiente tanda</button><button class="boton claro" data-muse="3-semanal">Copiar revisión semanal</button></div>
    ${ocultas.length ? `<h3>Quitadas del mapa</h3><p>${ocultas.map(e => esc(e.titulo)).join(" · ")}</p><button class="boton claro" id="recuperar">Recuperarlas todas</button>` : ""}
    ${dudas.length ? `<details><summary>${dudas.length === 1 ? "Un sitio" : `${dudas.length} sitios`} sin punto en el mapa</summary><p>No tienes que hacer nada: sus escapadas funcionan igual y salen en la lista. Si conoces alguno, puedes marcar dónde está.</p>
      <ul class="dudas">${dudas.map(d => `<li><b>${esc(d.nombre)}</b><span>${esc([d.municipio, d.region].filter(Boolean).join(", ") || "El vídeo no dice dónde está")} · ${esc(d.de)}</span>
        ${(d.candidatos ?? []).slice(0, 3).map((c, i) => `<button data-candidato="${i}" data-clave="${esc(d.clave)}">Es ${esc(c.texto)}</button>`).join("")}
        <button data-colocar="${esc(d.clave)}">Colocarlo en el mapa</button><button data-abrir="${esc(d.id)}">Ver la ficha</button></li>`).join("")}</ul></details>` : ""}
    <h3>Conexión</h3><p>Entras como <b>${esc(estado.conexion.persona)}</b> en ${externo(`https://github.com/${estado.conexion.repo}`, esc(estado.conexion.repo))}. Si la clave caduca o pierdes el dispositivo, ${externo("https://github.com/settings/personal-access-tokens", "anúlala en GitHub")} y crea otra.</p>
    <button class="boton claro" id="desconectar">Desconectar este dispositivo</button>`;
}
// Se cargan antes de pulsar: Safari solo deja copiar justo al tocar el botón.
export const textos = {};
export function abrirAjustes() {
  const d = $("#ajustes");
  d.innerHTML = estado.conexion ? pantallaAjustes() : pantallaConectar();
  if (!d.open) d.showModal();
  $("#ajustes-titulo").focus();
  if (!estado.conexion) return;
  for (const n of ["formato", "2-tanda", "3-semanal"]) if (!textos[n]) fetch(`muse/${n}.txt`).then(r => r.ok && r.text()).then(t => { if (t) textos[n] = t; }).catch(() => {});
  errores().then(es => { if (es.length && $("#fallos")) $("#fallos").innerHTML = `<h3>${es.length === 1 ? "Un archivo no se ha podido" : `${es.length} archivos no se han podido`} procesar</h3><ul>${es.map(e => `<li><b>${esc(e.archivo)}</b>: ${esc(e.motivo)}</li>`).join("")}</ul>`; });
}
$("#ajustes").addEventListener("cancel", e => { if (!estado.conexion) e.preventDefault(); });
$("#ajustes").addEventListener("submit", async e => {
  e.preventDefault();
  const b = e.target.querySelector(".boton"), error = e.target.querySelector(".error");
  b.disabled = true; b.textContent = "Conectando…"; error.textContent = "";
  try { await conectar(Object.fromEntries(new FormData(e.target))); $("#ajustes").close(); } catch (x) { error.textContent = x.message; } finally { b.disabled = false; b.textContent = "Conectar"; }
});
$("#ajustes").addEventListener("click", async e => {
  if (e.target.id === "actualizar") { e.target.disabled = true; e.target.textContent = "Buscando…"; await sincronizar(); abrirAjustes(); }
  if (e.target.id === "recuperar") { for (const x of quitadas()) await marcar(x.id, { oculta: false }); abrirAjustes(); }
  if (e.target.id === "desconectar") {
    if (e.target.dataset.seguro) return desconectar();
    e.target.dataset.seguro = 1; e.target.textContent = estado.pendientes.length ? `Perderás ${estado.pendientes.length} cambios sin enviar. Pulsa otra vez` : "Pulsa otra vez para desconectar";
  }
});
