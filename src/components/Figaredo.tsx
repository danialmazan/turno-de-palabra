import { useEffect, useRef, useState } from "react";
import { cargarFigaredo, pdf, type Figaredo as F } from "../lib/datos.ts";
import { fecha } from "../lib/formato.ts";
import { Pegatina } from "./Pegatina.tsx";

export function Figaredo({ cerrar }: { cerrar: () => void }) {
  const [citas, setCitas] = useState<F[]>([]);
  const caja = useRef<HTMLElement>(null);
  useEffect(() => {
    cargarFigaredo().then(setCitas, () => undefined);
    caja.current?.focus();
    const f = (e: KeyboardEvent) => e.key === "Escape" && cerrar();
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, [cerrar]);
  return (
    <section className="figaredo" ref={caja} tabIndex={-1} aria-label="Llamada de la Presidencia">
      <Pegatina />
      <p className="acotacion">(La Presidencia hace sonar la campanilla).</p>
      <p className="grito">Señor Figaredo, no tiene usted el turno de palabra.</p>
      <div className="consta">
        <p>La frase es la broma de Facu Díaz y Miguel Maldonado en <i>Quieto todo el mundo</i>. En el Diario de Sesiones consta algo muy parecido, al menos {citas.length || "…"} veces en la legislatura:</p>
        <ul>{citas.map((c, k) => (
          <li key={k}>«{c.texto}» <a href={pdf(c.id)} target="_blank" rel="noreferrer">{fecha(c.fecha)}, {c.organo}</a></li>
        ))}</ul>
        <button className="boton" onClick={cerrar}>Devolver la palabra</button>
      </div>
    </section>
  );
}
