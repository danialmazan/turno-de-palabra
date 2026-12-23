#!/bin/sh
# Renderiza tools/share.html con Chrome headless, con los datos de public/data:
#   public/social.png (1200×630, para X, LinkedIn, WhatsApp...)
#   .local/catalogue/turno-de-palabra-lead.png (1000×600 a 2×, portada del catálogo de danielalmazan.com)
# Uso: npm run social
set -e
cd "$(dirname "$0")/.."
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
PAGE="file://$PWD/tools/share.html"
mkdir -p .local/catalogue
shot() { # salida, ancho, alto, escala
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files \
    --force-device-scale-factor="$4" --window-size="$2,$3" --virtual-time-budget=4000 \
    --screenshot="$PWD/$1" "$PAGE" 2>/dev/null
  echo "ok $1"
}
shot public/social.png 1200 630 1
shot .local/catalogue/turno-de-palabra-lead.png 1000 600 2
