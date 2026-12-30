"""Convierte las portadas de los reels en JPG limpios y crea sus miniaturas."""
import base64
import binascii
import io
import re
import warnings

from PIL import Image, ImageOps

from .formato import EntradaInvalida

LADO, LADO_MINI, LADO_MINIMO = 1000, 480, 200
MAX_BYTES = 12_000_000


def desde_base64(texto: str) -> bytes:
    texto = re.sub(r"^\s*```\w*|```\s*$", "", texto)
    texto = re.sub(r"^\s*data:image/[\w.+-]+;base64,", "", texto)
    texto = re.sub(r"\s+", "", texto)
    if not texto:
        raise EntradaInvalida("El archivo de la foto está vacío.")
    try:
        return base64.b64decode(texto, validate=True)
    except (binascii.Error, ValueError):
        raise EntradaInvalida("La foto no es Base64 válido; puede haber llegado cortada.") from None


def _jpg(imagen, lado, calidad):
    copia = imagen.copy()
    copia.thumbnail((lado, lado), Image.Resampling.LANCZOS)
    salida = io.BytesIO()
    copia.save(salida, "JPEG", quality=calidad, optimize=True, progressive=True)
    return salida.getvalue()


def preparar(datos: bytes) -> tuple[bytes, bytes]:
    """Devuelve (foto, miniatura), sin metadatos como la ubicación."""
    if len(datos) > MAX_BYTES:
        raise EntradaInvalida("La foto pesa demasiado.")
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(datos), formats=("JPEG", "PNG", "WEBP")) as original:
                original.load()
                imagen = ImageOps.exif_transpose(original).convert("RGB")
    except Exception:
        raise EntradaInvalida("La foto está dañada, incompleta o no es JPG, PNG o WebP.") from None
    if min(imagen.size) < LADO_MINIMO:
        raise EntradaInvalida(f"La foto es demasiado pequeña ({imagen.width}×{imagen.height}).")
    return _jpg(imagen, LADO, 84), _jpg(imagen, LADO_MINI, 76)
