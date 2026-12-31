"""Minutos en coche desde casa. Si el servicio falla, estima y lo marca como aproximado."""
from .formato import km
from .red import SinServicio

OSRM = "https://router.project-osrm.org/table/v1/driving/"
AVION_KM, TANDA = 1100, 60


def en_avion(origen, lat, lon) -> bool:
    """Muy lejos, o en Baleares: el servicio de rutas suma el ferri y sale un viaje de casi un día."""
    return km(origen, (lat, lon)) > AVION_KM or 38.6 < lat < 40.15 and 1.1 < lon < 4.4


def estimar(recta_km) -> int:
    return round(recta_km * 1.35 / 72 * 60) + 5


def calcular(red, casa, cache):
    """Rellena «minutos» en cada lugar situado. None significa que se va en avión."""
    origen = (casa["lat"], casa["lon"])
    faltan = []
    for l in cache.values():
        if l.get("lat") is None:
            continue
        if en_avion(origen, l["lat"], l["lon"]):
            l["medido"], l["minutos"], l["minutos_aprox"] = [*origen, l["lat"], l["lon"]], None, False
            continue
        firma = [*origen, l["lat"], l["lon"]]
        if l.get("medido") == firma and not l.get("minutos_aprox"):
            continue
        recta = km(origen, (l["lat"], l["lon"]))
        l["medido"] = firma
        l["minutos"], l["minutos_aprox"] = estimar(recta), True
        faltan.append(l)
    if not red:
        return
    for i in range(0, len(faltan), TANDA):
        tanda = faltan[i:i + TANDA]
        puntos = ";".join(f"{lon:.5f},{lat:.5f}" for lat, lon in [origen, *((l["lat"], l["lon"]) for l in tanda)])
        try:
            r = red(OSRM + puntos, sources=0, annotations="duration")
            tiempos = r["durations"][0][1:]
        except (SinServicio, KeyError, IndexError, TypeError) as e:
            print(f"Aviso: distancias estimadas en línea recta ({e}).")
            return
        for l, s in zip(tanda, tiempos):
            if isinstance(s, (int, float)):
                l["minutos"], l["minutos_aprox"] = round(s / 60), False
