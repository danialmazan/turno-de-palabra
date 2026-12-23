"""Construye una XVI inventada (ver simular.py) y la compara con lo que se inventó."""
import contextlib
import io
import tempfile
import unittest
from pathlib import Path

from pipeline import build, fetch
from pipeline.legislaturas import LEGISLATURAS, RAIZ, Reparto, dentro, leer, origen
from pipeline.tests.simular import AL_MIXTO, NUEVA, SIN_ACTUALIZAR, simular

XV, XVI = LEGISLATURAS[:2]
PARTIDO = {"EH Bildu": "BILDU", "JxCAT-JUNTS": "JUNTS", "Adelante Andalucía": "ADELANTE", "Compromís": "COMPROMIS", "EAJ-PNV": "PNV", "CCa": "CC"}


class Fechas(unittest.TestCase):
    def test_dentro(self):
        self.assertEqual([dentro(XV, f) for f in ("", "2023-01-01", "2026-12-22", "2026-12-23")], [True, True, True, False])
        self.assertEqual([dentro(XVI, f) for f in ("", "2026-12-22", "2026-12-23", "2030-01-01")], [False, False, True, True])

    def test_candidatura_desconocida_para(self):
        r = Reparto(XVI, leer(RAIZ / "config/partidos.json"), {"X, Y": {"formacion": "Partido Nuevo"}}, [])
        with self.assertRaises(SystemExit):
            r.de("X, Y", "MIXTO")


@unittest.skipUnless((origen(XV) / "diputados.json").exists(), "sin datos de partida")
class Dieciseis(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        t = tempfile.TemporaryDirectory()
        cls.addClassCleanup(t.cleanup)
        raw = Path(t.name) / "raw"
        cls.inv = simular(raw / "congreso", con_xv=False)
        cls.d = Path(t.name) / "xvi"
        # El mapa de palabras pegadas es común: que el ensayo no pise el de verdad.
        mapa = build.texto.MAPA
        antes = mapa.read_bytes() if mapa.exists() else None
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                cls.informe = build.construir(XVI, raw / "congreso/data", cls.d, {"created_at": "2027-03-01T00:00:00Z"}, raw)
        finally:
            build.texto._pegadas.cache_clear()
            if antes is not None:
                mapa.write_bytes(antes)
        cls.meta, cls.votos, cls.censo = (leer(cls.d / f"{n}.json") for n in ("meta", "votos", "diputados"))
        cls.por = {x["orden"]: x for x in cls.censo["lista"]}
        cls.ids = [p for p, _ in cls.meta["partidos"]]

    def test_solo_esta_camara(self):
        self.assertEqual(set(self.por), set(self.inv["diputados"]))
        self.assertTrue(all(x["alta"] == "2026-12-23" and not x["baja"] for x in self.por.values()))
        self.assertTrue(all(s[0].startswith("DSCD-16-") for s in self.meta["sesiones"]))

    def test_partido_de_cada_persona(self):
        for n, f in self.inv["formacion"].items():
            espera = "OTROS" if n == self.inv["fugado"] else PARTIDO.get(f, f)
            self.assertEqual(self.ids[self.por[n]["p"]], espera, n)
        # Antes de irse al Mixto contaba con su partido.
        dias = [leer(self.d / "v" / f"{f}.json") for f in ("2027-01-12", "2027-02-02")]
        quien = self.por[self.inv["fugado"]]["id"]
        self.assertEqual([next(self.ids[g[1]] for g in d["gente"] if g[0] == quien) for d in dias], ["VOX", "OTROS"])

    def test_votos(self):
        self.assertEqual([f[0] for f in self.votos["filas"]], [f"{k}-{n}" for k in (1, 2, 3) for n in range(1, 6)])
        for n, v in self.inv["votos"].items():
            self.assertEqual(leer(self.d / "d" / f"{self.por[n]['id']}.json")["voto"], v, n)
        self.assertIn("VASCO-CANARIO", self.votos["grupos"])
        self.assertNotIn("SUMAR", self.votos["grupos"])
        pnv = self.votos["partidos"].index("PNV"), self.votos["partidos"].index("CC")
        self.assertEqual({(f[10][pnv[0]], f[10][pnv[1]]) for f in self.votos["filas"] if f[0] == "1-1"}, {("N", "A")})  # mismo grupo, votos distintos

    def test_no_arrastra_nada_de_la_xv(self):
        self.assertEqual(sum(x["preg"] for x in self.por.values()), 3)
        self.assertEqual(self.por[NUEVA]["preg"], 3)
        self.assertEqual(leer(self.d / "d" / f"{self.por[NUEVA]['id']}.json")["comisiones"], [["Comisión de Ejemplo", "Vocal"]])
        self.assertEqual(leer(self.d / "d" / f"{self.por[SIN_ACTUALIZAR]['id']}.json")["comisiones"], [])

    def test_intervenciones(self):
        for n, k in self.inv["dichas"].items():
            self.assertEqual(self.por[n]["inter"], k, n)

    def test_preside_la_nueva_presidenta(self):
        nombres = [x[0] for x in leer(self.d / "presidencia.json")["preside"]]
        self.assertIn("Cayetana Álvarez de Toledo Peralta-Ramos", nombres)


if __name__ == "__main__":
    unittest.main()
