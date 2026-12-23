import { useEffect, useMemo, useState } from "react";
import { Columnas } from "../components/Columnas.tsx";
import { COLOR_PARTIDO } from "../components/Partidos.tsx";
import { listaMeses, pdf, type Meta } from "../lib/datos.ts";
import { cargarCenso, type Censo } from "../lib/diputados.ts";
import { fecha, num } from "../lib/formato.ts";
import { avisos, cada100, cargarPresidencia, ORDEN, SILENCIO, SIN, suma, tensas, TIEMPO, TODAS, type Aviso, type Medida, type Presidencia as Datos, type SesionMesa } from "../lib/presidencia.ts";
import { slug } from "../lib/texto.ts";
import { actual } from "../lib/legislatura.ts";
import { Enlace } from "../ruta.tsx";

const MEDIDAS: [Medida, string, string][] = [
  [SILENCIO, "Pide silencio", "«Silencio, por favor»"], [TIEMPO, "Avisa del tiempo", "«Tiene que ir terminando»"],
  [SIN, "Niega la palabra", "«No tiene la palabra»"], [ORDEN, "Llama al orden", "«Le llamo al orden»"],
];
const QUE = { orden: "Llamada al orden", sin: "«No tiene la palabra»", expulsion: "Pide que abandone la sala" };
const ORDINAL = ["", " · 1.er aviso", " · 2.º aviso", " · 3.er aviso"];
const d1 = (n: number) => n.toLocaleString("es-ES", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
type Donde = "todo" | "pleno" | "comisiones";
type Tipo = "" | Aviso[0];

export function Presidencia({ meta }: { meta: Meta }) {
  const [d, setD] = useState<Datos | null>(null);
  const [censo, setCenso] = useState<Censo | null>(null);
  const [fallo, setFallo] = useState(false);
  useEffect(() => { document.title = "La Presidencia · Turno de palabra"; Promise.all([cargarPresidencia(), cargarCenso()]).then(([a, b]) => { setD(a); setCenso(b); }, () => setFallo(true)); }, []);
  return (
    <>
      <h1>La Presidencia</h1>
      <p className="entradilla">Quien preside da la palabra, controla el tiempo y mantiene el orden. Esto es lo que dice, según el Diario de Sesiones.</p>
      {fallo ? <p className="vacio">No se han podido cargar los datos. Prueba a recargar la página.</p> : !d || !censo ? <p className="cargando alto">Cargando…</p> : <Contenido d={d} censo={censo} meta={meta} />}
    </>
  );
}

function Contenido({ d, censo, meta }: { d: Datos; censo: Censo; meta: Meta }) {
  const [donde, setDonde] = useState<Donde>("pleno");
  const [medida, setMedida] = useState<Medida | 0>(0);
  const que = useMemo(() => (medida ? [medida] : TODAS), [medida]);
  const ss = useMemo(() => d.sesiones.filter((s) => donde === "todo" || s[2] === (donde === "pleno" ? 0 : 1)), [d, donde]);
  const da = d.palabra.map(([p, a, b]) => ({ p, n: donde === "todo" ? a + b : donde === "pleno" ? a : b })).filter((x) => x.n).sort((a, b) => b.n - a.n);
  const totalDa = da.reduce((a, x) => a + x.n, 0);
  const meses = useMemo(() => listaMeses(d.sesiones[0]![1], d.sesiones.at(-1)![1]), [d]);
  const porMes = useMemo(() => {
    const m = new Map(meses.map((k) => [k, [0, 0] as [number, number]]));
    for (const s of ss) { const c = m.get(s[1].slice(0, 7))!; c[0] += avisos(s, que); c[1] += s[4]; }
    return meses.map((k) => m.get(k)!);
  }, [ss, que, meses]);
  const veces = medida ? `Veces que ${MEDIDAS.find(([k]) => k === medida)![1].toLowerCase()}` : "Avisos de cualquier tipo";
  return (
    <>
      <div className="temas" role="group" aria-label="Dónde">
        {([["pleno", "Pleno"], ["comisiones", "Comisiones"], ["todo", "Todo"]] as const).map(([k, t]) => <button key={k} aria-pressed={donde === k} onClick={() => setDonde(k)}>{t}</button>)}
      </div>
      <div className="cifras">
        <section className="dato"><h2>Da la palabra</h2><strong>{num(totalDa)}</strong><small>a miembros de los grupos y del Gobierno</small></section>
        {MEDIDAS.map(([k, t, ej]) => <section className="dato" key={k}><h2>{t}</h2><strong>{num(suma(ss, k))}</strong><small>{ej}</small></section>)}
      </div>

      <h2 className="suelta">Cuándo hay más avisos</h2>
      <div className="temas comun" role="group" aria-label="Qué avisos contar">{([[0, "Todas"], ...MEDIDAS] as [Medida | 0, string][]).map(([k, t]) => <button key={k} aria-pressed={medida === k} onClick={() => setMedida(k)}>{t}</button>)}</div>
      <section className="panel">
        <h3>Mes a mes</h3>
        <p className="eje-titulo">{veces} por cada 100 intervenciones</p>
        <Columnas meses={meses} datos={porMes} que={veces} />
      </section>
      <Tensas ss={ss} donde={donde} que={que} veces={veces} />
      <Avisos d={d} censo={censo} meta={meta} donde={donde} />

      <div className="dos">
        <section className="panel">
          <h2>A quién da la palabra</h2>
          <p className="nota">Los turnos los reparten el Reglamento y el orden del día, no la preferencia de quien preside. Los grupos con más escaños y el Gobierno intervienen más.</p>
          <ul className="barras gente fijas">{da.map(({ p, n }) => <li key={p}><span className="quien"><i className="punto" style={{ background: COLOR_PARTIDO[meta.partidos[p]![0]] }} />{meta.partidos[p]![1]}</span>
            <span className="pista"><span className="barra" style={{ width: `${(n / da[0]!.n) * 100}%`, background: "var(--s1)" }} /></span><span className="cifra">{num(n)}</span></li>)}</ul>
        </section>
        {donde === "comisiones" ? <Organos ss={ss} /> : <Preside d={d} />}
      </div>

      <section className="metodo">
        <h2>Cómo se cuenta</h2>
        <ul>
          <li>Son frases detectadas en la transcripción, no el registro oficial de sanciones. Cada tipo de aviso cuenta una vez por turno de quien preside.</li>
          <li><b>Pide silencio.</b> La palabra «silencio», sin contar los minutos de silencio.</li>
          <li><b>Avisa del tiempo.</b> «Tiene que terminar», «vaya concluyendo», «se le ha acabado el tiempo» y parecidas.</li>
          <li><b>Niega la palabra.</b> «No tiene la palabra», «no tiene el uso de la palabra» o «no tiene el turno de palabra».</li>
          <li><b>Llama al orden.</b> «Le llamo al orden». No cuentan las amenazas («si sigue, le llamaré al orden») ni los recordatorios. {actual().id === "xv" ? "Hemos leído una a una todas las publicadas hasta el 25 de noviembre de 2026." : "Las de esta legislatura no se han revisado a mano."}</li>
          <li><b>A quién.</b> Sólo ponemos un nombre si la Presidencia lo dice o la transcripción lo deja claro. {actual().id === "xv" && "Hasta esa misma fecha, hemos revisado a mano los que se deducen sin que la Presidencia los nombre."} Con apellidos repetidos y sin más pistas, consta como no identificado.</li>
          <li>Que un partido tenga más avisos no dice por qué: depende de los escaños, de quién interrumpe, de quién preside y de lo que se oye desde la tribuna.</li>
          <li>Los micrófonos cortados no siempre quedan reflejados. Nada de esto entra en las estadísticas de palabras.</li>
        </ul>
      </section>
    </>
  );
}

const CORTO: Record<Medida, string> = { [SILENCIO]: "silencio", [TIEMPO]: "tiempo", [SIN]: "sin palabra", [ORDEN]: "al orden" };
function Tensas({ ss, donde, que, veces }: { ss: SesionMesa[]; donde: Donde; que: Medida[]; veces: string }) {
  const minimo = donde === "comisiones" ? 30 : 50;
  const top = tensas(ss, que, minimo, 8);
  const max = top[0] ? cada100(avisos(top[0], que), top[0][4]) : 1;
  return (
    <section className="panel">
      <h3>Las sesiones con más avisos</h3>
      <p className="nota">{veces} por cada 100 intervenciones. Sólo sesiones con {minimo} intervenciones o más.</p>
      {!top.length && <p className="vacio">No consta ninguno aquí.</p>}
      <ul className="tensas">{top.map((s) => { const v = cada100(avisos(s, que), s[4]); return (
        <li key={s[0]}><div><a href={pdf(s[0])} target="_blank" rel="noreferrer">{fecha(s[1])}</a><small>{s[3]}</small></div>
          <span className="pista" aria-hidden="true"><span className="barra" style={{ width: `${(v / max) * 100}%`, background: "var(--s1)" }} /></span>
          <div><b>{d1(v)}</b><small>{que.length > 1 ? que.map((k) => `${num(s[k])} ${CORTO[k]}`).join(" · ") : `${num(avisos(s, que))} en ${num(s[4])} intervenciones`}</small></div></li>); })}</ul>
    </section>
  );
}

function Avisos({ d, censo, meta, donde }: { d: Datos; censo: Censo; meta: Meta; donde: Donde }) {
  const [tipo, setTipo] = useState<Tipo>("orden");
  const [quien, setQuien] = useState<string | null>(null);
  const [partido, setPartido] = useState<number | null>(null);
  const [n, setN] = useState(8);
  useEffect(() => { setN(8); }, [tipo, quien, partido, donde]);
  const nombres = useMemo(() => new Map(censo.lista.map((x) => [x.id, x.nombre])), [censo]);
  const escanos = useMemo(() => { const m = new Map<number, number>(); for (const x of censo.lista) m.set(x.p, (m.get(x.p) ?? 0) + 1); return m; }, [censo]);
  const base = d.lista.filter((x) => (!tipo || x[0] === tipo) && (donde === "todo" || d.sesiones[x[2]]![2] === (donde === "pleno" ? 0 : 1)));
  const partidos = new Map<number, number>(), gente = new Map<string, [number, number]>();
  let sin = 0;
  for (const x of base) {
    if (x[3] === null || x[4] === null) { sin++; continue; }
    partidos.set(x[4], (partidos.get(x[4]) ?? 0) + 1);
    gente.set(x[3], [(gente.get(x[3])?.[0] ?? 0) + 1, x[4]]);
  }
  // Partidos por tamaño y personas por nombre, no por número de avisos: no es una clasificación.
  const lp = [...partidos].sort((a, b) => (escanos.get(b[0]) ?? 0) - (escanos.get(a[0]) ?? 0));
  const maxP = Math.max(1, ...partidos.values());
  const lg = [...gente].filter(([, [, p]]) => partido === null || p === partido).sort((a, b) => nombres.get(a[0])!.localeCompare(nombres.get(b[0])!, "es"));
  const maxG = Math.max(1, ...lg.map(([, [c]]) => c));
  const ver = base.filter((x) => (quien === null || x[3] === quien) && (partido === null || x[4] === partido)).reverse();
  const elegir = (t: Tipo) => { setTipo(t); setQuien(null); setPartido(null); };
  return (
    <section className="panel" id="avisos">
      <h2>A quién se dirigen los avisos</h2>
      <div className="temas" role="group" aria-label="Tipo de aviso">{([["orden", "Llamadas al orden"], ["sin", "«No tiene la palabra»"], ["expulsion", "Pide que abandone la sala"]] as const).map(([k, t]) => <button key={k} aria-pressed={tipo === k} onClick={() => elegir(k)}>{t}</button>)}</div>
      {!base.length ? <p className="vacio">No consta ninguno aquí.</p> : <>
        <p className="nota">{num(base.length)} en total{sin > 0 && <>; en {num(sin)} no se identifica a quién</>}. Tras tres llamadas al orden en una sesión, la Presidencia puede expulsar de ella.</p>
        <div className="dos avisos">
          <div><h3>Por partido <small>de más a menos escaños</small></h3>
            <ul className="barras gente">{lp.map(([p, c]) => <li key={p}><button aria-pressed={partido === p} onClick={() => { setPartido(partido === p ? null : p); setQuien(null); }}>
              <span className="quien"><i className="punto" style={{ background: COLOR_PARTIDO[meta.partidos[p]![0]] }} />{meta.partidos[p]![1]}</span>
              <span className="pista"><span className="barra" style={{ width: `${(c / maxP) * 100}%`, background: "var(--s1)" }} /></span><span className="cifra">{c}</span></button></li>)}</ul></div>
          <div><h3>Por persona <small>por orden alfabético</small></h3>
            <ul className="barras gente rueda" tabIndex={0} aria-label="Personas">{lg.map(([id, [c, p]]) => <li key={id}><button aria-pressed={quien === id} onClick={() => setQuien(quien === id ? null : id)}>
              <span className="quien"><i className="punto" style={{ background: COLOR_PARTIDO[meta.partidos[p]![0]] }} />{nombres.get(id)}</span>
              <span className="pista"><span className="barra" style={{ width: `${(c / maxG) * 100}%`, background: "var(--s1)" }} /></span><span className="cifra">{c}</span></button></li>)}</ul></div>
        </div>
        <p className="resumen" role="status">{quien || partido !== null ? <>Viendo {num(ver.length)}: <b>{quien ? nombres.get(quien) : meta.partidos[partido!]![1]}</b>. <button className="enlace" onClick={() => { setQuien(null); setPartido(null); }}>Quitar la selección</button></> : "Pulsa un partido o una persona para ver sólo sus frases."}</p>
        <ul className="citas">{ver.slice(0, n).map((x, k) => { const s = d.sesiones[x[2]]!; return (
          <li className="cita" key={`${x[2]}-${k}-${x[5]}`}>
            <p className="cabeza"><strong>{x[3] ? <Enlace a={`diputados/${x[3]}/`}>{nombres.get(x[3])}</Enlace> : "No identificado"}</strong> <span>{x[4] !== null && `${meta.partidos[x[4]]![1]} · `}{QUE[x[0]]}{ORDINAL[x[1]]}</span></p>
            <blockquote>«{x[5]}»</blockquote>
            <p className="pie">{fecha(s[1])} · {s[3]} · <a href={pdf(s[0])} target="_blank" rel="noreferrer">Diario de Sesiones (PDF)</a></p>
          </li>); })}</ul>
        {n < ver.length && <button className="boton" onClick={() => setN(n + 15)}>Ver más ({num(ver.length - n)})</button>}
      </>}
    </section>
  );
}

function Preside({ d }: { d: Datos }) {
  return (
    <section className="panel">
      <h2>Quién preside el Pleno</h2>
      <p className="nota">Avisos por cada 100 turnos de quien preside. No presiden las mismas sesiones ni los mismos debates, así que las cifras no miden el carácter de nadie.</p>
      <div className="desliza libre"><table><thead><tr><th>Preside</th><th>Turnos</th><th>Silencio</th><th>Tiempo</th><th>Al orden</th></tr></thead>
        <tbody>{d.preside.filter((x) => x[0] && x[1] >= 100).map(([n, t, si, ti, , o]) => <tr key={n}><td><Enlace a={`diputados/${slug(n)}/`}>{n}</Enlace></td><td>{num(t)}</td><td>{d1(cada100(si, t))}</td><td>{d1(cada100(ti, t))}</td><td>{d1(cada100(o, t))}</td></tr>)}</tbody></table></div>
      <p className="nota">Con menos de 100 turnos no se calcula.</p>
    </section>
  );
}

function Organos({ ss }: { ss: SesionMesa[] }) {
  const m = new Map<string, [number, number, number, number]>();
  for (const s of ss) { const c = m.get(s[3]) ?? [0, 0, 0, 0]; c[0] += s[4]; c[1] += s[SILENCIO]; c[2] += s[SIN]; c[3] += s[ORDEN]; m.set(s[3], c); }
  const l = [...m].filter(([, c]) => c[0] >= 200).sort((a, b) => a[0].localeCompare(b[0], "es"));
  return (
    <section className="panel">
      <h2>Comisión a comisión</h2>
      <p className="nota">Número de avisos. Sólo comisiones con 200 intervenciones o más, por orden alfabético.</p>
      <div className="desliza alta"><table><thead><tr><th>Comisión</th><th>Interv.</th><th>Silencio</th><th>Sin palabra</th><th>Al orden</th></tr></thead>
        <tbody>{l.map(([n, c]) => <tr key={n}><td>{n}</td>{c.map((x, k) => <td key={k}>{num(x)}</td>)}</tr>)}</tbody></table></div>
    </section>
  );
}
