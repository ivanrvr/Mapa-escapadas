"""Constantes y utilidades del formato de datos."""
import json
import math
import os
import re
import tempfile
import unicodedata
from pathlib import Path

ESQUEMA = 1
CODIGO = re.compile(r"^[A-Za-z0-9_-]{5,40}$")
COLECCIONES = ("coruna", "travel")
FORMATOS = ("sitio", "lista", "ruta")
TIPOS = ("naturaleza", "playa", "historia", "pueblo", "ciudad", "atracciones", "restaurante", "alojamiento",
         "senderismo", "bici", "miradores")
ACTIVIDADES = ("senderismo", "bici", "coche", "tren", "barco")
DIFICULTADES = ("facil", "media", "dificil")
EPOCAS = ("primavera", "verano", "otono", "invierno")


class EntradaInvalida(ValueError):
    """La entrada no se puede convertir en escapada. El mensaje lo lee una persona."""


def clave(texto) -> str:
    t = unicodedata.normalize("NFD", str(texto or "")).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "_", t).strip("_")


def clave_lugar(l) -> str:
    return "|".join(clave(l.get(k)) for k in ("nombre", "municipio", "region", "pais"))


def km(a, b) -> float:
    (la, lo), (lb, lp) = a, b
    r = math.pi / 180
    x = math.sin((lb - la) * r / 2) ** 2 + math.cos(la * r) * math.cos(lb * r) * math.sin((lp - lo) * r / 2) ** 2
    return 12742 * math.asin(math.sqrt(min(1, x)))


def leer(ruta: Path):
    return json.loads(ruta.read_text(encoding="utf-8-sig"))


def leer_objeto(ruta: Path) -> dict:
    """Un objeto JSON, o {} si falta o está dañado."""
    try:
        v = leer(ruta)
    except (OSError, ValueError):
        return {}
    return v if isinstance(v, dict) else {}


def escribir_bytes(ruta: Path, datos: bytes) -> bool:
    """Escribe de forma atómica y solo si cambia. Devuelve si hubo cambios."""
    if ruta.exists() and ruta.read_bytes() == datos:
        return False
    ruta.parent.mkdir(parents=True, exist_ok=True)
    fd, temporal = tempfile.mkstemp(dir=ruta.parent, prefix=".tmp-")
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(datos)
        os.chmod(temporal, 0o644)
        os.replace(temporal, ruta)
    except BaseException:
        Path(temporal).unlink(missing_ok=True)
        raise
    return True


def escribir(ruta: Path, valor) -> bool:
    return escribir_bytes(ruta, (json.dumps(valor, ensure_ascii=False, indent=2) + "\n").encode())
