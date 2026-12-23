import { useState } from "react";
import type { Asunto as A, Votos } from "../lib/diputados.ts";
import { fecha } from "../lib/formato.ts";
import { Enlace, rutaVotacion } from "../ruta.tsx";
import { Resultado } from "./Resultado.tsx";

/** Un texto votado un día y el resultado de sus votaciones. */
export function Asunto({ a, v }: { a: A; v: Votos }) {
  const [todas, setTodas] = useState(false);
  const TOPE = 3, filas = todas || a.filas.length <= TOPE + 1 ? a.filas : a.filas.slice(0, TOPE);
  return (
    <section className="panel asunto">
      <p className="nota">{fecha(a.dia)} · {v.tipos[a.tipo]}</p>
      <h2>{v.titulos[a.tit]}</h2>
      <ul>{filas.map((f) => <li key={f[0]}><Enlace a={rutaVotacion(f[0])}><span>{f[4] || (a.filas.length > 1 ? "Votación del texto" : "Ver quién votó qué")}</span><Resultado f={f} /></Enlace></li>)}</ul>
      {filas.length < a.filas.length && <button className="enlace" onClick={() => setTodas(true)}>Ver las {a.filas.length} votaciones de este asunto</button>}
    </section>
  );
}
