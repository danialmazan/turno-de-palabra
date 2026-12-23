import { useState } from "react";
import { useAncho } from "../lib/ancho.ts";
import { mesCorto, mesLargo, num } from "../lib/formato.ts";

const MINIMO = 50; // intervenciones en el mes; con menos, la tasa engaña

/** Tasa mensual por cada 100, en columnas. `datos`: [veces, intervenciones]. */
export function Columnas({ meses, datos, que }: { meses: string[]; datos: [number, number][]; que: string }) {
  const [caja, w] = useAncho();
  const [i, setI] = useState<number | null>(null);
  const H = 200, L = 34, R = 4, T = 10, B = 26;
  const v = datos.map(([n, de]) => (de >= MINIMO ? (n / de) * 100 : null));
  const max = Math.max(0.2, ...v.map((x) => x ?? 0));
  const paso = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20].find((p) => max / p <= 4) ?? 50;
  const n = Math.ceil(max / paso), tope = n * paso;
  const an = (w - L - R) / meses.length, g = Math.min(3, an * 0.25);
  const y = (x: number) => T + (1 - x / tope) * (H - T - B);
  const cada = Math.ceil(meses.length / (w < 560 ? 4 : 9));
  const t = (x: number, d = 1) => x.toLocaleString("es-ES", { maximumFractionDigits: d });
  const mover = (px: number) => setI(Math.max(0, Math.min(meses.length - 1, Math.floor((px - L) / an))));
  return (
    <div className="grafico" ref={caja}>
      <svg width={w} height={H} role="img" tabIndex={0} aria-label={`${que} por cada 100 intervenciones, por mes. Usa las flechas para recorrer los meses.`}
        onPointerMove={(e) => mover(e.clientX - e.currentTarget.getBoundingClientRect().left)} onPointerDown={(e) => mover(e.clientX - e.currentTarget.getBoundingClientRect().left)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setI(null)} onBlur={() => setI(null)}
        onKeyDown={(e) => {
          const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
          if (d) { e.preventDefault(); setI((k) => Math.max(0, Math.min(meses.length - 1, (k ?? (d > 0 ? -1 : meses.length)) + d))); }
          if (e.key === "Escape") setI(null);
        }}>
        {Array.from({ length: n + 1 }, (_, k) => k * paso).map((x) => <g key={x}><line x1={L} x2={w - R} y1={y(x)} y2={y(x)} className={x ? "rejilla" : "eje"} /><text x={L - 8} y={y(x) + 4} textAnchor="end">{t(x)}</text></g>)}
        {i !== null && <rect x={L + i * an} y={T} width={an} height={H - T - B} className="franja" />}
        {v.map((x, k) => x ? <rect key={k} x={L + k * an + g / 2} width={an - g} y={y(x)} height={y(0) - y(x)} fill="var(--s1)" rx={2} /> : null)}
        {meses.map((m, k) => k % cada === 0 && <text key={m} x={L + k * an} y={H - 7}>{mesCorto(m)}</text>)}
      </svg>
      {i !== null && <div className="globo" style={i > meses.length / 2 ? { right: w - L - i * an + 10 } : { left: L + (i + 1) * an + 10 }} role="status">
        <b className="cuando">{mesLargo(meses[i]!)}</b>{v[i] === null ? <div>{datos[i]![1] ? "Muy pocas intervenciones para calcularlo" : "Sin sesiones"}</div>
          : <><div><strong>{t(v[i]!)}</strong> por cada 100</div><div>{num(datos[i]![0])} en {num(datos[i]![1])} intervenciones</div></>}</div>}
      <details className="tabla"><summary>Ver los datos en una tabla</summary><div className="desliza"><table><thead><tr><th>Mes</th><th>Veces</th><th>Intervenciones</th><th>Por cada 100</th></tr></thead>
        <tbody>{meses.map((m, k) => <tr key={m}><td>{mesLargo(m)}</td><td>{num(datos[k]![0])}</td><td>{num(datos[k]![1])}</td><td>{v[k] === null ? "–" : t(v[k]!)}</td></tr>)}</tbody></table></div></details>
    </div>
  );
}
