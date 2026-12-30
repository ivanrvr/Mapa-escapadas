"""Uso: python -m procesador CARPETA_DE_DATOS"""
import argparse
import sys
from pathlib import Path

from .principal import procesar

p = argparse.ArgumentParser(prog="procesador", description="Valida las escapadas recibidas y las sitúa en el mapa.")
p.add_argument("datos", type=Path, help="carpeta del repositorio de datos")
p.add_argument("--sin-red", action="store_true", help="no consulta los servicios de mapas")
a = p.parse_args()
if not a.datos.is_dir():
    sys.exit(f"No existe la carpeta {a.datos}")
for k, v in procesar(a.datos, red=not a.sin_red).items():
    print(f"{k.replace('_', ' ').capitalize()}: {v}")
