import base64
import io
import json

import pytest
from PIL import Image

from procesador import situar
from procesador.formato import EntradaInvalida, clave_lugar
from procesador.principal import procesar
from procesador.red import SinServicio
from procesador.validar import validar

SITIOS = {  # Lo que «sabe» el OpenStreetMap de mentira.
    "As Catedrais": (43.554, -7.157, "As Catedrais, Ribadeo, Lugo"), "Ribadeo": (43.536, -7.041, "Ribadeo, Lugo"),
    "Laxe": (43.221, -9.004, "Laxe, A Coruña"), "Muxía": (43.104, -9.218, "Muxía, A Coruña"), "Kioto": (35.011, 135.768, "Kioto, Japón"),
}


class Red:
    def __init__(self, caida=False):
        self.llamadas, self.caida = [], caida

    def __call__(self, url, **p):
        self.llamadas.append((url, p))
        if self.caida:
            raise SinServicio("caído")
        if "nominatim" in url:
            s = SITIOS.get(p["q"].split(", ")[0])
            return [{"lat": str(s[0]), "lon": str(s[1]), "osm_type": "node", "osm_id": hash(s[2]), "display_name": s[2]}] if s else []
        return {"durations": [[0] + [3600] * url.split("/driving/")[1].count(";")]}


def lugar(nombre, lat=None, lon=None, **k):
    return {"nombre": nombre, "municipio": None, "region": None, "pais": "ES", "lat_aprox": lat, "lon_aprox": lon, "seguro": True, **k}


def viaje(codigo="ABCDE12345", **k):
    return {"esquema": 1, "codigo": codigo, "es_viaje": True, "coleccion": "coruna", "titulo": "Prueba", "formato": "sitio",
            "tipos": ["Playa"], "lugares": [lugar("As Catedrais", 43.55, -7.16)], **k}


@pytest.fixture
def base(tmp_path):
    (tmp_path / "entrada").mkdir()
    (tmp_path / "config.json").write_text('{"casa": {"nombre": "Ejemplo", "lat": 43.36, "lon": -8.41}}')
    return tmp_path


def meter(base, *viajes):
    for v in viajes:
        (base / "entrada" / f"{v['codigo']}.json").write_text(json.dumps(v))


def leer(base, nombre="indice.json"):
    return json.loads((base / nombre).read_text())


def test_un_sitio_queda_situado_y_con_distancia(base):
    meter(base, viaje())
    procesar(base, Red())
    [e] = leer(base)["escapadas"]
    p = e["paradas"][0]
    assert (p["confianza"], p["minutos"], p["minutos_aprox"]) == ("alta", 60, False)
    assert e["tipos"] == ["playa"] and e["revisar"] == ["sin_foto"]
    assert not list((base / "entrada").glob("*.json"))


def test_lista_de_diez_sitios_se_conserva_en_orden(base):
    ls = [lugar(f"Pueblo {i}", 43, -8, orden=10 - i) for i in range(10)]
    meter(base, viaje(lugares=ls))
    procesar(base, Red())
    [e] = leer(base)["escapadas"]
    assert e["formato"] == "lista" and [p["nombre"] for p in e["paradas"]] == [f"Pueblo {i}" for i in range(9, -1, -1)]


def test_coordenadas_que_no_cuadran_no_van_al_mapa(base):
    meter(base, viaje(lugares=[lugar("Laxe", 40.4, -3.7)]))
    assert procesar(base, Red())["por_revisar"] == 1
    p = leer(base)["escapadas"][0]["paradas"][0]
    assert p["lat"] is None and p["confianza"] == "dudosa" and len(p["candidatos"]) == 2


def test_si_solo_aparece_el_municipio_es_aproximada(base):
    meter(base, viaje(lugares=[lugar("Cala secreta", 43.55, -7.1, municipio="Ribadeo")]))
    procesar(base, Red())
    p = leer(base)["escapadas"][0]["paradas"][0]
    assert (p["confianza"], p["lat"]) == ("aproximada", 43.55)


def test_sin_coordenadas_exige_que_coincida_la_zona(base):
    meter(base, viaje(lugares=[lugar("Laxe", region="A Coruña"), lugar("Muxía")]))
    procesar(base, Red())
    assert [p["confianza"] for p in leer(base)["escapadas"][0]["paradas"]] == ["aproximada", "dudosa"]  # Solo se conoce la provincia.


