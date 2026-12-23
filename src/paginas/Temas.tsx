import { useEffect, useMemo, useState } from "react";
import { Mini } from "../components/Partidos.tsx";
import { MIN_MES } from "../components/Tendencia.tsx";
import { cargarTemas, listaMeses, tasa, type Celda, type Meta, type TemasMes } from "../lib/datos.ts";
import { cargarVotos, nombraTema, type Votos } from "../lib/diputados.ts";
import { mesLargo, num } from "../lib/formato.ts";
import { Enlace, rutaTema } from "../ruta.tsx";

export function PaginaTemas({ meta }: { meta: Meta }) {
  const [x, setX] = useState<{ d: TemasMes; v: Votos } | null>(null);
  const [fallo, setFallo] = useState(false);
  useEffect(() => { document.title = "Temas · Turno de palabra"; Promise.all([cargarTemas(), cargarVotos()]).then(([d, v]) => setX({ d, v }), () => setFallo(true)); }, []);
  const meses = useMemo(() => listaMeses(meta.sesiones[0]![1], meta.ultima), [meta]);
  const filas = useMemo(() => (x ? meta.temas.map((t, k) => {
    const celdas = x.d.usos[k]!.map((usos, i): Celda => ({ usos, palabras: x.d.palabras[i]! }));
    const alto = celdas.map((c) => (c.palabras < MIN_MES ? 0 : tasa(c))), max = Math.max(...alto);
    const si = x.v.titulos.map((tit) => nombraTema(tit, t.terminos));
    return { t, celdas, max, pico: meses[alto.indexOf(max)]!, usos: celdas.reduce((a, c) => a + c.usos, 0), votos: x.v.filas.filter((f) => si[f[3]]).length };
  }).sort((a, b) => a.t.nombre.localeCompare(b.t.nombre, "es")) : []), [x, meta, meses]);
  return (
    <>
      <h1>Temas</h1>
      <p className="entradilla">Cuánto se habla de cada asunto en el Pleno, quién lo hace y qué se ha votado.</p>
      {fallo ? <p className="vacio">No se han podido cargar los temas. Prueba a recargar la página.</p> : !x ? <p className="cargando alto">Cargando…</p> : <>
        <ul className="gentio temario-indice">{filas.map(({ t, celdas, max, pico, usos, votos }) => (
          <li key={t.id}><Enlace a={rutaTema(t.id)}>
            <strong>{t.nombre}</strong>
            <Mini celdas={celdas} medida="tasa" max={max} color="var(--s1)" minimo={MIN_MES} />
            <small>{num(usos)} menciones · {votos ? `${num(votos)} ${votos === 1 ? "votación" : "votaciones"}` : "sin votaciones"}<br />Más peso: {mesLargo(pico)}</small></Enlace></li>
        ))}</ul>
        <p className="nota">Cada línea muestra el peso del tema mes a mes, a su propia escala. Cada tema se cuenta con una lista de palabras distinta, así que las cifras no sirven para comparar unos temas con otros. <Enlace a="">¿Falta el tuyo? Busca cualquier palabra</Enlace></p>
      </>}
    </>
  );
}
