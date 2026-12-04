#!/bin/bash
# Race Club: set one version number everywhere. Run from the Race Club folder:  bash tools/bump-version.sh 2.14.0
# Changes: VERSION in js/raceroom-shell.js, the ?v= tag on every css and js link in the .html pages,
# and RC.VERSION in _raceroom-apps-script/Core.gs (if that folder exists on this Mac).
set -e
V="$1"
if ! echo "$V" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$'; then echo "Give a version like 2.14.0"; exit 1; fi
cd "$(dirname "$0")/.."
perl -pi -e "s/var VERSION = '[0-9.]+';/var VERSION = '$V';/" js/raceroom-shell.js
perl -pi -e "s#((?:href|src)=\"(?:css|js)/[A-Za-z0-9_-]+\.(?:css|js))(?:\?v=[0-9.]+)?\"#\$1?v=$V\"#g" *.html
if [ -f _raceroom-apps-script/Core.gs ]; then perl -pi -e "s/VERSION: '[0-9.]+',/VERSION: '$V',/" _raceroom-apps-script/Core.gs; fi
echo "Version is now $V. Paste Core.gs into Apps Script and deploy a new version, then commit and push."