def test_cascada_sin_coordenadas_va_al_municipio(base):
    ls = [lugar("Fervenza perdida", municipio="Ribadeo", region="Lugo"), lugar("As Catedrais", municipio="Ribadeo", region="Lugo"),
          lugar("Bar X", municipio="Pueblo que no existe", region="Lugo")]
    meter(base, viaje(lugares=ls))
    procesar(base, Red())
    a, b, c = leer(base)["escapadas"][0]["paradas"]
    assert (a["confianza"], a["centro"], a["lat"]) == ("aproximada", True, 43.536)
    assert (b["confianza"], b["centro"], b["lat"]) == ("alta", False, 43.554)
    assert c["confianza"] == "dudosa"


def test_reel_sin_lugar_entra_y_va_a_revisar(base):
    meter(base, viaje(lugares=[]))
    procesar(base, Red())
    assert "sin_lugar" in leer(base)["escapadas"][0]["revisar"]


def test_servicio_caido_no_pierde_nada_y_se_reintenta(base):
    meter(base, viaje())
    assert procesar(base, Red(caida=True))["por_situar"] == 1
    assert leer(base)["escapadas"][0]["revisar"][0] == "por_situar"
    assert procesar(base, Red())["situados"] == 1
    assert leer(base)["escapadas"][0]["paradas"][0]["confianza"] == "alta"


def test_osrm_caido_estima_y_luego_corrige(base):
    class SoloMapa(Red):
        def __call__(self, url, **p):
            self.caida = "osrm" in url
            return super().__call__(url, **p)
    meter(base, viaje())
    procesar(base, SoloMapa())
    p = leer(base)["escapadas"][0]["paradas"][0]
    assert p["minutos_aprox"] and 80 < p["minutos"] < 140
    procesar(base, Red())
    assert leer(base)["escapadas"][0]["paradas"][0]["minutos"] == 60


def test_lejos_es_avion(base):
    meter(base, viaje(lugares=[lugar("Kioto", 35, 135.7, pais="JP")]))
    procesar(base, Red())
    p = leer(base)["escapadas"][0]["paradas"][0]
    assert p["confianza"] == "alta" and p["minutos"] is None and not p["minutos_aprox"]


def test_segunda_ejecucion_no_consulta_ni_cambia(base):
    meter(base, viaje())
    procesar(base, Red())
    antes, red = (base / "indice.json").read_bytes(), Red()
    procesar(base, red)
    assert red.llamadas == [] and (base / "indice.json").read_bytes() == antes


def test_la_correccion_manual_manda(base):
    v = viaje(lugares=[lugar("Laxe", 40.4, -3.7)])
    meter(base, v)
    procesar(base, Red())
    c = clave_lugar(validar(v, v["codigo"])["lugares"][0])
    (base / "mis-datos/comun").mkdir(parents=True)
    (base / "mis-datos/comun/ubicaciones.json").write_text(json.dumps({c: {"lat": 43.2, "lon": -9}}))
    procesar(base, Red())
    p = leer(base)["escapadas"][0]["paradas"][0]
    assert (p["lat"], p["confianza"], p["minutos"]) == (43.2, "corregida", 60)


def test_mismo_sitio_en_dos_reels(base):
    meter(base, viaje("AAAAA11111"), viaje("BBBBB22222"), viaje("CCCCC33333", lugares=[lugar("Laxe", 43.22, -9)]))
    procesar(base, Red())
    t = {e["codigo"]: e["tambien"] for e in leer(base)["escapadas"]}
    assert t == {"AAAAA11111": ["BBBBB22222"], "BBBBB22222": ["AAAAA11111"], "CCCCC33333": []}


def test_no_viaje_errores_y_estado(base):
    meter(base, {"codigo": "NOVIAJE123", "es_viaje": False, "motivo": "Es un baile"}, viaje("SINTITULO1", titulo=""))
    (base / "entrada/estado.json").write_text('{"total_coruna": 40, "total_travel": 90}')
    c = procesar(base, Red())
    assert (c["descartadas"], c["errores"]) == (1, 1)
    assert leer(base, "procesados.json") == {"esquema": 1, "totales": {"total_coruna": 40, "total_travel": 90}, "codigos": {"NOVIAJE123": "no_viaje"}}
    assert (base / "entrada/errores/SINTITULO1.json.motivo.txt").read_text() == "Falta el título.\n"


