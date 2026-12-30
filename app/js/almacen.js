// Copia local en este dispositivo (IndexedDB). Es prescindible: todo se recupera de GitHub.
let bd;
function abrir() {
  bd ??= new Promise((si, no) => {
    const p = indexedDB.open("mapa-escapadas", 1);
    p.onupgradeneeded = () => {
      p.result.createObjectStore("ajustes");
      p.result.createObjectStore("textos");
      p.result.createObjectStore("fotos");
      p.result.createObjectStore("pendientes", { keyPath: "id", autoIncrement: true });
    };
    p.onsuccess = () => si(p.result);
    p.onerror = () => { bd = null; no(p.error); };
  });
  return bd;
}
async function hacer(tienda, modo, f) {
  const t = (await abrir()).transaction(tienda, modo);
  const r = f(t.objectStore(tienda));
  return new Promise((si, no) => {
    t.oncomplete = () => si(r?.result);
    t.onerror = t.onabort = () => no(t.error);
  });
}
export const leer = (tienda, clave) => hacer(tienda, "readonly", s => s.get(clave));
export const guardar = (tienda, clave, valor) => hacer(tienda, "readwrite", s => s.put(valor, clave));
export const quitar = (tienda, clave) => hacer(tienda, "readwrite", s => s.delete(clave));
export const todos = tienda => hacer(tienda, "readonly", s => s.getAll());
export const claves = tienda => hacer(tienda, "readonly", s => s.getAllKeys());
export const agregar = (tienda, valor) => hacer(tienda, "readwrite", s => s.add(valor));
export const vaciar = tienda => hacer(tienda, "readwrite", s => s.clear());
