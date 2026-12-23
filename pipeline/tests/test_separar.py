import collections
import unittest

from pipeline.separar import calcular, rejuntar, separar
from pipeline.texto import _SIGNO

NORMAL = """por qué se empeñan los diputados del partido popular . las administraciones públicas . las comunidades autónomas .
consideramos que con su voto . de la ley si no hay de ramos con si . quedarnos aquí . que daremos . hacerse cada vez más .
hacer una ley . tapar la corrupción . taparla . la corrupción crece . se cada vez"""


def corpus():
    pal, par = collections.Counter(), collections.Counter()
    for f in NORMAL.split("."):
        ps = f.split()
        for p in ps:
            pal[p] += 400
        for x in zip(ps, ps[1:]):
            par[x] += 400
    return pal, par


class Separar(unittest.TestCase):
    def setUp(self):
        self.pal, self.par = corpus()

    def mapa(self, *raras):
        for w in raras:
            self.pal[w] = 1
        return calcular(self.pal, self.par)

    def test_devuelve_los_espacios_y_respeta_las_letras(self):
        m = self.mapa("seempeñanlosdiputados")
        t = separar("¿Por qué SeempeñanLosdiputados?", m)
        self.assertEqual(t, "¿Por qué Se empeñan Los diputados?")

    def test_no_parte_palabras_normales(self):
        m = self.mapa("quedaremos", "electrodependientes")
        for w in ("consideramos", "quedarnos", "quedaremos", "electrodependientes", "corrupción"):
            self.assertNotIn(w, m)

    def test_pronombres(self):
        m = self.mapa("hacersecadavezmás", "taparlacorrupcióncrece")
        self.assertEqual(m["hacersecadavezmás"], "hacerse cada vez más")
        self.assertEqual(m["taparlacorrupcióncrece"], "tapar la corrupción crece")

    def test_rejuntar(self):
        pal = {"legitimada": 50, "españoles": 900}
        par = {("está", "legitimada"): 9, ("legitimada", "para"): 9, ("estado", "español"): 900, ("español", "es"): 40}
        self.assertEqual(rejuntar(["está", "legitima", "da", "para"], pal, par), ["está", "legitimada", "para"])
        self.assertEqual(rejuntar(["estado", "español", "es", "respecto"], pal, par), ["estado", "español", "es", "respecto"])

    def test_signos(self):
        self.assertEqual(_SIGNO.sub(" ", "pregunta.(Protestas).¿Sí?"), "pregunta. (Protestas). ¿Sí?")
        for igual in ("1.000,5", "S.L.", "art.3", "www.congreso.es", "a)", "diputados/as"):
            self.assertEqual(_SIGNO.sub(" ", igual), igual)


if __name__ == "__main__":
    unittest.main()
