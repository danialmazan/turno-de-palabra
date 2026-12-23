/** Las que conoce la web, de la más antigua a la más reciente. `datos` es falso hasta que la fuente publica sus primeras sesiones. */
export type Legislatura = { id: string; nombre: string; desde: string; hasta: string | null; datos: boolean };
declare const __LEGISLATURAS__: Legislatura[]; // public/data/legislaturas.json, puesto por vite.config.ts
export const LEGISLATURAS = __LEGISLATURAS__;
export const CON_DATOS = LEGISLATURAS.filter((l) => l.datos);
export const ULTIMA = CON_DATOS.at(-1)!;
/** La que está constituida pero todavía no tiene datos. */
export const ESPERA = LEGISLATURAS.find((l) => !l.datos) ?? null;

let una: Legislatura = ULTIMA;
/** La legislatura de la página que se está viendo. Todas las cargas de datos y los enlaces dependen de ella. */
export const actual = () => una;
export const buscar = (id: string) => LEGISLATURAS.find((l) => l.id === id);
export const poner = (l: Legislatura) => { una = l; };

export const anios = (l: Legislatura) => (l.hasta ? `${l.desde.slice(0, 4)}-${l.hasta.slice(0, 4)}` : `desde ${l.desde.slice(0, 4)}`);

/** Parámetros del buscador: distinguen un enlace guardado de una visita a la portada con etiquetas de campaña. */
const BUSQUEDA = ["q", "ambito", "medida", "desde", "hasta", "partido", "quien"];
/**
 * Qué legislatura y página pide una dirección. Las primeras direcciones no llevaban legislatura y eran todas de la XV:
 * siguen llevando allí para siempre. La portada sin más es la de la última con datos.
 */
export function interpretar(camino: string, busqueda: string, todas = LEGISLATURAS, ultima = ULTIMA): { leg: Legislatura; ruta: string; antigua: boolean } {
  const [a, ...resto] = camino.split("/");
  const l = todas.find((x) => x.id === a);
  if (l) return { leg: l, ruta: resto.join("/"), antigua: false };
  const p = new URLSearchParams(busqueda);
  const antigua = camino !== "" || BUSQUEDA.some((k) => p.has(k));
  return { leg: antigua ? todas[0]! : ultima, ruta: camino, antigua };
}
