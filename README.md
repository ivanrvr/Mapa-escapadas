# Mapa de escapadas

Convierte los viajes guardados en Instagram en un mapa para decidir adónde ir según el tiempo y las ganas. Sin servidor propio.

```
Colecciones de Instagram → Muse → entrada/ (repositorio privado) → GitHub Actions → escapadas/, fotos/ y lugares.json → app
```

Este repositorio contiene **solo el código**. Los viajes, las fotos y la ubicación de casa están en otro repositorio, privado.

**Estado:** la app es todavía un prototipo con datos de ejemplo. El procesador ya funciona.

| Carpeta | Contenido |
|---|---|
| `app/` | La web. No necesita compilarse |
| `app/muse/` | Los textos que se pegan en Muse: el de la tarea, seguido de `formato.txt` |
| `app/cartografia/` | Mapa base ligero, generado con `herramientas/cartografia.mjs` |
| `procesador/` | Valida lo que llega, sitúa los lugares y crea el índice |
| `plantilla-datos/` | Lo que hay que copiar en el repositorio privado |
| `docs/datos.md` | Formato de los datos |

## Uso
```sh
python3 -m http.server 8000 -d app                      # la app, en http://localhost:8000
pip install -r procesador/requirements.txt pytest
python3 -m procesador ../Mapa-escapadas-datos           # con --sin-red no consulta los mapas
python3 -m pytest && node --test tests/*.test.mjs       # pruebas
```
El repositorio de datos usa una versión fija del procesador: el identificador de commit de `VERSION`, en su `procesar.yml`.

## Créditos
Lugares: © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL), a través de Nominatim. Trayectos: [OSRM](https://project-osrm.org/). Cartografía: [Natural Earth](https://www.naturalearthdata.com/) y © Instituto Geográfico Nacional de España (CC BY 4.0). Mapa: [Leaflet](https://leafletjs.com/). Tipografías: Archivo y Source Sans 3 (SIL OFL).
