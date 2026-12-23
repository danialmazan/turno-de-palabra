import { useMemo, useState } from "react";
import { distinto, type Voto, type Votos } from "../lib/diputados.ts";
import { fecha, num } from "../lib/formato.ts";
import { clave } from "../lib/texto.ts";
import { Enlace, rutaVotacion } from "../ruta.tsx";
import { Sello } from "./Resultado.tsx";

export const TXT = { S: "Sí", N: "No", A: "Abstención", X: "No votó", "=": "Sin mayoría" } as Record<string, string>;
export const CLASE = { S: "vS", N: "vN", A: "vA", X: "vX", "=": "vX" } as Record<string, string>;
type Vista = "todas" | "distinto" | "sin";

/** Votaciones de una persona o de un partido, con buscador. */
export function ListaVotos({ v, mias, nota, partido }: { v: Votos; mias: Voto[]; nota: string; partido?: boolean }) {
  const [vista, setVista] = useState<Vista>("todas");
  const [q, setQ] = useState("");
  const [n, setN] = useState(8);
  const titulos = useMemo(() => v.titulos.map(clave), [v]);
  const c = { S: 0, N: 0, A: 0, X: 0, "=": 0 };
  let dist = 0;
  for (const x of mias) { c[x.voto]++; if (distinto(x)) dist++; }
  const k = clave(q);
  const ver = mias.filter((x) => (vista === "todas" || (vista === "distinto" ? distinto(x) : x.voto === "X")) && (!k || titulos[v.filas[x.k]![3]]!.includes(k)));
  const elegir = (x: Vista) => { setVista(x); setN(8); };
  return (
      <>
        <p className="nota">{nota}</p>
        <div className="reparto" aria-hidden="true">{(["S", "N", "A", "X", "="] as const).filter((x) => c[x] > 0).map((x) => <span key={x} className={CLASE[x]} style={{ flexGrow: c[x] }} />)}</div>
        <p className="leyenda">{(["S", "N", "A", "X", "="] as const).filter((x) => c[x] > 0).map((x) => <span key={x}><i className={CLASE[x]} />{TXT[x]} <b>{num(c[x])}</b></span>)}</p>
        <div className="filtros">
          <label className="crece"><span className="oculto">Buscar en las votaciones</span><input type="search" value={q} onChange={(e) => { setQ(e.target.value); setN(8); }} placeholder="Busca una votación: vivienda, amnistía…" /></label>
          {!partido && <div className="temas" role="group" aria-label="Qué votaciones ver">
            <button aria-pressed={vista === "todas"} onClick={() => elegir("todas")}>Todas</button>
            <button aria-pressed={vista === "distinto"} onClick={() => elegir("distinto")}>Distinto a su grupo ({num(dist)})</button>
            <button aria-pressed={vista === "sin"} onClick={() => elegir("sin")}>No votó ({num(c.X)})</button>
          </div>}
        </div>
        {ver.length ? <ul className="votos">{ver.slice(0, n).map((x) => {
          const f = v.filas[x.k]!, [id, dia, tipo, tit, sub, si, no, abs] = f;
          return <li key={id}><span className={`voto ${CLASE[x.voto]}`}>{TXT[x.voto]}</span><div>
            <p><Enlace a={rutaVotacion(id)}>{v.titulos[tit]}</Enlace>{sub && <> <b>{sub}</b></>}</p>
            <small><Sello f={f} /> {fecha(dia)} · {v.tipos[tipo]} · {num(si)} sí, {num(no)} no, {num(abs)} abstenciones{distinto(x) && <> · <b>Su grupo: {TXT[x.mayoria!]!.toLowerCase()}</b></>}</small></div></li>;
        })}</ul> : <p className="vacio">No hay votaciones con esos filtros.</p>}
        {n < ver.length && <button className="boton" onClick={() => setN(n + 20)}>Ver más ({num(ver.length - n)})</button>}
      </>
  );
}
