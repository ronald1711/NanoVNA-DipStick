#!/bin/bash
# Start de webapp op deze Mac (alleen hier bereikbaar) en opent hem in Chrome. Venster sluiten = stoppen.
cd "$(dirname "$0")" || exit 1
P=8064; U="http://localhost:$P/"
if curl -fsS -m 2 "$U" 2>/dev/null | grep -q "<title>LiteVNA meten"; then open -a "Google Chrome" "$U"; exit 0; fi
( sleep 1; open -a "Google Chrome" "$U" || open -a "Microsoft Edge" "$U" ) &
echo "De webapp draait op $U - laat dit venster open tijdens het meten."
exec python3 -I -m http.server "$P" --bind 127.0.0.1 --directory "$PWD"
