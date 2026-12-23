"""Limpieza y tokenización. Las reglas de `norm` y `segmentos` se repiten en src/lib/texto.ts."""
from __future__ import annotations

import functools
import json
import re
import unicodedata

from pipeline.separar import MAPA, separar

# Restos de cabeceras, pies de página y avisos que la fuente deja dentro de las intervenciones.
_AVISO = re.compile(r"tambi[ée]n oficiales en las respectivas", re.I)
_FIN_AVISO = re.compile(r"D\. ?L\.?:? ?M?[-\d. /–]*|servicios de interpretaci[óo]n y transcripci[óo]n\.?", re.I)
_CABECERA = re.compile(r"cve: ?DSCD-\d+-[A-Z]+-\d+(?:-C\d+)?(?:\s*DIARIO DE SESIONES DEL CONGRESO DE LOS DIPUTADOS)?", re.I)
_RESTO = re.compile(r"DIARIO DE SESIONES DEL CONGRESO DE LOS DIPUTADOS")


def _sin_avisos(t: str) -> str:
    while True:
        m = _AVISO.search(t)
        if not m:
            return t
        ini = max(t.rfind(". ", 0, m.start()) + 1, m.start() - 200, 0)
        fin = m.end()
        for f in _FIN_AVISO.finditer(t, m.end(), min(len(t), m.end() + 600)):
            fin = f.end()
        t = t[:ini] + " " + t[fin:]


# Un espacio perdido tras un signo: «pregunta.(Protestas» o «¡Nooo!).¿Por qué».
_SIGNO = re.compile(r"(?<=[^\W\d_][.,;:!?)])(?=[¿¡(«])|(?<=[!?)][.,;:])(?=[¿¡(«])|(?<=[^\W\d_][!?;,])(?=[^\W\d_])")


@functools.lru_cache(maxsize=1)
def _pegadas() -> dict[str, str]:
    """Las palabras que la fuente junta, calculadas por `separar.preparar` al empezar la construcción."""
    return json.loads(MAPA.read_text(encoding="utf-8")) if MAPA.exists() else {}


def limpiar(t: str) -> str:
    t = unicodedata.normalize("NFC", t or "").replace("\u200c", "").replace("\u200b", "").replace("\u00ad", "")
    t = _SIGNO.sub(" ", separar(t, _pegadas()))
    t = _sin_avisos(t)
    t = _CABECERA.sub(" ", t)
    t = _RESTO.sub(" ", t)
    return re.sub(r"\s+", " ", t).strip()


_MAPA: dict[str, str] = {}


def _car(c: str) -> str:
    m = c.lower()
    if m == "ñ" or m == "ç":
        return m
    b = unicodedata.normalize("NFD", m)[0]
    return b if len(b) == 1 else c


def norm(t: str) -> str:
    """Minúsculas y sin tildes (conserva ñ y ç), carácter a carácter: no cambia la longitud."""
    out = []
    for c in t:
        r = _MAPA.get(c)
        if r is None:
            r = _MAPA[c] = _car(c)
        out.append(r)
    return "".join(out)


_PAR = re.compile(r"\([^()]*\)")


def sin_acotaciones(t: str) -> str:
    """Tapa lo que va entre paréntesis (aplausos, interrupciones de otros) conservando la longitud."""
    while True:
        n = _PAR.sub(lambda m: "|" * len(m.group()), t)
        if n == t:
            return n
        t = n


_PAL = re.compile(r"[a-z0-9ñç·]+")
# Dentro de una frase sólo puede haber espacios, guiones o apóstrofos entre dos palabras.
_CORTE = re.compile(r"[^a-z0-9ñç·\s\-'’]+")


def segmentos(t: str) -> list[list[str]]:
    return [p for p in (_PAL.findall(s) for s in _CORTE.split(sin_acotaciones(norm(t)))) if p]


VACIAS = frozenset("""
a al ante aqui asi aun aunque cada como con contra cual cuales cuando de del desde donde e el ella ellas ello ellos en
entre era eran es esa esas ese eso esos esta estaba estan estar estas este esto estos estoy fue fueron ha habia haber
hace hacen hacer hacia han has hasta hay he hemos hoy la las le les lo los mas me mi mis mucho muy nada ni no nos
nosotros nuestra nuestras nuestro nuestros o os otra otras otro otros para pero poco por porque pues que quien quienes
se sea sean ser si sido sin sobre solo somos son soy su sus tambien tan tanto te tenemos tener tiene tienen todo todos
toda todas tu tus un una unas uno unos usted ustedes va vamos van y ya yo i d l
""".split())
