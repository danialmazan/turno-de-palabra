import type { Votacion } from "./diputados.ts";

const REGLAMENTO = "https://www.boe.es/buscar/act.php?id=BOE-A-1982-5196";
/** Qué ocurre si sale adelante y si no. Las claves las pone pipeline/mayorias.py. */
const EFECTO: Record<string, [string, string]> = {
  investidura: ["El candidato pasa a ser presidente del Gobierno.", "Se vota otra vez 48 horas después, y entonces basta con que haya más síes que noes."],
  investidura2: ["El candidato pasa a ser presidente del Gobierno.", "El candidato no es elegido presidente."],
  decreto: ["El decreto-ley, que ya se aplicaba, sigue en vigor.", "El decreto-ley deja de estar en vigor."],
  tramitar: ["El decreto-ley se tramita además como proyecto de ley, para poder hacerle cambios.", "El decreto-ley no se tramita como proyecto de ley."],
  toma: ["El Congreso acepta empezar a tramitar la propuesta. Todavía no es una ley.", "La propuesta no llega a tramitarse."],
  mocion: ["El Congreso fija su postura o pide algo al Gobierno. No es una ley y no obliga.", "El Congreso no hace suya la petición."],
  rapida: ["El texto se debate y vota por la vía rápida, de una sola vez.", "El texto no va por la vía rápida."],
  totalidad: ["Se acepta la enmienda contra el conjunto del texto: el original no sigue como estaba.", "Se rechaza la enmienda contra el conjunto del texto, que sigue tramitándose."],
  veto: ["El Congreso levanta el veto del Senado y mantiene su texto.", "El veto del Senado no se levanta en esta votación."],
  constitucion: ["El Congreso aprueba la reforma de la Constitución, que pasa al Senado.", "La reforma de la Constitución no alcanza la mayoría necesaria."],
  reglamento: ["Se cambia el Reglamento, las normas de funcionamiento del Congreso.", "El Reglamento del Congreso no cambia."],
  organica: ["El Congreso aprueba el conjunto de la ley orgánica.", "La ley orgánica no alcanza la mayoría necesaria. La primera vez que ocurre, vuelve a la comisión."],
  organica_senado: ["La ley queda aprobada definitivamente con los cambios del Senado aceptados.", "Queda el texto inicial del Congreso, sin los cambios del Senado."],
  senado: ["El cambio que propone el Senado entra en el texto.", "El cambio que propone el Senado no entra en el texto."],
  enmienda: ["El cambio propuesto entra en el texto.", "El cambio propuesto no entra en el texto."],
  texto: ["El Pleno acepta el texto que se votaba.", "El Pleno rechaza el texto que se votaba."],
  avocacion: ["El Pleno se reserva la votación final, en vez de dejarla en manos de una comisión.", "La votación final queda en manos de la comisión."],
  convenio: ["El Congreso da su visto bueno al acuerdo internacional.", "El Congreso no da su visto bueno al acuerdo internacional."],
};
const REGLA: Record<string, [string, string]> = {
  investidura: ["La primera votación de una investidura exige mayoría absoluta", "art171"],
  veto: ["Levantar un veto del Senado a una ley orgánica exige mayoría absoluta", "art132"],
  constitucion: ["Reformar la Constitución exige tres quintos de la Cámara en la votación final", "art146"],
  reglamento: ["Reformar el Reglamento del Congreso exige mayoría absoluta en la votación final", ""],
  organica: ["Una ley orgánica exige mayoría absoluta en la votación final de todo el texto", "art131"],
  organica_senado: ["Una ley orgánica exige mayoría absoluta también al votar el conjunto con los cambios del Senado", "art132"],
};
export const efecto = (f: Votacion) => (f[12] === 2 ? "Con empate se vuelve a votar. Si sigue a la tercera, se da por rechazado." : EFECTO[f[13]]?.[f[12] ? 0 : 1] ?? null);

export type Mayoria = { nombre: string; porque: string; enlace: string; hacenFalta: number; cuenta: string };
const s = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
export function mayoria(f: Votacion): Mayoria {
  const [si, no, falta] = [f[5], f[6], f[11]];
  if (falta) {
    const [porque, art] = REGLA[f[13]]!;
    return {
      nombre: falta === 210 ? "Tres quintos: 210 síes" : "Mayoría absoluta: 176 síes", hacenFalta: falta, enlace: REGLAMENTO + (art && `#${art}`),
      porque: `${porque}: ${falta} de los 350 escaños. No basta con que haya más síes que noes; una abstención o una ausencia no ayudan a llegar.`,
      cuenta: si >= falta ? (si === falta ? "Tuvo los justos." : `Tuvo ${si}: ${s(si - falta, "más de los necesarios", "más de los necesarios")}.`) : `Tuvo ${si}: ${si + 1 === falta ? "le faltó 1" : `le faltaron ${falta - si}`}.`,
    };
  }
  return {
    nombre: "Mayoría simple: más síes que noes", hacenFalta: 0, enlace: `${REGLAMENTO}#${si === no ? "art88" : "art79"}`,
    porque: "Es la regla general. No hace falta un número fijo de síes, y las abstenciones no cuentan ni a favor ni en contra.",
    cuenta: si === no ? `Empate a ${si}.` : `Hubo ${s(Math.abs(si - no), "voto", "votos")} más a favor de ${si > no ? "aprobarlo" : "rechazarlo"}.`,
  };
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
/** Dirección estable de un decreto-ley en el BOE, a partir de su número y su fecha. */
export function urlBoe(titulo: string): string | null {
  const m = /Real Decreto-ley (\d+)\/(\d{4}), de (\d{1,2}) de ([a-zé]+)/i.exec(titulo);
  const mes = m ? MESES.indexOf(m[4]!.toLowerCase()) + 1 : 0;
  return m && mes ? `https://www.boe.es/eli/es/rdl/${m[2]}/${String(mes).padStart(2, "0")}/${m[3]!.padStart(2, "0")}/${m[1]}` : null;
}
