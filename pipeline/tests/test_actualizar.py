"""La actualización semanal: qué se deja pasar y que una descarga mala no toca la copia buena."""
import datetime as dt
import io
import json
import tarfile
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from pipeline import fetch
from pipeline.validar import novedades, problemas

ANTES = {"publicacion": "2026-11-25T20:57:50Z", "ultima": "2026-11-18", "sesiones": 800, "intervenciones": 30785, "palabras": 19730260,
         "terminos": 133052, "votaciones": 2185, "diputados": 412, "nombres_corregidos": {"A": "B"}, "sin_ficha": {}, "excluidas": {}}
META = {"sesiones": [["DSCD-15-PL-1"], ["DSCD-15-CO-9"]]}


class Validar(unittest.TestCase):
    def test_deja_pasar_lo_normal(self):
        self.assertEqual(problemas(ANTES, ANTES, META), [])
        self.assertEqual(problemas(ANTES, {**ANTES, "sesiones": 795, "votaciones": 2200, "ultima": "2026-12-01"}, META), [])

    def test_frena_lo_que_falta(self):
        for k, v in (("sesiones", 700), ("palabras", 1000), ("votaciones", 2184), ("diputados", 411), ("ultima", "2026-11-17"), ("publicacion", "2026-10-01")):
            self.assertEqual(len(problemas(ANTES, {**ANTES, k: v}, META)), 1, k)

    def test_frena_otra_legislatura(self):
        self.assertIn("(16)", problemas(ANTES, ANTES, {"sesiones": META["sesiones"] + [["DSCD-16-PL-1"]]})[0])

    def test_avisa_de_lo_que_hay_que_revisar(self):
        n = novedades(ANTES, {**ANTES, "nombres_corregidos": {"A": "B", "C": "D"}}, dt.date(2027, 2, 1))
        self.assertIn("Nombre corregido, por revisar: C → D", n)
        self.assertTrue(any("68 días" in x for x in n))


class Descargar(unittest.TestCase):
    def setUp(self):
        t = tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.raw = Path(t.name)
        (self.raw / "congreso").mkdir()
        (self.raw / "congreso/viejo").write_text("bueno")
        (self.raw / "publicacion.json").write_text('{"id": "1"}')

    def bajar(self, ident: str, tar: bytes) -> bool:
        def traer(url, destino):
            destino.write_bytes(tar if url.endswith("descarga") else json.dumps({"publicacion": {"id": ident, "created_at": "x", "counts": {}}}).encode())
        with mock.patch.object(fetch, "_traer", traer), mock.patch("builtins.print"):
            return fetch.actualizar(self.raw)

    def tar(self, nombre: str) -> bytes:
        b = io.BytesIO()
        with tarfile.open(fileobj=b, mode="w:gz") as t:
            i = tarfile.TarInfo(nombre)
            i.size = 5
            t.addfile(i, io.BytesIO(b"nuevo"))
        return b.getvalue()

    def test_sin_cambios_no_descarga(self):
        self.assertFalse(self.bajar("1", b"no se debe leer"))

    def test_sustituye(self):
        self.assertTrue(self.bajar("2", self.tar("data/x")))
        self.assertFalse((self.raw / "congreso/viejo").exists())
        self.assertEqual((self.raw / "congreso/data/x").read_text(), "nuevo")
        self.assertFalse(self.bajar("2", b""))

    def test_lo_malo_no_toca_la_copia_buena(self):
        for mal in (b"<html>error", self.tar("data/x")[:60], self.tar("../fuera")):
            with self.assertRaises(Exception):
                self.bajar("2", mal)
            self.assertEqual((self.raw / "congreso/viejo").read_text(), "bueno")
            self.assertEqual(json.loads((self.raw / "publicacion.json").read_text())["id"], "1")


if __name__ == "__main__":
    unittest.main()
