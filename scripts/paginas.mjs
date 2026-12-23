// GitHub Pages no reenvía rutas: cada perfil necesita su index.html, con su título para buscadores y redes.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const base = readFileSync("dist/index.html", "utf8");
const esc = (t) => t.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const leer = (f) => JSON.parse(readFileSync(`public/data/${f}.json`, "utf8"));
const legislaturas = leer("legislaturas").filter((l) => l.datos);
/** Recorta sin partir palabras. */
const corta = (t, n) => (t.length <= n ? t : `${t.slice(0, n).replace(/[\s,;:.]*\s\S*$/, "")}…`);
const URL_WEB = "https://danielalmazan.com/turno-de-palabra/";
const cambiar = (h, antes, despues) => {
  if (h.split(antes).length !== 2) throw new Error(`index.html ya no contiene una sola vez: ${antes}`);
  return h.replace(antes, () => despues);
};
const contenido = (marca) => base.match(new RegExp(`<meta ${marca} content="[^"]*">`))?.[0] ?? `<meta ${marca}>`;
const [TITULO, TEXTO, OG_TITULO, OG_TEXTO, OG_URL] = ['name="description"', 'property="og:title"', 'property="og:description"', 'property="og:url"'].reduce((a, m) => [...a, contenido(m)], [base.match(/<title>.*?<\/title>/)[0]]);
const CANONICA = base.match(/<link rel="canonical"[^>]*>/)[0];
let total = 0;
/** Cada página vive en /<legislatura>/…, su dirección fija. */
const escribirPagina = (leg, ruta, titulo, texto) => {
  const t = esc(titulo), d = esc(texto), dir = `${leg.id}/${ruta && `${ruta}/`}`, u = URL_WEB + dir;
  const h = [[TITULO, `<title>${t}</title>`], [TEXTO, `<meta name="description" content="${d}">`], [OG_TITULO, `<meta property="og:title" content="${t}">`],
    [OG_TEXTO, `<meta property="og:description" content="${d}">`], [OG_URL, `<meta property="og:url" content="${u}">`], [CANONICA, `<link rel="canonical" href="${u}">`]]
    .reduce((x, [a, b]) => cambiar(x, a, b), base);
  // Las primeras direcciones eran de la XV y no llevaban legislatura: siguen respondiendo, con la canónica nueva.
  for (const sitio of leg.id === "xv" && ruta ? [dir, `${ruta}/`] : [dir]) {
    mkdirSync(`dist/${sitio}`, { recursive: true });
    writeFileSync(`dist/${sitio}index.html`, h);
    total++;
  }
};
for (const leg of legislaturas) {
  const { lista } = leer(`${leg.id}/diputados`), { filas, titulos } = leer(`${leg.id}/votos`), { partidos, temas } = leer(`${leg.id}/meta`);
  const pagina = (...x) => escribirPagina(leg, ...x);
  const anios = leg.hasta ? `${leg.desde.slice(0, 4)}-${leg.hasta.slice(0, 4)}` : `desde ${leg.desde.slice(0, 4)}`;
  pagina("", `${leg.nombre} legislatura (${anios}) · Turno de palabra`, `Quién habla de qué en el Congreso durante la ${leg.nombre} legislatura: busca cualquier palabra y descubre quién la dice, cuándo y en qué frase.`);
  pagina("diputados", "Diputados · Turno de palabra", `Qué dice, qué pregunta y qué vota cada diputado y diputada de la ${leg.nombre} legislatura.`);
  for (const d of lista) pagina(`diputados/${d.id}`, `${d.nombre} · Turno de palabra`, `Intervenciones, votaciones y preguntas de ${d.nombre} (${d.circ}) en el Congreso de los Diputados, ${leg.nombre} legislatura.`);
  pagina("partidos", "Partidos · Turno de palabra", "De qué habla cada partido en el Congreso, qué vota y con quién coincide.");
  const ps = partidos.filter(([id]) => id !== "GOB");
  for (const [id, n] of ps) pagina(`partidos/${id.toLowerCase()}`, `${n} · Turno de palabra`, `De qué habla ${n} en el Congreso, qué vota y con quién coincide.`);
  pagina("votaciones", "Votaciones · Turno de palabra", "Qué se ha votado en el Pleno del Congreso y qué votó cada partido y cada persona.");
  for (const [id, dia, , t, sub, si, no, abs, , , , , r] of filas)
    pagina(`votaciones/${id}`, `${corta(titulos[t], 90)} · Turno de palabra`, `${["No aprobado", "Aprobado", "Empate"][r]}. Votación del ${dia.split("-").reverse().join("/")}${sub ? ` (${corta(sub, 80)})` : ""}: ${si} sí, ${no} no, ${abs} abstenciones. Qué votó cada partido.`);
  pagina("presidencia", "La Presidencia · Turno de palabra", "Cómo se mantiene el orden en el Congreso: turnos de palabra, peticiones de silencio y llamadas al orden.");
  pagina("temas", "Temas · Turno de palabra", "Vivienda, sanidad, inmigración… Cuánto se habla de cada tema en el Congreso, quién lo hace y qué se ha votado.");
  for (const t of temas) pagina(`temas/${t.id}`, `${t.nombre} · Turno de palabra`, `${t.nombre} en el Congreso: cuánto se habla, qué partidos lo mencionan más, qué se ha votado y con qué palabras lo contamos.`);
}
writeFileSync("dist/404.html", cambiar(base, CANONICA, '<meta name="robots" content="noindex">'));
console.log(`${total} páginas`);
