"""La Presidencia: cuándo da la palabra y cómo mantiene el orden, según lo que consta en la transcripción.

Son reglas de texto, no el registro oficial de sanciones. Cada actuación cuenta una vez por turno
(las llamadas al orden, una vez por turno, persona y número de aviso).
"""
from __future__ import annotations

import json
import re
from pathlib import Path

from pipeline.texto import limpiar, norm, sin_acotaciones

_NP = r"(?:el turno de |la |el uso de la )palabra"
REGLAS = {
    "palabra": re.compile(rf"(?<!no )\btienen? (?:usted(?:es)? )?(?:ahora )?{_NP}"),
    "silencio": re.compile(r"(?<!minuto de )(?<!minutos de )(?<!por el )(?<!por su )\bsilencio\b(?! administrativo)(?! positivo)"),
    "tiempo": re.compile(
        r"ha (?:terminado|acabado|concluido|finalizado) (?:ya )?su tiempo|su tiempo (?:ya )?(?:se )?ha (?:terminado|acabado|concluido|finalizado|agotado)"
        r"|se (?:le )?ha (?:acabado|terminado|agotado) (?:ya )?(?:el|su) tiempo|\b(?:tiene que|debe|debe de) (?:ya )?(?:ir )?(?:terminar|acabar|concluir|finalizar|terminando|acabando|concluyendo|finalizando)\b"
        r"|\bvaya (?:usted )?(?:ya )?(?:terminando|concluyendo|acabando|finalizando)|\b(?:termine|concluya|acabe|finalice),? (?:ya|por favor)"),
    "sin": re.compile(rf"(?<!o )\bno tienen? (?:usted(?:es)? )?(?:ya )?{_NP}"),
    "orden": re.compile(r"(?<!que )\b(?:le|la|lo|les|las|los) (?:vuelvo a )?llam(?:o|ar) (?:\w+ ){0,3}?al orden|(?<!le )(?<!la )(?<!les )\bllamo (?:\w+ ){0,3}?al orden|\bqueda \w+ llamad[oa]s? al orden|\b(?:voy a|tengo que) llamar al orden (?=por (?:primera|segunda|tercera))"),
    "expulsion": re.compile(r"\bqueda (?:usted )?expulsad[oa]|\b(?:le|la) expulso|\bexpulsad[oa] de (?:este|la|el)|\babandone (?:usted )?(?:el|la|este|esta) (?:hemiciclo|sala|salon|pleno|comision)"),
}
_COND = re.compile(r"\b(?:si|cuando|en cuanto|no hace falta|a la siguiente|a la tercera|a la proxima|vere obligado|antes de|obliguen?|haga|tenga que|tener que|tenemos que|podria)\b[^.!?;]*$")
_AVISO = re.compile(r"(?:por|la) (primera|segunda|tercera) vez(?! que)")
_PLURAL = re.compile(r"(?:les|las|los) |no tienen\b")
_TRATO = re.compile(r"\b(?:señor|señora|senyor|senyora|diputado|diputada|don|doña) ")


class Personas:
    """Encuentra a quién se dirige la Presidencia. Sólo asigna un nombre si no hay duda."""

    def __init__(self, diputados: dict):
        self.d: dict[str, list] = {}  # por la primera palabra del apellido
        self.exacto: dict[str, str] = {}
        for k, f in diputados.items():
            ap, _, nom = k.partition(", ")
            m = re.search(r" (de(?: la| los| las)?|del)$", nom)
            # «Olano Vela, … de»: la Presidencia dice «señor De Olano» y también «señor Olano».
            for a in ([f"{m[1]} {ap}", ap] if m else [ap]):
                self.exacto[norm(a)] = k
                self.d.setdefault(norm(a).split(" ")[0], []).append((k, norm(a), f.get("alta") or "", f.get("baja") or "9999"))

    def en(self, n: str, a: int, fecha: str) -> set[str]:
        """Diputados cuyo apellido empieza en la posición a: los que más letras hacen coincidir."""
        mejor, quien = 0, set()
        primera = re.compile(r"[^\s.,;:)]*").match(n, a)[0]
        for k, ap, alta, baja in self.d.get(primera, []):
            if not (alta <= fecha <= baja):
                continue
            ps = ap.split(" ")
            for l in range(len(ps), 0, -1):
                t = " ".join(ps[:l])
                # Al presidente del Gobierno se le llama «señor presidente»: «señor Sánchez» es otro.
                if t == "sanchez" and k.startswith("Sánchez Pérez-Castejón") and fecha < "2026-12-23":
                    break
                if len(ps[l - 1]) > 3 and re.match(re.escape(t) + r"(?![a-zñç])", n[a:a + len(t) + 1]):
                    if len(t) > mejor:
                        mejor, quien = len(t), {k}
                    elif len(t) == mejor:
                        quien.add(k)
                    break
        return quien


_FIN = re.compile(r"[!?|]|\.(?!\d)")  # «artículo 104.1» no acaba la frase


