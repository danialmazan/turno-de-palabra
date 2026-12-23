import { useEffect, useMemo, useState } from "react";
import { Actividad } from "../components/Actividad.tsx";
import { Cita } from "../components/Citas.tsx";
import { Foto } from "../components/Foto.tsx";
import { ListaVotos } from "../components/ListaVotos.tsx";
import { COLOR_PARTIDO } from "../components/Partidos.tsx";
import { Temas } from "../components/Temas.tsx";
import { listaMeses, type Meta } from "../lib/datos.ts";
import {
  cargarCenso, cargarFicha, cargarVotos, NOMBRE_GRUPO, urlPregunta, votosDe, type Censo, type Diputado, type Ficha, type Votos,
} from "../lib/diputados.ts";
import { fecha, num, tasaTxt } from "../lib/formato.ts";
import { actual, buscar } from "../lib/legislatura.ts";
import { direccion, Enlace, rutaBusqueda, rutaPartido, rutaPerfil } from "../ruta.tsx";

const pct = new Intl.NumberFormat("es-ES", { style: "percent", maximumFractionDigits: 1 });

export function Perfil({ id, meta }: { id: string; meta: Meta }) {
  const [censo, setCenso] = useState<Censo | null>(null);
  const [ficha, setFicha] = useState<Ficha | null>(null);
  const [fallo, setFallo] = useState(false);
  const d = censo?.lista.find((x) => x.id === id);
  useEffect(() => { cargarCenso().then(setCenso, () => setFallo(true)); }, []);
  useEffect(() => { if (d) { document.title = `${d.nombre} · Turno de palabra`; cargarFicha(id).then(setFicha, () => setFallo(true)); } }, [d, id]);
  if (fallo) return <p className="vacio">No se ha podido cargar el perfil. Prueba a recargar la página.</p>;
  if (censo && !d) return <p className="vacio alto">No encontramos a esa persona. <Enlace a="diputados/">Ver la lista completa</Enlace></p>;
  if (!censo || !d || !ficha) return <p className="cargando alto">Cargando el perfil…</p>;
  return <Contenido d={d} censo={censo} f={ficha} meta={meta} />;
}

