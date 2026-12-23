import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { pdf, texto, type Meta, type Serie } from "../lib/datos.ts";
import { fecha, num } from "../lib/formato.ts";
import { clave, extracto, posiciones } from "../lib/texto.ts";
import { Enlace, rutaPerfil } from "../ruta.tsx";
import { COLOR_PARTIDO } from "./Partidos.tsx";

function Marcado({ t, pos, a, b }: { t: string; pos: [number, number][]; a: number; b: number }) {
  const out: React.ReactNode[] = [];
  let k = a;
  for (const [x, y] of pos) {
    if (x < k || y > b) continue;
    out.push(t.slice(k, x), <mark key={x}>{t.slice(x, y)}</mark>);
    k = y;
  }
  out.push(t.slice(k, b));
  return <>{out}</>;
}

export function Cita({ meta, sid, claves }: { meta: Meta; sid: number; claves: string[] }) {
  const [t, setT] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [entera, setEntera] = useState(false);
  const li = useRef<HTMLLIElement>(null);
  const altura = useRef<number | null>(null);
  const alternar = () => {
    if (!entera) altura.current = li.current!.getBoundingClientRect().top;
    setEntera(!entera);
  };
  // Al plegar, la página encoge: se devuelve la cita a la altura de la pantalla en la que estaba.
  useLayoutEffect(() => {
    if (entera || altura.current === null) return;
    const y = altura.current;
    altura.current = null;
    const volver = () => li.current && scrollBy({ top: li.current.getBoundingClientRect().top - y, behavior: "instant" });
    volver();
    const f = requestAnimationFrame(volver); // por si el navegador recoloca el desplazamiento tras pintar
    return () => cancelAnimationFrame(f);
  }, [entera]);
  useEffect(() => {
    let vivo = true;
    texto(meta, sid).then((x) => vivo && setT(x), () => vivo && setError(true));
    return () => { vivo = false; };
  }, [meta, sid]);
  const [id, dia, , organo] = meta.sesiones[meta.iSesion[sid]!]!;
  const [quien, dip, cargo] = meta.oradores[meta.iOrador[sid]!]!;
  const [pid, partido] = meta.partidos[meta.iPartido[sid]!]!;
  const pos = t ? posiciones(t, claves) : [];
  const [a, b] = t ? (entera ? [0, t.length] : extracto(t, pos)) : [0, 0];
  return (
    <li className="cita" ref={li}>
      <p className="cabeza"><i className="punto" style={{ background: COLOR_PARTIDO[pid] }} /><strong>{dip && claves.length ? <Enlace a={rutaPerfil(quien)} title="Ver su perfil">{quien}</Enlace> : quien}</strong> <span>{pid === "GOB" && cargo ? cargo : partido}</span></p>
      {error ? <p className="vacio">No se ha podido cargar el texto.</p>
        : t === null ? <p className="cargando">Cargando…</p>
        : <blockquote>{a > 0 && "… "}<Marcado t={t} pos={pos} a={a} b={b} />{b < t.length && " …"}</blockquote>}
      <p className="pie">{fecha(dia)} · {organo} · <a href={pdf(id)} target="_blank" rel="noreferrer">Diario de Sesiones (PDF)</a>
        {t && (a > 0 || b < t.length || entera) && <> · <button className="enlace" onClick={alternar}>{entera ? "Ver sólo la cita" : "Leer la intervención entera"}</button></>}</p>
    </li>
  );
}

export function Citas({ meta, serie, citas }: { meta: Meta; serie: Serie; citas: number[] }) {
  const [n, setN] = useState(6);
  const [antiguas, setAntiguas] = useState(false);
  useEffect(() => setN(6), [citas]);
  const claves = [...new Set(serie.terminos.map(clave))];
  const orden = antiguas ? [...citas].reverse() : citas;
  if (!citas.length) return <p className="vacio">No hay citas con estos filtros.</p>;
  return (
    <>
      <p className="nota">{num(citas.length)} {citas.length === 1 ? "intervención" : "intervenciones"}, primero las más {antiguas ? "antiguas" : "recientes"}. <button className="enlace" onClick={() => setAntiguas(!antiguas)}>Cambiar el orden</button></p>
      <ul className="citas">{orden.slice(0, n).map((sid) => <Cita key={sid} meta={meta} sid={sid} claves={claves} />)}</ul>
      {n < citas.length && <button className="boton" onClick={() => setN(n + 10)}>Ver más citas</button>}
    </>
  );
}
