"""Construye los archivos estáticos del buscador de palabras.

Salida en public/data (sin versionar): legislaturas.json y, en una carpeta por legislatura:
  meta.json            sesiones, oradores, partidos, intervenciones y fecha de los datos
  i/<n>.json           índice término -> intervenciones, repartido en FRAGMENTOS archivos
  t/<n>.json           textos, en bloques de intervenciones consecutivas
  temas.json           menciones de cada tema en el Pleno, mes a mes
"""
from __future__ import annotations

import collections
import difflib
import json
import os
import re
import shutil
import sys
import unicodedata
from multiprocessing import Pool
from pathlib import Path

from pipeline import perfiles, texto
from pipeline.legislaturas import ALIAS, LEGISLATURAS, MIN_DIPUTADOS, RAW, Reparto, censo, empezada, leer as leer_json, origen, sesiones as archivos, siguiente, votaciones
from pipeline.mesa import leer_mesa
from pipeline.separar import preparar
from pipeline.texto import VACIAS, limpiar, norm, segmentos, sin_acotaciones

RAIZ = Path(__file__).resolve().parents[1]
SALIDA = RAIZ / "public" / "data"
FRAGMENTOS = 1024
MIN_FRASE = 12       # intervenciones mínimas para indexar una expresión de 2 o 3 palabras
MIN_TURNOS_MESA = 5  # para decir en un perfil que esa persona ha presidido sesiones
BLOQUE = 60_000      # caracteres de texto por bloque
PROCESOS = min(4, os.cpu_count() or 1)


ES_GOBIERNO = re.compile(r"\bministr|president[ea] del gobierno", re.I)
NO_TIENE = re.compile(r"no tiene (?:usted )?(?:ya )?(?:el turno de |la |el uso de la )palabra")


def limpiar_organo(o: str | None) -> str:
    return re.sub(r"\s*Pág\. ?\d+\s*", " ", o or "").strip()


def frase_figaredo(ruta: str) -> list[dict]:
    """Veces que la Presidencia le dice a Figaredo que no tiene la palabra (para el huevo de Pascua)."""
    d = json.loads(Path(ruta).read_text(encoding="utf-8"))
    out = []
    for i in d["intervenciones"]:
        if i.get("grupo") != "MESA":
            continue
        t = limpiar(i.get("texto") or "")
        n = sin_acotaciones(norm(t))
        for m in NO_TIENE.finditer(n):
            if "figaredo" in n[max(0, m.start() - 40):m.end() + 30]:
                ini = max(t.rfind(". ", 0, m.start()) + 1, t.rfind(") ", 0, m.start()) + 1, 0)
                fin = min([x for x in (t.find(c, m.end()) for c in ".!") if x >= 0] or [len(t)]) + 1
                out.append({"id": d["id"], "fecha": d["fecha"], "organo": limpiar_organo(d["organo"]), "texto": t[ini:fin].strip()})
    return out


def fnv(t: str) -> int:
    h = 0x811C9DC5
    for b in t.encode():
        h = ((h ^ b) * 0x01000193) & 0xFFFFFFFF
    return h


def slug(t: str) -> str:
    t = unicodedata.normalize("NFD", t.lower())
    return re.sub(r"[^a-z0-9]+", "-", "".join(c for c in t if unicodedata.category(c) != "Mn")).strip("-")


def leer(ruta: str) -> dict:
    d = json.loads(Path(ruta).read_text(encoding="utf-8"))
    d["mesa"] = [i["orador"] for i in d["intervenciones"]
                 if i.get("grupo") == "MESA" and i.get("orador") and re.match(r"(vice)?president", i.get("cargo") or "", re.I)]
    d["intervenciones"] = [
        {**{k: i.get(k) for k in ("orden", "orador", "cargo", "grupo")}, "texto": limpiar(i.get("texto") or "")}
        for i in d["intervenciones"] if i.get("grupo") not in ("MESA", "COMP")
    ]
    return d


def frases(seg: list[str]):
    """Expresiones de 2 y 3 palabras que no empiezan ni acaban en palabra vacía."""
    n = len(seg)
    for a in range(n - 1):
        if seg[a] in VACIAS or len(seg[a]) < 2:
            continue
        for l in (2, 3):
            if a + l <= n and seg[a + l - 1] not in VACIAS and len(seg[a + l - 1]) > 1:
                yield " ".join(seg[a:a + l])


