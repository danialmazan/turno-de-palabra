const n0 = new Intl.NumberFormat("es-ES", { useGrouping: "always" } as Intl.NumberFormatOptions);
const n1 = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const n2 = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
export const num = (x: number) => n0.format(x);
export const tasaTxt = (x: number) => (x === 0 ? "0" : x < 1 ? n2.format(x) : n1.format(x));
const M = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const ML = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const mesCorto = (k: string) => `${M[Number(k.slice(5, 7)) - 1]} ${k.slice(2, 4)}`;
export const mesLargo = (k: string) => `${ML[Number(k.slice(5, 7)) - 1]} de ${k.slice(0, 4)}`;
export const fecha = (k: string) => `${Number(k.slice(8, 10))} de ${mesLargo(k)}`;
export const veces = (n: number) => `${num(n)} ${n === 1 ? "vez" : "veces"}`;
/** Recorta sin partir palabras, igual que en scripts/paginas.mjs. */
export const corta = (t: string, n: number) => (t.length <= n ? t : `${t.slice(0, n).replace(/[\s,;:.]*\s\S*$/, "")}…`);
