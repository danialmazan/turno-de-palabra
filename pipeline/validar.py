"""Decide si unos datos recién construidos pueden sustituir a los publicados. Si no, sale con error y la web se queda como está.

  python3 -m pipeline.validar data/informe-anterior.json data/informe.json
"""
from __future__ import annotations

import datetime as dt
import json
import sys
from pathlib import Path

from pipeline.legislaturas import LEGISLATURAS, RAW

# Cuánto puede bajar cada total: la fuente corrige a veces alguna sesión. Votaciones y diputados no pueden desaparecer.
MARGEN = {"sesiones": 0.01, "intervenciones": 0.01, "palabras": 0.01, "terminos": 0.05, "votaciones": 0, "diputados": 0}
VIEJOS = 45  # días sin publicación nueva a partir de los que se avisa


def por_legislatura(informe: dict) -> dict[str, dict]:
    """Los informes anteriores a la XVI eran sólo de la XV."""
    return informe.get("legislaturas") or {"xv": informe}


def problemas(antes: dict, ahora: dict) -> list[str]:
    """Cada legislatura se compara consigo misma. Las publicadas no pueden desaparecer; las nuevas pueden aparecer."""
    a, b = por_legislatura(antes), por_legislatura(ahora)
    return [f"{k.upper()}: falta entera" for k in a if k not in b] + [f"{k.upper()}: {x}" for k in a if k in b for x in faltas(a[k], b[k])]


def desconocidas(datos: Path) -> list[str]:
    """Sesiones de una legislatura que no está en config/legislaturas.json."""
    otras = sorted({f.name.split("-")[1] for f in (datos / "sesiones").glob("DSCD-*.json")} - {str(x["numero"]) for x in LEGISLATURAS})
    return [f"Hay sesiones de una legislatura sin configurar ({', '.join(otras)})"] if otras else []


def faltas(antes: dict, ahora: dict) -> list[str]:
    out = []
    for k, m in MARGEN.items():
        if ahora[k] < antes[k] * (1 - m):
            out.append(f"Faltan datos: {k} baja de {antes[k]} a {ahora[k]}")
    for k in ("publicacion", "ultima"):
        if ahora[k] < antes.get(k, ""):
            out.append(f"{k}: {ahora[k]} es anterior a lo publicado ({antes[k]})")
    return out


def novedades(antes: dict, ahora: dict, hoy: dt.date) -> list[str]:
    a, b = por_legislatura(antes), por_legislatura(ahora)
    out = []
    for k, x in b.items():
        if k not in a:
            out.append(f"{k.upper()}: legislatura nueva en la web, por revisar entera")
        # Sólo envejece la última: las cerradas ya no se publican.
        out += [f"{k.upper()}: {t}" for t in cambios(a.get(k, dict.fromkeys(MARGEN, 0)), x, hoy, k == list(b)[-1])]
    return out


def cambios(antes: dict, ahora: dict, hoy: dt.date, viva: bool) -> list[str]:
    out = [f"{k}: {antes[k]} → {ahora[k]}" for k in MARGEN if antes[k] != ahora[k]] or ["Mismos totales que antes"]
    for k, t in (("nombres_corregidos", "Nombre corregido, por revisar"), ("sin_ficha", "Orador sin ficha, por revisar"), ("excluidas", "Excluido, por revisar")):
        out += [f"{t}: {n}" + (f" → {ahora[k][n]}" if k == "nombres_corregidos" else "") for n in ahora[k] if n not in antes.get(k, {})]
    dias = (hoy - dt.date.fromisoformat(ahora["publicacion"][:10])).days
    if viva and dias > VIEJOS:
        out.append(f"La fuente lleva {dias} días sin publicar")
    return out


def main() -> None:
    antes, ahora = (json.loads(Path(p).read_text(encoding="utf-8")) for p in sys.argv[1:3])
    print("\n".join(f"- {x}" for x in novedades(antes, ahora, dt.date.today())))
    mal = problemas(antes, ahora) + desconocidas(RAW / "congreso" / "data")
    if mal:
        sys.exit("No se publica.\n" + "\n".join(f"- {x}" for x in mal))


if __name__ == "__main__":
    main()
