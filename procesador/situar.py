"""Busca cada lugar en OpenStreetMap y lo contrasta con lo que dijo Muse.

lugares.json guarda lo ya resuelto, para no preguntar dos veces por el mismo sitio.
«confianza»: alta (coincide), aproximada (solo se encontró el municipio) o dudosa (no va al mapa: hay que revisarla).
"""
from .formato import clave, clave_lugar, km
from .red import SinServicio

NOMINATIM = "https://nominatim.openstreetmap.org/search"
REGLAS = 2  # Al subirlo, se vuelve a situar todo lo que no hayas corregido tú.
REGLAS_DUDAS = 3  # Al subirlo, solo se reintentan los dudosos.
SITIO, CERCA, LEJOS = 8, 25, 60  # km de margen: misma zona, comarca, y entre Muse y el municipio que nombra.
MAX_CONSULTAS = 600
CALLES = {"primary", "secondary", "tertiary", "residential", "unclassified", "living_street", "service"}
EXTENSOS = {"country", "state", "region", "island", "archipelago", "natural", "mountain_range"}  # Su centro puede caer lejos.
POBLACION = {"city", "town", "village", "municipality"}


PAISES = {"IE": "ie,gb"}  # Muchos vídeos llaman Irlanda también a Irlanda del Norte.


def _buscar(red, pais, *partes, **extra):
    q = ", ".join(dict.fromkeys(p for p in partes if p))
    r = red(NOMINATIM, q=q, format="jsonv2", limit=8, countrycodes=PAISES.get(pais, (pais or "").lower()) or None, **{"accept-language": "es"}, **extra)
    salida = []
    for x in r if isinstance(r, list) else []:
        try:
            salida.append({"lat": round(float(x["lat"]), 5), "lon": round(float(x["lon"]), 5),
                           "osm": f"{x.get('osm_type')}/{x.get('osm_id')}", "texto": str(x.get("display_name") or ""),
                           "nombre": clave(x.get("name") or str(x.get("display_name") or "").split(",")[0]),
                           "calle": x.get("category") == "highway" and x.get("type") in CALLES, "clase": x.get("addresstype")})
        except (KeyError, TypeError, ValueError):
            continue
    return salida


def _dista(r, punto):
    return km(punto, (r["lat"], r["lon"]))


def _alrededor(red, l, punto):
    """Busca solo el nombre, dentro de un recuadro de unos 15 km a cada lado."""
    lat, lon = punto
    return _buscar(red, l["pais"], l["nombre"], viewbox=f"{lon - .18:.3f},{lat + .13:.3f},{lon + .18:.3f},{lat - .13:.3f}", bounded=1)


def _punto(r, confianza, **extra):
    return {"lat": r["lat"], "lon": r["lon"], "osm": r["osm"], "confianza": confianza, **extra}


def _municipio(red, l, aprox, vistos):
    """Centro del municipio, o None. Se prefiere la población a la aldea o la provincia del mismo nombre."""
    k = (l["pais"], l["municipio"], l["region"])
    if k not in vistos:
        vistos[k] = _buscar(red, *k)
    zona = [clave(x) for x in k[1:] if x]
    validos = [p for p in vistos[k] if (not aprox and all(z in clave(p["texto"]) for z in zona)) or (aprox and _dista(p, aprox) <= LEJOS)]
    if not validos and not aprox:
        # La provincia puede salir en otro idioma (Gipuzkoa, Guipúzcoa). El buscador ya la ha tenido en cuenta.
        validos = [p for p in vistos[k] if p["clase"] in POBLACION and zona[0] in clave(p["texto"])] or [p for p in vistos[k] if p["clase"] in POBLACION][:1]
    return min(validos, key=lambda p: p["clase"] not in POBLACION, default=None)


