// Avisos en este dispositivo. Los envía GitHub al procesar vídeos nuevos (procesador/avisar.py).
import { estado, guardarAviso } from "./datos.js";
const leer = () => { try { return JSON.parse(localStorage.getItem("escapadas-avisos")); } catch { return null; } };
const a64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const instalada = () => matchMedia("(display-mode:standalone)").matches || navigator.standalone === true;
const enApple = () => /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
/** "si", "no", "bloqueados", "instalar" (iPhone, si no se abre desde su icono) o "imposible". */
export function situacion() {
  if (enApple() && !instalada()) return "instalar";
  if (!("serviceWorker" in navigator && "PushManager" in window && "Notification" in window)) return "imposible";
  if (Notification.permission === "denied") return "bloqueados";
  return leer()?.activo && Notification.permission === "granted" ? "si" : "no";
}
async function suscribir() {
  const id = leer()?.id ?? crypto.randomUUID(), sw = await navigator.serviceWorker.ready;
  await (await sw.pushManager.getSubscription())?.unsubscribe();
  const par = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const s = await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: await crypto.subtle.exportKey("raw", par.publicKey) });
  const { d: privada } = await crypto.subtle.exportKey("jwk", par.privateKey);
  await guardarAviso(id, { activo: true, endpoint: s.endpoint, p256dh: a64(s.getKey("p256dh")), auth: a64(s.getKey("auth")), privada, desde: new Date().toISOString() });
  localStorage.setItem("escapadas-avisos", JSON.stringify({ id, activo: true }));
}
/** Hay que llamarla justo al pulsar: el iPhone solo pregunta entonces. */
export async function activar() {
  if (await Notification.requestPermission() !== "granted") throw new Error("Sin tu permiso no se pueden enviar avisos.");
  await suscribir();
}
export async function desactivar() {
  const mio = leer();
  await (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.unsubscribe();
  if (mio) { await guardarAviso(mio.id, { activo: false, endpoint: null, p256dh: null, auth: null, privada: null }); localStorage.setItem("escapadas-avisos", JSON.stringify({ ...mio, activo: false })); }
}
/** El sistema a veces anula la suscripción. Si estaba activada, se renueva sola. */
export async function repasar() {
  if (!estado.conexion || situacion() !== "si") return;
  const sw = await navigator.serviceWorker.ready;
  if (!await sw.pushManager.getSubscription()) await suscribir();
}
