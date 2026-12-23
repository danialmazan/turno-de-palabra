import type { Meta } from "../lib/datos.ts";
import { num, tasaTxt } from "../lib/formato.ts";
import { Enlace } from "../ruta.tsx";

/** datos: menciones y palabras propias, menciones y palabras de toda la Cámara, en el orden de meta.temas */
export function Temas({ meta, datos, enlace, nota }: { meta: Meta; datos: [number, number, number, number][]; enlace: (q: string) => string; nota: string }) {
  const filas = datos.map(([u, w, cu, cw], k) => ({ t: meta.temas[k]!, u, yo: (u / w) * 10000, todos: (cu / cw) * 10000 }))
    .filter((x) => x.u > 0).sort((a, b) => b.yo - a.yo).slice(0, 10);
  const max = Math.max(...filas.map((x) => Math.max(x.yo, x.todos)), 0) || 1;
  return (
    <section className="panel">
      <h2>De qué habla</h2>
      <p className="nota">{nota}</p>
      <ul className="barras temario">{filas.map((x) => (
        <li key={x.t.id}><Enlace a={enlace(`tema:${x.t.id}`)} title={`${num(x.u)} menciones. Media de la Cámara: ${tasaTxt(x.todos)}`}>
          <span className="quien">{x.t.nombre}</span>
          <span className="pista"><span className="barra" style={{ width: `${(x.yo / max) * 100}%`, background: "var(--s1)" }} /><i className="raya" style={{ left: `${(x.todos / max) * 100}%` }} /></span>
          <span className="cifra">{tasaTxt(x.yo)}<span className="oculto">, media de la Cámara {tasaTxt(x.todos)}</span></span></Enlace></li>
      ))}</ul>
    </section>
  );
}
