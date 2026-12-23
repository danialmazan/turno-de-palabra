import { useEffect, useMemo, useState } from "react";
import { COLOR_PARTIDO } from "../components/Partidos.tsx";
import type { Meta } from "../lib/datos.ts";
import { cargarCenso, cargarPartidos, cargarVotos, coincidencia, type Censo, type DatosPartido, type Votos } from "../lib/diputados.ts";
import { num } from "../lib/formato.ts";
import { actual } from "../lib/legislatura.ts";
import { Enlace, rutaPartido } from "../ruta.tsx";

export function PaginaPartidos({ meta }: { meta: Meta }) {
  const [x, setX] = useState<{ censo: Censo; datos: DatosPartido[]; v: Votos } | null>(null);
  const [fallo, setFallo] = useState(false);
  useEffect(() => {
    document.title = "Partidos · Turno de palabra";
    Promise.all([cargarCenso(), cargarPartidos(), cargarVotos()]).then(([censo, datos, v]) => setX({ censo, datos, v }), () => setFallo(true));
  }, []);
  const orden = useMemo(() => (x ? meta.partidos.map(([id, n], p) => ({ id, n, p, gente: x.censo.lista.filter((d) => d.p === p && !d.baja).length }))
    .filter((a) => a.id !== "GOB" && a.gente).sort((a, b) => b.gente - a.gente || a.p - b.p) : []), [x, meta]);
  return (
    <>
      <h1>Partidos</h1>
      <p className="entradilla">De qué habla cada partido, qué vota y con quién coincide.</p>
      {fallo ? <p className="vacio">No se han podido cargar los partidos. Prueba a recargar la página.</p> : !x ? <p className="cargando alto">Cargando…</p> : <>
        <ul className="gentio">{orden.map((a) => (
          <li key={a.id}><Enlace a={rutaPartido(a.id)}><i className="punto gordo" style={{ background: COLOR_PARTIDO[a.id] }} />
            <span><strong>{a.n}</strong><small>{num(a.gente)} {a.gente === 1 ? "escaño" : "escaños"} {actual().hasta ? "al final de la legislatura" : "ahora"} · {num(x.datos[a.p]!.inter)} intervenciones</small></span></Enlace></li>
        ))}</ul>
        <Matriz filas={orden.filter((a) => a.id !== "OTROS")} v={x.v} />
      </>}
    </>
  );
}

function Matriz({ filas, v }: { filas: { id: string; n: string }[]; v: Votos }) {
  const datos = useMemo(() => filas.map((a) => filas.map((b) => coincidencia(v, v.partidos.indexOf(a.id), v.partidos.indexOf(b.id)))), [filas, v]);
  return (
    <section className="panel matriz">
      <h2>Quién vota con quién</h2>
      <p className="nota">De cada 100 votaciones, en cuántas coincidió la mayoría de los dos partidos (las dos a favor, las dos en contra o las dos en abstención). Cuentan todas por igual: leyes, enmiendas y puntos de mociones. Coincidir no significa pactar.</p>
      <div className="desliza libre"><table>
        <thead><tr><th><span className="oculto">Partido</span></th>{filas.map((a) => <th key={a.id} scope="col"><span>{a.n}</span></th>)}</tr></thead>
        <tbody>{filas.map((a, i) => <tr key={a.id}><th scope="row"><i className="punto" style={{ background: COLOR_PARTIDO[a.id] }} />{a.n}</th>
          {filas.map((b, j) => {
            const [si, n] = datos[i]![j]!, p = n ? si / n : 0;
            return i === j ? <td key={b.id} className="mismo" aria-label="el mismo partido" /> : <td key={b.id} title={`${a.n} y ${b.n}: ${num(si)} de ${num(n)} votaciones`} style={{ background: `color-mix(in srgb, var(--s1) ${Math.round(p * 60)}%, var(--panel))` }}>{n ? Math.round(p * 100) : "–"}</td>;
          })}</tr>)}</tbody>
      </table></div>
    </section>
  );
}
