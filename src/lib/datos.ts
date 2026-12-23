import { actual, CON_DATOS } from "./legislatura.ts";
import { clave, fnv } from "./texto.ts";

export type Tema = { id: string; nombre: string; terminos: string[] };
export type Meta = {
  publicado: string; ultima: string; fragmentos: number; vacias: string[];
  partidos: [string, string][];
  /** id, fecha, 0 Pleno / 1 comisión, órgano */
  sesiones: [string, string, 0 | 1, string][];
  /** nombre, es diputado, cargo en el Gobierno */
  oradores: [string, 0 | 1, string | null][];
  bloques: number[]; iSesion: number[]; iOrador: number[]; iPartido: number[]; iPalabras: number[];
  temas: Tema[];
};
export type Serie = { id: string; nombre: string; terminos: string[]; tema: boolean };
export type Ambito = "pleno" | "comisiones" | "todo";
export type Filtro = { ambito: Ambito; desde: string; hasta: string; partido: number | null; orador: number | null };
export type Celda = { usos: number; palabras: number };
export type Resumen = {
  usos: number; palabras: number; intervenciones: number;
  meses: Celda[]; partidos: Celda[]; trimestres: Celda[][];
  oradores: { o: number; usos: number; palabras: number }[];
  citas: number[];
};

const BASE = `${import.meta.env?.BASE_URL ?? "/"}data/`;
async function json<T>(ruta: string): Promise<T> {
  const r = await fetch(BASE + ruta);
  if (!r.ok) throw new Error(`${ruta}: ${r.status}`);
  return r.json() as Promise<T>;
}
const memo = new Map<string, Promise<unknown>>();
/** Un archivo de la legislatura que se está viendo. */
export function una<T>(archivo: string, leg = actual().id): Promise<T> {
  const ruta = `${leg}/${archivo}`;
  let p = memo.get(ruta);
  if (!p) {
    p = json<T>(ruta);
    memo.set(ruta, p);
    p.catch(() => memo.delete(ruta));
  }
  return p as Promise<T>;
}

export async function cargarMeta(): Promise<Meta> {
  const m = await una<Meta>("meta.json");
  return { ...m, iSesion: acumular(m.iSesion) };
}
export function acumular(v: number[]): number[] {
  let s = 0;
  return v.map((x) => (s += x));
}

/** [salto, -veces si es más de una, salto...] -> pares (intervención, veces) */
export function decodificar(v: number[]): Map<number, number> {
  const out = new Map<number, number>();
  let sid = -1;
  for (const x of v) {
    if (x > 0) out.set((sid += x), 1);
    else out.set(sid, -x);
  }
  return out;
}

export async function apariciones(m: Meta, termino: string): Promise<Map<number, number>> {
  const k = clave(termino);
  const f = await una<Record<string, number[]>>(`i/${fnv(k) % m.fragmentos}.json`);
  return Object.hasOwn(f, k) ? decodificar(f[k]!) : new Map();
}

export async function aparicionesSerie(m: Meta, s: Serie): Promise<Map<number, number>> {
  const claves = [...new Set(s.terminos.map(clave))];
  const out = new Map<number, number>();
  for (const a of await Promise.all(claves.map((k) => apariciones(m, k))))
    for (const [sid, n] of a) out.set(sid, (out.get(sid) ?? 0) + n);
  return out;
}

export async function texto(m: Meta, sid: number): Promise<string> {
  let a = 0, b = m.bloques.length - 1;
  while (a < b) {
    const c = (a + b + 1) >> 1;
    if (m.bloques[c]! <= sid) a = c; else b = c - 1;
  }
  return (await una<string[]>(`t/${a}.json`))[sid - m.bloques[a]!]!;
}
/** Pleno, mes a mes: palabras dichas y menciones de cada tema, en el orden de meta.temas */
export type TemasMes = { palabras: number[]; usos: number[][] };
export const cargarTemas = () => una<TemasMes>("temas.json");
export type Figaredo = { id: string; fecha: string; organo: string; texto: string };
/** De todas las legislaturas. */
export const cargarFigaredo = async () => (await Promise.all([...CON_DATOS].reverse().map((l) => una<Figaredo[]>("figaredo.json", l.id)))).flat();