# Palabras muy comunes que delatan la lengua de una frase.
_ES = frozenset("el los las y del con una un por es su muy pero lo como ha se al sus más está son hay usted ustedes".split())
_OTRAS = frozenset("""els les amb i per és dels aquest aquesta això perquè ens hem ha són molt vostès nosaltres
    os as máis unha polo pola non e do da dos das na no é moi pero tamén ao este
    eta ez da du dugu ere dira dute izan bat hau hori gure baina""".split())


def contar_grafias(arg: tuple[list[str], frozenset]) -> dict[str, collections.Counter]:
    """Cómo se escribe de verdad cada palabra que se va a enseñar; con «*», las veces que sale en frases en castellano."""
    textos, quiero = arg
    out: dict[str, collections.Counter] = collections.defaultdict(collections.Counter)
    for t in textos:
        for frase in re.split(r"[.!?¡¿]+", t):
            ps = re.findall(r"[^\W\d_]+(?:·[^\W\d_]+)*", frase)
            hay = [(k, w) for k, w in ((norm(w), w) for w in ps) if k in quiero]
            if not hay:
                continue
            min_ = [w.lower() for w in ps]
            es = sum(w in _ES for w in min_) >= sum(w in _OTRAS for w in min_)
            for k, w in hay:
                out[k][w] += 1
                out[k]["*"] += es
    return dict(out)


def contar_frases(textos: list[str]) -> collections.Counter:
    c: collections.Counter = collections.Counter()
    for t in textos:
        c.update({f for s in segmentos(t) for f in frases(s)})
    # Lo que sale una sola vez en un cuarto del corpus no puede pesar en el umbral.
    return collections.Counter({k: v for k, v in c.items() if v > 1})


_FRASES: frozenset = frozenset()


def _ini(f: frozenset) -> None:
    global _FRASES
    _FRASES = f


def indexar(arg: tuple[int, list[str]]) -> tuple[dict[str, list[int]], list[int], dict[str, int]]:
    base, textos = arg
    ind: dict[str, list[int]] = collections.defaultdict(list)
    largos = []
    for k, t in enumerate(textos):
        c: collections.Counter = collections.Counter()
        n = 0
        for s in segmentos(t):
            n += len(s)
            c.update(p for p in s if p not in VACIAS)
            c.update(f for f in frases(s) if f in _FRASES)
        largos.append(n)
        for term, v in c.items():
            ind[term] += (base + k, v)
    return dict(ind), largos, {}


class Oradores:
    def __init__(self, diputados: dict, reparto: Reparto):
        self.dip = {norm(k.split(",")[0]): k for k in diputados}
        self.dip.update({norm(nombre(k)): k for k in diputados})
        for k in diputados:  # «Olano Vela, Jaime Eduardo de» aparece como «De Olano Vela»
            ap, _, nom = k.partition(", ")
            m = re.search(r" (de(?: la| los| las)?|del)$", nom)
            if m:
                self.dip[norm(f"{m[1]} {ap}")] = k
        self.reparto = reparto
        self.cache: dict[str, str | None] = {}
        self.dudosos: dict[str, str] = {}
        self.sin: collections.Counter = collections.Counter()

    def diputado(self, orador: str) -> str | None:
        o = norm(orador).strip()
        if o not in self.cache:
            r = self.dip.get(o)
            if r is None and o:
                pre = {v for k, v in self.dip.items() if k.startswith(o + " ") and k != norm(nombre(v))}
                cerca = difflib.get_close_matches(o, self.dip, n=1, cutoff=0.87) if " " in o else []
                r = pre.pop() if len(pre) == 1 else self.dip[cerca[0]] if cerca else None
                if r:
                    self.dudosos[orador] = r
            self.cache[o] = r
        return self.cache[o]

    def partido(self, grupo: str, dip: str | None, orador: str) -> str | None:
        return self.reparto.turno(grupo, dip, orador)


def nombre(dip: str) -> str:
    ap, _, nom = dip.partition(", ")
    return f"{nom} {ap}".strip()


def temas_por_mes(temas: list, indice: dict[str, list[int]], sesion: list[int], largos: list[int], sesiones: list) -> dict:
    """Menciones de cada tema y palabras dichas en el Pleno cada mes, con todos los meses seguidos."""
    a, b = (int(f[:4]) * 12 + int(f[5:7]) - 1 for f in (sesiones[0][1], sesiones[-1][1]))
    meses = {f"{k // 12}-{k % 12 + 1:02d}": k - a for k in range(a, b + 1)}
    mes = [None if s[2] else meses[s[1][:7]] for s in sesiones]
    palabras = [0] * len(meses)
    for s, n in zip(sesion, largos):
        if mes[s] is not None:
            palabras[mes[s]] += n
    usos = []
    for t in temas:
        u = [0] * len(meses)
        for term in {norm(x) for x in t["terminos"]}:
            v = indice.get(term, [])
            for k in range(0, len(v), 2):
                m = mes[sesion[v[k]]]
                if m is not None:
                    u[m] += v[k + 1]
        usos.append(u)
    return {"palabras": palabras, "usos": usos}


