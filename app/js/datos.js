// Estado de la app: qué hay en GitHub, qué hay en este dispositivo y qué falta por enviar.
import * as almacen from "./almacen.js";
import { GitHub, ErrorGitHub } from "./github.js";
import { adaptar, aplicarOp } from "./logica.js";

export const estado = { conexion: null, arbol: {}, indice: [], config: {}, procesados: {}, marcas: {}, ubicaciones: {}, pendientes: [], escapadas: [], actualizado: null, sincronizando: false, error: "" };
const UBICACIONES = "mis-datos/comun/ubicaciones.json", deMarcas = p => `mis-datos/${p}/marcas.json`;
const oyentes = new Set();
export const alCambiar = f => oyentes.add(f);
const avisar = () => oyentes.forEach(f => f());
let api = null;

function recomponer() {
  const con = (ruta, base) => estado.pendientes.filter(o => o.ruta === ruta).reduce(aplicarOp, base ?? {});
  const ubicaciones = con(UBICACIONES, estado.ubicaciones), yo = estado.conexion?.persona;
  estado.todasMarcas = { ...estado.marcas, ...(yo && { [yo]: con(deMarcas(yo), estado.marcas[yo]) }) };
  estado.escapadas = estado.indice.map(e => adaptar(e, estado.config, ubicaciones));
}
export const misMarcas = id => estado.todasMarcas?.[estado.conexion?.persona]?.[id] ?? {};
/** Poco conocida: manda lo que digas tú; después, lo que diga otra persona; si nadie dice nada, lo que venga de Muse. */
export const esJoya = e => misMarcas(e.id).joya ?? Object.values(estado.todasMarcas ?? {}).map(m => m[e.id]?.joya).find(v => v !== undefined) ?? e.joya;
/** Nombres de las demás personas que han marcado una escapada. */
export const otros = (id, marca) => Object.entries(estado.todasMarcas ?? {}).filter(([p, m]) => p !== estado.conexion?.persona && m[id]?.[marca]).map(([p]) => p[0].toUpperCase() + p.slice(1));

export async function iniciar() {
  const conexion = await almacen.leer("ajustes", "conexion");
  if (conexion) {
    Object.assign(estado, await almacen.leer("ajustes", "copia") ?? {}, { conexion, pendientes: await almacen.todos("pendientes") });
    api = GitHub(conexion);
  }
  recomponer();
}
export async function conectar({ token, repo, persona }) {
  token = token.trim();
  repo = repo.trim().replace(/^https:\/\/github\.com\//, "").replace(/(\.git)?\/*$/, "");
  persona = persona.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!persona || persona === "comun") throw new Error("Escribe tu nombre, para separar tus marcas de las de los demás.");
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error("Escribe el repositorio como usuario/nombre.");
  if (!/^[\x21-\x7e]+$/.test(token)) throw new Error("Pega la clave completa, sin espacios.");
  const info = await GitHub({ token, repo }).info();
  if (!info.private) throw new Error("Ese repositorio es público. Hazlo privado antes de conectarlo.");
  if (!info.permissions?.push) throw new Error("La clave solo puede leer. Dale el permiso «Contents: Read and write».");
  const conexion = { token, repo, persona, rama: info.default_branch };
  await almacen.guardar("ajustes", "conexion", conexion);
  estado.conexion = conexion;
  api = GitHub(conexion);
  navigator.storage?.persist?.().catch(() => {});
  await sincronizar();
}
export async function desconectar() {
  for (const t of ["ajustes", "textos", "fotos", "pendientes"]) await almacen.vaciar(t);
  location.reload();
}