export function listaMeses(a: string, b: string): string[] {
  const out: string[] = [];
  let [y, m] = a.slice(0, 7).split("-").map(Number) as [number, number];
  for (;;) {
    const k = `${y}-${String(m).padStart(2, "0")}`;
    if (k > b.slice(0, 7)) return out;
    out.push(k);
    if (++m > 12) { m = 1; y++; }
  }
}
export const trimestre = (mes: string) => `${mes.slice(0, 4)}-T${Math.ceil(Number(mes.slice(5, 7)) / 3)}`;

export function resumir(m: Meta, ap: Map<number, number>, f: Filtro, meses: string[]): Resumen {
  const nada = (): Celda => ({ usos: 0, palabras: 0 });
  const iMes = new Map(meses.map((k, i) => [k, i]));
  const trims = [...new Set(meses.map(trimestre))];
  const mesATrim = meses.map((k) => trims.indexOf(trimestre(k)));
  const r: Resumen = {
    usos: 0, palabras: 0, intervenciones: 0, meses: meses.map(nada), partidos: m.partidos.map(nada),
    trimestres: m.partidos.map(() => trims.map(nada)), oradores: [], citas: [],
  };
  const ora = new Map<number, Celda>();
  const sesMes = m.sesiones.map(([, fecha, com]) =>
    (f.ambito === "pleno" && com) || (f.ambito === "comisiones" && !com) ? -1 : iMes.get(fecha.slice(0, 7)) ?? -1);
  for (let i = 0; i < m.iSesion.length; i++) {
    const mes = sesMes[m.iSesion[i]!]!;
    if (mes < 0) continue;
    const n = ap.get(i) ?? 0, w = m.iPalabras[i]!, p = m.iPartido[i]!, o = m.iOrador[i]!;
    // El desglose por partido enseña siempre todos: el partido elegido sólo se resalta.
    r.partidos[p]!.usos += n; r.partidos[p]!.palabras += w;
    const t = r.trimestres[p]![mesATrim[mes]!]!;
    t.usos += n; t.palabras += w;
    if (f.partido !== null && p !== f.partido) continue;
    const c = ora.get(o) ?? nada();
    c.usos += n; c.palabras += w; ora.set(o, c);
    if (f.orador !== null && o !== f.orador) continue;
    r.usos += n; r.palabras += w;
    r.meses[mes]!.usos += n; r.meses[mes]!.palabras += w;
    if (n) { r.intervenciones++; r.citas.push(i); }
  }
  r.citas.reverse();
  r.oradores = [...ora].filter(([, c]) => c.usos).map(([o, c]) => ({ o, ...c })).sort((a, b) => b.usos - a.usos || a.palabras - b.palabras);
  return r;
}

export const tasa = (c: Celda) => (c.palabras ? (c.usos / c.palabras) * 10000 : 0);
export function pdf(id: string): string {
  const [, leg, serie] = id.split("-");
  return `https://www.congreso.es/public_oficiales/L${leg}/CONG/DS/${serie}/${id}.PDF`;
}

export function serieDe(m: Meta, q: string): Serie | null {
  if (q.startsWith("tema:")) {
    const t = m.temas.find((x) => x.id === q.slice(5));
    return t ? { id: q, nombre: t.nombre, terminos: t.terminos, tema: true } : null;
  }
  const terminos = q.split("|").map((x) => x.trim()).filter((x) => clave(x));
  return terminos.length ? { id: terminos.join("|"), nombre: terminos.join(" / "), terminos, tema: false } : null;
}
export const esFigaredo = (q: string) => clave(q) === "frigodedo" || /\bfigaredo\b/.test(clave(q)) && /\bturno de palabra\b/.test(clave(q));

/** Singular o plural probables, con la tilde en su sitio. */
export function variantes(t: string): string[] {
  const p = t.trim().toLowerCase();
  if (clave(p).includes(" ") || p.length < 4) return [];
  if (p.endsWith("ones")) return [`${p.slice(0, -4)}ón`, p.slice(0, -1)];
  if (p.endsWith("s")) return [p.slice(0, -1), ...(p.endsWith("es") ? [p.slice(0, -2)] : [])];
  if (p.endsWith("ón")) return [`${p.slice(0, -2)}ones`];
  return /[aeiouáéíóú]$/.test(p) ? [`${p}s`] : [`${p}es`];
}
