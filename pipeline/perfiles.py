"""Datos de los perfiles de diputados, a partir de lo que ya ha calculado build.py.

  diputados.json   una línea por diputado y las medianas de la Cámara y de cada partido
  votos.json       las votaciones y el voto mayoritario de cada grupo y de cada partido
  partidos.json    temas y palabras propias de cada partido
  v/<fecha>.json   quién ocupaba escaño ese día, con qué partido y grupo, y qué votó
  d/<id>.json      comisiones, voto en cada votación, preguntas escritas, temas y palabras propias
"""
from __future__ import annotations

import collections
import glob
import json
import math
import re
import statistics
from pathlib import Path

from pipeline import mesa
from pipeline.mayorias import buscar_expedientes, clasificar
from pipeline.texto import norm

# El Grupo Mixto no figura: reúne partidos distintos y su «mayoría» no significa nada.
GRUPOS = ["PP", "PSOE", "VOX", "SUMAR", "ERC", "JUNTS", "BILDU", "PNV"]
ALIAS = {"Cuesta Rodríguez, María del Socorro": "Cuesta Rodríguez, María"}
CONSTITUCION = "2023-08-17"
PLENA = "2023-09-30"      # quien llegó después, o se fue antes del final, no entra en las medianas
MIN_PALABRAS = 5000       # por debajo no se calculan temas ni palabras propias
CORTESIA = frozenset("""señora señoras señor señores señoria señorias muchisimas gracias gracies grazas eskerrik asko egun mila esker
    jaun jauna jaunak andre andrea andreok arratsalde guztioi grupo parlamentario bonic saludo saludos""".split())
MIN_MEDIANA = 5
N_PALABRAS = 18
N_CANDIDATAS = 90     # se recortan a N_PALABRAS tras quitar las que no son castellanas
N_PREGUNTAS = 8


def mayoria(votos: collections.Counter) -> str:
    """S, N o A si es lo que más votó el grupo; «=» si hubo empate o nadie votó."""
    m = [(votos[k], k) for k in "SNA" if votos[k]]
    m.sort(reverse=True)
    return "=" if not m or (len(m) > 1 and m[0][0] == m[1][0]) else m[0][1]


def leer_votos(origen: Path, diputados: dict, mixto: dict, ids_p: list[str], ident, puntos: list) -> tuple[dict, dict, dict, dict]:
    dias = [json.loads(Path(f).read_text(encoding="utf-8")) for f in sorted(glob.glob(str(origen / "votaciones" / "*.json")))]
    total = sum(len(d["votaciones"]) for d in dias)
    titulos: dict[str, int] = {}
    tipos: dict[str, int] = {}
    # El archivo de votaciones deja casi todos los números en blanco; el conjunto por semanas trae más, con errores.
    pistas = {v["id"]: v.get("exp") for f in glob.glob(str(origen.parent / "datasets" / "20*.json"))
              for v in json.loads(Path(f).read_text(encoding="utf-8")).get("votaciones", [])}
    exp: list[str] = []
    filas, votos = [], {d: [" "] * total for d in diputados}
    grupos: dict[str, list[list]] = collections.defaultdict(list)
    por_dia: dict[str, dict] = {}
    partidos_v = [p for p in ids_p if p != "GOB"]
    for d in dias:
        gente = [(ALIAS.get(n, n), g) for n, g, *_ in d["diputados"]]
        ajenos = [n for n, _ in gente if n not in votos]
        if ajenos:
            raise SystemExit(f"Votan personas que no están en diputados.json: {ajenos}")
        # El primer día de un suplente la fuente puede poner «?»: vale su último grupo o su candidatura.
        partidos_d = [partido(n, diputados[n], g if g != "?" else (grupos[n][-1][1] if grupos[n] else None), {"mixto": mixto}) for n, g in gente]
        fecha = d["votaciones"][0]["fecha"] if d["votaciones"] else None
        if len({v["fecha"] for v in d["votaciones"]}) > 1 or fecha in por_dia:
            raise SystemExit(f"Un archivo de votaciones mezcla fechas o las repite: {fecha}")
        por_dia[fecha] = {"gente": [[ident(n), ids_p.index(p), g] for (n, g), p in zip(gente, partidos_d)], "votos": {v["id"]: v["v"] for v in d["votaciones"]}}
        for v in sorted(d["votaciones"], key=lambda v: (v["sesion"], v["numero"])):
            if len(v["v"]) != len(gente):
                raise SystemExit(f"Votación {v['id']}: {len(v['v'])} votos para {len(gente)} diputados")
            c = collections.Counter(v["v"])
            secreta = set(v["v"]) == {"-"}
            if not secreta and (c["S"], c["N"], c["A"]) != (v["si"], v["no"], v["abst"]):
                raise SystemExit(f"Votación {v['id']}: los votos individuales no suman el resultado")
            k = len(filas)
            por = {g: collections.Counter() for g in GRUPOS}
            por_p = {p: collections.Counter() for p in partidos_v}
            for p, x in zip(partidos_d, v["v"]):
                por_p[p][x] += 1
            por_p["OTROS"].clear()  # no son un partido: son personas sueltas del Grupo Mixto
            for (n, g), x in zip(gente, v["v"]):
                votos[n][k] = x
                if g in por:
                    por[g][x] += 1
                if g != "?" and (not grupos[n] or grupos[n][-1][1] != g):
                    grupos[n].append([k, g])
            t = re.sub(r"\s+", " ", v["titulo"]).strip()
            exp.append(v["exp"] or pistas.get(v["id"]) or "")
            filas.append([v["id"], v["fecha"], tipos.setdefault(v["tipo"], len(tipos)), titulos.setdefault(t, len(titulos)),
                          re.sub(r"\s+", " ", v["subgrupo"] or "").strip(), v["si"], v["no"], v["abst"], v["novota"],
                          "".join(mayoria(por[g]) for g in GRUPOS),
                          "".join(mayoria(por_p[p]) for p in partidos_v)])
    leyes = {x["exp"]: x for x in json.loads((origen / "leyes.json").read_text(encoding="utf-8"))["iniciativas"]}
    nombres = list(titulos)
    buenos = buscar_expedientes([(nombres[f[3]], e, f[1]) for f, e in zip(filas, exp)], puntos + [(e, x["titulo"], "") for e, x in leyes.items()])
    clasificar(filas, list(tipos), nombres, buenos, leyes)
    return {"grupos": GRUPOS, "partidos": partidos_v, "tipos": list(tipos), "titulos": list(titulos), "filas": filas}, votos, grupos, por_dia


