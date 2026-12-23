"""Trae los datos de Reforma Digital (un único archivo).

  python3 -m pipeline.fetch                    descarga la última publicación, sólo si ha cambiado
  python3 -m pipeline.fetch --guardado CARPETA parte de una copia nuestra (congreso.tar.gz y publicacion.json), sin red
  python3 -m pipeline.fetch --empaquetar CARPETA  prepara esa copia, con las legislaturas ya cerradas
"""
from __future__ import annotations

import json
import os
import shutil
import sys
import tarfile
import time
import urllib.error
import urllib.request
from pathlib import Path

from pipeline.legislaturas import LEGISLATURAS, RAIZ, RAW, empezada, sesiones, siguiente, votaciones

API = "https://reforma-digital.es/api/congreso"
UA = "turno-de-palabra/0.1 (datos publicos)"
INTENTOS = 3


def _traer(url: str, destino: Path) -> None:
    for n in range(1, INTENTOS + 1):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=300) as r, open(destino, "wb") as f:
                shutil.copyfileobj(r, f)
            return
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            if n == INTENTOS or (isinstance(e, urllib.error.HTTPError) and e.code < 500):
                raise
            time.sleep(20 * n)


def extraer(tar: Path, destino: Path) -> None:
    if destino.exists():
        shutil.rmtree(destino)
    destino.mkdir(parents=True)
    base = destino.resolve()
    with tarfile.open(tar) as t:
        for m in t.getmembers():
            ruta = (destino / m.name).resolve()
            if not (m.isfile() or m.isdir()) or (ruta != base and base not in ruta.parents):
                raise RuntimeError(f"Ruta no permitida en el archivo: {m.name}")
        t.extractall(destino)


def cerrar(nuevo: Path, raw: Path) -> None:
    """Si lo nuevo ya trae la legislatura siguiente, aparta la última copia limpia de la que acaba.

    La fuente sólo guarda una ficha por persona: al volver a salir elegida cambiarían su escaño, sus fechas y su grupo.
    """
    for leg in LEGISLATURAS:
        sig = siguiente(leg)
        if not sig or not empezada(nuevo / "data", sig):
            continue
        cerrada, final = raw / "cerradas" / leg["id"], raw / "congreso"
        if not cerrada.exists():
            if not sesiones(final / "data", leg) or empezada(final / "data", sig):
                raise RuntimeError(f"No hay copia limpia de la {leg['nombre']} legislatura para cerrarla")
            cerrada.parent.mkdir(exist_ok=True)
            shutil.copytree(final, cerrada.with_name("copiando"), dirs_exist_ok=True)
            shutil.copy(raw / "publicacion.json", cerrada.with_name("copiando") / "publicacion.json")
            cerrada.with_name("copiando").rename(cerrada)
        # Lo que se publique tarde de la que acaba (la Diputación Permanente, por ejemplo) sí se añade.
        for f in (*sesiones(nuevo / "data", leg), *votaciones(nuevo / "data", leg)):
            destino = cerrada / "data" / f.parent.name / f.name
            if not destino.exists():
                shutil.copy(f, destino)


def desplegar(tar: Path, pub: dict, raw: Path = RAW) -> None:
    """Descomprime en una carpeta aparte; la copia anterior sólo se sustituye cuando la nueva está completa."""
    nuevo, final, marca = raw / "nuevo", raw / "congreso", raw / "publicacion.json"
    extraer(tar, nuevo)
    cerrar(nuevo, raw)
    if final.exists():
        shutil.rmtree(final)
    nuevo.rename(final)
    marca.write_text(json.dumps(pub))


def actualizar(raw: Path = RAW) -> bool:
    raw.mkdir(parents=True, exist_ok=True)
    indice, tar = raw / "indice.json", raw / "congreso.tar.gz"
    _traer(API, indice)
    pub = json.loads(indice.read_text(encoding="utf-8"))["publicacion"]
    marca = raw / "publicacion.json"
    if marca.exists() and json.loads(marca.read_text())["id"] == pub["id"]:
        print("Sin cambios:", pub["created_at"])
        return False
    _traer(API + "/descarga", tar)
    desplegar(tar, pub, raw)
    print("Datos nuevos:", pub["created_at"], pub["counts"])
    return True


def empaquetar(a: Path, raw: Path = RAW) -> None:
    a.mkdir(parents=True, exist_ok=True)
    for f in (raw / "congreso.tar.gz", raw / "publicacion.json", RAIZ / "data" / "informe.json"):
        shutil.copy(f, a)
    for c in sorted((raw / "cerradas").glob("*/")):
        with tarfile.open(a / f"cerrada-{c.name}.tar.gz", "w:gz", compresslevel=6) as t:
            for x in sorted(c.iterdir()):
                t.add(x, x.name)


def restaurar(de: Path, raw: Path = RAW) -> None:
    for t in sorted(de.glob("cerrada-*.tar.gz")):
        extraer(t, raw / "cerradas" / t.name[len("cerrada-"):-len(".tar.gz")])
    desplegar(de / "congreso.tar.gz", json.loads((de / "publicacion.json").read_text()), raw)


def main() -> None:
    if sys.argv[1:2] == ["--empaquetar"]:
        empaquetar(Path(sys.argv[2]))
        return
    if sys.argv[1:2] == ["--guardado"]:
        restaurar(Path(sys.argv[2]))
        print("Copia guardada restaurada")
        return
    hay = actualizar()
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a") as f:
            f.write(f"nuevo={str(hay).lower()}\n")


if __name__ == "__main__":
    main()