/* ---------- Lectura ---------- */
const enCurso = new Map();
function descargar(tienda, sha) {
  if (!enCurso.has(sha)) enCurso.set(sha, (async () => {
    const guardado = await almacen.leer(tienda, sha).catch(() => undefined);
    if (guardado !== undefined) return guardado;
    const bytes = await api.blob(sha), valor = tienda === "textos" ? new TextDecoder().decode(bytes) : bytes;
    await almacen.guardar(tienda, sha, valor).catch(() => {});
    return valor;
  })().finally(() => enCurso.delete(sha)));
  return enCurso.get(sha);
}
let otraVez = false;
export async function sincronizar() {
  if (!api) return;
  if (estado.sincronizando) { otraVez = true; return; }
  estado.sincronizando = true; avisar();
  try {
    await enviar();
    const arbol = await api.arbol();
    const json = async (ruta, previo) => {
      if (!arbol[ruta]) return undefined;
      try { return JSON.parse(await descargar("textos", arbol[ruta])); } catch (e) { if (e instanceof ErrorGitHub) throw e; return previo; }
    };
    const personas = Object.keys(arbol).map(r => r.match(/^mis-datos\/([a-z0-9-]+)\/marcas\.json$/)?.[1]).filter(Boolean);
    const [indice, config, procesados, ubicaciones, ...marcas] = await Promise.all([
      json("indice.json"), json("config.json", estado.config), json("procesados.json", estado.procesados), json(UBICACIONES, estado.ubicaciones),
      ...personas.map(p => json(deMarcas(p), estado.marcas[p]))]);
    Object.assign(estado, { arbol, indice: indice?.escapadas ?? estado.indice, config: config ?? {}, procesados: procesados ?? {}, ubicaciones: ubicaciones ?? {},
      marcas: Object.fromEntries(personas.map((p, i) => [p, marcas[i] ?? {}])), actualizado: Date.now(), error: "" });
    await guardarCopia();
    limpiar(arbol).catch(() => {});
  } catch (e) { estado.error = e.message; } finally {
    estado.sincronizando = false; recomponer(); avisar();
    if (otraVez) { otraVez = false; sincronizar(); }
  }
}
const guardarCopia = () => almacen.guardar("ajustes", "copia", Object.fromEntries(["arbol", "indice", "config", "procesados", "marcas", "ubicaciones", "actualizado"].map(k => [k, estado[k]])));
/** Borra de este dispositivo las versiones antiguas. En GitHub siguen estando. */
async function limpiar(arbol) {
  const vivas = new Set(Object.values(arbol));
  for (const t of ["textos", "fotos"]) for (const k of await almacen.claves(t)) if (!vivas.has(k)) await almacen.quitar(t, k);
}
const urls = new Map();
export async function foto(id, mini) {
  const sha = estado.arbol[mini ? `fotos/mini/${id}.jpg` : `fotos/${id}.jpg`];
  if (!sha) return null;
  if (!urls.has(sha)) urls.set(sha, URL.createObjectURL(new Blob([await descargar("fotos", sha)], { type: "image/jpeg" })));
  return urls.get(sha);
}
export async function errores() {
  const rutas = Object.keys(estado.arbol).filter(r => /^entrada\/errores\/.+\.motivo\.txt$/.test(r));
  return Promise.all(rutas.map(async r => ({ archivo: r.slice(16, -11), motivo: (await descargar("textos", estado.arbol[r]).catch(() => "Sin conexión")).trim() })));
}

/* ---------- Escritura: se guarda aquí y se envía en cuanto hay conexión ---------- */
async function anotar(ruta, clave, valor) {
  const op = { ruta, clave, valor };
  op.id = await almacen.agregar("pendientes", op);
  estado.pendientes.push(op);
  recomponer(); avisar(); sincronizar();
}
export const marcar = (id, valor) => anotar(deMarcas(estado.conexion.persona), id, valor);
export const ubicar = (clave, lat, lon) => anotar(UBICACIONES, clave, { lat: +lat.toFixed(5), lon: +lon.toFixed(5) });
export const guardarAviso = (id, valor) => anotar(`mis-datos/${estado.conexion.persona}/avisos.json`, id, valor);
async function enviar() {
  for (const ruta of new Set(estado.pendientes.map(o => o.ruta))) {
    const ops = estado.pendientes.filter(o => o.ruta === ruta);
    let datos;
    for (let i = 0; ; i++) {
      try {
        const actual = await api.archivo(ruta);
        datos = ops.reduce(aplicarOp, actual ? JSON.parse(new TextDecoder().decode(actual.bytes)) : {});
        await api.escribir(ruta, new TextEncoder().encode(JSON.stringify(datos, null, 2) + "\n"), ruta === UBICACIONES ? "Corregir ubicaciones" : ruta.endsWith("/avisos.json") ? "Cambiar los avisos" : "Guardar mis marcas", actual?.sha);
        break;
      } catch (e) {
        // Otro dispositivo ha escrito a la vez: se relee y se repite.
        if (![409, 422].includes(e.estado) || i === 3) throw e;
        await new Promise(r => setTimeout(r, 400 * 2 ** i));
      }
    }
    if (ruta === UBICACIONES) estado.ubicaciones = datos; else if (ruta.endsWith("/marcas.json")) estado.marcas[estado.conexion.persona] = datos;
    await guardarCopia();
    for (const o of ops) await almacen.quitar("pendientes", o.id);
    estado.pendientes = estado.pendientes.filter(o => !ops.includes(o));
  }
}