def situar(red, l, vistos=None) -> dict:
    aprox = (l["lat_aprox"], l["lon_aprox"]) if l["lat_aprox"] is not None else None
    nombre, mun, region = clave(l["nombre"]), clave(l["municipio"] or ""), clave(l["region"] or "")
    con_municipio = bool(mun) and mun != nombre
    vistos = {} if vistos is None else vistos
    pueblo = _municipio(red, l, aprox, vistos) if con_municipio else None
    centro = pueblo and (pueblo["lat"], pueblo["lon"])

    def vale(r):
        if r["calle"] and r["nombre"] != nombre:
            return False  # «Rúa Castillo de Moeche» no es el castillo.
        if not con_municipio:
            return _dista(r, aprox) <= (CERCA if r["nombre"] == nombre else SITIO) if aprox else bool(region or mun) and any(z and z in clave(r["texto"]) for z in (mun, region))
        # Si municipio y provincia se llaman igual, la dirección no aclara nada: manda la distancia.
        dentro = mun != region and mun in {clave(x) for x in r["texto"].split(",")[1:]}
        if aprox:
            return _dista(r, aprox) <= (CERCA if dentro else SITIO)
        if not centro:
            return False
        return _dista(r, centro) <= (CERCA if dentro or (mun != region and r["nombre"] == nombre) else SITIO)

    punto = aprox or centro
    encontrados = _buscar(red, l["pais"], l["nombre"], l["municipio"], l["region"])
    validos = [r for r in encontrados if vale(r)]
    if not validos and punto:
        cercanos = _alrededor(red, l, punto)
        validos = [r for r in cercanos if vale(r)]
        encontrados = cercanos + encontrados
    if validos:
        r = min(validos, key=lambda r: (r["nombre"] != nombre, _dista(r, punto))) if punto else validos[0]
        return _punto(r, "alta" if l["seguro"] and (punto or not con_municipio and mun) else "aproximada")
    iguales = [r for r in encontrados if r["nombre"] == nombre and r["clase"] not in EXTENSOS]
    if con_municipio:
        contradice = not pueblo and vistos[(l["pais"], l["municipio"], l["region"])]
    else:
        contradice = iguales and all(_dista(r, aprox) > LEJOS for r in iguales) if aprox else False
    if aprox and not contradice:
        # Nada contradice la zona; el punto de Muse suele estar más cerca del sitio que la plaza del pueblo.
        return {"lat": aprox[0], "lon": aprox[1], "osm": None, "confianza": "aproximada"}
    if pueblo:
        # Cascadas o senderos que no están en el mapa: se marca el municipio, y se dice.
        return _punto({**pueblo, "osm": None}, "aproximada", centro=True)
    candidatos = [{k: r[k] for k in ("lat", "lon", "texto")} for r in {r["osm"]: r for r in encontrados}.values()][:3]
    if aprox:
        candidatos.append({"lat": aprox[0], "lon": aprox[1], "texto": "Según el vídeo"})
    return {"lat": None, "lon": None, "osm": None, "confianza": "dudosa", "candidatos": candidatos}


def situar_todos(red, escapadas, cache, maximo=MAX_CONSULTAS) -> dict:
    """Completa «cache» con los lugares nuevos. Devuelve cuántos ha situado y cuántos quedan."""
    pendientes = {}
    for e in escapadas:
        for l in e["lugares"]:
            c = clave_lugar(l)
            g = cache.get(c, {})
            if g.get("reglas") != REGLAS or g["confianza"] == "dudosa" and g.get("reglas_dudas") != REGLAS_DUDAS:
                previo = pendientes.get(c)
                if previo is None or (previo["lat_aprox"] is None and l["lat_aprox"] is not None):
                    pendientes[c] = l
    hechos, gastadas, vistos = 0, 0, {}

    def contada(*a, **k):
        nonlocal gastadas
        gastadas += 1
        return red(*a, **k)

    for c, l in pendientes.items():
        if gastadas >= maximo:
            break
        try:
            cache[c] = {"nombre": l["nombre"], "reglas": REGLAS, **situar(contada, l, vistos)}
        except SinServicio as e:
            print(f"Aviso: {e}. Se reintentará en la próxima ejecución.")
            break
        if cache[c]["confianza"] == "dudosa":
            cache[c]["reglas_dudas"] = REGLAS_DUDAS
        hechos += 1
    return {"situados": hechos, "por_situar": len(pendientes) - hechos}
