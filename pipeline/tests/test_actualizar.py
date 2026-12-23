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
from pipeline.legislaturas import LEGISLATURAS, empezada
from pipeline.validar import desconocidas, novedades, problemas

ANTES = {"publicacion": "2026-11-25T20:57:50Z", "ultima": "2026-11-18", "sesiones": 800, "intervenciones": 30785, "palabras": 19730260,
         "terminos": 133052, "votaciones": 2185, "diputados": 412, "nombres_corregidos": {"A": "B"}, "sin_ficha": {}, "excluidas": {}}
DOS = {"legislaturas": {"xv": ANTES, "xvi": {**ANTES, "ultima": "2027-02-01", "sesiones": 5}}}


class Validar(unittest.TestCase):
    def test_deja_pasar_lo_normal(self):
        self.assertEqual(problemas(ANTES, ANTES), [])
        self.assertEqual(problemas(ANTES, {**ANTES, "sesiones": 795, "votaciones": 2200, "ultima": "2026-12-01"}), [])

    def test_frena_lo_que_falta(self):
        for k, v in (("sesiones", 700), ("palabras", 1000), ("votaciones", 2184), ("diputados", 411), ("ultima", "2026-11-17"), ("publicacion", "2026-10-01")):
            self.assertEqual(len(problemas(ANTES, {**ANTES, k: v})), 1, k)

    def test_cada_legislatura_consigo_misma(self):
        self.assertEqual(problemas(ANTES, DOS), [])  # aparece la XVI, con mucho menos que la XV
        self.assertEqual(problemas(DOS, {"legislaturas": {"xv": ANTES}}), ["XVI: falta entera"])
        self.assertIn("XVI: legislatura nueva en la web, por revisar entera", novedades(ANTES, DOS, dt.date(2026, 12, 1)))

    def test_frena_una_legislatura_sin_configurar(self):
        with tempfile.TemporaryDirectory() as t:
            (Path(t) / "sesiones").mkdir()
            for n in (15, 16):
                (Path(t) / f"sesiones/DSCD-{n}-PL-1.json").touch()
            self.assertEqual(desconocidas(Path(t)), [])
            (Path(t) / "sesiones/DSCD-17-PL-1.json").touch()
            self.assertIn("17", desconocidas(Path(t))[0])

    def test_avisa_de_lo_que_hay_que_revisar(self):
        n = novedades(ANTES, {**ANTES, "nombres_corregidos": {"A": "B", "C": "D"}}, dt.date(2027, 2, 1))
        self.assertIn("XV: Nombre corregido, por revisar: C → D", n)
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


class Cambio(unittest.TestCase):
    """La fuente empieza a traer la XVI: la XV se aparta tal como estaba."""

    def setUp(self):
        t = tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.raw = Path(t.name) / "raw"
        self.escribir(self.raw / "congreso", {"A, B": {"alta": "2023-08-01", "formacion": "PP"}}, ["sesiones/DSCD-15-PL-1", "votaciones/2023-09-27"])
        (self.raw / "publicacion.json").write_text('{"id": "1"}')

    def escribir(self, a: Path, dip: dict, archivos: list):
        for x in ("sesiones", "votaciones"):
            (a / "data" / x).mkdir(parents=True)
        (a / "data/diputados.json").write_text(json.dumps(dip))
        for f in archivos:
            (a / "data" / f"{f}.json").write_text(json.dumps({"de": a.name}))

    def publicar(self, n: str, dip: dict, archivos: list):
        a = self.raw.parent / n
        self.escribir(a, dip, archivos)
        with tarfile.open(self.raw / "congreso.tar.gz", "w:gz") as t:
            t.add(a / "data", "data")
        fetch.desplegar(self.raw / "congreso.tar.gz", {"id": n}, self.raw)

    def test_aparta_la_que_acaba(self):
        cerrada = self.raw / "cerradas/xv"
        self.publicar("2", {"A, B": {"alta": "2023-08-01", "formacion": "PP"}}, ["sesiones/DSCD-15-PL-1"])
        self.assertFalse(cerrada.exists())  # sigue siendo sólo la XV
        nueva = {"A, B": {"alta": "2026-12-18", "formacion": "VOX"}}
        self.publicar("3", nueva, ["sesiones/DSCD-15-PL-1", "sesiones/DSCD-15-CO-9", "sesiones/DSCD-16-PL-1", "votaciones/2027-01-12"])
        self.assertEqual(json.loads((cerrada / "data/diputados.json").read_text())["A, B"]["formacion"], "PP")
        self.assertEqual(json.loads((cerrada / "data/sesiones/DSCD-15-PL-1.json").read_text()), {"de": "2"})
        self.assertEqual({f.name for f in (cerrada / "data").glob("*/*")}, {"DSCD-15-PL-1.json", "DSCD-15-CO-9.json"})  # lo tardío entra; lo de la XVI, no
        self.assertEqual(json.loads((cerrada / "publicacion.json").read_text())["id"], "2")
        # La copia que guardamos basta para volver a empezar en otra máquina, aunque la fuente ya no traiga la XV.
        self.publicar("4", nueva, ["sesiones/DSCD-16-PL-1"])
        copia, otra = self.raw.parent / "copia", self.raw.parent / "otra"
        (self.raw.parent / "data").mkdir()
        (self.raw.parent / "data/informe.json").write_text("{}")
        with mock.patch.object(fetch, "RAIZ", self.raw.parent):
            fetch.empaquetar(copia, self.raw)
        fetch.restaurar(copia, otra)
        archivos = lambda r: {str(f.relative_to(r)): f.read_bytes() for f in r.rglob("*.json")}
        self.assertEqual(archivos(otra), archivos(self.raw))

    def test_sin_copia_limpia_no_sigue(self):
        with self.assertRaises(RuntimeError):
            fetch.desplegar(self.tar_16(), {"id": "9"}, self.raw.parent / "vacia")

    def tar_16(self) -> Path:
        self.escribir(self.raw.parent / "z", {}, ["sesiones/DSCD-16-PL-1"])
        with tarfile.open(self.raw.parent / "z.tar.gz", "w:gz") as t:
            t.add(self.raw.parent / "z/data", "data")
        return self.raw.parent / "z.tar.gz"

    def test_basta_con_que_cambien_los_diputados(self):
        a = self.raw.parent / "d"
        self.escribir(a, {"A, B": {"alta": "2026-12-18"}}, [])
        self.assertTrue(empezada(a / "data", LEGISLATURAS[1]))
        self.assertFalse(empezada(self.raw / "congreso/data", LEGISLATURAS[1]))


if __name__ == "__main__":
    unittest.main()
