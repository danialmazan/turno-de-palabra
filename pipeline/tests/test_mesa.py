"""La Presidencia y el resultado de las votaciones: reglas y datos construidos."""
import collections
import glob
import json
import re
import tempfile
import unittest
from pathlib import Path

from pipeline.legislaturas import LEGISLATURAS, origen
from pipeline.mayorias import buscar_expedientes, clase
from pipeline.mesa import leer_mesa

RAIZ = Path(__file__).resolve().parents[2]
ORIGEN = origen(LEGISLATURAS[0])
DATOS = RAIZ / "public/data/xv"
leer = lambda p: json.loads(Path(p).read_text(encoding="utf-8"))
F = {"alta": "2023-08-01", "baja": ""}
GENTE = {"Pérez Gil, Ana": F, "Olano Vela, Jaime de": F, "Sánchez García, José": F, "Sánchez Ruiz, Eva": F, "Tellado Filgueira, Miguel": F}


def mesa(texto, antes="Pérez Gil", dice="Hola."):
    d = {"id": "X", "fecha": "2024-05-05", "serie": "PL", "organo": "Pleno", "intervenciones": [
        {"orador": antes, "grupo": "PP", "texto": dice},
        {"orador": "Presidenta", "cargo": "Presidenta", "grupo": "MESA", "texto": texto},
        {"orador": "Ministro", "grupo": "GOB", "texto": "Gracias."}]}
    with tempfile.TemporaryDirectory() as t:
        p = Path(t) / "x.json"
        p.write_text(json.dumps(d), encoding="utf-8")
        return [(a["tipo"], a["aviso"], a["quien"] and a["quien"].split(",")[0]) for a in leer_mesa((str(p), GENTE, {}))["actos"]]


class Reglas(unittest.TestCase):
    def test_llamadas_al_orden(self):
        for t, r in {
            "Señor Tellado, le llamo al orden. Le llamo al orden por primera vez.": [("orden", 1, "Tellado Filgueira")],
            "SeñorTellado, le llamo por segunda vez al orden.": [("orden", 2, "Tellado Filgueira")],
            "Señor Olano, le llamo al orden por primera vez.": [("orden", 1, "Olano Vela")],
            "Llamo al orden por primera vez al señor Tellado.": [("orden", 1, "Tellado Filgueira")],
            "Señor Sánchez, le llamo al orden.": [("orden", 0, None)],
            "(El señor Sánchez García: ¡No!). Señor Sánchez, le llamo al orden.": [("orden", 0, "Sánchez García")],
            "Pues por tercera vez le llamo al orden.": [("orden", 3, "Pérez Gil")],
            "Señorías, les llamo al orden por primera vez.": [("orden", 1, None)],
            "Señor Tellado, si sigue así, le llamo al orden.": [],
            "Señor Tellado, no me haga llamarle al orden.": [],
            "(El señor Tellado Filgueira: ¡Le llamo al orden!). Gracias.": [],
        }.items():
            self.assertEqual(mesa(t), r, t)

    def test_otras(self):
        self.assertEqual(mesa("Silencio, por favor. Silencio."), [("silencio", 0, None)])
        self.assertEqual(mesa("Guardemos un minuto de silencio."), [])
        self.assertEqual(mesa("No tiene la palabra, señor Tellado."), [("sin", 0, "Tellado Filgueira")])
        self.assertEqual(mesa("No tiene la palabra."), [("sin", 0, "Pérez Gil")])
        self.assertEqual(mesa("No tienen ustedes la palabra."), [("sin", 0, None)])
        self.assertEqual(mesa("Disculpe, señora vicepresidenta. Señor portavoz, no tiene usted la palabra."), [("sin", 0, None)])
        self.assertEqual(mesa("No tiene la palabra.", dice="Gracias. (Aplausos.―El señor Tellado Filgueira pide la palabra)."), [("sin", 0, "Tellado Filgueira")])
        self.assertEqual([x[0] for x in mesa("Tiene la palabra el señor ministro.")], ["palabra"])
        self.assertEqual([x[0] for x in mesa("Señoría, tiene que ir terminando.")], ["tiempo"])

    def test_mayorias(self):
        dic, sen = "Dictámenes de Comisiones sobre iniciativas legislativas", "Enmiendas del Senado"
        for a, r in {
            (dic, "Proyecto de Ley Orgánica X", "Votación de conjunto", True): ("organica", 176),
            (dic, "Proyecto de Ley Orgánica X", "Votación del dictamen", True): ("texto", 0),
            (dic, "Proyecto de Ley Orgánica X", "Enmienda 3", True): ("enmienda", 0),
            (dic, "Proyecto de Ley X", "Votación de conjunto", False): ("texto", 0),
            (sen, "Votación de conjunto del Proyecto de Ley Orgánica X", "", True): ("organica_senado", 176),
            ("Investidura", "Investidura de X (segunda votación).", "", False): ("investidura2", 0),
            ("Veto del Senado", "Proyecto de Ley Orgánica X", "", True): ("veto", 176),
        }.items():
            self.assertEqual(clase(*a), r, a)

    def test_expediente_mal_asignado(self):
        p = [("121/000014", "Proyecto de ley básica de agentes forestales y medioambientales", ""), ("121/000015", "Proyecto de ley básica de bomberos forestales", "")]
        self.assertEqual(buscar_expedientes([("Proyecto de Ley básica de bomberos forestales.", "121/000014", "2024-01-01")], p), ["121/000015"])


@unittest.skipUnless((DATOS / "presidencia.json").exists(), "faltan los datos construidos")
class Datos(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.v, cls.p = leer(DATOS / "votos.json"), leer(DATOS / "presidencia.json")

    def test_resultado_coincide_con_la_fuente(self):
        fuente = {x["id"]: x["aprobada"] for f in glob.glob(str(ORIGEN / "votaciones/*.json")) for x in leer(f)["votaciones"]}
        for f in self.v["filas"]:
            if not f[11]:
                self.assertEqual(f[12] == 1, bool(fuente[f[0]]), f[0])
            else:
                self.assertEqual(f[12] == 1, f[5] >= f[11], f[0])

    def test_leyes_organicas_aprobadas_pasaron_la_votacion_final(self):
        por = collections.defaultdict(list)
        for f in self.v["filas"]:
            if f[13] == "organica":
                por[f[14]].append(f[12])
        n = 0
        for x in leer(ORIGEN / "leyes.json")["iniciativas"]:
            if x["organica"] and x["estado"] == "aprobada":
                n += 1
                self.assertEqual(por[x["exp"]][-1:], [1], x["exp"])
        self.assertGreater(n, 5)

    def test_empates_se_repiten(self):
        for a, b in zip(self.v["filas"], self.v["filas"][1:]):
            if a[12] == 2:
                self.assertEqual(a[5], a[6])
                self.assertEqual(a[3:5], b[3:5])

    def test_presidencia(self):
        s = self.p["sesiones"]
        for t, k in (("sin", 8), ("orden", 9)):
            self.assertEqual(sum(x[k] for x in s), sum(x[0] == t for x in self.p["lista"]))
        ids = {d["id"] for d in leer(DATOS / "diputados.json")["lista"]}
        for x in self.p["lista"]:
            self.assertTrue(x[3] is None or x[3] in ids)
            self.assertTrue(x[5] and len(x[5]) < 700)
            if x[0] == "orden":
                self.assertRegex(x[5], re.compile("orden", re.I))
        self.assertEqual(sum(x[1] for x in self.p["preside"]), sum(x[5] for x in s if x[2] == 0))


if __name__ == "__main__":
    unittest.main()
