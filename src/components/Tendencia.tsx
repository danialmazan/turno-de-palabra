import { useState } from "react";
import { useAncho } from "../lib/ancho.ts";
import { tasa, type Celda, type Serie } from "../lib/datos.ts";
import { mesCorto, mesLargo, num, tasaTxt } from "../lib/formato.ts";

/** Con muy pocas palabras en un mes, la proporción salta sin querer decir nada. */
export const MIN_MES = 15000;
export type Medida = "tasa" | "veces";
type Linea = { serie: Serie; color: string; meses: Celda[] };

function escala(max: number): number[] {
  if (max <= 0) return [0, 1];
  const b = 10 ** Math.floor(Math.log10(max / 3));
  const paso = [1, 2, 5, 10].map((k) => k * b).find((p) => max / p <= 4)!;
  const out = [0];
  while (out.at(-1)! < max) out.push(Number((out.at(-1)! + paso).toPrecision(6)));
  return out;
}

export function Tendencia({ lineas, meses, medida }: { lineas: Linea[]; meses: string[]; medida: Medida }) {
  const [caja, w] = useAncho();
  const [i, setI] = useState<number | null>(null);
  const estrecho = w < 560;
  const H = estrecho ? 240 : 300, L = 40, R = 14, T = 12, B = 28;
  const valor = (c: Celda) => (medida === "veces" ? c.usos : c.palabras < MIN_MES ? null : tasa(c));
  const ys = escala(Math.max(0, ...lineas.flatMap((l) => l.meses.map((c) => valor(c) ?? 0))));
  const n = Math.max(1, meses.length - 1);
  const x = (k: number) => L + (k / n) * (w - L - R);
  const y = (v: number) => T + (1 - v / ys.at(-1)!) * (H - T - B);
  const camino = (ms: Celda[]) => {
    let d = "", dentro = false;
    ms.forEach((c, k) => {
      const v = valor(c);
      if (v === null) { dentro = false; return; }
      d += `${dentro ? "L" : "M"}${x(k).toFixed(1)},${y(v).toFixed(1)}`;
      dentro = true;
    });
    return d;
  };
  const sueltos = (ms: Celda[]) => ms.flatMap((c, k) => {
    const v = valor(c), ant = k ? valor(ms[k - 1]!) : null, sig = k < ms.length - 1 ? valor(ms[k + 1]!) : null;
    return v !== null && ant === null && sig === null ? [[x(k), y(v)] as const] : [];
  });
  const cadaCuanto = Math.ceil(meses.length / (estrecho ? 4 : 9));
  const mover = (px: number) => setI(Math.max(0, Math.min(meses.length - 1, Math.round(((px - L) / (w - L - R)) * n))));
  const fmt = (v: number | null) => (v === null ? "sin datos suficientes" : medida === "veces" ? num(v) : tasaTxt(v));

  return (
    <div className="grafico" ref={caja}>
      <svg width={w} height={H} role="img" tabIndex={0}
        aria-label={`Evolución mensual de ${lineas.map((l) => l.serie.nombre).join(", ")}. Usa las flechas para recorrer los meses.`}
        onPointerMove={(e) => mover(e.clientX - e.currentTarget.getBoundingClientRect().left)}
        onPointerDown={(e) => mover(e.clientX - e.currentTarget.getBoundingClientRect().left)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setI(null)} onBlur={() => setI(null)}
        onKeyDown={(e) => {
          const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
          if (d) { e.preventDefault(); setI((k) => Math.max(0, Math.min(meses.length - 1, (k ?? (d > 0 ? -1 : meses.length)) + d))); }
          if (e.key === "Escape") setI(null);
        }}>
        {ys.map((v) => (
          <g key={v}><line x1={L} x2={w - R} y1={y(v)} y2={y(v)} className={v ? "rejilla" : "eje"} />
            <text x={L - 8} y={y(v) + 4} textAnchor="end">{num(v)}</text></g>
        ))}
        {meses.map((m, k) => k % cadaCuanto === 0 && (
          <text key={m} x={x(k)} y={H - 8} textAnchor={k === 0 ? "start" : k > meses.length - 2 ? "end" : "middle"}>{mesCorto(m)}</text>
        ))}
        {lineas.length === 1 && meses.length > 1 && lineas[0]!.meses.every((c) => valor(c) !== null) && (
          <path d={`${camino(lineas[0]!.meses)}L${x(n)},${y(0)}L${x(0)},${y(0)}Z`} fill={lineas[0]!.color} opacity={0.1} />
        )}
        {i !== null && <line x1={x(i)} x2={x(i)} y1={T} y2={H - B} className="cruz" />}
        {lineas.map((l) => (
          <g key={l.serie.id}>
            <path d={camino(l.meses)} fill="none" stroke={l.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {sueltos(l.meses).map(([a, b]) => <circle key={a} cx={a} cy={b} r={3} fill={l.color} />)}
            {i !== null && valor(l.meses[i]!) !== null && (
              <circle cx={x(i)} cy={y(valor(l.meses[i]!)!)} r={5} fill={l.color} className="anillo" />
            )}
          </g>
        ))}
      </svg>
      {i !== null && (
        <div className="globo" style={x(i) > w / 2 ? { right: w - x(i) + 12 } : { left: x(i) + 12 }} role="status">
          <b className="cuando">{mesLargo(meses[i]!)}</b>
          {lineas.map((l) => (
            <div key={l.serie.id}><i style={{ background: l.color }} /><strong>{fmt(valor(l.meses[i]!))}</strong> {l.serie.nombre}</div>
          ))}
        </div>
      )}
      <details className="tabla">
        <summary>Ver los datos en una tabla</summary>
        <div className="desliza"><table>
          <thead><tr><th>Mes</th>{lineas.map((l) => <th key={l.serie.id}>{l.serie.nombre}</th>)}</tr></thead>
          <tbody>{meses.map((m, k) => (
            <tr key={m}><td>{mesLargo(m)}</td>{lineas.map((l) => <td key={l.serie.id}>{fmt(valor(l.meses[k]!))}</td>)}</tr>
          ))}</tbody>
        </table></div>
      </details>
    </div>
  );
}
