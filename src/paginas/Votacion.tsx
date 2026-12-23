import { useEffect, useMemo, useState } from "react";
import { Hemiciclo } from "../components/Hemiciclo.tsx";
import { CLASE, TXT } from "../components/ListaVotos.tsx";
import { COLOR_PARTIDO } from "../components/Partidos.tsx";
import { Resultado, Sello } from "../components/Resultado.tsx";
import type { Meta } from "../lib/datos.ts";
import {
  cargarCenso, cargarDia, cargarVotos, NOMBRE_GRUPO, repartir, urlExpediente, urlVotaciones, type Censo, type Dia, type Votacion as Fila, type Votos,
} from "../lib/diputados.ts";
import { corta, fecha, num } from "../lib/formato.ts";
import { efecto, mayoria, urlBoe } from "../lib/mayorias.ts";
import { Enlace, rutaPartido, rutaVotacion } from "../ruta.tsx";

const LETRAS = ["S", "N", "A", "X"] as const;

export function Votacion({ id, meta }: { id: string; meta: Meta }) {
  const [v, setV] = useState<Votos | null>(null);
  const [censo, setCenso] = useState<Censo | null>(null);
  const [dia, setDia] = useState<Dia | null>(null);
  const [fallo, setFallo] = useState(false);
  useEffect(() => { Promise.all([cargarVotos(), cargarCenso()]).then(([a, b]) => { setV(a); setCenso(b); }, () => setFallo(true)); }, []);
  const f = v?.filas.find((x) => x[0] === id);
  useEffect(() => { if (f) { document.title = `${corta(v!.titulos[f[3]]!, 90)} · Turno de palabra`; cargarDia(f[1]).then(setDia, () => setFallo(true)); } }, [f, v]);
  if (fallo) return <p className="vacio">No se ha podido cargar la votación. Prueba a recargar la página.</p>;
  if (v && !f) return <p className="vacio alto">No encontramos esa votación. <Enlace a="votaciones/">Ver todas</Enlace></p>;
  if (!v || !f || !censo || !dia) return <p className="cargando alto">Cargando la votación…</p>;
  return <Contenido f={f} v={v} censo={censo} dia={dia} meta={meta} />;
}

