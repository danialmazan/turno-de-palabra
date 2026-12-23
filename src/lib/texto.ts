// Mismas reglas que pipeline/texto.py.
export function norm(t: string): string {
  let out = "";
  for (const c of t) {
    const m = c.toLowerCase();
    if (m === "ñ" || m === "ç") { out += m; continue; }
    const b = m.normalize("NFD")[0]!;
    // Se conserva la longitud en unidades UTF-16 para poder subrayar sobre el texto original.
    out += c.length === 1 && m.length >= 1 ? b : c;
  }
  return out;
}

export function sinAcotaciones(t: string): string {
  for (;;) {
    const n = t.replace(/\([^()]*\)/g, (m) => "|".repeat(m.length));
    if (n === t) return n;
    t = n;
  }
}

/** Convierte lo que escribe el usuario en la clave del índice. */
export const clave = (t: string): string => (norm(t.normalize("NFC")).match(/[a-z0-9ñç·]+/g) ?? []).join(" ");

export function fnv(t: string): number {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(t)) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return h;
}

/** Posiciones [inicio, fin) de los términos en el texto, sin mirar dentro de las acotaciones. */
export function posiciones(texto: string, claves: string[]): [number, number][] {
  if (!claves.length) return [];
  const alt = [...claves].sort((a, b) => b.length - a.length).map((c) => c.split(" ").join("[\\s\\-'’]+")).join("|");
  const rx = new RegExp(`(?<![a-z0-9ñç·])(?:${alt})(?![a-z0-9ñç·])`, "g");
  return [...sinAcotaciones(norm(texto)).matchAll(rx)].map((m) => [m.index, m.index + m[0].length]);
}

export function extracto(texto: string, pos: [number, number][], margen = 170): [number, number] {
  const [a, b] = pos[0] ?? [0, 0];
  let ini = Math.max(0, a - margen), fin = Math.min(texto.length, b + margen);
  const frase = texto.lastIndexOf(". ", a);
  if (frase >= ini) ini = frase + 2;
  else while (ini > 0 && ini < a && texto[ini - 1] !== " ") ini++;
  const punto = texto.indexOf(". ", b);
  if (punto >= 0 && punto < fin && punto - ini > 120) fin = punto + 1;
  else while (fin < texto.length && fin > b && texto[fin] !== " ") fin--;
  return [ini, fin];
}

/** Igual que `slug` en pipeline/build.py. */
export const slug = (t: string): string => t.toLowerCase().normalize("NFD").replace(/\p{Mn}/gu, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
