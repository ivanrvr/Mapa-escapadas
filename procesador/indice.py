"""Resumen de todas las escapadas, para que la app cargue con una sola descarga."""
from .formato import ESQUEMA, clave, clave_lugar, escribir, km

MISMO_SITIO_KM = .4


def parada(l, cache, corregidas):
    c = clave_lugar(l)
    s, mia = cache.get(c) or {}, corregidas.get(c)
    p = {"clave": c, "nombre": l["nombre"], "municipio": l["municipio"], "region": l["region"], "pais": l["pais"], "nota": l["nota"],
         "lat": s.get("lat"), "lon": s.get("lon"), "confianza": s.get("confianza") or "pendiente",
         "minutos": s.get("minutos"), "minutos_aprox": bool(s.get("minutos_aprox")), "osm": s.get("osm"),
         "centro": bool(s.get("centro"))}
    if p["confianza"] == "pendiente" and p["lat"] is None:  # Provisional: la posición que dio Muse.
        p.update(lat=l.get("lat_aprox"), lon=l.get("lon_aprox"))
    if s.get("confianza") == "dudosa":
        p["candidatos"] = s.get("candidatos") or []
    if isinstance(mia, dict) and all(isinstance(mia.get(k), (int, float)) for k in ("lat", "lon")):
        p.update(lat=mia["lat"], lon=mia["lon"], confianza="corregida", osm=None, centro=False)
        p.pop("candidatos", None)
    return p


def _motivos(e, paradas, hay_foto):
    m = []
    if not paradas:
        m.append("sin_lugar")
    elif any(p["confianza"] == "pendiente" for p in paradas):
        m.append("por_situar")
    if any(p["confianza"] == "dudosa" for p in paradas):
        m.append("lugar_dudoso")
    if not hay_foto:
        m.append("sin_foto")
    if not e["tipos"]:
        m.append("sin_tipo")
    return m


def repetidas(escapadas):
    """Reels de un único sitio que hablan del mismo lugar: {codigo: [otros códigos]}."""
    sueltas = [e for e in escapadas if e["formato"] == "sitio" and len(e["paradas"]) == 1 and e["paradas"][0]["lat"] is not None]
    otras = {}
    for i, a in enumerate(sueltas):
        for b in sueltas[i + 1:]:
            p, q = a["paradas"][0], b["paradas"][0]
            cerca = km((p["lat"], p["lon"]), (q["lat"], q["lon"])) <= MISMO_SITIO_KM
            if (p["osm"] and p["osm"] == q["osm"]) or (cerca and clave(p["nombre"]) == clave(q["nombre"])):
                otras.setdefault(a["codigo"], []).append(b["codigo"])
                otras.setdefault(b["codigo"], []).append(a["codigo"])
    return otras


CAMPOS = ("codigo", "coleccion", "titulo", "autor", "enlace", "fecha_reel", "resumen", "formato", "tipos", "actividad",
          "duracion", "estimado", "ruta", "ninos", "joya", "epoca", "avisos", "agregada")


def construir(base, escapadas, cache, corregidas) -> list:
    lista = []
    for e in escapadas:
        paradas = [parada(l, cache, corregidas) for l in e["lugares"]]
        foto = (base / "fotos" / f"{e['codigo']}.jpg").is_file()
        lista.append({**{k: e.get(k) for k in CAMPOS}, "paradas": paradas, "revisar": _motivos(e, paradas, foto)})
    otras = repetidas(lista)
    for e in lista:
        e["tambien"] = otras.get(e["codigo"], [])
        for p in e["paradas"]:
            del p["osm"]
    lista.sort(key=lambda e: (e["agregada"] or "", e["codigo"]), reverse=True)
    escribir(base / "indice.json", {"esquema": ESQUEMA, "escapadas": lista})
    return lista
