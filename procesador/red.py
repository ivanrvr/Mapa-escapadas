"""Consultas a servicios públicos, siempre en serie y sin prisa."""
import json
import time
import urllib.parse
import urllib.request

AGENTE = "MapaEscapadas/1.0 (uso personal, bajo volumen)"


class SinServicio(Exception):
    """El servicio no responde. Se reintentará en la siguiente ejecución."""


class Cliente:
    def __init__(self, pausa=1.2):
        self.pausa, self.ultima = pausa, 0.0

    def __call__(self, url, **parametros):
        if parametros:
            url += "?" + urllib.parse.urlencode({k: v for k, v in parametros.items() if v is not None})
        time.sleep(max(0, self.ultima + self.pausa - time.monotonic()))
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": AGENTE}), timeout=25) as r:
                return json.load(r)
        except (OSError, ValueError) as e:
            raise SinServicio(f"{urllib.parse.urlsplit(url).netloc}: {e}") from None
        finally:
            self.ultima = time.monotonic()
