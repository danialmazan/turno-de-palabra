"""Una publicación inventada de la XVI, hecha con trozos de la XV, para ensayar el cambio de legislatura.

  python3 -m pipeline.tests.simular CARPETA   la escribe con la forma del archivo de la fuente (data y datasets)

Lleva lo que puede salir mal: numeración que vuelve a empezar, diputados que repiten con la ficha sin actualizar,
partidos nuevos, un grupo de dos partidos, alguien que se va al Mixto y datos de la XV mezclados.
"""
from __future__ import annotations

import collections
import json
import random
import shutil
import sys
from pathlib import Path

from pipeline.legislaturas import ALIAS, LEGISLATURAS, leer, origen

ESCANOS = {"PP": 132, "PSOE": 117, "VOX": 52, "ERC": 11, "FA": 10, "EH Bildu": 7, "JxCAT-JUNTS": 5, "Adelante Andalucía": 4, "Compromís": 3, "EAJ-PNV": 3, "BNG": 2, "CCa": 2, "UPN": 2}
GRUPO = {"EH Bildu": "BILDU", "JxCAT-JUNTS": "JUNTS", "EAJ-PNV": "VASCO-CANARIO", "CCa": "VASCO-CANARIO", "PP": "PP", "PSOE": "PSOE", "VOX": "VOX", "ERC": "ERC", "FA": "FA"}
PLENOS = {"DSCD-15-PL-1": "2026-12-23", "DSCD-15-PL-20": "2027-01-12", "DSCD-15-PL-30": "2027-02-02", "DSCD-15-PL-40": "2027-02-23"}
COMISIONES = {"DSCD-15-CO-60": "2027-02-10", "DSCD-15-CO-70": "2027-02-17"}
NUEVA, SIN_ACTUALIZAR, AL_MIXTO = "Ejemplo Nuevo, Ana", "Tellado Filgueira, Miguel", 3


def simular(destino: Path, con_xv: bool = True) -> dict:
    """Devuelve lo que se ha inventado, para compararlo con lo que calcule la canalización."""
    xv = LEGISLATURAS[0]
    o, al_azar = origen(xv), random.Random(16)
    d = destino / "data"
    if con_xv:
        shutil.copytree(o.parent, destino, dirs_exist_ok=True)
    else:
        for x in ("sesiones", "votaciones"):
            (d / x).mkdir(parents=True)
    (destino / "datasets").mkdir(exist_ok=True)
    viejos = leer(o / "diputados.json")
    por = collections.defaultdict(list)
    for n, f in viejos.items():
        if not f.get("baja"):
            por[f["formacion"]].append(n)
    fijos = {"PP": ["Álvarez de Toledo Peralta-Ramos, Cayetana", SIN_ACTUALIZAR], "VOX": ["Figaredo Álvarez-Sala, José María"], "PSOE": ["Sánchez Pérez-Castejón, Pedro", "Armengol Socias, Francina"], "UPN": ["Catalán Higueras, Alberto"]}
    usados = {n for v in fijos.values() for n in v}
    libres = [n for n in viejos if n not in usados and n not in ALIAS.values()]
    al_azar.shuffle(libres)
    dip, form = {}, {}
    for p, n in ESCANOS.items():
        gente = fijos.get(p, []) + (["Ejemplo Nuevo, Ana"] if p == "Adelante Andalucía" else [])
        while len(gente) < n:
            gente.append(libres.pop())
        for q in gente:
            form[q] = p
            dip[q] = {"circunscripcion": viejos.get(q, {}).get("circunscripcion", "Sevilla"), "formacion": p, "alta": "2026-12-18", "biografia": ""}
    dip[SIN_ACTUALIZAR] = viejos[SIN_ACTUALIZAR]
    assert len(dip) == 350
    fugado = [q for q in dip if form[q] == "VOX"][AL_MIXTO]
    grupo = {q: GRUPO.get(form[q], "MIXTO") for q in dip}
    en = lambda q, f: "MIXTO" if q == fugado and f >= "2027-02-01" else grupo[q]
    (d / "diputados.json").write_text(json.dumps({**viejos, **dip}, ensure_ascii=False))
    apellido = {q.split(",")[0]: q for q in dip}
    voces = [q.split(",")[0] for q in dip]
    dichas = collections.Counter()
    for serie, lista in (("PL", PLENOS), ("CO", COMISIONES)):
        for k, (vieja, fecha) in enumerate(lista.items(), 1):
            s = leer(o / "sesiones" / f"{vieja}.json")
            s.update(id=f"DSCD-16-{serie}-{k}", fecha=fecha, numero=k)
            for i in s["intervenciones"]:
                if i.get("grupo") in ("MESA", "COMP", "GOB", "?"):
                    continue
                q = i["orador"] if i["orador"] in apellido else voces[sum(map(ord, i["orador"])) % 350]
                i["orador"], i["grupo"] = q, en(apellido[q], fecha)
                dichas[apellido[q]] += bool((i.get("texto") or "").strip())
            (d / "sesiones" / f"{s['id']}.json").write_text(json.dumps(s, ensure_ascii=False))
    votos = collections.defaultdict(str)
    for k, fecha in enumerate(["2027-01-12", "2027-02-02", "2027-02-23"], 1):
        gente, vs = sorted(dip), []
        for n in range(1, 6):
            v = "".join("X" if al_azar.random() < .03 else ("S" if form[q] in ("PP", "VOX", "UPN") else "A" if form[q] in ("JxCAT-JUNTS", "CCa") else "N") if n < 5 else al_azar.choice("SNA") for q in gente)
            for q, x in zip(gente, v):
                votos[q] += x
            c = collections.Counter(v)
            vs.append({"id": f"{k}-{n}", "sesion": k, "numero": n, "fecha": fecha, "tipo": "Proposiciones no de ley", "titulo": f"Texto inventado número {k}.{n} sobre vivienda", "subgrupo": "", "exp": f"162/00000{n}",
                       "asentimiento": False, "si": c["S"], "no": c["N"], "abst": c["A"], "novota": c["X"], "aprobada": c["S"] > c["N"], "json": "", "llamamiento": "", "v": v})
        (d / "votaciones" / f"{fecha}.json").write_text(json.dumps({"diputados": [[q, en(q, fecha), 1] for q in gente], "votaciones": vs}, ensure_ascii=False))
    pregs = [{"exp": f"184/00000{k}", "presentada": "2027-02-01", "calificada": "", "estado": "contestada", "titulo": "Pregunta inventada", "autores": [[NUEVA, "MIXTO"]], "cerrada": ""} for k in range(3)]
    (d / "preguntas.json").write_text(json.dumps({"preguntas": (leer(o / "preguntas.json")["preguntas"] if con_xv else []) + pregs}, ensure_ascii=False))
    (d / "leyes.json").write_text((o / "leyes.json").read_text(encoding="utf-8"), encoding="utf-8")
    com = {"nombre": NUEVA, "cargo": "Vocal", "siglas": "GMx", "alta": "10/02/2027", "baja": "", "codigo": 1}
    (d / "comisiones.json").write_text(json.dumps({**(leer(o / "comisiones.json") if con_xv else {}), "Comisión de Ejemplo": [com, {**com, "nombre": SIN_ACTUALIZAR, "alta": "04/12/2023"}]}, ensure_ascii=False))
    return {"diputados": dip, "formacion": form, "votos": dict(votos), "dichas": dichas, "fugado": fugado}


if __name__ == "__main__":
    simular(Path(sys.argv[1]))