function Contenido({ d, censo, f, meta }: { d: Diputado; censo: Censo; f: Ficha; meta: Meta }) {
  const [pid, partido] = meta.partidos[d.p]!;
  const cargo = d.o !== null ? meta.oradores[d.o]![2] : null;
  const mios = useMemo(() => {
    const out: number[] = [];
    if (d.o !== null) meta.iOrador.forEach((o, i) => o === d.o && out.push(i));
    return out.reverse();
  }, [d.o, meta]);
  const meses = useMemo(() => listaMeses(meta.sesiones[0]![1], meta.ultima), [meta]);
  const porMes = useMemo(() => {
    const i = new Map(meses.map((m, k) => [m, k])), out = meses.map((): [number, number] => [0, 0]);
    for (const s of mios) { const [, dia, com] = meta.sesiones[meta.iSesion[s]!]!; out[i.get(dia.slice(0, 7))!]![com]++; }
    return out;
  }, [mios, meses, meta]);
  const [vot, votadas, comp, dist] = d.vot;
  const mp = censo.partidos[d.p]!, mc = censo.camara;
  const notas = [
    cargo && `Ha formado parte del Gobierno (${cargo.toLowerCase()}). Quien gobierna interviene y vota de otra manera, y no presenta preguntas escritas mientras está en el cargo.`,
    !d.plena && (actual().hasta ? "No ha estado toda la legislatura: sus totales no son comparables con las medianas." : "No está desde el principio de la legislatura, o ya no tiene escaño: sus totales no son comparables con las medianas."),
    f.preside && "Preside o ha presidido sesiones. Esos turnos no se cuentan aquí.",
    f.grupos.length > 1 && `Cambió de grupo parlamentario: ${f.grupos.map(([, g]) => NOMBRE_GRUPO[g] ?? g).join(" → ")}.`,
  ].filter(Boolean);
  return (
    <>
      <p className="migas"><Enlace a="diputados/">← Todos los diputados</Enlace></p>
      <div className="ficha-cab">
        <Foto d={d} partido={pid} grande />
        <div>
          <h1>{d.nombre}</h1>
          <p className="datos"><i className="punto" style={{ background: COLOR_PARTIDO[pid] }} /><Enlace a={rutaPartido(pid)}>{partido}</Enlace> · {d.circ} · {d.baja ? `Del ${fecha(d.alta)} al ${fecha(d.baja)}` : `Desde el ${fecha(d.alta)}${actual().hasta ? " hasta el final" : ""}`}</p>
          {!!d.otras?.length && <p className="datos">También en la {d.otras.map((x) => <a key={x} href={direccion(rutaPerfil(d.nombre), x)}>{buscar(x)!.nombre} legislatura</a>)}</p>}
          {notas.length > 0 && <ul className="notas">{notas.map((n) => <li key={n as string}>{n}</li>)}</ul>}
          {d.foto && <p className="credito">Foto: <a href={d.foto.origen}>{d.foto.autor}</a>, {d.foto.licencia_url ? <a href={d.foto.licencia_url}>{d.foto.licencia === "Attribution" ? "uso libre con atribución" : d.foto.licencia}</a> : d.foto.licencia === "Attribution" ? "uso libre con atribución" : d.foto.licencia}, recortada</p>}
        </div>
      </div>

      <section className="cifras" aria-label="Actividad comparada">
        <Dato t="Intervenciones" v={d.inter} p={mp.inter} c={mc.inter} partido={partido} />
        <Dato t="Palabras dichas" v={d.pal} p={mp.pal} c={mc.pal} partido={partido} />
        <Dato t="Preguntas escritas firmadas" v={d.preg} p={mp.preg} c={mc.preg} partido={partido} />
        <Dato t="Votaciones en las que votó" v={vot ? votadas / vot : null} p={mp.voto} c={mc.voto} partido={partido} es="pct" />
        <Dato t="Votó distinto a su grupo" v={comp > votadas / 2 ? dist / comp : null} p={mp.distinto} c={mc.distinto} partido={partido} es="pct" vacio={votadas ? "No se calcula en el Grupo Mixto" : "Sin datos"} />
      </section>
      <p className="nota">Las medianas son de quienes {actual().hasta ? "han estado toda la legislatura" : "están desde el principio de la legislatura"} ({censo.n} personas). Más actividad no significa mejor trabajo: depende del cargo, del tamaño del grupo y del reparto de tareas.</p>

      <section className="panel">
        <h2>Cuándo interviene</h2>
        {mios.length ? <><p className="nota">Intervenciones por mes.</p><Actividad meses={meses} datos={porMes} /></> : <p className="vacio">No consta ninguna intervención{f.preside ? " fuera de la Presidencia" : ""}.</p>}
      </section>

      {f.temas.length > 0 && <div className="dos">
        <Temas meta={meta} datos={f.temas.map(([u, w, , , cu, cw]) => [u, w, cu, cw])} enlace={(q) => rutaBusqueda(q, { quien: d.nombre })}
          nota="Menciones por cada 10.000 palabras suyas. La raya vertical es la media de la Cámara. Pulsa un tema para leer sus citas." />
        <section className="panel">
          <h2>Palabras muy suyas</h2>
          <p className="nota">Las que usa mucho más que el resto de la Cámara. Sólo en castellano. Pulsa una para leerla en contexto.</p>
          {f.palabras.length ? <ul className="propias">{f.palabras.map(([t, u, r]) => (
            <li key={t}><Enlace a={rutaBusqueda(t.toLowerCase(), { quien: d.nombre })} title={`${num(u)} veces`}>{t}<small>×{r < 10 ? tasaTxt(r) : num(Math.round(r))}</small></Enlace></li>
          ))}</ul> : <p className="vacio">No hay ninguna que destaque lo suficiente.</p>}
        </section>
      </div>}
      {!f.temas.length && mios.length > 0 && <p className="nota">Ha hablado poco para calcular sus temas y sus palabras.</p>}

      <VotosPersona f={f} />

      <div className="dos">
        <section className="panel">
          <h2>Preguntas escritas al Gobierno</h2>
          {f.preguntas.total ? <>
            <p className="nota">Ha firmado {num(f.preguntas.total)}: {num(f.preguntas.solas)} en solitario y {num(f.preguntas.total - f.preguntas.solas)} con más personas. {num(f.preguntas.contestadas)} tienen respuesta. Las últimas:</p>
            <ul className="lista">{f.preguntas.ultimas.map(([exp, dia, titulo, estado, n]) => (
              <li key={exp}><a href={urlPregunta(exp)} target="_blank" rel="noreferrer">{titulo}</a><small>{fecha(dia)} · {estado}{n > 1 && ` · con ${num(n - 1)} ${n === 2 ? "firma" : "firmas"} más`}</small></li>
            ))}</ul></> : <p className="vacio">No consta ninguna.</p>}
        </section>
        <section className="panel">
          <h2>Comisiones</h2>
          {f.comisiones.length ? <ul className="lista">{f.comisiones.map(([n, c]) => <li key={n + c}>{n}<small>{CARGO[c] ?? c}</small></li>)}</ul> : <p className="vacio">No consta en ninguna con los últimos datos.</p>}
        </section>
      </div>

      {mios.length > 0 && <Ultimas mios={mios} meta={meta} />}
      <p className="nota">Fuentes: <a href="https://www.congreso.es/es/datos-abiertos">Congreso de los Diputados</a>, a través de <a href="https://reforma-digital.es">Reforma Digital</a> y <a href="https://www.escanoabierto.com">Escaño Abierto</a> (<a href="https://creativecommons.org/licenses/by/4.0/deed.es">CC BY 4.0</a>). Última sesión incluida: {fecha(meta.ultima)}.</p>
    </>
  );
}
const CARGO: Record<string, string> = { Vocales: "Vocal", "Vocales Suplentes": "Vocal suplente", Adscritos: "Adscripción", Adscrita: "Adscripción", Portavoces: "Portavoz", "Portavoces adjuntos": "Portavoz adjunto", Ponentes: "Ponente", "Ponentes Suplentes": "Ponente suplente" };