function Contenido({ f, v, censo, dia, meta }: { f: Fila; v: Votos; censo: Censo; dia: Dia; meta: Meta }) {
  const [id, cuando, tipo, tit, sub, si, no, abs, nov] = f;
  const titulo = v.titulos[tit]!;
  const [por, setPor] = useState<1 | 2>(1);
  const [foco, setFoco] = useState<number | string | null>(null);
  const nombres = useMemo(() => new Map(censo.lista.map((d) => [d.id, d.nombre])), [censo]);
  const votos = dia.votos[id]!;
  const secreta = /^-+$/.test(votos);
  const filas = useMemo(() => [...repartir(dia, id, por)].map(([k, r]) => ({ k, r, n: r.S + r.N + r.A + r.X })).sort((a, b) => b.n - a.n), [dia, id, por]);
  const aparte = dia.gente.flatMap(([d, p, g], i) => {
    const m = f[9][v.grupos.indexOf(g)], x = votos[i]!;
    return m && m !== "=" && "SNA".includes(x) && x !== m ? [{ d, p, g, x, m }] : [];
  });
  const otras = v.filas.filter((x) => x[3] === tit && x[0] !== id);
  const total = si + no + abs + nov;
  const m = mayoria(f), pasa = efecto(f);
  return (
    <>
      <p className="migas"><Enlace a="votaciones/">← Todas las votaciones</Enlace></p>
      <p className="nota">{fecha(cuando)} · {v.tipos[tipo]}</p>
      <h1 className="titulo-voto">{titulo}</h1>
      {sub && <p className="apartado">Se vota: <b>{sub}</b></p>}
      <Texto titulo={titulo} exp={f[14]} dia={cuando} />

      <section className="panel">
        <h2 className="oculto">Resultado</h2>
        <div className="veredicto"><Sello f={f} grande />{pasa && <p>{pasa}</p>}</div>
        <ul className="totales">{([["S", si], ["N", no], ["A", abs], ["X", nov]] as const).map(([x, n]) => <li key={x}><i className={CLASE[x]} /><strong>{num(n)}</strong> {{ S: "sí", N: "no", A: n === 1 ? "abstención" : "abstenciones", X: n === 1 ? "no votó" : "no votaron" }[x]}</li>)}</ul>
        <div className="mayoria">
          <h3>Qué necesitaba</h3>
          <p><b>{m.nombre}.</b> {m.cuenta}</p>
          {m.hacenFalta > 0 && <div className="meta" role="img" aria-label={`${si} síes de los ${m.hacenFalta} necesarios`}>
            <span className="vS" style={{ width: `${si / 3.5}%` }} /><i style={{ left: `${m.hacenFalta / 3.5}%` }}><b>{m.hacenFalta}</b></i></div>}
          <p className="nota">{m.porque} <a href={m.enlace} target="_blank" rel="noreferrer">Reglamento del Congreso</a></p>
          {f[13] === "texto" && /org[áa]nica/i.test(titulo) && <p className="nota">Además, al ser una ley orgánica, el texto completo necesita 176 síes en otra votación, la de conjunto.</p>}
        </div>
        {secreta ? <p className="vacio">Fue una votación secreta: sólo se conoce el resultado total.</p> : <>
          <Hemiciclo dia={dia} id={id} meta={meta} nombres={nombres} foco={foco} por={por} />
          <p className="nota centro">Un punto por escaño, agrupados por partido. No son los asientos reales.</p>
        </>}
      </section>

      {!secreta && <section className="panel">
        <div className="titular"><h2>{por === 1 ? "Qué votó cada partido" : "Qué votó cada grupo"}</h2>
          <div className="temas" role="group" aria-label="Cómo agrupar los votos"><button aria-pressed={por === 1} onClick={() => { setPor(1); setFoco(null); }}>Partidos</button><button aria-pressed={por === 2} onClick={() => { setPor(2); setFoco(null); }}>Grupos parlamentarios</button></div></div>
        <div className="desliza libre"><table className="desglose">
          <thead><tr><th>{por === 1 ? "Partido" : "Grupo"}</th><th className="ancha"><span className="oculto">Reparto</span></th>{LETRAS.map((x) => <th key={x}><i className={CLASE[x]} />{TXT[x]}</th>)}</tr></thead>
          <tbody>{filas.map(({ k, r }) => {
            const [pid, pn] = por === 1 ? meta.partidos[k as number]! : [k as string, k === "?" ? "Sin asignar" : NOMBRE_GRUPO[k] ?? String(k)];
            return <tr key={k} onPointerEnter={() => setFoco(k)} onPointerLeave={() => setFoco(null)}>
              <td>{por === 1 ? <><i className="punto" style={{ background: COLOR_PARTIDO[pid] }} /><Enlace a={rutaPartido(pid)}>{pn}</Enlace></> : pn}</td>
              <td className="ancha"><span className="reparto" aria-hidden="true">{LETRAS.map((x) => r[x] > 0 && <span key={x} className={CLASE[x]} style={{ flexGrow: r[x] }} />)}</span></td>
              {LETRAS.map((x) => <td key={x} className={r[x] ? "" : "cero"}>{r[x]}</td>)}</tr>;
          })}</tbody>
          <tfoot><tr><td>Total</td><td className="ancha" />{[si, no, abs, nov].map((x, k) => <td key={k}>{num(x)}</td>)}</tr></tfoot>
        </table></div>
      </section>}

      {!secreta && <section className="panel">
        <h2>Quién votó distinto a su grupo</h2>
        {aparte.length ? <ul className="lista">{aparte.map((x) => <li key={x.d}><Enlace a={`diputados/${x.d}/`}>{nombres.get(x.d) ?? x.d}</Enlace><small>{meta.partidos[x.p]![1]} · votó {TXT[x.x]!.toLowerCase()}; la mayoría de su grupo, {TXT[x.m]!.toLowerCase()}</small></li>)}</ul>
          : <p className="vacio">Nadie. En el Grupo Mixto no se calcula, porque reúne a partidos distintos.</p>}
      </section>}

      {!secreta && <section className="panel">
        <h2>El voto de cada persona</h2>
        <p className="nota">{num(total)} escaños. Abre un partido para ver los nombres.</p>
        {[...new Set(dia.gente.map((g) => g[1]))].map((p) => ({ p, g: dia.gente.map((x, i) => ({ d: x[0], p: x[1], x: votos[i]! })).filter((x) => x.p === p) })).sort((a, b) => b.g.length - a.g.length).map(({ p, g }) => (
          <details key={p} className="nombres"><summary><i className="punto" style={{ background: COLOR_PARTIDO[meta.partidos[p]![0]] }} />{meta.partidos[p]![1]} ({g.length})</summary>
            {LETRAS.map((x) => { const l = g.filter((y) => y.x === x); return l.length > 0 && <p key={x}><span className={`voto ${CLASE[x]}`}>{TXT[x]}</span> {l.map((y, k) => <span key={y.d}>{k > 0 && ", "}<Enlace a={`diputados/${y.d}/`}>{nombres.get(y.d) ?? y.d}</Enlace></span>)}</p>; })}
          </details>
        ))}
      </section>}

      {otras.length > 0 && <Otras otras={otras} />}
      <p className="nota">Fuente: <a href={urlVotaciones(cuando)} target="_blank" rel="noreferrer">votaciones de ese día en el Congreso</a>, a través de <a href="https://reforma-digital.es">Reforma Digital</a> y <a href="https://www.escanoabierto.com">Escaño Abierto</a> (<a href="https://creativecommons.org/licenses/by/4.0/deed.es">CC BY 4.0</a>). «No votó» no indica el motivo.</p>
    </>
  );
}

/** Enlace al texto oficial; sin expediente seguro, a las votaciones de ese día. */
function Texto({ titulo, exp, dia }: { titulo: string; exp: string; dia: string }) {
  const boe = urlBoe(titulo);
  return (
    <a className="boton texto" target="_blank" rel="noreferrer" href={boe ?? (exp ? urlExpediente(exp) : urlVotaciones(dia))}>
      {boe ? "Leer el decreto-ley en el BOE" : exp ? "Ver los textos en congreso.es" : "Ver las votaciones de ese día en congreso.es"}</a>
  );
}

function Otras({ otras }: { otras: Fila[] }) {
  const [todas, setTodas] = useState(false);
  return (
    <section className="panel asunto">
      <h2>Otras votaciones sobre este texto</h2>
      <ul>{(todas ? otras : otras.slice(0, 6)).map((x) => <li key={x[0]}><Enlace a={rutaVotacion(x[0])}><span>{x[4] || "Votación del texto"}<small> · {fecha(x[1])}</small></span><Resultado f={x} /></Enlace></li>)}</ul>
      {!todas && otras.length > 6 && <button className="enlace" onClick={() => setTodas(true)}>Ver las {otras.length}</button>}
    </section>
  );
}
