import { useEffect, useMemo, useState } from "react";
import { Asunto } from "../components/Asunto.tsx";
import { Citas } from "../components/Citas.tsx";
import { Partidos } from "../components/Partidos.tsx";
import { MIN_MES, Tendencia } from "../components/Tendencia.tsx";
import { apariciones, listaMeses, resumir, serieDe, tasa, type Ambito, type Filtro, type Meta } from "../lib/datos.ts";
import { agrupar, cargarVotos, nombraTema, type Votos } from "../lib/diputados.ts";
import { mesLargo, num } from "../lib/formato.ts";
import { clave } from "../lib/texto.ts";
import { Enlace, rutaBusqueda, rutaPerfil } from "../ruta.tsx";

const DONDE: [Ambito, string, string][] = [["pleno", "Pleno", "en el Pleno"], ["comisiones", "Comisiones", "en comisiones"], ["todo", "Todo", "en el Pleno y las comisiones"]];

export function PaginaTema({ id, meta }: { id: string; meta: Meta }) {
  const t = meta.temas.find((x) => x.id === id);
  const [ap, setAp] = useState<Map<string, Map<number, number>> | null>(null);
  const [fallo, setFallo] = useState(false);
  useEffect(() => {
    if (!t) return;
    document.title = `${t.nombre} · Turno de palabra`;
    // Dos formas de escribir lo mismo son una sola clave: se cuentan una vez.
    const claves = new Map(t.terminos.map((x) => [clave(x), x]));
    Promise.all([...claves.values()].map(async (x) => [x, await apariciones(meta, x)] as const)).then((x) => setAp(new Map(x)), () => setFallo(true));
  }, [t, meta]);
  if (!t) return <p className="vacio alto">No tenemos ese tema. <Enlace a="temas/">Ver todos</Enlace></p>;
  return (
    <>
      <p className="migas"><Enlace a="temas/">← Todos los temas</Enlace></p>
      <h1>{t.nombre}</h1>
      {fallo ? <p className="vacio">No se ha podido cargar el tema. Prueba a recargar la página.</p> : !ap ? <p className="cargando alto">Contando palabras…</p> : <Contenido id={id} ap={ap} meta={meta} />}
    </>
  );
}

