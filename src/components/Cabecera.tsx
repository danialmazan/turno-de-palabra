import { useEffect, useRef, useState } from "react";
import { Enlace } from "../ruta.tsx";
import { Logo } from "./Logo.tsx";
import { Tono } from "./Tono.tsx";

const SECCIONES = [["", "Palabras"], ["temas/", "Temas"], ["diputados/", "Diputados"], ["partidos/", "Partidos"], ["votaciones/", "Votaciones"], ["presidencia/", "Presidencia"], ["#metodo", "Cómo se cuenta"]] as const;

/** Barra fija. Arriba del todo, con sitio, enseña las secciones; al bajar, las recoge en un botón. */
export function Cabecera({ seccion }: { seccion: string }) {
  const [bajado, setBajado] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const f = () => setBajado(scrollY > 40);
    f();
    addEventListener("scroll", f, { passive: true });
    return () => removeEventListener("scroll", f);
  }, []);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: PointerEvent) => { if (!caja.current!.contains(e.target as Node)) setAbierto(false); };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") { setAbierto(false); boton.current?.focus(); } };
    addEventListener("pointerdown", fuera);
    addEventListener("keydown", tecla);
    return () => { removeEventListener("pointerdown", fuera); removeEventListener("keydown", tecla); };
  }, [abierto]);
  return (
    <header ref={caja} className={`fija${bajado ? " bajada" : ""}${abierto ? " abierta" : ""}`}>
      <div className="cabecera">
        <Enlace className="marca" a="" onClickCapture={() => setAbierto(false)}>Turno de palabra <Logo /></Enlace>
        <button ref={boton} className="menu" aria-expanded={abierto} aria-controls="secciones" onClick={() => setAbierto(!abierto)}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d={abierto ? "M3.5 3.5l9 9M12.5 3.5l-9 9" : "M2 4h12M2 8h12M2 12h12"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg><span>Secciones</span></button>
        <nav id="secciones" aria-label="Secciones">
          {SECCIONES.map(([a, t]) => <Enlace key={t} a={a} onClickCapture={() => setAbierto(false)} aria-current={a !== "#metodo" && a.replace("/", "") === seccion ? "page" : undefined}>{t}</Enlace>)}
        </nav>
        <Tono />
      </div>
    </header>
  );
}
