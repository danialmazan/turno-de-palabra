import { tasa, type Celda, type Meta, type Resumen } from "../lib/datos.ts";
import { num, tasaTxt, veces } from "../lib/formato.ts";
import type { Medida } from "./Tendencia.tsx";

export const COLOR_PARTIDO: Record<string, string> = {
  PP: "#1d84ce", PSOE: "#e10916", VOX: "#5ac035", SUMAR: "#e51c55", ERC: "#ffb232", JUNTS: "#20c0b2", PNV: "#008a3e",
  BILDU: "#a3c940", FA: "#c2185b", ADELANTE: "#1f7a5c", PODEMOS: "#7b3f98", BNG: "#6aade4", CC: "#ffd700", UPN: "#2a52be", COMPROMIS: "#e65f00", OTROS: "#8a8a8a", GOB: "#6b7280",
};
const MIN_PARTIDO = 60000;
const MIN_TRIM = 3000;

export function Mini({ celdas, medida, max, color, minimo = MIN_TRIM }: { celdas: Celda[]; medida: Medida; max: number; color: string; minimo?: number }) {
  const W = 132, H = 26;
  let d = "", dentro = false;
  celdas.forEach((c, k) => {
    if (medida === "tasa" && c.palabras < minimo) { dentro = false; return; }
    const v = Math.min(1, (medida === "tasa" ? tasa(c) : c.usos) / (max || 1));
    d += `${dentro ? "L" : "M"}${(2 + (k / Math.max(1, celdas.length - 1)) * (W - 4)).toFixed(1)},${(H - 3 - v * (H - 6)).toFixed(1)}`;
    dentro = true;
  });
  return <svg className="mini" preserveAspectRatio="none" viewBox={`0 0 ${W} ${H}`} aria-hidden="true"><line x1="0" x2={W} y1={H - 2.5} y2={H - 2.5} className="eje" /><path d={d} stroke={color} /></svg>;
}

export function Partidos({ meta, r, medida, color, elegido, elegir }: {
  meta: Meta; r: Resumen; medida: Medida; color: string; elegido: number | null; elegir: (p: number | null) => void;
}) {
  const v = (c: Celda) => (medida === "tasa" ? tasa(c) : c.usos);
  const filas = meta.partidos.map(([id, nombre], p) => ({ id, nombre, p, c: r.partidos[p]!, t: r.trimestres[p]! }))
    .filter((f) => f.c.palabras > 0).sort((a, b) => v(b.c) - v(a.c));
  const max = Math.max(...filas.map((f) => v(f.c)), 0);
  const maxT = Math.max(0, ...filas.flatMap((f) => f.t.filter((c) => medida === "veces" || c.palabras >= MIN_TRIM).map(v)));
  return (
    <ul className="barras">
      {filas.map((f) => (
        <li key={f.id}>
          <button aria-pressed={elegido === f.p} className={elegido !== null && elegido !== f.p ? "apagado" : ""}
            onClick={() => elegir(elegido === f.p ? null : f.p)}
            title={`${f.nombre}: ${veces(f.c.usos)} en ${num(f.c.palabras)} palabras`}>
            <span className="quien"><i className="punto" style={{ background: COLOR_PARTIDO[f.id] }} />{f.nombre}{f.c.palabras < MIN_PARTIDO && <small title="Ha hablado poco: la cifra puede cambiar mucho"> pocos datos</small>}</span>
            <span className="pista"><span className="barra" style={{ width: `${max ? (v(f.c) / max) * 100 : 0}%`, background: color }} /></span>
            <span className="cifra">{medida === "tasa" ? tasaTxt(v(f.c)) : num(f.c.usos)}</span>
            <Mini celdas={f.t} medida={medida} max={maxT} color={color} />
          </button>
        </li>
      ))}
    </ul>
  );
}
