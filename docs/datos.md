# Formato de los datos

| Ruta | Quién escribe | Contenido |
|---|---|---|
| `entrada/` | Muse | Escapadas y portadas por procesar |
| `entrada/errores/` | Procesador | Lo que no se pudo procesar, con un `.motivo.txt` |
| `escapadas/CODIGO.json` | Procesador | Lo extraído de cada reel |
| `fotos/CODIGO.jpg`, `fotos/mini/` | Procesador | Portada (máx. 1000 px) y miniatura |
| `lugares.json` | Procesador | Coordenadas y minutos desde casa de cada lugar. Evita repetir consultas |
| `indice.json` | Procesador | Resumen para la app. Se puede regenerar |
| `procesados.json` | Procesador | Reels ya vistos: `viaje`, `no_viaje` o `eliminada` |
| `config.json` | Tú | `casa`: usa el centro del municipio, no la dirección. `ninos` (opcional): `{"edades": [N], "en": "AAAA-MM"}`, con la edad que tenían en esa fecha. `novedades_desde` (AAAA-MM-DD): lo añadido desde ese día sale 14 días en «Nuevos planes» |
| `mis-datos/PERSONA/marcas.json` | App | Por cada reel: `apetece`, `fuimos`, `nota`, `joya` y `oculta` |
| `mis-datos/PERSONA/avisos.json` | App | Dispositivos que reciben avisos. Cada uno crea su clave, que solo sirve para avisarle a él |
| `mis-datos/comun/ubicaciones.json` | App | Ubicaciones corregidas a mano |

El formato que escribe Muse está en [`app/muse/formato.txt`](../app/muse/formato.txt).

## Reglas
- El procesador **nunca** modifica `mis-datos/`. La app **solo** escribe en `mis-datos/`.
- Lo que tú cambias tiene prioridad.
- `duracion` y `ruta` contienen lo que dice el vídeo. Lo deducido va en `estimado`. En `ninos`, `fuente` indica si lo dice el vídeo.
- Un reel puede tener muchos lugares. `formato`: `sitio`, `lista` (independientes) o `ruta` (en orden).

## Cómo se sitúa un lugar
Se busca en OpenStreetMap y se compara con la posición aproximada que dio Muse.

| `confianza` | Significado | ¿Sale en el mapa? |
|---|---|---|
| `alta` | Coinciden, a menos de 25 km | Sí |
| `aproximada` | Solo se confirma la zona. Con `centro: true`, el punto es el centro del municipio | Sí, marcado |
| `corregida` | Lo has colocado tú | Sí |
| `dudosa` | No coinciden o no aparece. Guarda los candidatos | No: hay que revisarlo |
| `pendiente` | El servicio no respondió. Se reintenta cada día | Todavía no |

`minutos` es el trayecto en coche desde casa. Es `null` cuando se va en avión. Con `minutos_aprox: true` es una estimación en línea recta.
