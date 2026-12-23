import type { Meta } from "../lib/datos.ts";
import type { Diputado } from "../lib/diputados.ts";
import { Enlace } from "../ruta.tsx";
import { COLOR_PARTIDO } from "./Partidos.tsx";

export function Foto({ d, partido, grande }: { d: Diputado; partido: string; grande?: boolean }) {
  const [ap, nom] = d.orden.split(", ");
  const ini = `${nom![0]}${ap!.replace(/^(de la|del|de) /i, "")[0]}`.toUpperCase();
  return (
    <span className={grande ? "foto grande" : "foto"} style={{ borderColor: COLOR_PARTIDO[partido] }}>
      {d.foto ? <img src={`${import.meta.env.BASE_URL}fotos/${d.id}.jpg`} alt={grande ? d.nombre : ""} loading={grande ? "eager" : "lazy"} /> : <span aria-hidden="true">{ini}</span>}
    </span>
  );
}

export function Tarjeta({ d, meta }: { d: Diputado; meta: Meta }) {
  const [pid, pn] = meta.partidos[d.p]!;
  return <li><Enlace a={`diputados/${d.id}/`}><Foto d={d} partido={pid} />
    <span><strong>{d.nombre}</strong><small><i className="punto" style={{ background: COLOR_PARTIDO[pid] }} />{pn} · {d.circ}{d.baja && ` · hasta ${d.baja.slice(0, 4)}`}</small></span></Enlace></li>;
}
