import { useEffect, useState } from "react";
import { Cabecera } from "./components/Cabecera.tsx";
import { Legislaturas } from "./components/Legislaturas.tsx";
import { Logo } from "./components/Logo.tsx";
import { AVISOS, enlaceAviso } from "./lib/avisos.ts";
import { cargarMeta, type Meta } from "./lib/datos.ts";
import { actual, anios, ULTIMA } from "./lib/legislatura.ts";
import { Buscador } from "./paginas/Buscador.tsx";
import { Diputados } from "./paginas/Diputados.tsx";
import { PaginaPartido } from "./paginas/Partido.tsx";
import { PaginaPartidos } from "./paginas/Partidos.tsx";
import { Perfil } from "./paginas/Perfil.tsx";
import { Presidencia } from "./paginas/Presidencia.tsx";
import { PaginaTema } from "./paginas/Tema.tsx";
import { PaginaTemas } from "./paginas/Temas.tsx";
import { Votacion } from "./paginas/Votacion.tsx";
import { Votaciones } from "./paginas/Votaciones.tsx";
import { direccion, Enlace, useRuta } from "./ruta.tsx";

const PAGINAS: Record<string, (meta: Meta, id: string | undefined, n: number) => React.ReactNode> = {
  diputados: (meta, id, n) => (id ? <Perfil key={id} id={id} meta={meta} /> : <Diputados key={n} meta={meta} />),
  partidos: (meta, id) => (id ? <PaginaPartido key={id} id={id} meta={meta} /> : <PaginaPartidos meta={meta} />),
  presidencia: (meta) => <Presidencia meta={meta} />,
  temas: (meta, id, n) => (id ? <PaginaTema key={`${id}${n}`} id={id} meta={meta} /> : <PaginaTemas meta={meta} />),
  votaciones: (meta, id, n) => (id ? <Votacion key={id} id={id} meta={meta} /> : <Votaciones key={n} meta={meta} />),
};

function Pagina({ ruta, n }: { ruta: string; n: number }) {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [fallo, setFallo] = useState(false);
  useEffect(() => { cargarMeta().then(setMeta, () => setFallo(true)); }, []);
  const [seccion, id] = ruta.split("/");
  useEffect(() => { if (!ruta) document.title = actual() === ULTIMA ? "Turno de palabra: qué se dice en el Congreso" : `${actual().nombre} legislatura (${anios(actual())}) · Turno de palabra`; }, [ruta]);
  if (fallo) return <p className="vacio">No se han podido cargar los datos. Prueba a recargar la página.</p>;
  if (seccion && PAGINAS[seccion]) return meta ? PAGINAS[seccion](meta, id, n) : <p className="cargando alto">Cargando…</p>;
  if (ruta) return <p className="vacio">Esta página no existe. <Enlace a="">Ir al buscador</Enlace></p>;
  return (
    <>
      <h1>¿Quién habla de qué en el Congreso?</h1>
      <p className="entradilla">Busca cualquier palabra y descubre qué partidos y diputados la dicen, cuándo y en qué frase.</p>
      {meta ? <Buscador key={n} meta={meta} /> : <p className="cargando alto">Cargando las intervenciones…</p>}
    </>
  );
}

export function App() {
  const [ruta, n] = useRuta();
  const [seccion] = ruta.split("/");
  return (
    <>
      <Cabecera seccion={seccion ?? ""} />
      <main>
        {/* Al cambiar de legislatura se monta todo de nuevo: ningún dato pasa de una a otra. */}
        <Legislaturas ruta={ruta} />
        {actual().datos ? <Pagina key={actual().id} ruta={ruta} n={n} />
          : <p className="vacio alto">Todavía no se han publicado los datos de la {actual().nombre} legislatura. <a href={direccion("", ULTIMA.id)}>Ver la {ULTIMA.nombre}</a></p>}
      </main>
      <div className="cierre">
        {/* Lo rellena el pie común de danielalmazan.com, cargado en index.html */}
        <div data-dani-support="" />
        <footer className="pie-web">
          <a className="autor" href="https://danielalmazan.com/">danielalmazan.com</a>
          <p>Datos: <Enlace a="#metodo">Congreso, vía Reforma Digital y Escaño Abierto</Enlace>. ¿Has visto un error? <a href={AVISOS} onClick={(e) => { e.currentTarget.href = enlaceAviso(location.href); }}>Avísanos en GitHub</a></p>
          <span className="nombre">Turno de palabra <Logo /></span>
        </footer>
      </div>
    </>
  );
}
