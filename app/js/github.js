// Lectura y escritura del repositorio privado con la API de GitHub.

export class ErrorGitHub extends Error {
  constructor(mensaje, estado) { super(mensaje); this.estado = estado; }
}
const MENSAJES = {
  401: "GitHub no acepta la clave. Puede haber caducado: crea otra en Ajustes.",
  403: "GitHub ha rechazado la petición. Revisa los permisos de la clave o espera unos minutos.",
  404: "No encuentro el repositorio, o la clave no tiene acceso a él.",
  429: "Demasiadas peticiones seguidas. Espera unos minutos.",
};
const b64 = bytes => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const desdeB64 = t => Uint8Array.from(atob(t.replace(/\s/g, "")), c => c.charCodeAt(0));

export function GitHub({ token, repo, rama = "main" }) {
  const base = `https://api.github.com/repos/${repo}`;
  async function pedir(ruta, { tipo = "application/vnd.github+json", ...opciones } = {}) {
    let r;
    try {
      r = await fetch(base + ruta, {
        cache: "no-store", ...opciones,
        headers: { Authorization: `Bearer ${token}`, Accept: tipo, "X-GitHub-Api-Version": "2022-11-28" },
      });
    } catch {
      throw new ErrorGitHub("Sin conexión con GitHub.", 0);
    }
    if (!r.ok) throw new ErrorGitHub(MENSAJES[r.status] ?? `GitHub ha respondido con un error (${r.status}).`, r.status);
    return r;
  }
  const deRuta = ruta => `/contents/${ruta.split("/").map(encodeURIComponent).join("/")}`;
  return {
    info: async () => (await pedir("")).json(),
    /** Todos los archivos con su huella: { ruta: sha }. */
    async arbol() {
      const a = await (await pedir(`/git/trees/${encodeURIComponent(rama)}?recursive=1`)).json();
      if (a.truncated) throw new ErrorGitHub("El repositorio tiene demasiados archivos para leerlo de una vez.", 0);
      return Object.fromEntries(a.tree.filter(x => x.type === "blob").map(x => [x.path, x.sha]));
    },
    blob: async sha => (await pedir(`/git/blobs/${sha}`, { tipo: "application/vnd.github.raw+json" })).arrayBuffer(),
    /** Versión actual de un archivo pequeño, o null si no existe. */
    async archivo(ruta) {
      try {
        const a = await (await pedir(`${deRuta(ruta)}?ref=${encodeURIComponent(rama)}`)).json();
        return { sha: a.sha, bytes: desdeB64(a.content) };
      } catch (e) {
        if (e.estado === 404) return null;
        throw e;
      }
    },
    async escribir(ruta, bytes, mensaje, sha) {
      const r = await pedir(deRuta(ruta), {
        method: "PUT", body: JSON.stringify({ message: mensaje, content: b64(bytes), branch: rama, ...(sha && { sha }) }),
      });
      return (await r.json()).content.sha;
    },
  };
}
