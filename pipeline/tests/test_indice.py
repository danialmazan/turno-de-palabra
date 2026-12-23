"""Comprueba el índice contra un recuento independiente hecho sobre los textos publicados."""
import collections
import json
import re
import unicodedata
import unittest
from multiprocessing import Pool
from pathlib import Path

from pipeline.build import FRAGMENTOS, SALIDA as TODAS, fnv
from pipeline.texto import limpiar, norm, segmentos, sin_acotaciones

SALIDA = TODAS / "xv"


def decodificar(v):
    out, sid = {}, -1
    for x in v:
        if x > 0:
            sid += x
            out[sid] = 1
        else:
            out[sid] = -x
    return out


PRUEBAS = ("vivienda", "corrupcion", "okupas", "habitatge", "españa", "cambio climatico", "violencia de genero", "listas de espera")


def plano(t):
    t = unicodedata.normalize("NFD", t.lower().replace("ñ", "\0"))
    return re.sub("[\u0300-\u036f]", "", t).replace("\0", "ñ")


def contar_aparte(textos):
    """Quita las acotaciones por nivel de paréntesis y cuenta con expresiones regulares, sin usar el índice."""
    rx = {q: re.compile(r"(?<![\w·])" + r"[\s\-'’]+".join(map(re.escape, q.split())) + r"(?![\w·])") for q in PRUEBAS}
    veces, descartados = {q: {} for q in PRUEBAS}, []
    for n, t in enumerate(textos):
        nivel, out, mal = 0, [], False
        for x in re.split(r"([()])", t):
            if x == "(": nivel += 1
            elif x == ")": nivel -= 1; out.append("|"); mal |= nivel < 0
            elif nivel == 0: out.append(x)
        if nivel or mal:
            descartados.append(n)
            continue
        p = plano("".join(out))
        for q, r in rx.items():
            k = len(r.findall(p))
            if k:
                veces[q][n] = k
    return veces, descartados


class Texto(unittest.TestCase):
    def test_norm_conserva_longitud(self):
        for t in ("Àgueda Micó", "ESPAÑA — ¿cómo?", "intel·ligència", "½ ª º ﬁ"):
            self.assertEqual(len(norm(t)), len(t))
        self.assertEqual(norm("Ñandú Pingüino ÇÀ"), "ñandu pinguino ça")

    def test_segmentos(self):
        self.assertEqual(segmentos("El cambio climático. Sí, 11-M."), [["el", "cambio", "climatico"], ["si"], ["11", "m"]])

    def test_acotaciones(self):
        t = "Gracias. (El señor X: ¡Vivienda! (Rumores)). Sigo."
        self.assertNotIn("ivienda", sin_acotaciones(t))
        self.assertEqual(len(sin_acotaciones(t)), len(t))

    def test_limpiar(self):
        self.assertEqual(limpiar("Y, en la cve: DSCD-15-CO-631 DIARIO DE SESIONES DEL CONGRESO DE LOS DIPUTADOS infancia"), "Y, en la infancia")


@unittest.skipUnless((SALIDA / "meta.json").exists(), "sin datos construidos")
class Indice(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.meta = json.loads((SALIDA / "meta.json").read_text())
        cls.textos = []
        for n, ini in enumerate(cls.meta["bloques"]):
            assert ini == len(cls.textos)
            cls.textos += json.loads((SALIDA / "t" / f"{n}.json").read_text())

    def buscar(self, t):
        return decodificar(json.loads((SALIDA / "i" / f"{fnv(t) % FRAGMENTOS}.json").read_text()).get(t, []))

    def test_columnas(self):
        m, n = self.meta, len(self.textos)
        for k in ("iSesion", "iOrador", "iPartido", "iPalabras"):
            self.assertEqual(len(m[k]), n)
        self.assertEqual(sum(m["iSesion"]), len(m["sesiones"]) - 1)
        self.assertTrue(all(re.fullmatch(r"\d{4}-\d\d-\d\d", s[1]) for s in m["sesiones"]))
        self.assertEqual([s[1] for s in m["sesiones"]], sorted(s[1] for s in m["sesiones"]))

    def test_recuento_independiente(self):
        # Otra forma de contar: expresión regular sobre el texto con las acotaciones quitadas a mano.
        with Pool(4) as p:
            res = p.map(contar_aparte, [self.textos[a::4] for a in range(4)])
        for q in PRUEBAS:
            espera, malos = {}, set()
            for a, (veces, descartados) in enumerate(res):
                espera.update({a + 4 * n: v for n, v in veces[q].items()})
                malos.update(a + 4 * n for n in descartados)
            self.assertLess(len(malos), 0.03 * len(self.textos))
            self.assertEqual({n: v for n, v in self.buscar(q).items() if n not in malos}, espera, q)

    def test_temas_existen_y_no_se_pisan(self):
        for t in self.meta["temas"]:
            ns = [" ".join(sum(segmentos(x), [])) for x in t["terminos"]]
            for a in ns:
                if " " in a:
                    for b in ns:
                        self.assertFalse(a != b and re.search(rf"\b{re.escape(b)}\b", a), f"{t['id']}: «{b}» ya cuenta dentro de «{a}»")
            self.assertGreater(sum(sum(self.buscar(a).values()) for a in set(ns)), 200, t["id"])
            vacios = [a for a in ns if not self.buscar(a)]
            if vacios:
                print("sin apariciones:", t["id"], vacios)

    def test_temas_por_mes(self):
        m, t = self.meta, json.loads((SALIDA / "temas.json").read_text())
        ses, a = [], 0
        for x in m["iSesion"]:
            a += x
            ses.append(a)
        pleno = [m["sesiones"][s][2] == 0 for s in ses]
        self.assertEqual(sum(t["palabras"]), sum(n for n, p in zip(m["iPalabras"], pleno) if p))
        self.assertEqual(len(t["usos"]), len(m["temas"]))
        for tema, u in zip(m["temas"], t["usos"]):
            veces = [self.buscar(k) for k in {" ".join(sum(segmentos(x), [])) for x in tema["terminos"]}]
            self.assertEqual(sum(u), sum(n for v in veces for i, n in v.items() if pleno[i]), tema["id"])
            self.assertEqual(len(u), len(t["palabras"]))

    def test_partidos(self):
        c = collections.Counter(self.meta["iPartido"])
        self.assertEqual(set(c), set(range(len(self.meta["partidos"]))))


if __name__ == "__main__":
    unittest.main()
