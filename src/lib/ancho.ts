import { useLayoutEffect, useRef, useState } from "react";

/** Ancho de una caja, medido antes de pintar: si no, el gráfico ensancha la página un instante en el móvil. */
export function useAncho() {
  const caja = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(300);
  useLayoutEffect(() => {
    setW(caja.current!.clientWidth);
    const o = new ResizeObserver(([e]) => setW(e!.contentRect.width));
    o.observe(caja.current!);
    return () => o.disconnect();
  }, []);
  return [caja, w] as const;
}
