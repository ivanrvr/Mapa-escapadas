"""Busca cada lugar en OpenStreetMap y lo contrasta con lo que dijo Muse.

lugares.json guarda lo ya resuelto, para no preguntar dos veces por el mismo sitio.
«confianza»: alta (coincide), aproximada (solo se encontró el municipio) o dudosa (no va al mapa: hay que revisarla).
"""
from .formato import clave, clave_lugar, km
from .red import SinServicio

NOMINATIM = "https://nominatim.openstreetmap.org/search"
CERCA, LEJOS = 25, 60  # km de margen entre Muse y OpenStreetMap para el sitio y para su municipio.
MAX_CONSULTAS = 400


def _buscar(red, pais, *partes):
    q = ", ".join(dict.fromkeys(p for p in partes if p))
    r = red(NOMINATIM, q=q, format="jsonv2", limit=5, countrycodes=(pais or "").lower() or None, **{"accept-language": "es"})
    salida = []
    for x in r if isinstance(r, list) else []:
        try:
            salida.append({"lat": round(float(x["lat"]), 5), "lon": round(float(x["lon"]), 5),
                           "osm": f"{x.get('osm_type')}/{x.get('osm_id')}", "texto": str(x.get("display_name") or "")})
        except (KeyError, TypeError, ValueError):
            continue
    return salida


def _mejor(resultados, aprox, margen):
    if not aprox:
        return None
    d = sorted(((km(aprox, (r["lat"], r["lon"])), i) for i, r in enumerate(resultados)))
    return resultados[d[0][1]] if d and d[0][0] <= margen else None


def _punto(r, confianza, **extra):
    return {"lat": r["lat"], "lon": r["lon"], "osm": r["osm"], "confianza": confianza, **extra}


def situar(red, l) -> dict:
    aprox = (l["lat_aprox"], l["lon_aprox"]) if l["lat_aprox"] is not None else None
    encontrados = _buscar(red, l["pais"], l["nombre"], l["municipio"], l["region"])
    if not encontrados and (l["municipio"] or l["region"]):
        encontrados = _buscar(red, l["pais"], l["nombre"], l["region"] if l["municipio"] else None)
    if r := _mejor(encontrados, aprox, CERCA):
        return _punto(r, "alta")
    zona = [clave(x) for x in (l["municipio"], l["region"]) if x]
    con_municipio = l["municipio"] and clave(l["municipio"]) != clave(l["nombre"])
    if not aprox and not con_municipio:
        # Sin coordenadas de Muse solo vale si el municipio o la región aparecen en la dirección encontrada.
        for r in encontrados:
            if any(z in clave(r["texto"]) for z in zona):
                return _punto(r, "alta" if l["seguro"] else "aproximada")
    if con_municipio:
        pueblos = _buscar(red, l["pais"], l["municipio"], l["region"])
        if aprox and _mejor(pueblos, aprox, LEJOS):
            # El municipio confirma la zona; el punto de Muse suele estar más cerca del sitio que la plaza del pueblo.
            return {"lat": aprox[0], "lon": aprox[1], "osm": None, "confianza": "aproximada"}
        pueblo = next((p for p in pueblos if all(z in clave(p["texto"]) for z in zona)), None)
        if not aprox and pueblo:
            if r := _mejor(encontrados, (pueblo["lat"], pueblo["lon"]), CERCA):
                return _punto(r, "alta" if l["seguro"] else "aproximada")
            # Cascadas o senderos que no están en el mapa: se marca el municipio, y se dice.
            return {**_punto(pueblo, "aproximada"), "osm": None, "centro": True}
    candidatos = [{k: r[k] for k in ("lat", "lon", "texto")} for r in encontrados[:3]]
    if aprox:
        candidatos.append({"lat": aprox[0], "lon": aprox[1], "texto": "Según el vídeo"})
    return {"lat": None, "lon": None, "osm": None, "confianza": "dudosa", "candidatos": candidatos}


def situar_todos(red, escapadas, cache, maximo=MAX_CONSULTAS) -> dict:
    """Completa «cache» con los lugares nuevos. Devuelve cuántos ha situado y cuántos quedan."""
    pendientes = {}
    for e in escapadas:
        for l in e["lugares"]:
            c = clave_lugar(l)
            if c not in cache:
                previo = pendientes.get(c)
                if previo is None or (previo["lat_aprox"] is None and l["lat_aprox"] is not None):
                    pendientes[c] = l
    hechos, gastadas = 0, 0

    def contada(*a, **k):
        nonlocal gastadas
        gastadas += 1
        return red(*a, **k)

    for c, l in pendientes.items():
        if gastadas >= maximo:
            break
        try:
            cache[c] = {"nombre": l["nombre"], **situar(contada, l)}
        except SinServicio as e:
            print(f"Aviso: {e}. Se reintentará en la próxima ejecución.")
            break
        hechos += 1
    return {"situados": hechos, "por_situar": len(pendientes) - hechos}
