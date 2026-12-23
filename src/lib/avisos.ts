export const AVISOS = "https://github.com/danialmazan/turno-de-palabra/issues/new";

/** El formulario de GitHub, con la página en la que se ha visto el error ya escrita. */
export function enlaceAviso(pagina: string): string {
  const cuerpo = `Página: ${pagina}\n\nQué está mal:\n\nCómo debería ser (si puedes, con enlace al Diario de Sesiones):\n`;
  return `${AVISOS}?${new URLSearchParams({ title: "Error en la web: ", body: cuerpo })}`;
}
