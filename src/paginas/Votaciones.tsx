import { useEffect, useMemo, useState } from "react";
import { Asunto } from "../components/Asunto.tsx";
import type { Meta } from "../lib/datos.ts";
import { agrupar, cargarVotos, nombraTema, type Votos } from "../lib/diputados.ts";
import { num } from "../lib/formato.ts";
import { actual } from "../lib/legislatura.ts";
import { clave } from "../lib/texto.ts";

const AJUSTADA = 5;

export function Votaciones({ meta }: { meta: Meta }) {
  const [v, setV] = useState<Votos | null>(null);
  const [fallo, setFallo] = useState(false);
  const ini = useMemo(() => new URLSearchParams(location.search), []);
  const [q, setQ] = useState(ini.get("q") ?? "");
  const [tema, setTema] = useState(ini.get("tema") ?? "");
  const [tipo, setTipo] = useState(ini.get("tipo") ?? "");
  const [justas, setJustas] = useState(ini.has("ajustadas"));
  const [res, setRes] = useState(ini.get("resultado") ?? "");
  const [n, setN] = useState(12);
  useEffect(() => { document.title = "Votaciones · Turno de palabra"; cargarVotos().then(setV, () => setFallo(true)); }, []);
  useEffect(() => {
    const p = new URLSearchParams(Object.entries({ q, tema, tipo, ajustadas: justas ? "si" : "", resultado: res }).filter(([, x]) => x));
    history.replaceState(null, "", location.pathname + (p.size ? `?${p}` : ""));
    setN(12);
  }, [q, tema, tipo, justas, res]);
  const asuntos = useMemo(() => agrupar(v?.filas ?? []), [v]);
  const titulos = useMemo(() => v?.titulos.map((t) => ` ${clave(t)} `) ?? [], [v]);
  const terminos = meta.temas.find((t) => t.id === tema)?.terminos ?? null;
  const k = clave(q);
  const ver = asuntos.map((a) => (justas || res ? { ...a, filas: a.filas.filter((f) => (!justas || Math.abs(f[5] - f[6]) <= AJUSTADA) && (!res || f[12] === (res === "si" ? 1 : 0))) } : a))
    .filter((a) => a.filas.length && (!tipo || v!.tipos[a.tipo] === tipo) && (!k || titulos[a.tit]!.includes(k)) && (!terminos || nombraTema(v!.titulos[a.tit]!, terminos)));
  const tipos = useMemo(() => [...(v?.tipos ?? [])].sort((a, b) => a.localeCompare(b, "es")), [v]);
  const total = ver.reduce((s, a) => s + a.filas.length, 0);
  const hay = q || tema || tipo || justas || res;
  return (
    <>
      <h1>Votaciones</h1>
      <p className="entradilla">Qué se ha votado en el Pleno durante la {actual().nombre} legislatura y qué votó cada partido y cada persona.</p>
      <div className="busqueda"><label htmlFor="asunto" className="oculto">Asunto</label>
        <input id="asunto" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Busca un asunto: alquiler, amnistía…" autoComplete="off" /></div>
      <div className="filtros censo" role="group" aria-label="Filtros">
        <label>Tema <select value={tema} onChange={(e) => setTema(e.target.value)}><option value="">Todos</option>{meta.temas.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}</select></label>
        <label>Tipo <select value={tipo} onChange={(e) => setTipo(e.target.value)}><option value="">Todos</option>{tipos.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label>Resultado <select value={res} onChange={(e) => setRes(e.target.value)}><option value="">Todos</option><option value="si">Aprobado</option><option value="no">No aprobado</option></select></label>
        <label className="casilla"><input type="checkbox" checked={justas} onChange={(e) => setJustas(e.target.checked)} /> Sólo ajustadas (hasta {AJUSTADA} votos)</label>
        {v && <span role="status">{num(total)} {total === 1 ? "votación" : "votaciones"} sobre {num(ver.length)} {ver.length === 1 ? "asunto" : "asuntos"}</span>}
        {hay && <button className="enlace" onClick={() => { setQ(""); setTema(""); setTipo(""); setJustas(false); setRes(""); }}>Borrar todo</button>}
      </div>
      {fallo ? <p className="vacio">No se han podido cargar las votaciones. Prueba a recargar la página.</p> : !v ? <p className="cargando alto">Cargando…</p>
        : !v.filas.length ? <p className="vacio">Todavía no hay votaciones publicadas de esta legislatura.</p> : !ver.length ? <p className="vacio">Ninguna votación coincide con esos filtros.</p> : <>
          {ver.slice(0, n).map((a) => <Asunto key={a.id} a={a} v={v} />)}
          {n < ver.length && <button className="boton" onClick={() => setN(n + 20)}>Ver más asuntos ({num(ver.length - n)})</button>}
        </>}
    </>
  );
}
