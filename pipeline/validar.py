"""Decide si unos datos recién construidos pueden sustituir a los publicados. Si no, sale con error y la web se queda como está.

  python3 -m pipeline.validar data/informe-anterior.json data/informe.json
"""
from __future__ import annotations

import datetime as dt
import json
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
# Cuánto puede bajar cada total: la fuente corrige a veces alguna sesión. Votaciones y diputados no pueden desaparecer.
MARGEN = {"sesiones": 0.01, "intervenciones": 0.01, "palabras": 0.01, "terminos": 0.05, "votaciones": 0, "diputados": 0}
VIEJOS = 45  # días sin publicación nueva a partir de los que se avisa


def problemas(antes: dict, ahora: dict, meta: dict) -> list[str]:
    out = []
    for k, m in MARGEN.items():
        if ahora[k] < antes[k] * (1 - m):
            out.append(f"Faltan datos: {k} baja de {antes[k]} a {ahora[k]}")
    for k in ("publicacion", "ultima"):
        if ahora[k] < antes.get(k, ""):
            out.append(f"{k}: {ahora[k]} es anterior a lo publicado ({antes[k]})")
    # La web, los enlaces y las reglas están escritos para la XV: mezclar otra legislatura daría cifras falsas.
    otras = sorted({s[0].split("-")[1] for s in meta["sesiones"]} - {"15"})
    if otras:
        out.append(f"Hay sesiones de otra legislatura ({', '.join(otras)}): hay que adaptar la web antes de publicarlas")
    return out


def novedades(antes: dict, ahora: dict, hoy: dt.date) -> list[str]:
    out = [f"{k}: {antes[k]} → {ahora[k]}" for k in MARGEN if antes[k] != ahora[k]] or ["Mismos totales que antes"]
    for k, t in (("nombres_corregidos", "Nombre corregido, por revisar"), ("sin_ficha", "Orador sin ficha, por revisar"), ("excluidas", "Excluido, por revisar")):
        out += [f"{t}: {n}" + (f" → {ahora[k][n]}" if k == "nombres_corregidos" else "") for n in ahora[k] if n not in antes.get(k, {})]
    dias = (hoy - dt.date.fromisoformat(ahora["publicacion"][:10])).days
    if dias > VIEJOS:
        out.append(f"La fuente lleva {dias} días sin publicar")
    return out


def main() -> None:
    antes, ahora = (json.loads(Path(p).read_text(encoding="utf-8")) for p in sys.argv[1:3])
    meta = json.loads((RAIZ / "public/data/meta.json").read_text(encoding="utf-8"))
    print("\n".join(f"- {x}" for x in novedades(antes, ahora, dt.date.today())))
    mal = problemas(antes, ahora, meta)
    if mal:
        sys.exit("No se publica.\n" + "\n".join(f"- {x}" for x in mal))


if __name__ == "__main__":
    main()
