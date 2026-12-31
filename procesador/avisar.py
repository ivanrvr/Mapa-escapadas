"""Avisa a los móviles y ordenadores que lo han pedido cuando hay planes nuevos.

Uso: python -m procesador.avisar DATOS NUEVAS.json
Cada dispositivo crea su propia clave al activar los avisos. Solo sirve para enviarle avisos a él.
"""
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

from .formato import leer_objeto

CONTACTO = "mailto:avisos@example.com"  # El estándar exige uno; no se usa el de nadie.
RECIEN = timedelta(minutes=20)


def mensaje(escapadas):
    n = len(escapadas)
    if not n:
        return None
    titulos = [e["titulo"] for e in escapadas]
    resto = n - 2
    cuerpo = titulos[0] if n == 1 else " · ".join(titulos[:2]) + (f" y {resto} más" if resto > 0 else "")
    return {"titulo": "Un plan nuevo" if n == 1 else f"{n} planes nuevos", "cuerpo": cuerpo, "tipo": "nuevos"}


def dispositivos(base):
    for ruta in sorted((base / "mis-datos").glob("*/avisos.json")):
        for d in leer_objeto(ruta).values():
            if isinstance(d, dict) and d.get("activo") and all(isinstance(d.get(k), str) for k in ("endpoint", "p256dh", "auth", "privada")) and d["endpoint"].startswith("https://"):
                yield d


def recien_activado(d, ahora):
    try:
        return -RECIEN <= ahora - datetime.fromisoformat(d["desde"].replace("Z", "+00:00")) <= RECIEN
    except (KeyError, AttributeError, ValueError, TypeError):
        return False


def _enviar(d, datos):
    from pywebpush import webpush
    webpush({"endpoint": d["endpoint"], "keys": {"p256dh": d["p256dh"], "auth": d["auth"]}}, json.dumps(datos, ensure_ascii=False),
            vapid_private_key=d["privada"], vapid_claims={"sub": CONTACTO}, ttl=3 * 86400, timeout=20)


def avisar(base, nuevas, enviar=_enviar, ahora=None):
    ahora = ahora or datetime.now(timezone.utc)
    m = mensaje([e for c in nuevas if (e := leer_objeto(base / "escapadas" / f"{c}.json")).get("titulo")])
    enviados = fallidos = 0
    for d in dispositivos(base):
        cola = [m] if m else []
        if recien_activado(d, ahora):
            cola.append({"titulo": "Avisos activados", "cuerpo": "Os avisaremos cuando haya planes nuevos.", "tipo": "prueba"})
        for x in cola:
            try:
                enviar(d, x)
                enviados += 1
            except Exception as e:  # Un dispositivo que ya no existe no debe impedir avisar a los demás.
                fallidos += 1
                r = getattr(e, "response", None)
                print(f"Aviso no entregado: {getattr(r, 'status_code', type(e).__name__)} {str(getattr(r, 'text', ''))[:120]}")
    return {"enviados": enviados, "fallidos": fallidos}


if __name__ == "__main__":
    lista = Path(sys.argv[2])
    r = avisar(Path(sys.argv[1]), json.loads(lista.read_text()) if lista.is_file() else [])
    print(f"Avisos enviados: {r['enviados']}. Fallidos: {r['fallidos']}.")
