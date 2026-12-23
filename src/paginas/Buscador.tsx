import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Citas } from "../components/Citas.tsx";
import { Figaredo } from "../components/Figaredo.tsx";
import { Partidos } from "../components/Partidos.tsx";
import { MIN_MES, Tendencia, type Medida } from "../components/Tendencia.tsx";
import {
  apariciones, aparicionesSerie, esFigaredo, listaMeses, resumir, serieDe, tasa, variantes,
  type Ambito, type Celda, type Filtro, type Meta, type Serie,
} from "../lib/datos.ts";
import { fecha, mesLargo, num, tasaTxt, veces } from "../lib/formato.ts";
import { actual, anios } from "../lib/legislatura.ts";
import { clave } from "../lib/texto.ts";
import { direccion, Enlace, rutaPartido, rutaPerfil, rutaTema } from "../ruta.tsx";

const MAX = 4;
const COLORES = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)"];
type Estado = { qs: string[]; ambito: Ambito; medida: Medida; desde: string; hasta: string; partido: string | null; orador: string | null };
const INICIO: Estado = { qs: ["tema:vivienda"], ambito: "pleno", medida: "tasa", desde: "", hasta: "", partido: null, orador: null };

function leerUrl(): Estado {
  const p = new URLSearchParams(location.search);
  const amb = p.get("ambito"), mes = (k: string) => (/^\d{4}-\d\d$/.test(p.get(k) ?? "") ? p.get(k)! : "");
  const qs = [...new Set(p.getAll("q").filter((x) => clave(x)))].slice(0, MAX);
  return {
    qs: p.has("q") ? qs : INICIO.qs, ambito: amb === "todo" || amb === "comisiones" ? amb : "pleno",
    medida: p.get("medida") === "veces" ? "veces" : "tasa", desde: mes("desde"), hasta: mes("hasta"), partido: p.get("partido"), orador: p.get("quien"),
  };
}
function aUrl(e: Estado): string {
  const p = new URLSearchParams();
  if (!e.qs.length) p.set("q", "");
  else if (e.qs.join() !== INICIO.qs.join()) e.qs.forEach((q) => p.append("q", q));
  if (e.ambito !== "pleno") p.set("ambito", e.ambito);
  if (e.medida !== "tasa") p.set("medida", e.medida);
  if (e.desde) p.set("desde", e.desde);
  if (e.hasta) p.set("hasta", e.hasta);
  if (e.partido) p.set("partido", e.partido);
  if (e.orador) p.set("quien", e.orador);
  const s = p.toString();
  return s ? direccion(`?${s}`) : location.pathname;
}

