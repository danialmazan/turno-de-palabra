import { describe, expect, it } from "vitest";
import { AVISOS, enlaceAviso } from "./avisos.ts";
import { acumular, decodificar, esFigaredo, listaMeses, pdf, resumir, variantes, type Filtro, type Meta } from "./datos.ts";
import { agrupar, coincidencia, distinto, nombraTema, repartir, votosDe, type Votacion } from "./diputados.ts";
import { interpretar, type Legislatura } from "./legislatura.ts";
import { mayoria, urlBoe } from "./mayorias.ts";
import { cada100, SILENCIO, tensas, TODAS, type SesionMesa } from "./presidencia.ts";
import { clave, extracto, fnv, norm, posiciones, slug } from "./texto.ts";

describe("texto", () => {
  it("normaliza como la canalización y conserva la longitud", () => {
    for (const t of ["Àgueda Micó", "ESPAÑA — ¿cómo?", "a😀é"]) expect(norm(t).length).toBe(t.length);
    expect(norm("Ñandú Pingüino ÇÀ")).toBe("ñandu pinguino ça");
    expect(clave("  Cambio   Climático ")).toBe("cambio climatico");
  });
  it("usa la misma función de reparto que Python", () => {
    expect(fnv("a")).toBe(0xe40c292c);
    expect(fnv("foobar")).toBe(0xbf9cf968);
  });
  it("localiza palabras enteras fuera de las acotaciones", () => {
    const t = "La VIVIENDA. (El señor X: ¡vivienda!) Las viviendas y la vivienda.";
    expect(posiciones(t, ["vivienda"]).map(([a, b]) => t.slice(a, b))).toEqual(["VIVIENDA", "vivienda"]);
    expect(posiciones("violencia de género", ["violencia de genero"])).toEqual([[0, 19]]);
  });
  it("el extracto contiene la cita", () => {
    const t = `${"palabra ".repeat(100)}vivienda ${"otra ".repeat(100)}`;
    const p = posiciones(t, ["vivienda"]);
    const [a, b] = extracto(t, p);
    expect(t.slice(a, b)).toContain("vivienda");
    expect(b - a).toBeLessThan(400);
  });
});

const meta: Meta = {
  publicado: "", ultima: "", fragmentos: 1, vacias: [], partidos: [["A", "A"], ["B", "B"]], temas: [], bloques: [0],
  sesiones: [["DSCD-15-PL-1", "2024-01-10", 0, "Pleno"], ["DSCD-15-CO-1", "2024-02-10", 1, "Comisión"]],
  oradores: [["x", 1, null], ["y", 1, null]],
  iSesion: [0, 0, 1], iOrador: [0, 1, 0], iPartido: [0, 1, 0], iPalabras: [100, 200, 300],
};
const f: Filtro = { ambito: "todo", desde: "", hasta: "", partido: null, orador: null };

describe("datos", () => {
  it("decodifica el índice", () => {
    expect([...decodificar([1, -3, 4, 2, -2])]).toEqual([[0, 3], [4, 1], [6, 2]]);
    expect(acumular([0, 0, 1, 2])).toEqual([0, 0, 1, 3]);
  });
  it("resume con filtros", () => {
    const ap = new Map([[0, 2], [2, 1]]), ms = listaMeses("2024-01", "2024-02");
    const t = resumir(meta, ap, f, ms);
    expect([t.usos, t.palabras, t.intervenciones, t.citas]).toEqual([3, 600, 2, [2, 0]]);
    expect(resumir(meta, ap, { ...f, ambito: "pleno" }, ms).usos).toBe(2);
    const b = resumir(meta, ap, { ...f, partido: 1 }, ms);
    expect([b.usos, b.partidos[0]!.usos]).toEqual([0, 3]);
  });
  it("meses, enlaces, variantes", () => {
    expect(listaMeses("2023-11-01", "2024-02-28")).toEqual(["2023-11", "2023-12", "2024-01", "2024-02"]);
    expect(pdf("DSCD-15-PL-210")).toBe("https://www.congreso.es/public_oficiales/L15/CONG/DS/PL/DSCD-15-PL-210.PDF");
    expect(variantes("vivienda")).toEqual(["viviendas"]);
    expect(variantes("sequía")).toEqual(["sequías"]);
    expect(variantes("corrupción")).toEqual(["corrupciones"]);
    expect(variantes("pensiones")).toContain("pensión");
  });
  it("sólo la frase completa activa la broma", () => {
    expect(esFigaredo("Señor Figaredo, no tiene usted el turno de palabra")).toBe(true);
    expect(esFigaredo("figaredo turno de palabra")).toBe(true);
    expect(esFigaredo("Figaredo")).toBe(false);
    expect(esFigaredo("turno de palabra")).toBe(false);
  });
});

