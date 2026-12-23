import { num } from "../lib/formato.ts";
import type { Votacion } from "../lib/diputados.ts";

const SELLO = [["no", "No aprobado", "M4 4l8 8M12 4l-8 8"], ["ok", "Aprobado", "M3 8.5l3.2 3.2L13 4.8"], ["emp", "Empate: se repitió", "M3 6h10M3 10h10"]] as const;

/** APROBADO / NO APROBADO, con icono y texto además del color. */
export function Sello({ f, grande }: { f: Votacion; grande?: boolean }) {
  const [c, t, d] = SELLO[f[12]];
  return <span className={`sello ${c}${grande ? " grande" : ""}`}><svg viewBox="0 0 16 16" aria-hidden="true"><path d={d} /></svg>{t}</span>;
}

/** Barra de síes, noes y abstenciones con sus cifras. */
export function Resultado({ f }: { f: Votacion }) {
  const [, , , , , si, no, abs] = f;
  return (
    <span className="resultado">
      <Sello f={f} />
      <span><span className="reparto" aria-hidden="true">{([["vS", si], ["vA", abs], ["vN", no]] as const).map(([c, n]) => n > 0 && <span key={c} className={c} style={{ flexGrow: n }} />)}</span>
        <span className="marcador"><b>{num(si)}</b> sí · <b>{num(no)}</b> no · <b>{num(abs)}</b> abst.</span></span>
    </span>
  );
}