def frase(t: str, plano: str, a: int, b: int) -> str:
    """La frase de la Presidencia, con la anterior si es corta, y sin lo que gritan otros."""
    def ini(x: int) -> int:
        return max([m.end() for m in _FIN.finditer(plano, 0, x)] or [0])
    i = ini(a)
    if i > 1 and b - i < 60:
        i = ini(i - 1) if plano[i - 1] != "|" else i
    f = m.start() if (m := _FIN.search(plano, b)) else len(t)
    f += f < len(t) and plano[f] != "|"
    return re.sub(r"^[\s.,;)]+", "", t[i:f]).strip()


def leer_mesa(arg: tuple[str, dict, dict]) -> dict:
    ruta, diputados, fechas = arg
    d = json.loads(Path(ruta).read_text(encoding="utf-8"))
    fecha = d["fecha"] or fechas.get(d["id"])
    gente = Personas(diputados)
    turnos = d["intervenciones"]
    habla = [i for i in turnos if i.get("grupo") not in ("MESA", "COMP") and (i.get("texto") or "").strip()]
    out = {"id": d["id"], "fecha": fecha, "serie": d["serie"], "organo": d["organo"], "turnos": len(habla), "mesa": [], "actos": [],
           "puntos": sorted({(m[0], i["item"]) for i in turnos if i.get("item") and (m := re.search(r"\d{3}/\d{6}", i.get("exp") or ""))}) if d["serie"] == "PL" else []}
    for j, i in enumerate(turnos):
        if i.get("grupo") != "MESA" or not re.match(r"(vice)?president", i.get("cargo") or "", re.I):
            continue
        # La transcripción pega a veces el tratamiento al apellido: «SeñorTellado».
        t = re.sub(r"\b([Ss]eñora?)(?=[A-ZÁÉÍÓÚÑ])", r"\1 ", limpiar(i.get("texto") or ""))
        n = norm(t)
        plano = sin_acotaciones(n)
        out["mesa"].append([i.get("orador"), i.get("cargo")])
        antes = next((x for x in reversed(turnos[:j]) if x.get("grupo") != "MESA"), None)
        luego = next((x for x in turnos[j + 1:] if x.get("grupo") != "MESA"), None)
        vecinos = {norm(x["orador"] or "") for x in (*turnos[max(0, j - 6):j], *turnos[j + 1:j + 4]) if x.get("grupo") != "MESA"}
        # Nombres completos en las acotaciones: «(El señor Sánchez García: …)»
        notas = [(m.end(), gente.en(n, m.end(), fecha)) for m in _TRATO.finditer(n) if plano[m.start()] == "|"]
        vistos = set()
        for tipo, r in REGLAS.items():
            for m in r.finditer(plano):
                if tipo in ("orden", "expulsion") and _COND.search(plano[max(0, m.start() - 90):m.start()]):
                    continue
                if tipo == "orden" and re.match(r"voy|tengo", m[0]) and re.match(r"[^.!?|]*\bsi\b", plano[m.end():]):
                    continue
                aviso, quien, citado = 0, None, False
                if tipo in ("sin", "orden", "expulsion", "tiempo"):
                    quien, citado = objetivo(gente, t, n, plano, m, fecha, notas, vecinos, tipo)
                    if tipo != "tiempo" and _PLURAL.match(m[0]):
                        quien, citado = None, False
                    elif not citado and not quien and antes and m.start() < 60 and not re.search(r"diputad|señorias|señora? (?:portavoz|vicepresident|president|ministr|secretari)", plano[:m.end()]):
                        # Sin nombre y nada más abrir el turno: responde a quien acaba de hablar, salvo que la
                        # acotación final diga que interrumpía o pedía la palabra otra persona.
                        quien = gente.exacto.get(norm(antes["orador"] or ""))
                        fin = re.search(r"\([^()]*\)[\s.]*$", norm(limpiar(antes.get("texto") or "")))
                        otros = set().union(*(gente.en(fin[0], x.end(), fecha) for x in _TRATO.finditer(fin[0])), set()) if fin else set()
                        if otros and otros != {quien}:
                            quien = otros.pop() if len(otros) == 1 else None
                if tipo == "orden":
                    a = max(plano.rfind(c, 0, m.start()) for c in ".!?|") + 1
                    b = min([x for x in (plano.find(c, m.end()) for c in ".!?|;") if x >= 0] or [len(plano)])
                    x = _AVISO.search(plano, m.start(), b) or _AVISO.search(plano, a, m.start())
                    aviso = {"primera": 1, "segunda": 2, "tercera": 3}[x[1]] if x else 0
                    # «Le llamo al orden. Le llamo al orden por primera vez» es una sola llamada.
                    igual = next((a for a in out["actos"] if a["j"] == j and a["tipo"] == tipo and (a["quien"] == quien and (quien or not citado or not a["citado"]) or not citado or not a["citado"]) and (a["aviso"] == aviso or not aviso or not a["aviso"])), None)
                    if igual:
                        igual["aviso"], igual["quien"] = igual["aviso"] or aviso, igual["quien"] or quien
                        igual["citado"] = igual["citado"] or citado
                        continue
                elif tipo in vistos:
                    continue
                vistos.add(tipo)
                out["actos"].append({
                    "j": j, "tipo": tipo, "aviso": aviso, "quien": quien, "citado": citado, "texto": frase(t, plano, m.start(), m.end()),
                    "antes": antes and [antes["orador"], antes["grupo"]], "luego": luego and [luego["orador"], luego["grupo"]],
                    "mesa": [i.get("orador"), i.get("cargo")], "ctx": t[max(0, m.start() - 230):m.end() + 90],
                })
    return out


