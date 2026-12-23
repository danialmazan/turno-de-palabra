"""Devuelve los espacios que la fuente pierde: «Porquéseempeñanlosdiputados» → «Porqué se empeñan los diputados».

Sólo añade espacios: nunca cambia, quita ni corrige letras. Una palabra se parte si todos sus trozos son
palabras corrientes y cada pareja de trozos seguidos aparece también, bien separada, en otras partes del
Diario de Sesiones (en los tramos largos basta con la mayoría de las parejas). Ante la duda se deja como está.
"""
from __future__ import annotations

import collections
import json
import math
import re
from multiprocessing import Pool
from pathlib import Path

PALABRA = re.compile(r"[^\W\d_]+")
_TROZO = re.compile(r"[^\W\d_]+(?: [^\W\d_]+)*")
MAPA = Path(__file__).resolve().parent.parent / "data" / "interim" / "pegadas.json"
UNA = frozenset("a y e o u".split())
DOS = frozenset("de la el en un se lo le no es al su si sí ha he mi me te ya yo ni os va da tu".split())
ANTE = frozenset("""las los del una que señor señora señoras señores nuestro nuestra nuestros nuestras estos estas
    grupo muchas muchos""".split())
VERBO = re.compile(r"([aeiíáé]r|ndo)$")
PRONOMBRES = frozenset("me te se nos lo la le los las les".split())
# Escritas a propósito como una sola palabra, o con un guion que la fuente pierde.
COMPUESTAS = frozenset({"público privada", "público privadas", "público privado", "nacional socialista", "nacional socialistas",
                        "marítimo terrestre", "máquina herramienta"})
FINALES = frozenset("da das dos res ría rías sin listas lista es nos nas".split())
CORRIENTE, PAREJA, LARGA, MULTA = 20, 5, 17, 6.0


def contar(ruta: str) -> tuple[collections.Counter, collections.Counter]:
    pal, par = collections.Counter(), collections.Counter()
    for i in json.loads(Path(ruta).read_text(encoding="utf-8"))["intervenciones"]:
        t = re.sub(r"\s+", " ", (i.get("texto") or "").lower())
        for trozo in _TROZO.findall(t):
            ps = trozo.split(" ")
            pal.update(ps)
            par.update(zip(ps, ps[1:]))
    return pal, par


def partir(w: str, coste: dict[str, float], par: dict, multa: float | None = None) -> list[str] | None:
    """La mejor manera de partir `w` en palabras corrientes que además se ven juntas en otros sitios.

    Con `multa` se admiten también, a ese precio, parejas que no se ven juntas."""
    n = len(w)
    # estado: (fin, último trozo) → (coste, principio del último trozo, trozo anterior)
    mejor: list[dict[str, tuple[float, str | None]]] = [{} for _ in range(n + 1)]
    for j in range(1, n + 1):
        for i in range(max(0, j - LARGA), j):
            s = w[i:j]
            if s not in coste or j - i == n:
                continue
            if i == 0:
                mejor[j][s] = (coste[s], None)
                continue
            for previo, (c, _) in mejor[i].items():
                vista = par.get((previo, s), 0) >= PAREJA
                if not vista and multa is None:
                    continue
                total = c + coste[s] + (0 if vista else multa)
                if s not in mejor[j] or total < mejor[j][s][0]:
                    mejor[j][s] = (total, previo)
    if not mejor[n]:
        return None
    s, j, out = min(mejor[n], key=lambda k: mejor[n][k][0]), n, []
    while s is not None:
        out.append(s)
        s, j = mejor[j][s][1], j - len(s)
    return out[::-1]


def vale(trozos: list[str], pal: dict) -> bool:
    n = sum(map(len, trozos))
    if len(trozos) == 2:
        a, b = trozos
        if a == "que" and b.startswith(("da", "dá")):  # quedarnos, quedaremos
            return False
        return (a in ANTE and len(b) >= 6) or (a in ("la", "el") and len(b) >= 7) or (
            len(a) >= 7 and len(b) >= 7 and " ".join(trozos) not in COMPUESTAS)
    if len(trozos) <= 4:
        # Trozos muy cortos («con si de ramos») o que juntos ya son otra palabra («control a da»)
        # delatan una palabra normal mal partida.
        if n < 11 or n / len(trozos) < 3.5 or trozos[0] in ("tras", "auto", "mes", "tard"):
            return False
        if trozos[-1] in FINALES and len(trozos[-2]) <= 2:
            return False
        if any(len(b) == 1 and b != "y" and pal.get(a + b, 0) >= 3 for a, b in zip(trozos, trozos[1:])):
            return False
        return not any(pal.get(a + b, 0) >= 100 for a, b in zip(trozos, trozos[1:])
                       if not (b in PRONOMBRES and VERBO.search(a)))  # de esos se ocupa ordenar_pronombres
    return n / len(trozos) >= 3


