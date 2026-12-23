"""Qué datos son de cada legislatura.

Los números de sesión, votación y expediente vuelven a empezar en cada una, así que nunca se mezclan: cada legislatura
tiene su carpeta en public/data y sus direcciones. La fuente publica un solo archivo; en cuanto trae datos de la siguiente
legislatura, la anterior se queda con la última copia limpia (data/raw/cerradas/<id>).
"""
from __future__ import annotations

import collections
import json
from pathlib import Path

from pipeline.texto import norm

RAIZ = Path(__file__).resolve().parents[1]
RAW = RAIZ / "data" / "raw"
MIN_DIPUTADOS = 300  # con menos, la fuente todavía no ha cargado la nueva Cámara
MESA_Y_DUDAS = ("MIXTO", "?", "GOB", "MESA", "COMP", None)
ALIAS = {"Cuesta Rodríguez, María del Socorro": "Cuesta Rodríguez, María"}


def leer(p: Path):
    return json.loads(p.read_text(encoding="utf-8"))


def _config() -> list[dict]:
    todas = leer(RAIZ / "config" / "legislaturas.json")
    for a, b in zip(todas, [*todas[1:], None]):
        a["primera"], a["fin"] = a is todas[0], b and b["constitucion"]
    return todas


LEGISLATURAS = _config()


def siguiente(leg: dict) -> dict | None:
    return next((x for x in LEGISLATURAS if x["numero"] == leg["numero"] + 1), None)


def dentro(leg: dict, fecha: str | None) -> bool:
    """Si una fecha es de la legislatura. La primera se queda con lo que no tenga fecha."""
    if not fecha:
        return leg["primera"]
    return (leg["primera"] or fecha >= leg["constitucion"]) and (not leg["fin"] or fecha < leg["fin"])


def sesiones(datos: Path, leg: dict) -> list[Path]:
    return sorted((datos / "sesiones").glob(f"DSCD-{leg['numero']}-*.json"))


def votaciones(datos: Path, leg: dict) -> list[Path]:
    return [f for f in sorted((datos / "votaciones").glob("*.json")) if dentro(leg, f.stem)]


def empezada(datos: Path, leg: dict) -> bool:
    """La fuente ya trae algo de esta legislatura: a partir de ahí, su lista de diputados deja de servir para la anterior."""
    dip = datos / "diputados.json"
    return bool(sesiones(datos, leg) or votaciones(datos, leg)) or (
        dip.exists() and any((f.get("alta") or "") >= leg["elecciones"] for f in leer(dip).values()))


def origen(leg: dict, raw: Path = RAW) -> Path:
    cerrada = raw / "cerradas" / leg["id"] / "data"
    return cerrada if cerrada.exists() else raw / "congreso" / "data"


def censo(datos: Path, leg: dict) -> dict[str, dict]:
    """Quién ha tenido escaño. Si la fuente mezcla legislaturas, fuera quien no esté en ésta."""
    todos = leer(datos / "diputados.json")
    if leg["primera"]:
        return todos
    votan = {ALIAS.get(n, n) for f in votaciones(datos, leg) for n, *_ in leer(f)["diputados"]}
    out = {}
    for n, f in todos.items():
        if f["alta"] < leg["elecciones"]:
            if n not in votan:
                continue
            f = {**f, "alta": leg["constitucion"]}  # conserva la fecha de su primera legislatura
        if f.get("baja") and f["baja"] < leg["constitucion"]:
            f = {k: v for k, v in f.items() if k != "baja"}
        out[n] = f
    return out


class Reparto:
    """El partido de cada persona, según su grupo ese día.

    XV: el del grupo, y el Mixto repartido a mano. Desde la XVI, el de la candidatura, porque hay grupos de varios partidos;
    quien acaba en el Mixto dejando atrás un grupo propio de su partido pasa a «otros».
    """

    def __init__(self, leg: dict, cfg: dict, diputados: dict, pares):
        self.leg, self.dip = leg, diputados
        self.mixto = {norm(k): v for k, v in cfg["mixto"].get(leg["id"], {}).items()}
        self.grupos = {k: v for k, v in cfg["grupos"].items() if v in leg["partidos"]}
        self.listas = {**{norm(k): k for k in leg["partidos"]}, **{norm(k): v for k, v in cfg["candidaturas"].items() if v in leg["partidos"]}}
        pares, self.propios = set(pares), set()
        if leg["partido_segun"] == "candidatura":
            c: dict[str, collections.Counter] = collections.defaultdict(collections.Counter)
            for n, g in pares:
                if n in diputados and g not in ("?", "GOB", "MESA", "COMP", None):
                    c[self.candidatura(n)][g != "MIXTO"] += 1
            self.propios = {p for p, x in c.items() if x[True] > x[False]}
            # Un grupo de un solo partido sirve también para quien habla y no está en la lista.
            g_p: dict[str, collections.Counter] = collections.defaultdict(collections.Counter)
            for n, g in pares:
                if n in diputados and g not in MESA_Y_DUDAS:
                    g_p[g][self.candidatura(n)] += 1
            self.grupos.update({g: x.most_common(1)[0][0] for g, x in g_p.items() if max(x.values()) >= 0.95 * sum(x.values())})

    def candidatura(self, dip: str) -> str:
        f = self.dip[dip]["formacion"]
        p = self.listas.get(norm(f))
        if p is None:
            raise SystemExit(f"Candidatura desconocida: «{f}» ({dip}). Añadir a config/partidos.json y a config/legislaturas.json")
        return p

    def de(self, dip: str, grupo: str | None) -> str:
        ap = norm(dip.split(",")[0])
        if self.leg["partido_segun"] == "candidatura":
            p = self.mixto.get(ap) or self.candidatura(dip)
            return "OTROS" if grupo == "MIXTO" and ap not in self.mixto and p in self.propios else p
        if grupo in self.grupos and grupo != "GOB":
            return self.grupos[grupo]
        if grupo == "MIXTO":
            if ap not in self.mixto:
                raise SystemExit(f"Sin partido: {dip} (MIXTO). Añadir a config/partidos.json")
            return self.mixto[ap]
        return self.candidatura(dip)

    def turno(self, grupo: str, dip: str | None, orador: str) -> str | None:
        """El partido de una intervención; None si no se sabe."""
        if grupo == "GOB":
            return "GOB"
        if self.leg["partido_segun"] == "candidatura" and dip:
            return self.de(dip, grupo)
        if grupo == "MIXTO":
            return self.mixto.get(norm(dip.split(",")[0]) if dip else norm(orador))
        return self.grupos.get(grupo)
