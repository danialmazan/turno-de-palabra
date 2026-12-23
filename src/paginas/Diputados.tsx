import { useEffect, useMemo, useState } from "react";
import { Tarjeta } from "../components/Foto.tsx";
import type { Meta } from "../lib/datos.ts";
import { cargarCenso, type Censo } from "../lib/diputados.ts";
import { num } from "../lib/formato.ts";
import { actual } from "../lib/legislatura.ts";
import { clave } from "../lib/texto.ts";

export function Diputados({ meta }: { meta: Meta }) {
  const [censo, setCenso] = useState<Censo | null>(null);
  const [fallo, setFallo] = useState(false);
  const ini = useMemo(() => new URLSearchParams(location.search), []);
  const [q, setQ] = useState(ini.get("q") ?? "");
  const [partido, setPartido] = useState(ini.get("partido") ?? "");
  const [circ, setCirc] = useState(ini.get("circ") ?? "");
  useEffect(() => { document.title = "Diputados · Turno de palabra"; cargarCenso().then(setCenso, () => setFallo(true)); }, []);
  useEffect(() => {
    const p = new URLSearchParams(Object.entries({ q, partido, circ }).filter(([, v]) => v));
    history.replaceState(null, "", location.pathname + (p.size ? `?${p}` : ""));
  }, [q, partido, circ]);
  const circs = useMemo(() => [...new Set(censo?.lista.map((d) => d.circ))].sort((a, b) => a.localeCompare(b, "es")), [censo]);
  const trozos = clave(q).split(" ").filter(Boolean);
  const ver = (censo?.lista ?? []).filter((d) => (!partido || meta.partidos[d.p]![0] === partido) && (!circ || d.circ === circ)
    && trozos.every((t) => ` ${clave(d.nombre)}`.includes(` ${t}`)));
  const hay = q || partido || circ;
  return (
    <>
      <h1>Diputados y diputadas</h1>
      <p className="entradilla">Qué dice, qué pregunta y qué vota cada persona que ha tenido escaño en la {actual().nombre} legislatura.</p>
      <div className="busqueda"><label htmlFor="nombre" className="oculto">Nombre</label>
        <input id="nombre" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Busca por nombre o apellido" autoComplete="off" /></div>
      <div className="filtros censo" role="group" aria-label="Filtros">
        <label>Partido <select value={partido} onChange={(e) => setPartido(e.target.value)}><option value="">Todos</option>
          {meta.partidos.filter(([id]) => id !== "GOB").map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></label>
        <label>Circunscripción <select value={circ} onChange={(e) => setCirc(e.target.value)}><option value="">Todas</option>{circs.map((c) => <option key={c}>{c}</option>)}</select></label>
        {censo && <span role="status">{num(ver.length)} {ver.length === 1 ? "persona" : "personas"}</span>}
        {hay && <button className="enlace" onClick={() => { setQ(""); setPartido(""); setCirc(""); }}>Borrar todo</button>}
      </div>
      {fallo ? <p className="vacio">No se ha podido cargar la lista. Prueba a recargar la página.</p> : !censo ? <p className="cargando alto">Cargando…</p>
        : ver.length ? (
          <ul className="gentio">{ver.map((d) => <Tarjeta key={d.id} d={d} meta={meta} />)}</ul>
        ) : <p className="vacio">Nadie coincide con esa búsqueda.</p>}
    </>
  );
}
