#!/bin/sh
# render the three reference views with an optional preset and measure them
#   scripts/tune.sh <tag> ['{"light":{"tipLift":0.1}}' | preset.json]
cd "$(dirname "$0")/.." || exit 1
PRESET="$2" node scripts/shot.mjs "$1" ref1 ref2 ref4 game | grep -v '404\|^shot' ; python3 scripts/match.py ".shots/$1"