function Dato({ t, v, p, c, partido, es, vacio }: { t: string; v: number | null; p: number | null; c: number | null; partido: string; es?: "pct"; vacio?: string }) {
  const f = (x: number) => (es ? pct.format(x) : num(Math.round(x)));
  const max = Math.max(v ?? 0, p ?? 0, c ?? 0) || 1;
  const filas = [["Mediana " + partido, p], ["Mediana Cámara", c]] as const;
  return (
    <div className="dato">
      <h2>{t}</h2>
      {v === null ? <p className="vacio">{vacio ?? "Sin datos"}</p> : <>
        <strong>{f(v)}</strong>
        <span className="regla"><i style={{ width: `${(v / max) * 100}%`, background: "var(--s1)" }} /></span>
        {filas.map(([n, x]) => x !== null && <div key={n}><span className="regla"><i style={{ width: `${(x / max) * 100}%` }} /></span><small>{n}: <b>{f(x)}</b></small></div>)}
      </>}
    </div>
  );
}

function VotosPersona({ f }: { f: Ficha }) {
  const [v, setV] = useState<Votos | null>(null);
  const [fallo, setFallo] = useState(false);
  useEffect(() => { cargarVotos().then(setV, () => setFallo(true)); }, []);
  const mias = useMemo(() => (v ? votosDe(f, v).reverse() : []), [f, v]);
  return (
    <section className="panel">
      <h2>Qué ha votado</h2>
      {fallo ? <p className="vacio">No se han podido cargar las votaciones.</p> : !v ? <p className="cargando">Cargando las votaciones…</p> : !mias.length ? <p className="vacio">No consta ninguna votación mientras estuvo en el cargo.</p>
        : <ListaVotos v={v} mias={mias} nota={`${num(mias.length)} votaciones del Pleno con su escaño ocupado. Cuando pone «No votó», el Congreso no indica el motivo. Pulsa una para ver cómo votó la Cámara.`} />}
    </section>
  );
}

function Ultimas({ mios, meta }: { mios: number[]; meta: Meta }) {
  const [n, setN] = useState(4);
  return (
    <section className="panel">
      <h2>Sus últimas intervenciones</h2>
      <ul className="citas">{mios.slice(0, n).map((sid) => <Cita key={sid} meta={meta} sid={sid} claves={SIN} />)}</ul>
      {n < mios.length && <button className="boton" onClick={() => setN(n + 10)}>Ver más ({num(mios.length - n)})</button>}
    </section>
  );
}
const SIN: string[] = [];
