import { una } from "./datos.ts";

/** id, fecha, 0 Pleno / 1 comisión, órgano, intervenciones, turnos de la Presidencia, silencio, tiempo, sin palabra, orden */
export type SesionMesa = [string, string, 0 | 1, string, number, number, number, number, number, number];
/** qué, número de aviso, sesión, persona, partido, frase */
export type Aviso = ["orden" | "sin" | "expulsion", 0 | 1 | 2 | 3, number, string | null, number | null, string];
export type Presidencia = {
  sesiones: SesionMesa[]; palabra: [number, number, number][];
  preside: [string, number, number, number, number, number][]; lista: Aviso[];
};
export const cargarPresidencia = () => una<Presidencia>("presidencia.json");
export const SILENCIO = 6, TIEMPO = 7, SIN = 8, ORDEN = 9;
export type Medida = typeof SILENCIO | typeof TIEMPO | typeof SIN | typeof ORDEN;

export const suma = (ss: SesionMesa[], k: number) => ss.reduce((a, s) => a + (s[k] as number), 0);
export const TODAS: Medida[] = [SILENCIO, TIEMPO, SIN, ORDEN];
/** Avisos de una sesión de los tipos elegidos. */
export const avisos = (s: SesionMesa, que: Medida[]) => que.reduce((a, k) => a + s[k], 0);
export const cada100 = (n: number, de: number) => (de ? (n / de) * 100 : 0);
/** Las sesiones con más avisos por cada 100 intervenciones, sin las muy cortas. */
export const tensas = (ss: SesionMesa[], que: Medida[], minimo: number, n: number) =>
  ss.filter((s) => s[4] >= minimo && avisos(s, que) > 0).sort((a, b) => cada100(avisos(b, que), b[4]) - cada100(avisos(a, que), a[4])).slice(0, n);
