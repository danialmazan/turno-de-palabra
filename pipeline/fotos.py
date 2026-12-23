"""Busca fotos libres de los diputados en Wikimedia Commons, a través de Wikidata.

Se ejecuta a mano (no en la actualización semanal) y deja:
  config/fotos.json      autor, licencia y página de origen de cada foto
  public/fotos/*.jpg     miniaturas de 330 px
Revisa las fotos nuevas antes de publicarlas: el cruce es por nombre y apellidos.
"""
from __future__ import annotations

import html
import json
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.error
import urllib.request
from pathlib import Path

from pipeline.legislaturas import LEGISLATURAS, RAIZ, censo, origen

AGENTE = {"User-Agent": "turno-de-palabra-build/0.1", "Accept": "application/json"}
XV = {"Q121224917", "Q118800859"}
LIBRE = re.compile(r"^(cc0|cc[ -]by(-sa)?[ -]\d|public domain|pd|attribution|gfdl|ogl)", re.I)
DESCARTADAS = {"Q22087667"}  # Alberto Rodríguez Rodríguez no es Andrés Alberto Rodríguez Almeida
DE_GRUPO = {"Andrés Añón, Carmen", "Clavell López, Óscar"}  # la foto disponible es de varias personas
CONSULTA = """SELECT ?p ?pLabel ?img ?ini ?term WHERE { ?p p:P39 ?s. ?s ps:P39 wd:Q18171345. ?p wdt:P18 ?img.
 OPTIONAL{?s pq:P2937 ?term} OPTIONAL{?s pq:P580 ?ini} FILTER NOT EXISTS{?p wdt:P570 ?m}
 SERVICE wikibase:label{bd:serviceParam wikibase:language "es,ca,gl,eu,en"} }"""


def slug(t: str) -> str:
    t = unicodedata.normalize("NFD", t.lower())
    return re.sub(r"[^a-z0-9]+", "-", "".join(c for c in t if unicodedata.category(c) != "Mn")).strip("-")


def piezas(t: str) -> list[str]:
    return [x for x in slug(t).split("-") if x not in ("de", "la", "del", "i", "y", "los", "las")]


def pedir(url: str, params: dict | None = None, espera: int = 60) -> bytes:
    if params:
        url += "?" + urllib.parse.urlencode(params)
    for intento in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENTE), timeout=espera) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            print(e.code, e.headers.get('Retry-After'), url[:200])
            if e.code != 429 or intento == 1:
                raise
            time.sleep(min(65, int(e.headers.get("Retry-After") or 10)))
    raise RuntimeError(url)


def cruzar(diputados: dict, filas: list[dict]) -> dict[str, tuple[str, str]]:
    gente: dict[str, dict] = {}
    for b in filas:
        q = b["p"]["value"].rsplit("/", 1)[-1]
        g = gente.setdefault(q, {"n": set(piezas(b["pLabel"]["value"])), "img": b["img"]["value"], "xv": False})
        g["xv"] |= b.get("term", {}).get("value", "").rsplit("/", 1)[-1] in XV or b.get("ini", {}).get("value", "") >= "2023-06"
    out = {}
    for d in set(diputados) - DE_GRUPO:
        ap, _, nom = d.partition(", ")
        a, n = piezas(ap), piezas(nom)
        c = [(g["xv"], len(g["n"]), q) for q, g in gente.items()
             if q not in DESCARTADAS and a[0] in g["n"] and g["n"] <= set(a + n) and g["n"] & set(n)]
        if c:
            q = max(c)[2]
            out[d] = (q, urllib.parse.unquote(gente[q]["img"].rsplit("/", 1)[-1]))
    return out


def limpio(t: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", t or ""))).strip()


def main() -> None:
    # Todas las legislaturas: quien repite conserva su foto.
    dip = {n: f for leg in LEGISLATURAS for n, f in censo(origen(leg), leg).items()}
    # Se puede pasar una respuesta de Wikidata ya descargada: el servicio limita mucho las consultas.
    bruto = Path(sys.argv[1]).read_bytes() if len(sys.argv) > 1 else pedir("https://query.wikidata.org/sparql", {"query": CONSULTA})
    filas = json.loads(bruto)["results"]["bindings"]
    cruce = cruzar(dip, filas)
    archivos = sorted({f for _, f in cruce.values()})
    info = {}
    for k in range(0, len(archivos), 50):
        r = json.loads(pedir("https://commons.wikimedia.org/w/api.php", {
            "action": "query", "format": "json", "formatversion": 2, "prop": "imageinfo", "iiprop": "extmetadata|url|size",
            "iiurlwidth": 330, "titles": "|".join("File:" + f for f in archivos[k:k + 50])}))["query"]
        orig = {x["to"]: x["from"] for x in r.get("normalized", [])}
        for p in r["pages"]:
            if p.get("imageinfo"):
                info[orig.get(p["title"], p["title"])[5:]] = p["imageinfo"][0]
    destino = RAIZ / "public" / "fotos"
    destino.mkdir(parents=True, exist_ok=True)
    fichas, saltadas = {}, []
    for d, (q, f) in cruce.items():
        i = info.get(f)
        m = {k: limpio(str(v["value"])) for k, v in (i or {}).get("extmetadata", {}).items()}
        lic = m.get("LicenseShortName", "")
        if not i or not LIBRE.match(lic):
            saltadas.append((d, f, lic))
            continue
        fichas[d] = {"autor": (m.get("Artist") or m.get("Credit") or "Autor no indicado")[:120], "licencia": lic,
                     "licencia_url": m.get("LicenseUrl", ""), "origen": i["descriptionurl"], "wikidata": q, "_mini": i.get("thumburl") or i["url"]}

    def bajar(d: str) -> None:
        ruta = destino / f"{slug(' '.join(reversed(d.split(', '))))}.jpg"
        url = fichas[d]["_mini"]
        if not ruta.exists() or (d in viejas and viejas[d]["origen"] != fichas[d]["origen"]):
            ruta.write_bytes(pedir(url))
            time.sleep(0.6)  # Commons corta a quien descarga muy deprisa

    cfg = RAIZ / "config" / "fotos.json"
    viejas = json.loads(cfg.read_text(encoding="utf-8")) if cfg.exists() else {}
    for d in list(fichas):
        try:
            bajar(d)
        except urllib.error.HTTPError as e:
            saltadas.append((d, fichas.pop(d)["origen"], f"HTTP {e.code}"))
    for f in fichas.values():
        del f["_mini"]
    cfg.write_text(json.dumps(dict(sorted(fichas.items())), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(len(fichas), "fotos; sin licencia libre reconocida:", saltadas)


if __name__ == "__main__":
    main()
