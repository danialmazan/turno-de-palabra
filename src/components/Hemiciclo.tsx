import { useMemo } from "react";
import type { Meta } from "../lib/datos.ts";
import type { Dia } from "../lib/diputados.ts";
import { CLASE, TXT } from "./ListaVotos.tsx";

const ORDEN = ["BILDU", "PODEMOS", "BNG", "ERC", "COMPROMIS", "SUMAR", "PSOE", "PNV", "JUNTS", "CC", "OTROS", "UPN", "PP", "VOX"];
const RX = "S N A X -".split(" ");

/** Un punto por escaño, en abanico y agrupados por partido. No son los asientos reales. */
export function Hemiciclo({ dia, id, meta, nombres, foco, por }: { dia: Dia; id: string; meta: Meta; nombres: Map<string, string>; foco: number | string | null; por: 1 | 2 }) {
  const puntos = useMemo(() => {
    const n = dia.gente.length, filas = 10, r = (f: number) => 88 + f * 12.4;
    const suma = Array.from({ length: filas }, (_, f) => r(f)).reduce((a, b) => a + b, 0);
    const cuantos = Array.from({ length: filas }, (_, f) => Math.round((r(f) / suma) * n));
    cuantos[filas - 1]! += n - cuantos.reduce((a, b) => a + b, 0);
    const sitios = cuantos.flatMap((c, f) => Array.from({ length: c }, (_, k) => {
      const a = Math.PI * (1 - (c > 1 ? k / (c - 1) : 0.5));
      return { a, x: 210 + r(f) * Math.cos(a), y: 212 - r(f) * Math.sin(a) };
    })).sort((p, q) => q.a - p.a);
    const o = (p: number) => ORDEN.indexOf(meta.partidos[p]![0]);
    const v = dia.votos[id]!;
    return dia.gente.map((g, i) => ({ g, v: v[i]! })).sort((a, b) => o(a.g[1]) - o(b.g[1]) || RX.indexOf(a.v) - RX.indexOf(b.v)).map((x, i) => ({ ...x, ...sitios[i]! }));
  }, [dia, id, meta]);
  return (
    <svg className="hemiciclo" viewBox="0 0 420 220" role="img" aria-label="Los escaños, agrupados por partido y coloreados según el voto. Los datos están en la tabla siguiente.">
      {puntos.map((p) => <circle key={p.g[0]} cx={p.x} cy={p.y} r="4.7" className={`${CLASE[p.v] ?? "vX"}${foco !== null && p.g[por] !== foco ? " fuera" : ""}`}>
        <title>{`${nombres.get(p.g[0]) ?? p.g[0]} (${meta.partidos[p.g[1]]![1]}): ${TXT[p.v] ?? "voto secreto"}`}</title></circle>)}
    </svg>
  );
}
