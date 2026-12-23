import { fecha } from "../lib/formato.ts";
import { actual, anios, CON_DATOS, ESPERA } from "../lib/legislatura.ts";
import { direccion, ir } from "../ruta.tsx";

/** Dentro de cada sección se conserva lo que existe en las dos: la búsqueda, el tema o la lista. */
function destino(ruta: string, leg: string): string {
  const [seccion, id] = ruta.split("/");
  if (!seccion) {
    const p = new URLSearchParams(location.search), q = new URLSearchParams();
    for (const k of ["q", "ambito", "medida"]) p.getAll(k).forEach((v) => q.append(k, v));
    return direccion(q.size ? `?${q}` : "", leg);
  }
  return direccion(seccion === "temas" && id ? `temas/${id}/` : `${seccion}/`, leg);
}

export function Legislaturas({ ruta }: { ruta: string }) {
  if (CON_DATOS.length < 2) {
    return ESPERA && !ruta ? <p className="nota legislatura"><b>{actual().nombre} legislatura ({anios(actual())}).</b> La {ESPERA.nombre} empezó el {fecha(ESPERA.desde)}: aparecerá aquí cuando se publiquen los datos de sus primeras sesiones.</p> : null;
  }
  return (
    <nav className="legislaturas" aria-label="Legislatura">
      <span>Legislatura</span>
      {[...CON_DATOS].reverse().map((l) => (
        <a key={l.id} href={direccion(ruta.split("/")[0] ? `${ruta.split("/")[0]}/` : "", l.id)} aria-current={l === actual() ? "true" : undefined}
          onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return; e.preventDefault(); if (l !== actual()) ir(destino(ruta, l.id)); }}>
          {l.nombre} <small>{anios(l)}</small></a>
      ))}
    </nav>
  );
}
