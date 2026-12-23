import { useEffect, useState } from "react";
import type { Ambito } from "./lib/datos.ts";
import { actual, interpretar, poner, ULTIMA } from "./lib/legislatura.ts";
import { slug } from "./lib/texto.ts";

const BASE = import.meta.env?.BASE_URL ?? "/";
const EVENTO = "ruta";
export const rutaPerfil = (nombre: string) => `diputados/${slug(nombre)}/`;
/** Ruta del buscador con una palabra o tema y, si se quiere, una persona. */
export const rutaBusqueda = (q: string, filtro: { quien?: string; partido?: string; ambito?: Ambito } = {}) => `?${new URLSearchParams({ q, ambito: "todo", ...filtro })}`;
export const rutaPartido = (id: string) => `partidos/${id.toLowerCase()}/`;
export const rutaTema = (id: string) => `temas/${id}/`;
export const rutaVotacion = (id: string) => `votaciones/${id}/`;

/** Dirección completa de una página. Sólo la portada de la última legislatura va sin ella. */
export const direccion = (a: string, leg = actual().id) => (a === "" && leg === ULTIMA.id ? BASE : `${BASE}${leg}/${a}`);

function leer(): string {
  const camino = decodeURIComponent(location.pathname.slice(BASE.length)).replace(/^\/|\/$|\/?index\.html$/g, "");
  const { leg, ruta, antigua } = interpretar(camino, location.search);
  if (antigua) history.replaceState(null, "", `${BASE}${leg.id}/${ruta && `${ruta}/`}${location.search}${location.hash}`);
  poner(leg);
  return ruta;
}
export function ir(url: string) {
  history.pushState(null, "", url);
  if (!url.includes("#")) scrollTo({ top: 0, behavior: "instant" });
  dispatchEvent(new Event(EVENTO));
}

/** La página actual, dentro de su legislatura, y un número que cambia en cada navegación, para montarla de cero. */
export function useRuta(): [string, number] {
  const [r, setR] = useState<[string, number]>(() => [leer(), 0]);
  useEffect(() => {
    const f = () => setR(([, n]) => [leer(), n + 1]);
    addEventListener("popstate", f);
    addEventListener(EVENTO, f);
    return () => { removeEventListener("popstate", f); removeEventListener(EVENTO, f); };
  }, []);
  return r;
}

export function Enlace({ a, children, ...resto }: { a: string } & React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a {...resto} href={direccion(a)} onClick={(ev) => {
      if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button) return;
      ev.preventDefault();
      ir(direccion(a));
    }}>{children}</a>
  );
}