def recuento(voto: str, grupos: list[list], filas: list[list]) -> dict:
    """Votaciones con el diputado en el cargo, en cuántas votó y en cuántas se apartó de la mayoría de su grupo."""
    r = {"total": 0, "votos": 0, "comparables": 0, "distintos": 0}
    tramo = -1
    for k, x in enumerate(voto):
        while tramo + 1 < len(grupos) and grupos[tramo + 1][0] <= k:
            tramo += 1
        if x in " -":
            continue
        r["total"] += 1
        if x == "X":
            continue
        r["votos"] += 1
        g = grupos[max(tramo, 0)][1] if grupos else ""
        m = filas[k][9][GRUPOS.index(g)] if g in GRUPOS else "="
        if m != "=":
            r["comparables"] += 1
            r["distintos"] += m != x
    return r


def palabras_propias(indice: dict[str, list[int]], orador: list[int], palabras: list[int], es_dip: set[int],
                     clave: list[int] | None = None, minimo: float = 3, tope: int = N_CANDIDATAS) -> dict[int, list]:
    """Palabras que cada diputado usa mucho más que el conjunto: razón de probabilidades con corrección por tamaño."""
    # «clave» agrupa por otra cosa (el partido); quién habla sigue sirviendo para descartar rarezas.
    clave = clave or orador
    total = sum(palabras)
    n_o = collections.Counter()
    for o, n in zip(clave, palabras):
        n_o[o] += n
    cand: dict[int, list] = collections.defaultdict(list)
    for t, v in indice.items():
        if " " in t or t in CORTESIA or len(t) < 4 or len(v) < 6:
            continue
        usos: collections.Counter = collections.Counter()
        veces: collections.Counter = collections.Counter()
        quien = set()
        for a in range(0, len(v), 2):
            o = clave[v[a]]
            usos[o] += v[a + 1]
            veces[o] += 1
            quien.add(orador[v[a]])
        # Con pocos hablantes suele ser una errata, un nombre propio o una lengua que usan muy pocos.
        if len(quien) < 12:
            continue
        g = sum(usos.values())
        for o, u in usos.items():
            if o not in es_dip or u < 6 or veces[o] < 3 or n_o[o] < MIN_PALABRAS:
                continue
            p = g / total
            a0 = 2000 * p
            razon = (u / n_o[o]) / ((g - u + 1) / (total - n_o[o]))
            if razon < minimo:
                continue
            z = (math.log((u + a0) / (n_o[o] + 2000 - u - a0)) - math.log(p / (1 - p))) / math.sqrt(1 / (u + a0))
            cand[o].append((z, t, u, round(razon, 1)))
    out = {}
    for o, c in cand.items():
        elegidas: list = []
        for z, t, u, r in sorted(c, reverse=True):
            # Singular y plural de la misma palabra ocuparían dos huecos.
            if any(t.rstrip("s") == e[0].rstrip("s") or t[:-2] == e[0] or e[0][:-2] == t for e in elegidas):
                continue
            elegidas.append([t, u, r])
            if len(elegidas) == tope:
                break
        out[o] = elegidas
    return out