describe("perfiles", () => {
  const filas = ["S=", "N=", "SA", "SS"].map((m, k): Votacion => [`${k}`, "", 0, 0, "", 0, 0, 0, 0, m, m, 0, 0, "otro", ""]);
  it("compara cada voto con el grupo que tenía ese día", () => {
    const v = votosDe({ voto: "S-NX", grupos: [[0, "A"], [2, "B"]] }, { grupos: ["A", "B"], filas });
    expect(v.map((x) => [x.k, x.voto, x.mayoria])).toEqual([[0, "S", "S"], [2, "N", "A"], [3, "X", "S"]]);
    expect(v.map(distinto)).toEqual([false, true, false]);
  });
  it("no compara en el Grupo Mixto ni antes de tener escaño", () => {
    const v = votosDe({ voto: " SNA", grupos: [[1, "MIXTO"]] }, { grupos: ["A", "B"], filas });
    expect(v.length).toBe(3);
    expect(v.some(distinto)).toBe(false);
  });
  it("reparte los votos por partido y mide la coincidencia", () => {
    const dia = { gente: [["a", 0, "G"], ["b", 0, "MIXTO"], ["c", 1, "MIXTO"]] as [string, number, string][], votos: { v: "SNX" } };
    expect(repartir(dia, "v", 1).get(0)).toEqual({ S: 1, N: 1, A: 0, X: 0 });
    expect(repartir(dia, "v", 2).get("MIXTO")).toEqual({ S: 0, N: 1, A: 0, X: 1 });
    expect(coincidencia({ filas }, 0, 1)).toEqual([1, 2]);
  });
  it("reconoce la broma", () => {
    for (const q of ["Frigodedo", " frigodedo! ", "señor Figaredo, no tiene usted el turno de palabra"]) expect(esFigaredo(q)).toBe(true);
    expect(esFigaredo("figaredo")).toBe(false);
  });
  it("hace la misma dirección que Python", () => {
    expect(slug("José María Figaredo Álvarez-Sala")).toBe("jose-maria-figaredo-alvarez-sala");
    expect(slug("Míriam Nogueras i Camero")).toBe("miriam-nogueras-i-camero");
  });
});

describe("temas", () => {
  it("encuentra palabras enteras en los títulos, sin mirar tildes", () => {
    expect(nombraTema("Ley de Pensión de jubilación.", ["pension"])).toBe(true);
    expect(nombraTema("Suspensión de la sesión", ["pensión"])).toBe(false);
    expect(nombraTema("Atención  Primaria-urgente", ["atención primaria"])).toBe(true);
  });
  it("junta lo votado sobre un texto el mismo día, con lo principal delante", () => {
    const f = (id: string, dia: string, tit: number, sub: string) => [id, dia, 0, tit, sub, 0, 0, 0, 0, "", "", 0, 0, "", ""] as Votacion;
    const a = agrupar([f("1", "2024-01-01", 0, "Enmienda 1"), f("2", "2024-01-01", 0, "Votación de conjunto"), f("3", "2024-01-02", 0, "")]);
    expect(a.map((x) => x.filas.map((y) => y[0]))).toEqual([["3"], ["2", "1"]]);
  });
});

describe("resultados", () => {
  const f = (si: number, no: number, falta: number, clase: string, r: 0 | 1 | 2): Votacion => ["1", "", 0, 0, "", si, no, 0, 0, "", "", falta, r, clase, ""];
  it("explica la mayoría que hacía falta", () => {
    expect(mayoria(f(171, 170, 176, "organica", 0)).cuenta).toBe("Tuvo 171: le faltaron 5.");
    expect(mayoria(f(175, 170, 176, "organica", 0)).cuenta).toBe("Tuvo 175: le faltó 1.");
    expect(mayoria(f(176, 170, 176, "organica", 1)).cuenta).toBe("Tuvo los justos.");
    expect(mayoria(f(171, 177, 0, "decreto", 0)).cuenta).toBe("Hubo 6 votos más a favor de rechazarlo.");
    expect(mayoria(f(170, 170, 0, "mocion", 2)).cuenta).toBe("Empate a 170.");
  });
  it("construye la dirección del BOE", () => {
    expect(urlBoe("Real Decreto-ley 9/2024, de 23 de diciembre, por el que…")).toBe("https://www.boe.es/eli/es/rdl/2024/12/23/9");
    expect(urlBoe("Proyecto de Ley de Movilidad Sostenible.")).toBe(null);
  });
  it("ordena las sesiones por tasa y descarta las cortas", () => {
    const s = (id: string, n: number, silencio: number): SesionMesa => [id, "", 0, "", n, 0, silencio, 9, 0, 0];
    const ss = [s("a", 100, 5), s("b", 200, 6), s("c", 10, 9), s("d", 100, 0)];
    expect(tensas(ss, [SILENCIO], 50, 5).map((x) => x[0])).toEqual(["a", "b"]);
    expect(tensas(ss, TODAS, 50, 5).map((x) => x[0])).toEqual(["a", "d", "b"]); // con los 9 avisos de tiempo de cada una
    expect(cada100(1, 0)).toBe(0);
  });
});

describe("avisos", () => {
  it("lleva la página del error, con sus filtros, al formulario de GitHub", () => {
    const u = new URL(enlaceAviso("https://danielalmazan.com/turno-de-palabra/?q=agua&ambito=todo"));
    expect(u.origin + u.pathname).toBe(AVISOS);
    expect(u.searchParams.get("body")).toContain("/turno-de-palabra/?q=agua&ambito=todo\n");
  });
});

describe("legislaturas", () => {
  const xv: Legislatura = { id: "xv", nombre: "XV", desde: "2023-08-17", hasta: "2026-12-23", datos: true };
  const xvi: Legislatura = { id: "xvi", nombre: "XVI", desde: "2026-12-23", hasta: null, datos: true };
  const ver = (camino: string, q = "") => { const r = interpretar(camino, q, [xv, xvi], xvi); return [r.leg.id, r.ruta, r.antigua]; };
  it("la portada es la de la última y cada página, la de su legislatura", () => {
    expect(ver("")).toEqual(["xvi", "", false]);
    expect(ver("xv")).toEqual(["xv", "", false]);
    expect(ver("xvi/votaciones/1-1")).toEqual(["xvi", "votaciones/1-1", false]);
  });
  it("lo compartido antes de la XVI sigue llevando a la XV", () => {
    expect(ver("votaciones/1-1")).toEqual(["xv", "votaciones/1-1", true]);
    expect(ver("", "?q=agua&ambito=todo")).toEqual(["xv", "", true]);
    expect(ver("", "?utm_source=boletin")).toEqual(["xvi", "", false]);
  });
});
