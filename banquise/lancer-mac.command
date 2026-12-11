#!/bin/bash
# LA BANQUISE : lance le serveur et la fenêtre du jeu. Double-clique, puis lance ton LIVE dans TikTok LIVE Studio.
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null || { echo "Installe d'abord Node.js 22 ou plus récent : https://nodejs.org"; read -r; exit 1; }
[ -d node_modules ] || npm install || { read -r; exit 1; }
if [ ! -f pseudo.txt ]; then read -r -p "Ton pseudo TikTok, sans @ : " p; echo "$p" > pseudo.txt; fi
PSEUDO=$(head -n1 pseudo.txt | tr -d '@ \r')
npm start -- --user "$PSEUDO" &
sleep 3
# Profil Chrome séparé : les options (lecture du son sans clic) s'appliquent même si Chrome est déjà ouvert.
open -na "Google Chrome" --args --user-data-dir="$HOME/.banquise-chrome" --app="http://localhost:8787/?auto" --window-size=608,1080 --autoplay-policy=no-user-gesture-required
wait
