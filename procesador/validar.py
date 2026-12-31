"""Convierte lo que escribe Muse en una escapada limpia, sin inventar datos."""
import re

from .formato import (ACTIVIDADES, CODIGO, COLECCIONES, DIFICULTADES, EPOCAS, ESQUEMA, FORMATOS, TIPOS,
                      EntradaInvalida, clave)

VACIOS = {"", "null", "none", "n/a", "no indicado", "no indicada", "no especificado", "desconocido", "desconocida"}
ENLACE = re.compile(r"^https://(?:www\.)?instagram\.com/(?:[\w.]+/)?(?:p|reel|reels|tv)/([A-Za-z0-9_-]+)")


def texto(v):
    if v is None or isinstance(v, (dict, list, bool)):
        return None
    t = str(v).strip()
    return None if t.lower() in VACIOS else t


def numero(v, maximo):
    ok = isinstance(v, (int, float)) and not isinstance(v, bool) and 0 < v <= maximo
    return v if ok else None


def textos(v):
    return [t for x in ([v] if isinstance(v, str) else v if isinstance(v, list) else []) if (t := texto(x))]


def elegidos(v, permitidos):
    c = {clave(x) for x in textos(v)}
    return [p for p in permitidos if p in c]


def uno(v, permitidos):
    return k if (k := clave(texto(v))) in permitidos else None


def objeto(v):
    return v if isinstance(v, dict) else {}


def _coordenadas(l):
    a, b = l.get("lat_aprox"), l.get("lon_aprox")
    ok = all(isinstance(n, (int, float)) and not isinstance(n, bool) for n in (a, b))
    if not ok or abs(a) > 90 or abs(b) > 180 or (a == 0 and b == 0):
        return None, None
    return round(a, 5), round(b, 5)


def _lugar(v, i):
    if not isinstance(v, dict) or not (nombre := texto(v.get("nombre"))):
        return None
    pais = (texto(v.get("pais")) or "").upper()
    lat, lon = _coordenadas(v)
    return {"nombre": nombre, "municipio": texto(v.get("municipio")), "region": texto(v.get("region")),
            "pais": pais if re.fullmatch(r"[A-Z]{2}", pais) else None, "orden": i,
            "lat_aprox": lat, "lon_aprox": lon, "seguro": v.get("seguro") is True, "nota": texto(v.get("nota"))}


def validar(datos, codigo: str) -> dict:
    """Devuelve la escapada en el formato actual o lanza EntradaInvalida."""
    if not isinstance(datos, dict):
        raise EntradaInvalida("El archivo debe contener un único objeto JSON.")
    if not CODIGO.match(codigo):
        raise EntradaInvalida(f"El nombre del archivo no es un código válido: {codigo!r}")
    if datos.get("codigo") != codigo:
        raise EntradaInvalida(f"El campo «codigo» ({datos.get('codigo')!r}) no coincide con el nombre del archivo.")
    if datos.get("esquema", ESQUEMA) != ESQUEMA:
        raise EntradaInvalida(f"Formato no reconocido: {datos.get('esquema')!r}")
    if datos.get("es_viaje") is False:
        return {"esquema": ESQUEMA, "codigo": codigo, "es_viaje": False, "motivo": texto(datos.get("motivo"))}

    titulo = texto(datos.get("titulo"))
    if not titulo:
        raise EntradaInvalida("Falta el título.")
    enlace = texto(datos.get("enlace")) or f"https://www.instagram.com/reel/{codigo}/"
    m = ENLACE.match(enlace)
    if not m or m[1] != codigo:
        raise EntradaInvalida(f"El enlace no corresponde a este vídeo: {enlace}")

    crudos = [x for x in (datos.get("lugares") if isinstance(datos.get("lugares"), list) else []) if isinstance(x, dict)]
    crudos.sort(key=lambda x: x["orden"] if isinstance(x.get("orden"), (int, float)) else 999)
    lugares = []
    for x in crudos[:60]:
        if l := _lugar(x, len(lugares) + 1):
            lugares.append(l)
    formato = uno(datos.get("formato"), FORMATOS) or "sitio"
    if formato == "sitio" and len(lugares) > 1:
        formato = "lista"
    if len(lugares) == 1 and formato != "ruta":
        formato = "sitio"

    dudas = textos(datos.get("dudas"))
    tipos = elegidos(datos.get("tipos"), TIPOS)
    if raros := [t for t in textos(datos.get("tipos")) if clave(t) not in TIPOS]:
        dudas.append("Tipos no reconocidos: " + ", ".join(raros))
    dur, est, ruta, ninos = (objeto(datos.get(k)) for k in ("duracion", "estimado", "ruta", "ninos"))
    joya = objeto(datos.get("joya"))
    fecha = texto(datos.get("fecha_reel"))
    return {
        "esquema": ESQUEMA, "codigo": codigo, "es_viaje": True, "coleccion": uno(datos.get("coleccion"), COLECCIONES),
        "titulo": titulo, "autor": (texto(datos.get("autor")) or "").lstrip("@") or None, "enlace": enlace,
        "fecha_reel": fecha if fecha and re.fullmatch(r"\d{4}-\d\d(-\d\d)?", fecha) else None,
        "resumen": texto(datos.get("resumen")), "formato": formato, "tipos": tipos,
        "actividad": uno(datos.get("actividad"), ACTIVIDADES),
        "duracion": {"horas": numero(dur.get("horas"), 48), "dias": numero(dur.get("dias"), 120)},
        "estimado": {"horas": numero(est.get("horas"), 48), "dias": numero(est.get("dias"), 120)},
        "ruta": {"km": numero(ruta.get("km"), 20000), "desnivel": numero(ruta.get("desnivel"), 9000),
                 "dificultad": uno(ruta.get("dificultad"), DIFICULTADES),
                 "circular": ruta.get("circular") if isinstance(ruta.get("circular"), bool) else None},
        "ninos": {"apto": ninos.get("apto") if isinstance(ninos.get("apto"), bool) else None,
                  "edad_minima": numero(ninos.get("edad_minima"), 18), "motivo": texto(ninos.get("motivo")),
                  "fuente": "video" if clave(ninos.get("fuente")) == "video" else "estimado"},
        "joya": {"es": joya.get("es") is True, "motivo": texto(joya.get("motivo"))},
        "epoca": elegidos(datos.get("epoca"), EPOCAS), "avisos": textos(datos.get("avisos"))[:6],
        "lugares": lugares, "dudas": dudas, "descripcion_original": texto(datos.get("descripcion_original")),
    }