export function Buscador({ meta }: { meta: Meta }) {
  const [e, setE] = useState<Estado>(leerUrl);
  const [entrada, setEntrada] = useState("");
  const [comparar, setComparar] = useState(false);
  const [activa, setActiva] = useState(0);
  const [aviso, setAviso] = useState("");
  const [broma, setBroma] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  const [ancla] = useState(location.hash);
  useEffect(() => { if (ancla === "#metodo") document.getElementById("metodo")?.scrollIntoView(); }, [ancla]);
  const [ap, setAp] = useState<Map<string, Map<number, number>>>(new Map());
  const [extra, setExtra] = useState<{ t: string; n: number }[]>([]);

  const cambiar = useCallback((c: Partial<Estado>) => setE((x) => ({ ...x, ...c })), []);
  useEffect(() => { history.replaceState(null, "", aUrl(e)); }, [e]);

  const series = useMemo(() => e.qs.map((q) => serieDe(meta, q)).filter((s): s is Serie => !!s), [e.qs, meta]);
  const act = Math.min(activa, series.length - 1);
  const serie = series[act];
  const color = COLORES[Math.max(0, act)]!;

  useEffect(() => {
    let vivo = true;
    Promise.all(series.map(async (s) => [s.id, await aparicionesSerie(meta, s)] as const))
      .then((x) => vivo && setAp(new Map(x)), () => vivo && setAviso("No se ha podido completar la búsqueda. Inténtalo de nuevo."));
    return () => { vivo = false; };
  }, [series, meta]);

  useEffect(() => {
    let vivo = true;
    setExtra([]);
    if (!serie || serie.tema) return;
    const ya = new Set(serie.terminos.map(clave));
    const c = [...new Set(serie.terminos.flatMap(variantes))].filter((t) => !ya.has(clave(t)));
    Promise.all(c.map(async (t) => ({ t, n: [...(await apariciones(meta, t)).values()].reduce((a, b) => a + b, 0) })))
      .then((x) => vivo && setExtra(x.filter((y) => y.n > 0)), () => undefined);
    return () => { vivo = false; };
  }, [serie, meta]);

  const todos = useMemo(() => listaMeses(meta.sesiones[0]![1], meta.ultima), [meta]);
  const meses = useMemo(() => {
    const m = todos.filter((k) => (!e.desde || k >= e.desde) && (!e.hasta || k <= e.hasta));
    return m.length ? m : todos;
  }, [todos, e.desde, e.hasta]);
  const iPartido = meta.partidos.findIndex(([id]) => id === e.partido);
  const iOrador = meta.oradores.findIndex(([n]) => n === e.orador);
  const filtro: Filtro = useMemo(() => ({
    ambito: e.ambito, desde: e.desde, hasta: e.hasta, partido: iPartido < 0 ? null : iPartido, orador: iOrador < 0 ? null : iOrador,
  }), [e, iPartido, iOrador]);
  const lista = series.length > 0 && series.every((s) => ap.has(s.id));
  const res = useMemo(() => (lista ? series.map((s) => resumir(meta, ap.get(s.id)!, filtro, meses)) : null), [lista, series, ap, meta, filtro, meses]);
  // Mientras llega una búsqueda nueva se mantiene en pantalla la anterior.
  const previo = useRef<{ res: NonNullable<typeof res>; series: Serie[] } | null>(null);
  if (res) previo.current = { res, series };
  const vista = res ? { res, series } : previo.current;

  const poner = (q: string) => {
    setAviso("");
    if (e.qs.includes(q)) { setActiva(e.qs.indexOf(q)); setComparar(false); return; }
    if (comparar && e.qs.length < MAX) { setActiva(e.qs.length); cambiar({ qs: [...e.qs, q] }); }
    else { setActiva(0); cambiar({ qs: [q] }); }
    setComparar(false);
  };
  const buscar = (ev: React.FormEvent) => {
    ev.preventDefault();
    const k = clave(entrada);
    if (!k) return;
    if (esFigaredo(entrada)) { setBroma(true); return; }
    if (meta.vacias.includes(k)) { setAviso(`«${entrada.trim()}» es una palabra demasiado común para contarla. Prueba con otra.`); return; }
    if (k.split(" ").length > 3) { setAviso("Las expresiones pueden tener hasta tres palabras."); return; }
    poner(entrada.trim().replace(/\|/g, " "));
    setEntrada("");
  };
  const callar = useCallback(() => { setBroma(false); setEntrada(""); setTimeout(() => campo.current?.focus()); }, []);
  const quitar = (n: number) => { setActiva(0); cambiar({ qs: e.qs.filter((_, k) => k !== n) }); };

  const hay = e.qs.length > 0 || iPartido >= 0 || iOrador >= 0 || !!e.desde || !!e.hasta || e.ambito !== "pleno";
  const borrar = () => {
    setE({ ...INICIO, qs: [], medida: e.medida });
    setActiva(0); setComparar(false); setAviso(""); setEntrada(""); previo.current = null;
    campo.current?.focus({ preventScroll: true });
    scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  const r = vista?.res[Math.min(act, vista.res.length - 1)];
  const s = vista?.series[Math.min(act, vista.series.length - 1)];
  // El mes destacado es el punto más alto que se ve en el gráfico.
  const altura = (c: Celda) => (e.medida === "veces" ? c.usos : c.palabras < MIN_MES ? 0 : tasa(c));
  const lider = r && meta.partidos.map(([id, nombre], p) => ({ id, nombre, c: r.partidos[p]! }))
    .filter((x) => x.id !== "GOB" && x.c.palabras >= 60000 && x.c.usos >= 10).sort((a, b) => tasa(b.c) - tasa(a.c))[0];
  const pico = r && r.usos >= 30 ? r.meses.reduce((m, c, k) => (altura(c) > altura(r.meses[m]!) ? k : m), 0) : null;
  const donde = e.ambito === "pleno" ? "en el Pleno" : e.ambito === "comisiones" ? "en comisiones" : "en el Pleno y las comisiones";
  const maxO = r?.oradores[0]?.usos ?? 1;

  return (
    <>
      <form className="busqueda" onSubmit={buscar} role="search">
        <label htmlFor="q" className="oculto">Palabra o expresión</label>
        <input id="q" ref={campo} value={entrada} disabled={broma} onChange={(x) => setEntrada(x.target.value)} autoComplete="off" enterKeyHint="search"
          placeholder={broma ? "Micrófono apagado" : comparar ? "Escribe la palabra que quieres añadir" : "Escribe una palabra"} />
        <button className="boton lleno" disabled={broma}>{comparar ? "Añadir" : "Buscar"}</button>
      </form>
      {aviso && <p className="aviso" role="alert">{aviso}</p>}
      {broma && <Figaredo cerrar={callar} />}
      <div className="temas" role="group" aria-label="Temas para empezar">
        <span>{comparar ? "O añade un tema:" : "O elige un tema:"}</span>
        {meta.temas.map((t) => <button key={t.id} aria-pressed={e.qs.includes(`tema:${t.id}`)} onClick={() => poner(`tema:${t.id}`)}>{t.nombre}</button>)}
      </div>

      <div className="filtros" role="group" aria-label="Filtros">
        <label>Desde <select value={e.desde} onChange={(x) => cambiar({ desde: x.target.value })}><option value="">el principio</option>{todos.map((m) => <option key={m} value={m} disabled={!!e.hasta && m > e.hasta}>{mesLargo(m)}</option>)}</select></label>
        <label>Hasta <select value={e.hasta} onChange={(x) => cambiar({ hasta: x.target.value })}><option value="">el final</option>{todos.map((m) => <option key={m} value={m} disabled={!!e.desde && m < e.desde}>{mesLargo(m)}</option>)}</select></label>
        <label>Dónde <select value={e.ambito} onChange={(x) => cambiar({ ambito: x.target.value as Ambito })}><option value="pleno">Pleno</option><option value="comisiones">Comisiones</option><option value="todo">Pleno y comisiones</option></select></label>
        <label>Contar <select value={e.medida} onChange={(x) => cambiar({ medida: x.target.value as Medida })}><option value="tasa">por cada 10.000 palabras</option><option value="veces">número de veces</option></select></label>
      </div>

      {hay && (
        <div className="seleccion" role="group" aria-label="Lo que has elegido">
          {e.qs.map((q, k) => <Ficha key={q} texto={serieDe(meta, q)?.nombre ?? q} quitar={() => quitar(k)} />)}
          {iPartido >= 0 && <Ficha texto={meta.partidos[iPartido]![1]} quitar={() => cambiar({ partido: null })} />}
          {iOrador >= 0 && <Ficha texto={e.orador!} quitar={() => cambiar({ orador: null })} />}
          {(e.desde || e.hasta) && <Ficha texto={[e.desde && `desde ${mesLargo(e.desde)}`, e.hasta && `hasta ${mesLargo(e.hasta)}`].filter(Boolean).join(" ")} quitar={() => cambiar({ desde: "", hasta: "" })} />}
          {e.ambito !== "pleno" && <Ficha texto={e.ambito === "todo" ? "Pleno y comisiones" : "Comisiones"} quitar={() => cambiar({ ambito: "pleno" })} />}
          <button className="enlace" onClick={borrar}>Borrar todo</button>
        </div>
      )}

      {series.length > 0 && vista && r && s ? (
        <div className={res ? "" : "espera"} aria-busy={!res}>
          <section className="panel">
            <div className="series">
              {vista.series.map((x, k) => (
                <span key={x.id} className={k === act && vista.series.length > 1 ? "serie activa" : "serie"}>
                  <button onClick={() => setActiva(k)} aria-pressed={k === act}><i style={{ background: COLORES[k] }} />{x.nombre}</button>
                  {vista.series.length > 1 && <button onClick={() => quitar(k)} aria-label={`Quitar ${x.nombre}`}>×</button>}
                </span>
              ))}
              {e.qs.length < MAX && <button className="enlace" onClick={() => { setComparar(!comparar); campo.current?.focus(); }}>{comparar ? "Cancelar" : "+ Comparar con otra"}</button>}
              {extra.map((x) => <button key={x.t} className="enlace" onClick={() => cambiar({ qs: e.qs.map((q, k) => (k === act ? `${q}|${x.t}` : q)) })}>+ Sumar «{x.t}» ({num(x.n)})</button>)}
            </div>
            <h2>{r.usos ? <>{s.tema ? <>{s.nombre}: {num(r.usos)} {r.usos === 1 ? "mención" : "menciones"}</> : <>«{s.nombre}» se ha dicho {veces(r.usos)}</>} {donde}</> : <>No consta «{s.nombre}» {donde}</>}</h2>
            <p className="resumen">{r.usos ? <>
              {lider && filtro.orador === null && filtro.partido === null && <>En proporción a lo que habla, el partido que más {s.tema ? "lo menciona" : "la usa"} es <b>{lider.nombre}</b>: {tasaTxt(tasa(lider.c))} de cada 10.000 palabras. </>}
              {pico !== null && <>{e.medida === "veces" ? "El mes con más menciones" : "El mes en que más peso tuvo"} fue {mesLargo(meses[pico]!)}.</>}
            </> : s.terminos.some((t) => clave(t).includes(" "))
              ? "Las expresiones de varias palabras sólo se guardan cuando aparecen en al menos 12 intervenciones."
              : "Puede que nadie la haya dicho, o que se dijera una sola vez en toda la legislatura: esas palabras no se guardan. Prueba a ampliar los filtros o a escribirla de otra forma."}</p>
            {s.tema && <p className="nota"><Enlace a={rutaTema(s.id.slice(5))}>Ver la página de {s.nombre}, con sus votaciones</Enlace></p>}
            <p className="eje-titulo">{e.medida === "tasa" ? "Menciones por cada 10.000 palabras, por mes" : "Menciones por mes"}</p>
            <Tendencia meses={meses} medida={e.medida} lineas={vista.series.map((x, k) => ({ serie: x, color: COLORES[k]!, meses: vista.res[k]!.meses }))} />
          </section>

          {r.usos + r.partidos.reduce((a, c) => a + c.usos, 0) > 0 && <>
            <div className="dos">
              <section className="panel">
                <h2>Por partido</h2>
                <p className="nota">{vista.series.length > 1 && <b>{s.nombre}. </b>}{e.medida === "tasa" ? "Menciones por cada 10.000 palabras" : "Número de menciones"} y su evolución por trimestre. Pulsa un partido para verlo solo.</p>
                <Partidos meta={meta} r={r} medida={e.medida} color={color} elegido={filtro.partido} elegir={(p) => cambiar({ partido: p === null ? null : meta.partidos[p]![0], orador: null })} />
                {iPartido >= 0 && e.partido !== "GOB" && <p className="nota"><Enlace a={rutaPartido(e.partido!)}>Ver la página de {meta.partidos[iPartido]![1]}</Enlace></p>}
              </section>
              <section className="panel">
                <h2>Quién más</h2>
                <p className="nota">{vista.series.length > 1 && <b>{s.nombre}. </b>}Número de menciones. Quien es portavoz o ministro del ramo interviene más. Pulsa un nombre para leer sus citas.</p>
                <ul className="barras gente">
                  {r.oradores.slice(0, 12).map((o) => {
                    const [nombre] = meta.oradores[o.o]!;
                    return <li key={o.o}><button aria-pressed={filtro.orador === o.o} className={filtro.orador !== null && filtro.orador !== o.o ? "apagado" : ""}
                      title={`${nombre}: ${tasaTxt(tasa(o))} por cada 10.000 palabras`} onClick={() => cambiar({ orador: filtro.orador === o.o ? null : nombre })}>
                      <span className="quien">{nombre}</span><span className="pista"><span className="barra" style={{ width: `${(o.usos / maxO) * 100}%`, background: color }} /></span><span className="cifra">{num(o.usos)}</span></button></li>;
                  })}
                </ul>
                {iOrador >= 0 && meta.oradores[iOrador]![1] === 1 && <p className="nota"><Enlace a={rutaPerfil(e.orador!)}>Ver el perfil de {e.orador}</Enlace></p>}
              </section>
            </div>
            <section className="panel">
              <h2>En sus palabras</h2>
              <Citas meta={meta} serie={s} citas={r.citas} />
            </section>
          </>}
        </div>
      ) : series.length ? <p className="cargando alto">Contando palabras…</p> : <p className="vacio invita">{e.qs.length ? "No reconocemos esa búsqueda. Elige un tema o escribe otra palabra." : "Elige un tema o escribe una palabra para empezar."}</p>}
      <Metodo meta={meta} />
    </>
  );
}

function Ficha({ texto, quitar }: { texto: string; quitar: () => void }) {
  return <button className="ficha" onClick={quitar}>{texto} <b aria-hidden="true">×</b><span className="oculto">, quitar</span></button>;
}

function Metodo({ meta }: { meta: Meta }) {
  return (
    <section id="metodo" className="metodo">
      <h2>Cómo se cuenta</h2>
      <p>Analizamos {num(meta.iPalabras.length)} intervenciones y {num(meta.iPalabras.reduce((a, b) => a + b, 0))} palabras de la {actual().nombre} legislatura ({anios(actual())}), en el Pleno y en las comisiones. La última sesión incluida es del {fecha(meta.ultima)}; los datos se publicaron el {fecha(meta.publicado)}.</p>
      <ul>
        <li><b>Por cada 10.000 palabras.</b> Los partidos grandes hablan más. La proporción permite compararlos con los pequeños.</li>
        <li><b>Decir no es apoyar.</b> Contamos palabras, no opiniones: se puede mencionar algo para defenderlo o para criticarlo.</li>
        <li><b>Quién cuenta.</b> Diputados y miembros del Gobierno, que van aparte de su partido. No contamos a quien preside la sesión ni a los invitados, ni lo que otros gritan durante una intervención.</li>
        <li><b>Perfiles.</b> Las medianas se calculan sólo con quienes {actual().hasta ? "han estado toda la legislatura" : "están desde el principio de la legislatura"}. «Distinto a su grupo» compara cada voto con lo que votó la mayoría de su grupo ese día; no se calcula para el Grupo Mixto, que reúne a partidos distintos. Las votaciones secretas no cuentan.</li>
        <li><b>Voto de un partido.</b> Es lo que votó la mayoría de sus miembros ese día. La coincidencia entre dos partidos no cuenta las votaciones en que alguno empató o no votó.</li>
        <li><b>Partidos.</b> {actual().id === "xv" ? "Usamos el grupo que tenía cada diputado ese día. El Grupo Mixto lo separamos por partidos." : "Usamos la candidatura con la que salió elegida cada persona. Quien deja el grupo de su partido y pasa al Mixto cuenta desde ese día en «Mixto (otros)»."}</li>
        <li><b>Palabras exactas.</b> No distinguimos tildes ni mayúsculas, pero sí singular y plural. Lo dicho en catalán, euskera o gallego puede constar en esa lengua y también traducido.</li>
        <li><b>Meses sin línea.</b> Cuando se habló muy poco, la proporción no es fiable y no se dibuja.</li>
        <li><b>Erratas.</b> La transcripción que usamos junta a veces varias palabras. Las separamos de forma automática, sin cambiar ninguna letra, pero alguna puede seguir junta o quedar mal separada, y alguna mención puede faltar. Ante la duda, vale el Diario de Sesiones.</li>
      </ul>
      <details><summary>Qué palabras forman cada tema</summary><dl>{meta.temas.map((t) => <div key={t.id}><dt>{t.nombre}</dt><dd>{t.terminos.join(", ")}</dd></div>)}</dl></details>
      <p className="nota">Fuentes: <a href="https://www.congreso.es/es/datos-abiertos">Congreso de los Diputados</a>, a través de <a href="https://reforma-digital.es">Reforma Digital</a> y <a href="https://www.escanoabierto.com">Escaño Abierto</a> (<a href="https://creativecommons.org/licenses/by/4.0/deed.es">CC BY 4.0</a>), con limpieza y recuento propios. Web independiente, sin relación con el Congreso.</p>
    </section>
  );
}
