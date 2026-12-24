#!/usr/bin/env bash
# Runs one script from src/ against a morcus-net checkout.
#   MORCUS_NET=~/path/to/morcus-net ./run.sh buckets.ts [args...]
# MORCUS_NET defaults to ../morcus-net.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
script="$1"; shift
cd "${MORCUS_NET:-$here/../morcus-net}"
mkdir -p "$here/out"
npm run --silent tsnp "$here/src/$script" -- "$@"
