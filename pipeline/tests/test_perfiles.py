"""Comprueba los perfiles contra los archivos originales, sin pasar por pipeline/perfiles.py."""
import collections
import glob
import json
import statistics
import unittest
from pathlib import Path

from pipeline.build import slug
from pipeline.legislaturas import LEGISLATURAS, origen

RAIZ = Path(__file__).resolve().parents[2]
ORIGEN = origen(LEGISLATURAS[0])
DATOS = RAIZ / "public/data/xv"
leer = lambda p: json.loads(Path(p).read_text(encoding="utf-8"))
CUESTA = {"Cuesta Rodríguez, María del Socorro": "Cuesta Rodríguez, María"}


@unittest.skipUnless((DATOS / "diputados.json").exists(), "faltan los datos construidos")
class Perfiles(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.censo = leer(DATOS / "diputados.json")
        cls.por = {d["orden"]: d for d in cls.censo["lista"]}

    def test_todos_tienen_ficha_y_partido(self):
        self.assertEqual(set(self.por), set(leer(ORIGEN / "diputados.json")))
        for d in self.por.values():
            self.assertTrue((DATOS / "d" / f"{d['id']}.json").exists())
            self.assertEqual(d["id"], slug(d["nombre"]))

    def test_votos_y_discrepancias(self):
        total, emitidos, comp, dist = (collections.Counter() for _ in range(4))
        for f in glob.glob(str(ORIGEN / "votaciones" / "*.json")):
            dia = leer(f)
            for v in dia["votaciones"]:
                if set(v["v"]) == {"-"}:
                    continue
                grupos = collections.defaultdict(list)
                for (n, g, *_), x in zip(dia["diputados"], v["v"]):
                    if x in "SNA":
                        grupos[g].append(x)
                may = {}
                for g, xs in grupos.items():
                    c = sorted(((xs.count(k), k) for k in "SNA"), reverse=True)
                    if c[0][0] > c[1][0] and g not in ("MIXTO", "?"):
                        may[g] = c[0][1]
                for (n, g, *_), x in zip(dia["diputados"], v["v"]):
                    n = CUESTA.get(n, n)
                    total[n] += 1
                    if x in "SNA":
                        emitidos[n] += 1
                        if g in may:
                            comp[n] += 1
                            dist[n] += x != may[g]
        for n, d in self.por.items():
            # Quien pasa por el grupo «?» un día conserva en el perfil su grupo anterior: puede variar en esos votos.
            margen = 60 if n in ("Conesa Coma, Ignasi", "Santana Perera, Noemí") else 0
            self.assertEqual(d["vot"][:2], [total[n], emitidos[n]], n)
            self.assertLessEqual(abs(d["vot"][2] - comp[n]), margen, n)
            self.assertLessEqual(abs(d["vot"][3] - dist[n]), margen, n)

    def test_reparto_por_partido(self):
        """El reparto de cada votación suma el resultado oficial y nadie está en un partido imposible para su grupo."""
        votos, meta = leer(DATOS / "votos.json"), leer(DATOS / "meta.json")
        ids = [p for p, _ in meta["partidos"]]
        propios = {"MIXTO": {"PODEMOS", "BNG", "CC", "UPN", "COMPROMIS", "OTROS"}}
        dias = {}
        for v in votos["filas"]:
            dia = dias.setdefault(v[1], leer(DATOS / "v" / f"{v[1]}.json"))
            x = dia["votos"][v[0]]
            self.assertEqual(len(x), len(dia["gente"]))
            if set(x) != {"-"}:
                self.assertEqual([x.count(k) for k in "SNAX"], v[5:9], v[0])
            por = collections.defaultdict(list)
            for (_, p, _), y in zip(dia["gente"], x):
                if y in "SNA":
                    por[ids[p]].append(y)
            for p, m in zip(votos["partidos"], v[10]):
                c = sorted((por[p].count(k) for k in "SNA"), reverse=True)
                esperado = "=" if p == "OTROS" or c[0] == c[1] else max("SNA", key=por[p].count)
                self.assertEqual(m, esperado, (v[0], p))
        self.assertEqual(len(dias), len(glob.glob(str(ORIGEN / "votaciones" / "*.json"))))
        for dia in dias.values():
            for n, p, g in dia["gente"]:
                if g != "?":
                    self.assertIn(ids[p], propios.get(g, {g}), n)
                self.assertTrue((DATOS / "d" / f"{n}.json").exists())

    def test_preguntas(self):
        c = collections.Counter()
        for q in leer(ORIGEN / "preguntas.json")["preguntas"]:
            c.update({CUESTA.get(a[0], a[0]) for a in q["autores"]})
        for n, d in self.por.items():
            self.assertEqual(d["preg"], c[n], n)

    def test_intervenciones_y_medianas(self):
        m = leer(DATOS / "meta.json")
        n, w = collections.Counter(m["iOrador"]), collections.Counter()
        for o, p in zip(m["iOrador"], m["iPalabras"]):
            w[o] += p
        for d in self.por.values():
            self.assertEqual((d["inter"], d["pal"]), (n[d["o"]], w[d["o"]]))
            if d["o"] is not None:
                self.assertEqual(m["oradores"][d["o"]][0], d["nombre"])
        plenas = [d for d in self.por.values() if d["plena"]]
        self.assertEqual(self.censo["camara"]["inter"], statistics.median(d["inter"] for d in plenas))
        self.assertEqual(len(plenas), self.censo["n"])

    def test_presidencia(self):
        preside = lambda n: leer(DATOS / "d" / f"{self.por[n]['id']}.json")["preside"]
        self.assertTrue(preside("Armengol Socias, Francina"))
        self.assertTrue(preside("Rodríguez Gómez de Celis, Alfonso"))
        self.assertFalse(preside("Sánchez Pérez-Castejón, Pedro"))

    def test_fotos_con_credito(self):
        for d in self.por.values():
            if "foto" in d:
                self.assertTrue(all(d["foto"][k] for k in ("autor", "licencia", "origen")), d["nombre"])
                self.assertTrue((RAIZ / "public/fotos" / f"{d['id']}.jpg").exists(), d["nombre"])


if __name__ == "__main__":
    unittest.main()