def test_portada_en_base64_y_eliminar(base):
    b = io.BytesIO()
    Image.new("RGB", (900, 1600), "navy").save(b, "JPEG")
    meter(base, viaje())
    (base / "entrada/ABCDE12345.foto.txt").write_text(base64.b64encode(b.getvalue()).decode())
    assert procesar(base, Red())["fotos"] == 1
    assert Image.open(base / "fotos/ABCDE12345.jpg").size == (562, 1000) and leer(base)["escapadas"][0]["revisar"] == []
    (base / "mis-datos/ana").mkdir(parents=True)
    (base / "mis-datos/ana/ABCDE12345.json").write_text('{"eliminada": true}')
    procesar(base, Red())
    assert leer(base)["escapadas"] == [] and not (base / "fotos/ABCDE12345.jpg").exists()
    assert leer(base, "procesados.json")["codigos"] == {"ABCDE12345": "eliminada"}


@pytest.mark.parametrize("cambio", [{"codigo": "OTRO12345"}, {"enlace": "https://www.instagram.com/reel/OTRO12345/"}, {"esquema": 9}])
def test_entradas_incoherentes(cambio):
    with pytest.raises(EntradaInvalida):
        validar({**viaje(), **cambio}, "ABCDE12345")


def test_no_inventa():
    e = validar(viaje(tipos=["surf"], duracion={"horas": "4", "dias": True}, ninos={"apto": "sí"}, lugares=[lugar("X", 0, 0)]), "ABCDE12345")
    assert e["tipos"] == [] and "surf" in e["dudas"][0] and e["duracion"] == {"horas": None, "dias": None}
    assert e["ninos"]["apto"] is None and e["lugares"][0]["lat_aprox"] is None


def test_no_confunde_calles_ni_ciudad_con_provincia():
    def red(url, q, viewbox=None, **_):
        def r(nombre, lat, lon, texto, **k):
            return {"lat": lat, "lon": lon, "osm_type": "node", "osm_id": 1, "name": nombre, "display_name": texto, **k}
        ciudad = r("A Coruña", 43.37, -8.4, "A Coruña, La Coruña, Galicia", addresstype="city")
        provincia = r("La Coruña", 43.1, -8.5, "La Coruña, A Coruña, Galicia", addresstype="province")
        if q == "A Coruña":
            return [provincia, ciudad]
        if q.startswith("O Bebedeiro"):
            return [r("O Bebedeiro", 43.368, -8.39, "O Bebedeiro, La Coruña")] if viewbox else [r("O Bebedeiro", 42.92, -8.2, "O Bebedeiro, Arzúa, La Coruña")]
        if q.startswith("Castillo de Moeche"):
            return [] if viewbox else [r("Rúa Castillo de Moeche", 43.49, -8.22, "Rúa Castillo de Moeche, Ferrol", category="highway", type="residential")]
        if q.startswith("Moeche"):
            return [r("Moeche", 43.55, -7.99, "Moeche, La Coruña, A Coruña", addresstype="municipality")]
        return []
    bar = situar.situar(red, lugar("O Bebedeiro", municipio="A Coruña", region="A Coruña"))
    assert (bar["lat"], bar["confianza"]) == (43.368, "alta")
    castillo = situar.situar(red, lugar("Castillo de Moeche", 43.56, -7.99, municipio="Moeche", region="A Coruña"))
    assert (castillo["lat"], castillo["confianza"]) == (43.56, "aproximada")
    assert situar.situar(red, lugar("Bar sin mapa", municipio="A Coruña", region="A Coruña"))["centro"]


def test_reglas_nuevas_resituan_lo_guardado(base):
    meter(base, viaje())
    procesar(base, Red())
    ruta = base / "lugares.json"
    viejo = json.loads(ruta.read_text())
    for v in viejo.values():
        v.update(reglas=1, lat=1.0)
    ruta.write_text(json.dumps(viejo))
    procesar(base, Red(caida=True))
    assert leer(base)["escapadas"][0]["paradas"][0]["lat"] == 1.0  # Sin servicio se conserva lo anterior.
    procesar(base, Red())
    assert leer(base)["escapadas"][0]["paradas"][0]["lat"] == 43.554


def _mapa(*sitios):
    def red(url, q="", countrycodes=None, **p):
        return [{"lat": a, "lon": b, "osm_type": "way", "osm_id": i, "display_name": t, "addresstype": c} for i, (cuando, a, b, t, c) in enumerate(sitios)
                if q == cuando and (not p.get("viewbox") or c == "tourism")]
    return red


def test_provincia_en_otro_idioma_y_paises_vecinos():
    red = _mapa(("Bar Uno, Soria, Osma", 42.0, -2.0, "Bar Uno, Soria, Provincia", "amenity"), ("Soria, Osma", 42.01, -2.0, "Soria, Provincia", "city"))
    assert situar.situar(red, lugar("Bar Uno", municipio="Soria", region="Osma"))["confianza"] == "alta"
    vistos = []
    situar.situar(lambda url, **p: vistos.append(p["countrycodes"]) or [], lugar("Torre", region="Irlanda", pais="IE"))
    assert vistos == ["ie,gb"]


