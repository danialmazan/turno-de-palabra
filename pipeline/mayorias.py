"""Qué mayoría necesitaba cada votación, si salió adelante y a qué expediente corresponde.

Reglamento del Congreso (BOE-A-1982-5196):
  art. 79     regla general: más síes que noes
  art. 88     empate: se repite; si a la tercera sigue, se entiende rechazado
  art. 122 y 132   veto del Senado: mayoría absoluta para levantarlo
  art. 131 y 132   ley orgánica: mayoría absoluta en la votación final sobre el conjunto
  art. 146    reforma de la Constitución: tres quintos en la votación final
  art. 171    investidura: mayoría absoluta en la primera votación, simple en la segunda
  disp. final 2.ª  reforma del Reglamento: mayoría absoluta en la votación final de totalidad
"""
from __future__ import annotations

import re
from datetime import date

from pipeline.texto import norm

ABSOLUTA, TRES_QUINTOS = 176, 210
_ORG = re.compile(r"\b(?:proyecto|proposicion) de ley(?: d[^.]{0,120}?,)? organica")
_CONJ = re.compile(r"votacion de conjunto|votacion final de totalidad|nuevo dictamen")
_ENM = re.compile(r"\benmiendas?\b|votos? particular|correccion")


def clase(tipo: str, titulo: str, apartado: str, organica: bool) -> tuple[str, int]:
    """Qué se vota (para explicarlo) y síes necesarios; 0 si basta con que haya más síes que noes."""
    t, s, a = norm(tipo), norm(titulo), norm(apartado)
    final = bool(_CONJ.search(a) or _CONJ.search(s))
    if "investidura" in t:
        return ("investidura2", 0) if "segunda votacion" in s else ("investidura", ABSOLUTA)
    if "decretos-leyes" in t:
        return ("tramitar", 0) if s.startswith("tramitacion como") else ("decreto", 0)
    if t.startswith("toma en consideracion"):
        return "toma", 0
    if "proposiciones no de ley" in t or t.startswith("mociones"):
        return "mocion", 0
    if t.startswith("acuerdo de tramitacion"):
        return "rapida", 0
    if t.startswith("avocacion") or "solicitud de avocacion" in s or "solicitudes de avocacion" in s:
        return "avocacion", 0
    if "a la totalidad" in a or "a la totalidad" in s:
        return "totalidad", 0
    if "veto" in t:
        return "veto", ABSOLUTA
    if final and re.search("reforma constitucional|reforma del articulo .{0,12}de la constitucion", t + " " + s):
        return "constitucion", TRES_QUINTOS
    if final and "reglamento del congreso" in t:
        return "reglamento", ABSOLUTA
    if final and organica:
        return ("organica_senado" if "senado" in t else "organica"), ABSOLUTA
    if "enmiendas del senado" in t:
        return "senado", 0
    if _ENM.search(a) and "dictamen" not in a:
        return "enmienda", 0
    if t.startswith(("dictamenes de comisiones", "tramitacion directa", "proposicion de reforma")):
        return "texto", 0
    if "convenios" in t:
        return "convenio", 0
    return "otro", 0


def es_organica(titulo: str) -> bool:
    return bool(_ORG.search(norm(titulo)))


def clasificar(filas: list[list], tipos: list[str], titulos: list[str], expedientes: list[str | None], leyes: dict) -> None:
    """Añade a cada votación [11] síes necesarios, [12] resultado (1 sí, 0 no, 2 empate que se repite), [13] clase y [14] expediente."""
    for k, f in enumerate(filas):
        e = expedientes[k]
        org = es_organica(titulos[f[3]]) or bool(leyes.get(e, {}).get("organica"))
        c, hacen_falta = clase(tipos[f[2]], titulos[f[3]], f[4], org)
        si, no = f[5], f[6]
        sig = filas[k + 1] if k + 1 < len(filas) else None
        if si == no and sig and (sig[1], sig[3], sig[4]) == (f[1], f[3], f[4]):
            r = 2
        else:
            r = int(si >= hacen_falta if hacen_falta else si > no)
        f += [hacen_falta, r, c, e or ""]


_NADA = frozenset("del los las por para que con una sobre grupo parlamentario proposicion proyecto ley leyes congreso diputados votacion conjunto".split())


def _palabras(s: str) -> frozenset:
    return frozenset(w for w in re.findall(r"[a-z0-9ñ]{3,}", norm(s)) if w not in _NADA)


def buscar_expedientes(pares: list[tuple[str, str, str]], puntos: list[tuple[str, str, str]]) -> list[str | None]:
    """El expediente de cada (título, expediente de la fuente, fecha), contrastado con el Diario de Sesiones y el registro de leyes.

    La fuente asigna a veces el número de otro asunto. Se mira primero el orden del día de esa votación y de los tres
    días anteriores, y después todo lo demás. Vale el de la fuente si es el que más se parece; si no, el que se
    parezca con claridad y sin competidor cercano. En la duda, ninguno.
    """
    datos = [(e, _palabras(t), f and date.fromisoformat(f)) for e, t, f in puntos if not e.startswith("172")]  # la interpelación se llama casi igual que su moción
    hecho: dict[tuple, str | None] = {}

    def elegir(a: frozenset, e: str, cand: list, suelo: float, claro: float) -> str | None:
        por: dict[str, float] = {}
        for x, b, _ in cand:
            por[x] = max(por.get(x, 0), len(a & b) / max(1, len(a | b)))
        nota = sorted(((n, x) for x, n in por.items()), reverse=True)
        if not nota:
            return None
        if e and por.get(e, 0) >= max(suelo, nota[0][0] - 1e-9):
            return e
        return nota[0][1] if nota[0][0] >= claro and nota[0][0] - (nota[1][0] if len(nota) > 1 else 0) >= 0.15 else None
    for titulo, e, f in pares:
        if (titulo, e, f) not in hecho:
            a, d = _palabras(titulo), date.fromisoformat(f)
            hecho[titulo, e, f] = (elegir(a, e, [x for x in datos if x[2] and 0 <= (d - x[2]).days <= 3], 0.15, 0.45)
                                   or elegir(a, e, datos, 0.25, 0.55))
    return [hecho[p] for p in pares]