def comisiones(origen: Path, diputados: dict) -> dict[str, list]:
    out: dict[str, list] = collections.defaultdict(list)
    for organo, gente in json.loads((origen / "comisiones.json").read_text(encoding="utf-8")).items():
        for m in gente:
            n = ALIAS.get(m["nombre"], m["nombre"])
            if n in diputados and not m["baja"] and not m["cargo"].startswith("Letrad"):
                out[n].append([organo, m["cargo"]])
    return out


def preguntas(origen: Path, diputados: dict) -> dict[str, dict]:
    out: dict[str, dict] = {d: {"total": 0, "contestadas": 0, "solas": 0, "ultimas": []} for d in diputados}
    todas = json.loads((origen / "preguntas.json").read_text(encoding="utf-8"))["preguntas"]
    todas.sort(key=lambda q: (q["presentada"] or "", q["exp"]), reverse=True)
    for q in todas:
        autores = {ALIAS.get(a[0], a[0]) for a in q["autores"]}
        for a in autores & out.keys():
            p = out[a]
            p["total"] += 1
            p["contestadas"] += q["estado"] == "contestada"
            p["solas"] += len(autores) == 1
            if len(p["ultimas"]) < N_PREGUNTAS:
                p["ultimas"].append([q["exp"], q["presentada"], q["titulo"], q["estado"], len(autores)])
    return out


def mediana(v: list) -> float | None:
    return round(statistics.median(v), 4) if len(v) >= MIN_MEDIANA else None