def test_punto_del_video_sin_municipio():
    l = lugar("Castillo Traducido", 57.0, -5.0, region="Escocia", pais="GB")
    assert situar.situar(_mapa(), l)["confianza"] == "aproximada"
    assert situar.situar(_mapa(("Castillo Traducido, Escocia", 50.0, 0.0, "Castillo Traducido, Escocia", "tourism")), l)["confianza"] == "dudosa"
    # Un aeropuerto cercano no es la isla.
    isla = situar.situar(_mapa(("Isla, Baleares", 39.6, 3.2, "Aeropuerto de Isla, Baleares", "aeroway")), lugar("Isla", 39.6, 3.0, region="Baleares"))
    assert (isla["lon"], isla["confianza"]) == (3.0, "aproximada")


def test_solo_se_reintentan_los_dudosos():
    ls = [lugar("Bien", region="Lugo"), lugar("Mal", region="Lugo")]
    cache = {clave_lugar(ls[0]): {"reglas": situar.REGLAS, "confianza": "alta"}, clave_lugar(ls[1]): {"reglas": situar.REGLAS, "confianza": "dudosa"}}
    assert situar.situar_todos(_mapa(), [{"lugares": ls}], cache)["situados"] == 1
    assert situar.situar_todos(_mapa(), [{"lugares": ls}], cache)["situados"] == 0


def test_baleares_en_avion_aunque_ya_tuviera_minutos():
    from procesador.distancias import calcular
    casa = {"lat": 43.0, "lon": -8.0}
    cache = {"palma": {"lat": 39.57, "lon": 2.65, "medido": [43.0, -8.0, 39.57, 2.65], "minutos": 1150}, "valencia": {"lat": 39.47, "lon": -0.38}}
    calcular(None, casa, cache)
    assert cache["palma"]["minutos"] is None and cache["valencia"]["minutos"] > 300


def test_poco_conocida_llega_al_indice(base):
    meter(base, viaje(joya={"es": True, "motivo": "Solo va gente de la zona."}), viaje("FGHIJ12345", joya="sí"))
    procesar(base, Red())
    assert {e["codigo"]: e["joya"]["es"] for e in leer(base)["escapadas"]} == {"ABCDE12345": True, "FGHIJ12345": False}


def test_avisa_solo_de_lo_nuevo_y_a_quien_lo_pide(base):
    from datetime import datetime, timezone
    from procesador.avisar import avisar
    ahora = datetime(2027, 1, 3, 18, tzinfo=timezone.utc)
    d = {"activo": True, "endpoint": "https://push.example/1", "p256dh": "a", "auth": "b", "privada": "c", "desde": "2026-12-31T10:00:00.000Z"}
    (base / "mis-datos" / "ana").mkdir(parents=True)
    (base / "mis-datos" / "ana" / "avisos.json").write_text(json.dumps({"movil": d, "viejo": {**d, "activo": False}, "roto": 3}))
    meter(base, viaje(titulo="Uno"), viaje("FGHIJ12345", titulo="Dos"), viaje("KLMNO12345", titulo="Tres"))
    nuevas, vistos = [], []
    procesar(base, Red(), nuevas=nuevas)
    assert avisar(base, nuevas, lambda d, m: vistos.append(m), ahora) == {"enviados": 1, "fallidos": 0}
    assert vistos[0]["titulo"] == "3 planes nuevos" and vistos[0]["cuerpo"].endswith("y 1 más")
    # Volver a enviar un vídeo que ya estaba no avisa.
    meter(base, viaje(titulo="Uno"))
    nuevas = []
    procesar(base, Red(), nuevas=nuevas)
    assert nuevas == [] and avisar(base, nuevas, lambda d, m: 1 / 0, ahora)["enviados"] == 0
    # Recién activado: un aviso de prueba. Si un dispositivo falla, no se para.
    (base / "mis-datos" / "ana" / "avisos.json").write_text(json.dumps({"movil": {**d, "desde": "2027-01-03T17:55:00.000Z"}}))
    assert avisar(base, [], lambda d, m: vistos.append(m), ahora)["enviados"] == 1 and vistos[-1]["titulo"] == "Avisos activados"
    assert avisar(base, [], lambda d, m: 1 / 0, ahora) == {"enviados": 0, "fallidos": 1}
