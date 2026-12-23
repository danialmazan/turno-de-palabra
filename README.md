# Turno de palabra

Qué se dice y qué se vota en el Congreso de los Diputados: palabras, temas, diputados, partidos, votaciones y la Presidencia. Especificación en `docs/spec.md`.

```bash
npm install
python3 -m pipeline.fetch   # descarga la última publicación de Reforma Digital, si ha cambiado
npm run data                # construye public/data (alrededor de un minuto)
python3 -m pipeline.fotos    # a mano: fotos libres de Commons, con su crédito
npm run dev                 # http://127.0.0.1:5173/turno-de-palabra/
npm test                    # pruebas de la web y del índice
npm run build               # dist/
```

- `pipeline/`: Python 3.9+, sólo biblioteca estándar. `data/informe.json` lista los nombres corregidos y lo excluido.
- `config/`: partidos del Grupo Mixto, temas y sus palabras, fechas que faltan en la fuente, miembros del Gobierno.
- `config/legislaturas.json`: fechas, presidencia y partidos de cada legislatura. Cada una tiene sus datos (`public/data/xv`) y sus direcciones (`/xv/…`). La siguiente aparece sola cuando la fuente trae sus primeras sesiones; la anterior se congela entonces en `data/raw/cerradas`. Ensayo con datos inventados: `pipeline/tests/simular.py`.
- `public/fotos/` y `config/fotos.json`: miniaturas y su autoría.
- `.github/workflows/publicar.yml`: publica al subir cambios y, cada lunes, si la fuente trae datos nuevos y pasan `pipeline/validar.py` y las pruebas. En vivo en https://danielalmazan.com/turno-de-palabra/. Para dejar de publicar, borrar la variable de Actions `PUBLICAR`.
- `tools/`: `npm run social` dibuja con los datos `public/social.png` (la imagen al compartir) y la portada para el catálogo de danielalmazan.com, en `.local/catalogue/`.
- `index.html`: carga el pie común de danielalmazan.com (enlace al autor y Ko-fi) y Cloudflare Web Analytics, que no se activa en local.
- `src/`: Vite + React + TypeScript, con gráficos SVG propios.

Datos: Congreso de los Diputados, vía Reforma Digital y Escaño Abierto (CC BY 4.0).