def escribir(ruta: Path, dato) -> None:
    ruta.write_text(json.dumps(dato, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def pares(ruta: str) -> set[tuple]:
    """Quién aparece con qué grupo en una sesión."""
    return {(i.get("orador"), i.get("grupo")) for i in leer_json(Path(ruta))["intervenciones"]}


def construir(leg: dict, ORIGEN: Path, tmp: Path, pub: dict, raw: Path) -> dict | None:
    """Los archivos de una legislatura y su informe. None si la fuente todavía no trae bastante para enseñarla."""
    cfg = lambda n: json.loads((RAIZ / "config" / n).read_text(encoding="utf-8"))
    partidos, fechas, temas, gobierno = (cfg(f"{n}.json") for n in ("partidos", "fechas", "temas", "gobierno"))
    diputados = censo(ORIGEN, leg)
    rutas = [str(f) for f in archivos(ORIGEN, leg)]
    if not rutas or len(diputados) < MIN_DIPUTADOS:
        return None
    # Antes de abrir los procesos que limpian los textos. Al empezar una legislatura hay pocas palabras de las que aprender: se suman las anteriores.
    preparar(rutas + [str(f) for a in LEGISLATURAS if a["numero"] < leg["numero"] for f in archivos(origen(a, raw), a)])
    texto._pegadas.cache_clear()
    with Pool(PROCESOS) as p:
        sesiones = p.map(leer, rutas, chunksize=10)
        de_mesa = p.map(leer_mesa, [(r, diputados, fechas) for r in rutas], chunksize=10)
        figaredo = [x for l in p.map(frase_figaredo, rutas, chunksize=10) for x in l]
    for s in sesiones:
        s["fecha"] = s["fecha"] or fechas.get(s["id"])
    sin_fecha = [s["id"] for s in sesiones if not s["fecha"]]
    if sin_fecha:
        raise SystemExit(f"Sesiones sin fecha (añadir a config/fechas.json): {sin_fecha}")
    sesiones.sort(key=lambda s: (s["fecha"], s["serie"], s["numero"], s["id"]))

    reparto = Reparto(leg, partidos, diputados, [(ALIAS.get(n, n), g) for f in votaciones(ORIGEN, leg) for n, g, *_ in leer_json(f)["diputados"]])
    ora = Oradores(diputados, reparto)
    if not leg["primera"] and not reparto.propios:  # aún sin votaciones: los grupos salen de las intervenciones
        reparto = Reparto(leg, partidos, diputados, [(ora.diputado(o or ""), g) for r in rutas for o, g in pares(r)])
        ora = Oradores(diputados, reparto)
    claves_p = leg["partidos"]
    habitual: dict[str, collections.Counter] = collections.defaultdict(collections.Counter)
    for s in sesiones:
        for i in s["intervenciones"]:
            d = ora.diputado(i["orador"] or "")
            if d and i["grupo"] not in ("?", "GOB"):
                habitual[d][ora.partido(i["grupo"], d, i["orador"])] += 1

    ses_out, sp_out, textos, ids_or, lista_or = [], [], [], {}, []
    excluidas: collections.Counter = collections.Counter()
    for s in sesiones:
        validas = []
        for i in s["intervenciones"]:
            if not i["texto"]:
                excluidas["sin texto"] += 1
                continue
            # La fuente marca como Gobierno a invitados con cargos tipo «vicepresidenta de una asociación».
            if i["grupo"] == "GOB" and not ES_GOBIERNO.search(i["cargo"] or ""):
                excluidas[f"invitado: {i['orador']}"] += 1
                continue
            alias = gobierno.get(i["orador"], "") if i["grupo"] == "GOB" else ""
            d = ora.diputado(alias[1:] if alias.startswith("@") else i["orador"] or "")
            if i["grupo"] == "?":
                part = habitual[d].most_common(1)[0][0] if d and habitual[d] else None
                if part is None:
                    excluidas[f"cargo externo: {i['orador']}"] += 1
                    continue
            else:
                part = ora.partido(i["grupo"], d, i["orador"])
                if part is None:
                    raise SystemExit(f"Sin partido: {i['orador']} ({i['grupo']}) en {s['id']}. Añadir a config/partidos.json")
            clave = d or alias or i["orador"]
            if clave not in ids_or:
                ids_or[clave] = len(lista_or)
                lista_or.append([nombre(d) if d else clave, 1 if d else 0, None])
            if not d and not alias:
                ora.sin[(i["orador"], i["grupo"])] += 1
            if i["grupo"] == "GOB" and i["cargo"]:
                lista_or[ids_or[clave]][2] = re.sub(r"\s+", " ", i["cargo"])
            validas.append((i, ids_or[clave], claves_p.index(part)))
        if not validas:
            continue
        organo = limpiar_organo(s["organo"])
        n_s = len(ses_out)
        ses_out.append([s["id"], s["fecha"], 0 if s["serie"] == "PL" else 1, organo])
        for i, o, p_ in validas:
            sp_out.append([n_s, o, p_])
            textos.append(i["texto"])

    total = len(textos)
    if not total:
        return None
    paso = -(-total // PROCESOS)
    trozos = [(a, textos[a:a + paso]) for a in range(0, total, paso)]
    with Pool(PROCESOS) as p:
        cuenta: collections.Counter = collections.Counter()
        for c in p.imap(contar_frases, [t for _, t in trozos]):
            cuenta.update(c)
    buenas = frozenset(k for k, v in cuenta.items() if v >= MIN_FRASE)
    del cuenta
    with Pool(PROCESOS, _ini, (buenas,)) as p:
        partes = p.map(indexar, trozos)

    indice: dict[str, list[int]] = {}
    largos: list[int] = []
    for ind, l, _ in partes:
        largos += l
        for t, v in ind.items():
            if t in indice:
                indice[t] += v
            else:
                indice[t] = v
    frag: list[dict] = [{} for _ in range(FRAGMENTOS)]
    n_term = 0
    for t, v in indice.items():
        # [salto, -veces si es más de una, salto, ...]
        if len(v) == 2 and v[1] < 2:
            continue  # aparece una única vez: ruido de transcripción en su mayoría
        out, ant = [], 0
        for a in range(0, len(v), 2):
            out.append(v[a] - ant + (1 if a == 0 else 0))
            ant = v[a]
            if v[a + 1] > 1:
                out.append(-v[a + 1])
        frag[fnv(t) % FRAGMENTOS][t] = out
        n_term += 1

    (tmp / "i").mkdir(parents=True)
    (tmp / "t").mkdir()
    for n, f in enumerate(frag):
        escribir(tmp / "i" / f"{n}.json", f)
    bloques, a = [], 0
    while a < total:
        b, tam = a, 0
        while b < total and (b == a or tam + len(textos[b]) <= BLOQUE):
            tam += len(textos[b])
            b += 1
        escribir(tmp / "t" / f"{len(bloques)}.json", textos[a:b])
        bloques.append(a)
        a = b

    def grafias(quiero: set[str]) -> dict[str, str]:
        suma: dict[str, collections.Counter] = collections.defaultdict(collections.Counter)
        with Pool(PROCESOS) as p:
            for r in p.imap(contar_grafias, [(t, frozenset(quiero)) for _, t in trozos]):
                for k, c in r.items():
                    suma[k].update(c)
        out = {}
        for k, c in suma.items():
            es = c.pop("*", 0)
            if es >= 0.6 * sum(c.values()):  # fuera las palabras que casi siempre se dicen en otra lengua
                out[k] = c.most_common(1)[0][0]
        return out

    ora_mesa = Oradores(diputados, reparto)  # aparte, para no ensuciar el informe de nombres corregidos
    turnos_mesa = collections.Counter(ora_mesa.diputado(o) for s in sesiones for o in s["mesa"])
    # Uno o dos turnos sueltos suelen ser errores de la fuente (le pasa a Pedro Sánchez).
    presiden = {d for d, n in turnos_mesa.items() if d and n >= MIN_TURNOS_MESA} | {leg["presidenta"]} & diputados.keys()
    def cargo_partido(x: list) -> int | None:
        """Partido de quien toma la palabra; los invitados no tienen."""
        if x[1] in ("COMP", "?", "MESA") or not x[1]:
            return None
        p = ora_mesa.partido(x[1], ora_mesa.diputado(x[0] or ""), x[0] or "")
        return claves_p.index(p) if p else None

    def quien_preside(m: list, s: dict) -> str:
        """En el Pleno, «Presidenta» es siempre la del Congreso, salvo en la sesión constitutiva, que abre la Mesa de Edad."""
        d = next((k for k in diputados if k.startswith("Rodríguez Gómez de Celis")), None) if "celis" in norm(m[0] or "") else ora_mesa.diputado(m[0] or "")
        if d and not d.startswith("Sánchez Pérez-Castejón"):
            return nombre(d)
        return nombre(leg["presidenta"]) if m[0] == "Presidenta" and s["fecha"] > leg["constitucion"] else ""

    fotos = json.loads((RAIZ / "config" / "fotos.json").read_text(encoding="utf-8")) if (RAIZ / "config" / "fotos.json").exists() else {}
    resumen = perfiles.construir(tmp, ORIGEN, diputados, ids_or, leg, reparto, sp_out, largos, indice, temas,
                                 [[k, partidos["nombres"][k]] for k in claves_p], fotos, presiden, nombre, slug, escribir, grafias,
                                 de_mesa, limpiar_organo, cargo_partido, quien_preside)
    escribir(tmp / "figaredo.json", sorted(figaredo, key=lambda x: x["fecha"] or "", reverse=True))
    escribir(tmp / "temas.json", temas_por_mes(temas, indice, [x[0] for x in sp_out], largos, ses_out))
    ses_col, ant = [], 0
    for n_s, _, _ in sp_out:
        ses_col.append(n_s - ant)
        ant = n_s
    escribir(tmp / "meta.json", {
        "publicado": pub["created_at"][:10], "fragmentos": FRAGMENTOS,
        "ultima": ses_out[-1][1], "vacias": sorted(VACIAS),
        "partidos": [[k, partidos["nombres"][k]] for k in claves_p],
        "sesiones": ses_out, "oradores": lista_or, "bloques": bloques,
        "iSesion": ses_col, "iOrador": [x[1] for x in sp_out], "iPartido": [x[2] for x in sp_out], "iPalabras": largos,
        "temas": temas,
    })
    return {
        "publicacion": pub["created_at"], "ultima": ses_out[-1][1], "sesiones": len(ses_out), "intervenciones": total, "palabras": sum(largos),
        "terminos": n_term, "expresiones": len(buenas), "bloques": len(bloques), **resumen,
        "nombres_corregidos": ora.dudosos, "sin_ficha": {f"{o} ({g})": n for (o, g), n in ora.sin.most_common()},
        "excluidas": dict(excluidas),
    }


def main(raw: Path = RAW, salida: Path = SALIDA, informe: Path = RAIZ / "data" / "informe.json") -> None:
    tmp = salida.with_name(salida.name + ".nuevo")
    if tmp.exists():
        shutil.rmtree(tmp)
    tmp.mkdir(parents=True)
    hechas: dict[str, dict] = {}
    for leg in LEGISLATURAS:
        datos, sig = origen(leg, raw), siguiente(leg)
        if sig and empezada(datos, sig):
            raise SystemExit(f"Los datos de la {leg['nombre']} ya traen la {sig['nombre']} y no hay copia limpia en {raw / 'cerradas' / leg['id']}")
        pub = leer_json((datos.parent if datos.parent.parent.name == "cerradas" else raw) / "publicacion.json")
        r = construir(leg, datos, tmp / leg["id"], pub, raw)
        if r:
            hechas[leg["id"]] = r
            print(leg["nombre"], {k: v for k, v in r.items() if isinstance(v, (int, str))})
        else:
            shutil.rmtree(tmp / leg["id"], ignore_errors=True)
            print(f"{leg['nombre']}: la fuente aún no trae bastantes datos")
    if not hechas:
        raise SystemExit("No hay ninguna legislatura con datos")
    # En qué otras legislaturas tiene perfil cada persona.
    censos = {k: leer_json(tmp / k / "diputados.json") for k in hechas}
    ids = {k: {d["id"] for d in c["lista"]} for k, c in censos.items()}
    if len(censos) > 1:
        for k, c in censos.items():
            for d in c["lista"]:
                d["otras"] = [x for x in ids if x != k and d["id"] in ids[x]]
            escribir(tmp / k / "diputados.json", c)
    escribir(tmp / "legislaturas.json", [{"id": x["id"], "nombre": x["nombre"], "desde": x["constitucion"], "hasta": x["fin"], "datos": x["id"] in hechas} for x in LEGISLATURAS])
    if salida.exists():
        shutil.rmtree(salida)
    tmp.rename(salida)
    informe.write_text(json.dumps({"legislaturas": hechas}, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    sys.exit(main())
