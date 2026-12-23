import { useEffect, useMemo, useState } from "react";
import { Tarjeta } from "../components/Foto.tsx";
import { ListaVotos } from "../components/ListaVotos.tsx";
import { COLOR_PARTIDO } from "../components/Partidos.tsx";
import { Temas } from "../components/Temas.tsx";
import type { Meta } from "../lib/datos.ts";
import { cargarCenso, cargarPartidos, cargarVotos, coincidencia, type Censo, type DatosPartido, type Voto, type Votos } from "../lib/diputados.ts";
import { num, tasaTxt } from "../lib/formato.ts";
import { Enlace, rutaBusqueda, rutaPartido } from "../ruta.tsx";

export function PaginaPartido({ id, meta }: { id: string; meta: Meta }) {
  const p = meta.partidos.findIndex(([x]) => x.toLowerCase() === id && x !== "GOB");
  const [x, setX] = useState<{ censo: Censo; datos: DatosPartido[]; v: Votos } | null>(null);
  const [fallo, setFallo] = useState(false);
  useEffect(() => {
    if (p >= 0) document.title = `${meta.partidos[p]![1]} · Turno de palabra`;
    Promise.all([cargarCenso(), cargarPartidos(), cargarVotos()]).then(([censo, datos, v]) => setX({ censo, datos, v }), () => setFallo(true));
  }, [p, meta]);
  if (p < 0) return <p className="vacio alto">No encontramos ese partido. <Enlace a="partidos/">Ver todos</Enlace></p>;
  if (fallo) return <p className="vacio">No se ha podido cargar el partido. Prueba a recargar la página.</p>;
  if (!x) return <p className="cargando alto">Cargando…</p>;
  return <Contenido p={p} meta={meta} {...x} />;
}

function Contenido({ p, meta, censo, datos, v }: { p: number; meta: Meta; censo: Censo; datos: DatosPartido[]; v: Votos }) {
  const [pid, nombre] = meta.partidos[p]!;
  const d = datos[p]!, yo = v.partidos.indexOf(pid), suelto = pid === "OTROS";
  const gente = censo.lista.filter((x) => x.p === p);
  const mias = useMemo(() => v.filas.flatMap((f, k): Voto[] => (/^=+$/.test(f[10]) ? [] : [{ k, voto: f[10][yo] as Voto["voto"], grupo: "", mayoria: null }])).reverse(), [v, yo]);
  const afines = useMemo(() => v.partidos.map((id, k) => ({ id, n: meta.partidos.find(([x]) => x === id)![1], c: coincidencia(v, yo, k) }))
    .filter((x) => x.id !== pid && x.id !== "OTROS" && x.c[1] > 0).map((x) => ({ ...x, t: x.c[0] / x.c[1] })).sort((a, b) => b.t - a.t), [v, yo, pid, meta]);
  return (
    <>
      <p className="migas"><Enlace a="partidos/">← Todos los partidos</Enlace></p>
      <h1><i className="punto gordo" style={{ background: COLOR_PARTIDO[pid] }} />{nombre}</h1>
      <p className="datos">{num(gente.length)} {gente.length === 1 ? "persona ha" : "personas han"} tenido escaño · {num(d.inter)} intervenciones · {num(d.pal)} palabras</p>
      <p className="nota">{suelto ? "No es un partido: son personas del Grupo Mixto que no van con ninguno de los demás. Por eso no se calculan su voto común ni sus palabras." : "Cada persona cuenta en el partido con el que consta en cada momento. Lo que dicen sus ministros va aparte, en Gobierno."}</p>

      <div className="dos">
        <Temas meta={meta} datos={d.temas.map(([u, t]) => [u, d.pal, t, d.total])} enlace={(q) => rutaBusqueda(q, { partido: pid })}
          nota="Menciones por cada 10.000 palabras del partido. La raya vertical es la media de la Cámara. Pulsa un tema para leer las citas." />
        {!suelto && <section className="panel">
          <h2>Palabras muy suyas</h2>
          <p className="nota">Las que usa bastante más que el resto de la Cámara. Sólo en castellano. Pulsa una para leerla en contexto.</p>
          <ul className="propias">{d.palabras.map(([t, u, r]) => <li key={t}><Enlace a={rutaBusqueda(t.toLowerCase(), { partido: pid })} title={`${num(u)} veces`}>{t}<small>×{r < 10 ? tasaTxt(r) : num(Math.round(r))}</small></Enlace></li>)}</ul>
        </section>}
      </div>

      {!suelto && <section className="panel">
        <h2>Con quién coincide al votar</h2>
        <p className="nota">Porcentaje de votaciones en que votó lo mismo la mayoría de los dos partidos. Coincidir no significa pactar.</p>
        <ul className="barras temario">{afines.map((x) => <li key={x.id}><Enlace a={rutaPartido(x.id)} title={`${num(x.c[0])} de ${num(x.c[1])} votaciones`}>
          <span className="quien"><i className="punto" style={{ background: COLOR_PARTIDO[x.id] }} />{x.n}</span><span className="pista"><span className="barra" style={{ width: `${x.t * 100}%`, background: "var(--s1)" }} /></span><span className="cifra">{Math.round(x.t * 100)} %</span></Enlace></li>)}</ul>
      </section>}

      {!suelto && <section className="panel">
        <h2>Qué ha votado</h2>
        <ListaVotos partido v={v} mias={mias} nota="Lo que votó la mayoría del partido en el Pleno. Pone «Sin mayoría» si hubo empate o nadie votó. Pulsa una votación para ver cómo votó la Cámara." />
      </section>}

      <section>
        <h2 className="suelta">Diputados y diputadas</h2>
        <ul className="gentio">{gente.map((x) => <Tarjeta key={x.id} d={x} meta={meta} />)}</ul>
      </section>
    </>
  );
}
