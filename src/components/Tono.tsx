import { useState } from "react";

/** Claro u oscuro. index.html aplica lo guardado antes de pintar; sin nada guardado, claro. */
export function Tono() {
  const [oscuro, setOscuro] = useState(document.documentElement.dataset.theme === "dark");
  const cambiar = () => {
    const x = !oscuro;
    setOscuro(x);
    document.documentElement.dataset.theme = x ? "dark" : "light";
    try { localStorage.setItem("tono", x ? "oscuro" : "claro"); } catch { /* sin almacenamiento, dura lo que la visita */ }
  };
  return (
    <button className="tono" role="switch" aria-checked={oscuro} aria-label="Modo oscuro" title={oscuro ? "Cambiar a modo claro" : "Cambiar a modo oscuro"} onClick={cambiar}>
      <span aria-hidden="true"><svg viewBox="0 0 16 16">{oscuro
        ? <path d="M13.2 10.2A5.8 5.8 0 0 1 5.8 2.8a5.8 5.8 0 1 0 7.4 7.4z" fill="currentColor" />
        : <><circle cx="8" cy="8" r="3" fill="currentColor" /><path d="M8 1.5v1.8M8 12.7v1.8M1.5 8h1.8M12.7 8h1.8M3.4 3.4l1.3 1.3M11.3 11.3l1.3 1.3M3.4 12.6l1.3-1.3M11.3 4.7l1.3-1.3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></>}</svg></span>
    </button>
  );
}
