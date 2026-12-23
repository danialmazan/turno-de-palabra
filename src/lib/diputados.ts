import { una } from "./datos.ts";
import { actual } from "./legislatura.ts";
import { clave } from "./texto.ts";

export type Medidas = { inter: number | null; pal: number | null; preg: number | null; voto: number | null; distinto: number | null };
export type Diputado = {
  id: string; nombre: string; orden: string; o: number | null; p: number; circ: string; alta: string; baja: string | null; plena: boolean;
  inter: number; pal: number; preg: number;
  /** votaciones en el cargo, votó, comparables con su grupo, distintas a su grupo */
  vot: [number, number, number, number];
  /** otras legislaturas en las que tiene perfil */
  otras?: string[];
  foto?: { autor: string; licencia: string; licencia_url: string; origen: string };
};
export type Censo = { camara: Medidas; partidos: Medidas[]; n: number; lista: Diputado[] };
export type Ficha = {
  comisiones: [string, string][]; preside: boolean; voto: string; grupos: [number, string][];
  preguntas: { total: number; contestadas: number; solas: number; ultimas: [string, string, string, string, number][] };
  /** menciones y palabras: de la persona, de su partido y de toda la Cámara */
  temas: [number, number, number, number, number, number][];
  palabras: [string, number, number][];
};
/** id, fecha, tipo, título, apartado, síes, noes, abstenciones, no votan, mayoría de cada grupo, mayoría de cada partido,
 *  síes necesarios (0: más que noes), resultado (0 no aprobado, 1 aprobado, 2 empate que se repite), clase, expediente */
export type Votacion = [string, string, number, number, string, number, number, number, number, string, string, number, 0 | 1 | 2, string, string];
export type Votos = { grupos: string[]; partidos: string[]; tipos: string[]; titulos: string[]; filas: Votacion[] };

export const cargarCenso = () => una<Censo>("diputados.json");
export const cargarFicha = (id: string) => una<Ficha>(`d/${id}.json`);
/** slug, partido y grupo de quien ocupaba cada escaño, y un carácter por persona en cada votación */
export type Dia = { gente: [string, number, string][]; votos: Record<string, string> };
export type DatosPartido = { inter: number; pal: number; temas: [number, number][]; total: number; palabras: [string, number, number][] };
export const cargarDia = (f: string) => una<Dia>(`v/${f}.json`);
export const cargarPartidos = () => una<DatosPartido[]>("partidos.json");
export const cargarVotos = () => una<Votos>("votos.json");

export type Voto = { k: number; voto: "S" | "N" | "A" | "X" | "="; grupo: string; mayoria: string | null };
/** Votaciones con la persona en el cargo (sin las secretas), con lo que votó la mayoría de su grupo ese día. */
export function votosDe(f: Pick<Ficha, "voto" | "grupos">, v: Pick<Votos, "grupos" | "filas">): Voto[] {
  const out: Voto[] = [];
  let t = 0;
  for (let k = 0; k < f.voto.length; k++) {
    while (t + 1 < f.grupos.length && f.grupos[t + 1]![0] <= k) t++;
    const x = f.voto[k]!;
    if (x === " " || x === "-") continue;
    const grupo = f.grupos[t]?.[1] ?? "", m = v.filas[k]![9][v.grupos.indexOf(grupo)];
    out.push({ k, voto: x as Voto["voto"], grupo, mayoria: !m || m === "=" ? null : m });
  }
  return out;
}
export const distinto = (v: Voto) => v.voto !== "X" && v.voto !== "=" && v.mayoria !== null && v.mayoria !== v.voto;

export type Reparto = { S: number; N: number; A: number; X: number };
/** Suma los votos de un día por partido (1) o por grupo (2). */
export function repartir(d: Dia, id: string, por: 1 | 2): Map<number | string, Reparto> {
  const out = new Map<number | string, Reparto>();
  d.gente.forEach((g, i) => {
    const x = d.votos[id]![i] as keyof Reparto;
    if (!("SNAX".includes(x))) return;
    const r = out.get(g[por]) ?? { S: 0, N: 0, A: 0, X: 0 };
    r[x]++;
    out.set(g[por], r);
  });
  return out;
}
/** En cuántas votaciones coincidió la mayoría de dos partidos. Fuera las que uno de los dos no tuvo mayoría. */
export function coincidencia(v: Pick<Votos, "filas">, a: number, b: number): [number, number] {
  let si = 0, n = 0;
  for (const f of v.filas) {
    const x = f[10][a], y = f[10][b];
    if (x === "=" || y === "=") continue;
    n++;
    if (x === y) si++;
  }
  return [si, n];
}
/** Lo que decide el texto entero, y no una enmienda o un punto. */
export const esPrincipal = (f: Votacion) => !f[4] || /conjunto|dictamen|final|totalidad/i.test(f[4]);

/** Las votaciones de un mismo texto y día, con la principal delante. De la más reciente a la más antigua. */
export type Asunto = { id: string; dia: string; tipo: number; tit: number; filas: Votacion[] };
export function agrupar(filas: Votacion[]): Asunto[] {
  const m = new Map<string, Asunto>();
  for (const f of filas) {
    const k = `${f[1]}|${f[3]}`;
    const a = m.get(k) ?? { id: k, dia: f[1], tipo: f[2], tit: f[3], filas: [] };
    a.filas.push(f);
    m.set(k, a);
  }
  for (const a of m.values()) a.filas.sort((x, y) => Number(esPrincipal(y)) - Number(esPrincipal(x)));
  return [...m.values()].reverse();
}
/** Si el título de una votación nombra alguna palabra del tema. */
export const nombraTema = (titulo: string, terminos: string[]) => { const t = ` ${clave(titulo)} `; return terminos.some((x) => t.includes(` ${clave(x)} `)); };

export const NOMBRE_GRUPO: Record<string, string> = {
  PP: "Popular", PSOE: "Socialista", VOX: "Vox", SUMAR: "Sumar", FA: "Frente Amplio", ERC: "Republicano", JUNTS: "Junts", BILDU: "EH Bildu", PNV: "Vasco", MIXTO: "Mixto",
};
const ini = (exp: string) => `https://www.congreso.es/es/busqueda-de-iniciativas?p_p_id=iniciativas&p_p_lifecycle=0&p_p_state=normal&p_p_mode=view&_iniciativas_mode=mostrarDetalle&_iniciativas_legislatura=${actual().nombre}&_iniciativas_id=${encodeURIComponent(exp)}`;
export const urlExpediente = (exp: string) => ini(exp);
export const urlPregunta = (exp: string) => ini(exp);
export const urlVotaciones = (f: string) =>
  `https://www.congreso.es/es/opendata/votaciones?p_p_id=votaciones&p_p_lifecycle=0&p_p_state=normal&p_p_mode=view&targetLegislatura=${actual().nombre}&targetDate=${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)}`;