def objetivo(gente: Personas, t: str, n: str, plano: str, m: re.Match, fecha: str, notas: list, vecinos: set, tipo: str) -> tuple[str | None, bool]:
    """Quién es y si la Presidencia lo nombra. Con apellidos repetidos y sin más pistas, no se asigna."""
    cerca = [x for x in _TRATO.finditer(plano, max(0, m.start() - 110), min(len(plano), m.end() + 55))]
    # Primero el nombre más próximo por delante en la misma frase o la anterior; si no, el que sigue.
    sigue = re.match(r"[^.!?|]{0,40}\b(?:al|a la) (?=señor)", plano[m.end():])  # «llamo al orden al señor X»
    cerca.sort(key=lambda x: ((x.start() > m.start()) != bool(sigue), abs(x.start() - m.start())))
    for x in cerca:
        q = gente.en(n, x.end(), fecha)
        if x.start() > m.start() and re.search(r"[.!?|]", plano[m.end():x.start()]):
            continue
        if len(q) > 1:
            en_notas = set().union(*(y for _, y in notas if len(y) == 1), set()) & q
            al_lado = {k for k in q if norm(k.split(",")[0]) in vecinos}
            q = en_notas if len(en_notas) == 1 else al_lado if len(al_lado) == 1 else q
        if len(q) == 1:
            # Entre el nombre y la llamada, en otra frase, interrumpe otra persona: es a ella.
            medio = set().union(*(y for a, y in notas if x.end() < a < m.start()), set())
            if medio and medio != q and re.search(r"[.!?|]", plano[x.end():m.start()]):
                return (medio.pop() if len(medio) == 1 else None), False
            return q.pop(), True
        if q:
            return None, True
        if t[x.end():x.end() + 1].isupper() and x.start() < m.start():  # nombra a alguien que no está en la lista
            return None, True
    if tipo in ("orden", "sin", "expulsion") and not re.search(r"diputad[oa] que", plano[max(0, m.start() - 90):m.start()]):  # sin nombre: quien acaba de interrumpir, si sólo hay una persona en la acotación previa
        previas = [y for a, y in notas if m.start() - 260 < a < m.start()]
        juntas = set().union(*previas) if previas else set()
        if len(juntas) == 1:
            return juntas.pop(), False
    return None, False


TIPOS = ("silencio", "tiempo", "sin", "orden")


def resumir(sesiones: list[dict], partido_en, partido_turno, ficha, organo, quien_preside) -> dict:
    """Lo que necesita la página: recuentos por sesión y la lista de llamadas al orden, negativas y expulsiones."""
    ses, lista, da, preside = [], [], {}, {}
    for s in sorted(sesiones, key=lambda s: (s["fecha"], s["id"])):
        c = {t: sum(a["tipo"] == t for a in s["actos"]) for t in TIPOS}
        k, com = len(ses), int(s["serie"] != "PL")
        ses.append([s["id"], s["fecha"], com, organo(s["organo"]), s["turnos"], len(s["mesa"]), *(c[t] for t in TIPOS)])
        if not com:
            for m in s["mesa"]:
                preside.setdefault(quien_preside(m, s), [0, 0, 0, 0, 0])[0] += 1
        fuera = set()
        terceras = {a["quien"] for a in s["actos"] if a["tipo"] == "orden" and a["aviso"] == 3} - {None}
        for a in s["actos"]:
            if a["tipo"] == "palabra":
                p = partido_turno(a["luego"]) if a["luego"] else None
                if p is not None:
                    da.setdefault(p, [0, 0])[com] += 1
                continue
            if not com and a["tipo"] in TIPOS:
                preside[quien_preside(a["mesa"], s)][1 + TIPOS.index(a["tipo"])] += 1
            if a["tipo"] in ("orden", "sin", "expulsion"):
                if a["tipo"] == "expulsion":  # se suele repetir en varios turnos: una por sesión y persona
                    a["quien"] = a["quien"] or (next(iter(terceras)) if len(terceras) == 1 else None)
                    if a["quien"] in fuera:
                        continue
                    fuera.add(a["quien"])
                f = ficha(a["quien"]) if a["quien"] else None
                lista.append([a["tipo"], a["aviso"], k, f, partido_en(f, s["fecha"]) if f else None, a["texto"]])
    return {"sesiones": ses, "palabra": sorted([p, *v] for p, v in da.items()), "preside": [[n, *v] for n, v in sorted(preside.items(), key=lambda x: -x[1][0])],
            "lista": lista}