def construir(tmp: Path, origen: Path, diputados: dict, ids_or: dict, habitual: dict, intervenciones: list, largos: list,
              indice: dict, temas: list, partidos: list, fotos: dict, presiden: set, nombre, slug, escribir, grafias, sesiones_mesa: list, organo, cargo_partido, quien_preside) -> dict:
    orador, palabras = [x[1] for x in intervenciones], largos
    ids_p = [p for p, _ in partidos]
    votos_out, votos, grupos, por_dia = leer_votos(origen, diputados, habitual["mixto"], ids_p, lambda n: slug(nombre(n)),
                                                 sorted({(*x, s["fecha"]) for s in sesiones_mesa for x in s["puntos"]}))
    com, preg = comisiones(origen, diputados), preguntas(origen, diputados)
    num = {ids_or[d]: d for d in diputados if d in ids_or}
    propias = palabras_propias(indice, orador, palabras, set(num))
    propias_p = palabras_propias(indice, orador, palabras, {k for k, p in enumerate(ids_p) if p not in ("GOB", "OTROS")},
                                 [x[2] for x in intervenciones], 1.7, 400)
    como = grafias({t for q in (propias, propias_p) for l in q.values() for t, _, _ in l})

    # Temas: menciones por orador, por partido y en total.
    n_o, n_p = collections.Counter(), collections.Counter()
    for (_, o, p), n in zip(intervenciones, palabras):
        n_o[o] += n
        n_p[p] += n
    t_o, t_p = [collections.Counter() for _ in temas], [collections.Counter() for _ in temas]
    for k, t in enumerate(temas):
        for term in {norm(x) for x in t["terminos"]}:
            v = indice.get(term, [])
            for a in range(0, len(v), 2):
                _, o, p = intervenciones[v[a]]
                t_o[k][o] += v[a + 1]
                t_p[k][p] += v[a + 1]
    n_int = collections.Counter(orador)

    (tmp / "d").mkdir()
    lista, claves = [], set()
    for d, f in diputados.items():
        ident = slug(nombre(d))
        if ident in claves:
            raise SystemExit(f"Dos diputados con la misma dirección: {ident}")
        claves.add(ident)
        o = ids_or.get(d)
        r = recuento("".join(votos[d]), grupos[d], votos_out["filas"])
        ult = grupos[d][-1][1] if grupos[d] else None
        part = partido(d, f, ult, habitual)
        plena = f["alta"] <= PLENA and not f.get("baja")
        lista.append({
            "id": ident, "nombre": nombre(d), "orden": d, "o": o, "p": ids_p.index(part), "circ": f["circunscripcion"],
            "alta": max(f["alta"], CONSTITUCION), "baja": f.get("baja") or None, "plena": plena,
            "inter": n_int[o] if o is not None else 0, "pal": n_o[o] if o is not None else 0, "preg": preg[d]["total"],
            "vot": [r["total"], r["votos"], r["comparables"], r["distintos"]],
            **({"foto": {k: fotos[d][k] for k in ("autor", "licencia", "licencia_url", "origen")}} if d in fotos else {}),
        })
        escribir(tmp / "d" / f"{ident}.json", {
            "comisiones": com.get(d, []), "preside": d in presiden, "voto": "".join(votos[d]), "grupos": grupos[d], "preguntas": preg[d],
            "temas": [[t_o[k][o], n_o[o], t_p[k][ids_p.index(part)], n_p[ids_p.index(part)], sum(t_p[k].values()), sum(palabras)]
                      for k in range(len(temas))] if o is not None and n_o[o] >= MIN_PALABRAS else [],
            "palabras": [[como[t], u, r_] for t, u, r_ in propias.get(o, []) if t in como][:N_PALABRAS],
        })
    medidas = {
        "inter": lambda x: x["inter"], "pal": lambda x: x["pal"], "preg": lambda x: x["preg"],
        "voto": lambda x: x["vot"][1] / x["vot"][0] if x["vot"][0] else None,
        "distinto": lambda x: x["vot"][3] / x["vot"][2] if x["vot"][2] else None,
    }

    def medianas(xs: list) -> dict:
        return {k: mediana([y for y in map(f, xs) if y is not None]) for k, f in medidas.items()}
    plenas = [x for x in lista if x["plena"]]
    lista.sort(key=lambda x: slug(x["orden"]))
    escribir(tmp / "diputados.json", {
        "camara": medianas(plenas), "partidos": [medianas([x for x in plenas if x["p"] == k]) for k in range(len(ids_p))],
        "n": len(plenas), "lista": lista,
    })
    escribir(tmp / "votos.json", votos_out)
    (tmp / "v").mkdir()
    for dia, x in por_dia.items():
        escribir(tmp / "v" / f"{dia}.json", x)
    dias = sorted(por_dia)
    partido_dia = {d: {g[0]: g[1] for g in x["gente"]} for d, x in por_dia.items()}

    def partido_en(quien: str, fecha: str) -> int | None:
        """El partido en la votación más próxima, primero hacia atrás."""
        orden = [d for d in reversed(dias) if d <= fecha] + [d for d in dias if d > fecha]
        return next((partido_dia[d][quien] for d in orden if quien in partido_dia[d]), None)
    escribir(tmp / "presidencia.json", mesa.resumir(sesiones_mesa, partido_en, cargo_partido, lambda d: slug(nombre(d)), organo, quien_preside))
    n_ip = collections.Counter(x[2] for x in intervenciones)
    todas = [sum(t.values()) for t in t_p]
    escribir(tmp / "partidos.json", [{
        "inter": n_ip[k], "pal": n_p[k], "temas": [[t_p[t][k], todas[t]] for t in range(len(temas))], "total": sum(palabras),
        "palabras": [[como[t], u, r] for t, u, r in propias_p.get(k, []) if t in como][:N_PALABRAS],
    } for k in range(len(ids_p))])
    return {"diputados": len(lista), "con_foto": sum("foto" in x for x in lista), "votaciones": len(votos_out["filas"]), "medianas_con": len(plenas)}


LISTAS = {"PSC-PSOE": "PSOE", "PsdeG-PSOE": "PSOE", "PSE-EE (PSOE)": "PSOE", "PSN-PSOE": "PSOE", "PSIB-PSOE": "PSOE",
          "JxCAT-JUNTS": "JUNTS", "EH Bildu": "BILDU", "EAJ-PNV": "PNV", "CCa": "CC"}


def partido(d: str, ficha: dict, ultimo_grupo: str | None, habitual: dict) -> str:
    """El último partido con el que consta: el del grupo, o el del reparto del Grupo Mixto."""
    if ultimo_grupo in GRUPOS:
        return ultimo_grupo
    if ultimo_grupo == "MIXTO":
        return habitual["mixto"][norm(d.split(",")[0])]
    return LISTAS.get(ficha["formacion"], ficha["formacion"])