function Contenido({ id, ap, meta }: { id: string; ap: Map<string, Map<number, number>>; meta: Meta }) {
  const serie = serieDe(meta, `tema:${id}`)!;
  const [ambito, setAmbito] = useState<Ambito>(() => DONDE.find(([k]) => k === new URLSearchParams(location.search).get("ambito"))?.[0] ?? "pleno");
  const [partido, setPartido] = useState<number | null>(null);
  const [orador, setOrador] = useState<number | null>(null);
  useEffect(() => { history.replaceState(null, "", location.pathname + (ambito === "pleno" ? "" : `?ambito=${ambito}`)); }, [ambito]);
  const meses = useMemo(() => listaMeses(meta.sesiones[0]![1], meta.ultima), [meta]);
  const suma = useMemo(() => { const m = new Map<number, number>(); for (const a of ap.values()) for (const [s, n] of a) m.set(s, (m.get(s) ?? 0) + n); return m; }, [ap]);
  const base: Filtro = { ambito, desde: "", hasta: "", partido: null, orador: null };
  const r = useMemo(() => resumir(meta, suma, base, meses), [meta, suma, ambito, meses]);
  const de = useMemo(() => (partido === null && orador === null ? r : resumir(meta, suma, { ...base, partido, orador }, meses)), [r, partido, orador]);
  const palabras = useMemo(() => [...ap].map(([t, a]) => {
    let n = 0;
    for (const [s, k] of a) { const com = meta.sesiones[meta.iSesion[s]!]![2]; if (ambito === "todo" || com === (ambito === "pleno" ? 0 : 1)) n += k; }
    return { t, n };
  }).sort((a, b) => b.n - a.n), [ap, ambito, meta]);
  const donde = DONDE.find(([k]) => k === ambito)![2];
  const peso = r.meses.map((c) => (c.palabras < MIN_MES ? 0 : tasa(c)));
  const pico = peso.indexOf(Math.max(...peso));
  const lider = meta.partidos.map(([pid, n], p) => ({ pid, n, c: r.partidos[p]! })).filter((x) => x.pid !== "GOB" && x.c.palabras >= 60000 && x.c.usos >= 10).sort((a, b) => tasa(b.c) - tasa(a.c))[0];
  const maxO = r.oradores[0]?.usos ?? 1, maxT = palabras[0]?.n || 1;
  const elegido = orador !== null ? meta.oradores[orador]![0] : partido !== null ? meta.partidos[partido]![1] : null;
  const soltar = () => { setPartido(null); setOrador(null); };
  return (
    <>
      <p className="entradilla">{num(r.usos)} menciones {donde} en {num(r.intervenciones)} intervenciones.{lider && <> En proporción a lo que habla, el partido que más lo menciona es <b>{lider.n}</b>.</>} El mes en que más peso tuvo fue {mesLargo(meses[pico]!)}.</p>
      <div className="temas" role="group" aria-label="Dónde">{DONDE.map(([k, t]) => <button key={k} aria-pressed={ambito === k} onClick={() => { setAmbito(k); soltar(); }}>{t}</button>)}</div>
      <section className="panel">
        <h2>Cuándo se ha hablado de ello</h2>
        <p className="eje-titulo">Menciones por cada 10.000 palabras, por mes</p>
        <Tendencia meses={meses} medida="tasa" lineas={[{ serie, color: "var(--s1)", meses: r.meses }]} />
        <p className="nota"><Enlace a={rutaBusqueda(serie.id, { ambito })}>Comparar con otra palabra o tema en el buscador</Enlace></p>
      </section>

      <Votado v0={serie.terminos} id={id} />

      <div className="dos">
        <section className="panel">
          <h2>Por partido</h2>
          <p className="nota">Menciones por cada 10.000 palabras y su evolución por trimestre. Mencionar no es apoyar. Pulsa un partido para leer sólo sus citas.</p>
          <Partidos meta={meta} r={r} medida="tasa" color="var(--s1)" elegido={partido} elegir={(p) => { setPartido(p); setOrador(null); }} />
        </section>
        <section className="panel">
          <h2>Quién más</h2>
          <p className="nota">Número de menciones. Quien es portavoz o ministro del ramo interviene más. Pulsa un nombre para leer sus citas.</p>
          <ul className="barras gente">{r.oradores.slice(0, 12).map((o) => <li key={o.o}><button aria-pressed={orador === o.o} className={orador !== null && orador !== o.o ? "apagado" : ""} onClick={() => { setOrador(orador === o.o ? null : o.o); setPartido(null); }}>
            <span className="quien">{meta.oradores[o.o]![0]}</span><span className="pista"><span className="barra" style={{ width: `${(o.usos / maxO) * 100}%`, background: "var(--s1)" }} /></span><span className="cifra">{num(o.usos)}</span></button></li>)}</ul>
        </section>
      </div>

      <section className="panel">
        <h2>En sus palabras</h2>
        {elegido && <p className="resumen" role="status">Sólo de <b>{elegido}</b>. {orador !== null && meta.oradores[orador]![1] === 1 && <><Enlace a={rutaPerfil(elegido)}>Ver su perfil</Enlace> · </>}<button className="enlace" onClick={soltar}>Quitar la selección</button></p>}
        <Citas meta={meta} serie={serie} citas={de.citas} />
      </section>

      <section className="panel" id="palabras">
        <h2>Con qué palabras lo contamos</h2>
        <p className="nota">Ésta es la lista completa. Contamos cada vez que se dice una de ellas {donde}, sin interpretar el sentido de la frase. Lo que se dice con otras palabras no aparece. Pulsa una para verla por separado.</p>
        <ul className="barras terminos">{palabras.map(({ t, n }) => <li key={t}><Enlace a={rutaBusqueda(t, { ambito })}><span className="quien">{t}</span><span className="pista"><span className="barra" style={{ width: `${(n / maxT) * 100}%`, background: "var(--s1)" }} /></span><span className="cifra">{num(n)}</span></Enlace></li>)}</ul>
      </section>
    </>
  );
}

const PRIMEROS = 4;
function Votado({ v0, id }: { v0: string[]; id: string }) {
  const [v, setV] = useState<Votos | null>(null);
  const [fallo, setFallo] = useState(false);
  useEffect(() => { cargarVotos().then(setV, () => setFallo(true)); }, []);
  const ver = useMemo(() => (v ? agrupar(v.filas).filter((a) => nombraTema(v.titulos[a.tit]!, v0)) : []), [v, v0]);
  const votos = ver.reduce((a, x) => a + x.filas.length, 0);
  return (
    <section>
      <h2 className="suelta">Qué se ha votado</h2>
      {fallo ? <p className="vacio">No se han podido cargar las votaciones.</p> : !v ? <p className="cargando">Cargando las votaciones…</p>
        : !ver.length ? <p className="vacio">Ninguna votación del Pleno lleva estas palabras en el título.</p> : <>
          <p className="nota">{num(votos)} {votos === 1 ? "votación" : "votaciones"} del Pleno sobre {num(ver.length)} {ver.length === 1 ? "asunto" : "asuntos"} con alguna de estas palabras en el título, primero lo más reciente. Puede haber otras que traten el tema sin nombrarlo.</p>
          {ver.slice(0, PRIMEROS).map((a) => <Asunto key={a.id} a={a} v={v} />)}
          {ver.length > PRIMEROS && <p><Enlace className="boton" a={`votaciones/?tema=${id}`}>Ver los {num(ver.length)} asuntos</Enlace></p>}
        </>}
    </section>
  );
}