def vale_larga(trozos: list[str], pal: dict, par: dict) -> bool:
    """En un tramo largo caben parejas raras si la mayoría se ven juntas y los trozos son palabras enteras."""
    n, k = sum(map(len, trozos)), len(trozos)
    raras = [(a, b) for a, b in zip(trozos, trozos[1:]) if par.get((a, b), 0) < PAREJA]
    # Dos trozos cortos seguidos que nunca se ven juntos son un error, no una pareja rara.
    return n >= 18 and k >= 4 and n / k >= 3.5 and len(raras) <= (k + 1) // 3 and not any(
        min(len(a), len(b)) < 2 or len(a) + len(b) < 6 or b == "mente"
        or any(len(x) <= 4 and pal.get(x, 0) < 2000 for x in (a, b)) for a, b in raras)


def rejuntar(trozos: list[str], pal: dict, par: dict) -> list[str]:
    """«está legitima da para» → «está legitimada para», si la palabra entera se ve más que la pareja y además
    casa con sus vecinas («el estado español es respecto» no pasa a «el estado españoles respecto»)."""
    def cabe(g: list[str], w: str, antes: str | None, despues: str | None) -> bool:
        if len(g) == 2 and (g[1] in PRONOMBRES and VERBO.search(g[0]) or tuple(g) in (("que", "dan"), ("que", "dé"), ("se", "paran"))):
            return False
        if g[-1] in ("mos", "da", "das", "dos") and len(g) == 2 and pal.get(w, 0) >= 2 and par.get((g[0], g[1]), 0) < PAREJA:
            return True
        return (len(w) >= 6 and pal.get(w, 0) >= CORRIENTE and pal[w] > 3 * min(par.get(x, 0) for x in zip(g, g[1:]))
                and (antes is None or par.get((antes, w), 0) >= 2) and (despues is None or par.get((w, despues), 0) >= 2))

    out: list[str] = []
    i = 0
    while i < len(trozos):
        for k in (4, 3, 2):
            g, sig = trozos[i:i + k], trozos[i + k] if i + k < len(trozos) else None
            if len(g) == k and cabe(g, "".join(g), out[-1] if out else None, sig):
                out.append("".join(g))
                i += k
                break
        else:
            out.append(trozos[i])
            i += 1
    return out


def ordenar_pronombres(trozos: list[str], pal: dict, par: dict) -> list[str]:
    """«hacer se cada vez» → «hacerse cada vez», pero «taparla corrupción» → «tapar la corrupción»."""
    out: list[str] = []
    for k, s in enumerate(trozos):
        m = re.fullmatch(r"(.+[aeií]r)(la|las|los|lo)", s)
        if m and k + 1 < len(trozos) and pal.get(m[1], 0) >= 5 and par.get((m[2], trozos[k + 1]), 0) >= 20:
            out += [m[1], m[2]]
        elif out and s in PRONOMBRES and VERBO.search(out[-1]) and pal.get(out[-1] + s, 0) >= 5 \
                and not (k + 1 < len(trozos) and par.get((s, trozos[k + 1]), 0) >= 20):
            out[-1] += s
        else:
            out.append(s)
    return out


def calcular(pal: collections.Counter, par: collections.Counter) -> dict[str, str]:
    total = sum(pal.values()) or 1

    def costes(minimo: int, fuera: frozenset | set = frozenset()) -> dict[str, float]:
        return {w: -math.log(n / total) for w, n in pal.items() if w not in fuera and (
            w in UNA if len(w) == 1 else w in DOS if len(w) == 2 else len(w) <= LARGA and n >= minimo)}

    # Primero, con palabras muy frecuentes, se descubren las pegadas que por repetirse parecen corrientes.
    base = costes(300)
    falsas = {w for w, n in pal.items() if CORRIENTE <= n and len(w) >= 9 and (r := partir(w, base, par)) and vale(r, pal)}
    coste = costes(CORRIENTE, falsas)
    out = {}
    for w in pal:
        if len(w) >= 9 and w not in coste:
            r = partir(w, coste, par)
            if not (r and vale(r, pal)):
                r = partir(w, coste, par, MULTA) if len(w) >= 18 else None
                r = r if r and vale_larga(r, pal, par) else None
            if r:
                out[w] = " ".join(ordenar_pronombres(rejuntar(r, pal, par), pal, par))
    return out


def preparar(rutas: list[str], destino: Path = MAPA) -> dict[str, str]:
    pal, par = collections.Counter(), collections.Counter()
    with Pool(4) as p:
        for a, b in p.imap_unordered(contar, rutas, 16):
            pal.update(a)
            par.update(b)
    m = calcular(pal, par)
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_text(json.dumps(m, ensure_ascii=False, sort_keys=True, indent=0), encoding="utf-8")
    return m


def separar(t: str, mapa: dict[str, str]) -> str:
    def una(m: re.Match) -> str:
        w = m.group()
        r = mapa.get(w.lower()) if len(w) >= 9 else None
        if not r:
            return w
        out, i = [], 0
        for s in r.split(" "):
            out.append(w[i:i + len(s)])
            i += len(s)
        return " ".join(out)
    return PALABRA.sub(una, t)
