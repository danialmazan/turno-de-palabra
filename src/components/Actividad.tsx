import { useState } from "react";
import { useAncho } from "../lib/ancho.ts";
import { mesCorto, mesLargo, num } from "../lib/formato.ts";

/** Intervenciones por mes, en columnas apiladas: Pleno y comisiones. */
export function Actividad({ meses, datos }: { meses: string[]; datos: [number, number][] }) {
  const [caja, w] = useAncho();
  const [i, setI] = useState<number | null>(null);
  const H = 190, L = 32, R = 4, T = 10, B = 26;
  const max = Math.max(4, ...datos.map(([a, b]) => a + b));
  const paso = [1, 2, 5, 10, 20, 50, 100, 200].find((p) => max / p <= 4) ?? 500;
  const tope = Math.ceil(max / paso) * paso;
  const an = (w - L - R) / meses.length, g = Math.min(3, an * 0.25);
  const y = (v: number) => T + (1 - v / tope) * (H - T - B);
  const cada = Math.ceil(meses.length / (w < 560 ? 4 : 9));
  const mover = (px: number) => setI(Math.max(0, Math.min(meses.length - 1, Math.floor((px - L) / an))));
  return (
    <div className="grafico" ref={caja}>
      <p className="leyenda"><span><i style={{ background: "var(--s1)" }} />Pleno</span><span><i style={{ background: "var(--s2)" }} />Comisiones</span></p>
      <svg width={w} height={H} role="img" tabIndex={0} aria-label="Intervenciones por mes. Usa las flechas para recorrer los meses."
        onPointerMove={(e) => mover(e.clientX - e.currentTarget.getBoundingClientRect().left)} onPointerDown={(e) => mover(e.clientX - e.currentTarget.getBoundingClientRect().left)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setI(null)} onBlur={() => setI(null)}
        onKeyDown={(e) => {
          const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
          if (d) { e.preventDefault(); setI((k) => Math.max(0, Math.min(meses.length - 1, (k ?? (d > 0 ? -1 : meses.length)) + d))); }
          if (e.key === "Escape") setI(null);
        }}>
        {Array.from({ length: tope / paso + 1 }, (_, k) => k * paso).map((v) => <g key={v}><line x1={L} x2={w - R} y1={y(v)} y2={y(v)} className={v ? "rejilla" : "eje"} /><text x={L - 8} y={y(v) + 4} textAnchor="end">{v}</text></g>)}
        {i !== null && <rect x={L + i * an} y={T} width={an} height={H - T - B} className="franja" />}
        {datos.map(([a, b], k) => <g key={k}>
          {a > 0 && <rect x={L + k * an + g / 2} width={an - g} y={y(a)} height={y(0) - y(a)} fill="var(--s1)" rx={b ? 0 : 2} />}
          {b > 0 && <rect x={L + k * an + g / 2} width={an - g} y={y(a + b)} height={Math.max(1, y(a) - y(a + b) - (a ? 2 : 0))} fill="var(--s2)" rx={2} />}
        </g>)}
        {meses.map((m, k) => k % cada === 0 && <text key={m} x={L + k * an} y={H - 7}>{mesCorto(m)}</text>)}
      </svg>
      {i !== null && <div className="globo" style={i > meses.length / 2 ? { right: w - L - i * an + 10 } : { left: L + (i + 1) * an + 10 }} role="status">
        <b className="cuando">{mesLargo(meses[i]!)}</b><div><i style={{ background: "var(--s1)" }} /><strong>{num(datos[i]![0])}</strong> en el Pleno</div><div><i style={{ background: "var(--s2)" }} /><strong>{num(datos[i]![1])}</strong> en comisiones</div></div>}
      <details className="tabla"><summary>Ver los datos en una tabla</summary><div className="desliza"><table><thead><tr><th>Mes</th><th>Pleno</th><th>Comisiones</th></tr></thead>
        <tbody>{meses.map((m, k) => <tr key={m}><td>{mesLargo(m)}</td><td>{datos[k]![0]}</td><td>{datos[k]![1]}</td></tr>)}</tbody></table></div></details>
    </div>
  );
}
