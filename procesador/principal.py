"""Recorre entrada/, publica lo válido, aparta lo que falla y sitúa los lugares.

Una entrada solo se borra cuando su resultado ya está escrito. Si el proceso se
interrumpe, la siguiente ejecución continúa. Nunca toca mis-datos/.
"""
from datetime import date
from pathlib import Path

from . import distancias, fotos, indice, situar
from .formato import CODIGO, EntradaInvalida, escribir, escribir_bytes, leer, leer_objeto
from .red import Cliente
from .validar import validar

SUFIJOS_FOTO = (".foto.txt", ".jpg.b64", ".jpg", ".jpeg", ".png", ".webp")


def _codigo_foto(ruta):
    return next((ruta.name[:-len(s)] for s in SUFIJOS_FOTO if ruta.name.lower().endswith(s)), None)


class _Tanda:
    def __init__(self, base):
        self.base, self.entrada, self.errores = base, base / "entrada", base / "entrada" / "errores"
        self.cuenta = {"escapadas": 0, "fotos": 0, "descartadas": 0, "errores": 0, "eliminadas": 0}
        self.nuevas = []
        previo = leer_objeto(base / "procesados.json")
        self.totales = previo.get("totales") if isinstance(previo.get("totales"), dict) else {}
        self.codigos = dict(previo["codigos"]) if isinstance(previo.get("codigos"), dict) else {}

    def apartar(self, ruta, motivo):
        self.cuenta["errores"] += 1
        self.errores.mkdir(parents=True, exist_ok=True)
        escribir_bytes(self.errores / f"{ruta.name}.motivo.txt", f"{motivo}\n".encode())
        ruta.replace(self.errores / ruta.name)

    def limpiar_error(self, *nombres):
        for n in nombres:
            for r in (self.errores / n, self.errores / f"{n}.motivo.txt"):
                r.unlink(missing_ok=True)

    def eliminar(self):
        """Borra lo que se ha eliminado en la app. El código queda apuntado para que no vuelva a entrar."""
        for ruta in sorted((self.base / "mis-datos").glob("*/*.json")):
            c = ruta.stem
            if not CODIGO.match(c) or leer_objeto(ruta).get("eliminada") is not True:
                continue
            destino = self.base / "escapadas" / f"{c}.json"
            self.cuenta["eliminadas"] += destino.exists()
            for r in (destino, self.base / "fotos" / f"{c}.jpg", self.base / "fotos" / "mini" / f"{c}.jpg",
                      self.entrada / f"{c}.json", *(self.entrada / f"{c}{s}" for s in SUFIJOS_FOTO)):
                r.unlink(missing_ok=True)
            self.limpiar_error(f"{c}.json", *(c + s for s in SUFIJOS_FOTO))
            self.codigos[c] = "eliminada"

    def escapada(self, ruta):
        c = ruta.stem
        try:
            datos = leer(ruta)
        except (ValueError, UnicodeDecodeError) as e:
            raise EntradaInvalida(f"No es un JSON válido: {e}") from None
        e = validar(datos, c)
        destino = self.base / "escapadas" / ruta.name
        if not e["es_viaje"]:
            # Un descarte nunca borra algo que ya está en el mapa.
            if not destino.exists():
                self.codigos[c] = "no_viaje"
                self.cuenta["descartadas"] += 1
        else:
            e["agregada"] = leer_objeto(destino).get("agregada") or date.today().isoformat()
            if not destino.exists():
                self.nuevas.append(c)
            escribir(destino, e)
            self.codigos[c] = "viaje"
            self.cuenta["escapadas"] += 1
        ruta.unlink()
        self.limpiar_error(ruta.name)

    def foto(self, ruta, c):
        if not CODIGO.match(c):
            raise EntradaInvalida("El nombre de la foto no es un código válido.")
        if not (self.base / "escapadas" / f"{c}.json").exists():
            if self.codigos.get(c) in ("no_viaje", "eliminada"):
                ruta.unlink()
            return  # La escapada puede llegar después: la foto espera.
        es_texto = ruta.name.lower().endswith((".txt", ".b64"))
        grande, mini = fotos.preparar(fotos.desde_base64(ruta.read_text(errors="replace")) if es_texto else ruta.read_bytes())
        escribir_bytes(self.base / "fotos" / "mini" / f"{c}.jpg", mini)
        escribir_bytes(self.base / "fotos" / f"{c}.jpg", grande)
        self.cuenta["fotos"] += 1
        ruta.unlink()
        self.limpiar_error(*(c + s for s in SUFIJOS_FOTO))

    def estado(self, ruta):
        for k, v in leer_objeto(ruta).items():
            if k.startswith("total_") and isinstance(v, int) and not isinstance(v, bool) and v >= 0:
                self.totales[k] = v
        ruta.unlink()


def procesar(base: Path, red=True, nuevas: list | None = None) -> dict:
    """«red»: True, False o una función que sustituya a las consultas en las pruebas. En «nuevas» se apuntan los códigos que no estaban."""
    t = _Tanda(base)
    t.eliminar()
    archivos = sorted(p for p in t.entrada.iterdir() if p.is_file() and not p.is_symlink() and not p.name.startswith(".")) if t.entrada.is_dir() else []
    for ruta in archivos:  # Primero las escapadas; las fotos dependen de ellas.
        if ruta.suffix.lower() == ".json":
            try:
                t.estado(ruta) if ruta.name == "estado.json" else t.escapada(ruta)
            except EntradaInvalida as e:
                t.apartar(ruta, e)
    for ruta in archivos:
        if ruta.exists() and (c := _codigo_foto(ruta)):
            try:
                t.foto(ruta, c)
            except EntradaInvalida as e:
                t.apartar(ruta, e)

    if nuevas is not None:
        nuevas.extend(t.nuevas)
    escapadas = [e for r in sorted((base / "escapadas").glob("*.json")) if (e := leer_objeto(r)).get("es_viaje")]
    for e in escapadas:
        t.codigos[e["codigo"]] = "viaje"
    escribir(base / "procesados.json", {"esquema": 1, "totales": t.totales, "codigos": dict(sorted(t.codigos.items()))})

    cliente = Cliente() if red is True else red or None
    ruta_lugares = base / "lugares.json"
    cache = leer_objeto(ruta_lugares)
    if cliente:
        t.cuenta.update(situar.situar_todos(cliente, escapadas, cache))
    corregidas = leer_objeto(base / "mis-datos" / "comun" / "ubicaciones.json")
    casa = leer_objeto(base / "config.json").get("casa")
    if isinstance(casa, dict) and all(isinstance(casa.get(k), (int, float)) for k in ("lat", "lon")):
        for c, m in corregidas.items():  # La distancia también debe salir del punto corregido.
            if c in cache and isinstance(m, dict) and all(isinstance(m.get(k), (int, float)) for k in ("lat", "lon")):
                cache[c] = {**cache[c], "lat": m["lat"], "lon": m["lon"], "osm": None, "confianza": "alta"}
                cache[c].pop("candidatos", None)
                cache[c].pop("centro", None)
        distancias.calcular(cliente, casa, cache)
    escribir(ruta_lugares, dict(sorted(cache.items())))
    lista = indice.construir(base, escapadas, cache, corregidas)
    t.cuenta["por_revisar"] = sum(bool(set(e["revisar"]) & {"sin_lugar", "lugar_dudoso"}) for e in lista)
    return t.cuenta
