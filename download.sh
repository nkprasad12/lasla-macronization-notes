#!/usr/bin/env bash
# Downloads the LASLA data into cicero/ (80 files, ~143 MB) and the two LASLA
# reference PDFs into docs/. Needs curl and unzip.
set -euo pipefail
cd "$(dirname "$0")"

ZIP=CIRCSE_LASLA-v1.0.1.zip
if [ ! -f "$ZIP" ]; then
  curl -fL -o "$ZIP.part" "https://zenodo.org/records/8370759/files/CIRCSE/LASLA-v1.0.1.zip"
  mv "$ZIP.part" "$ZIP"
fi
mkdir -p cicero docs
unzip -joq "$ZIP" '*/conllup/Cicero_*.conllup' -d cicero

# LASLA dictionary / analysis codes (in French), and the DAT format (in English).
curl -fL -o docs/LASLA_Dictionary.pdf "https://dataverse.uliege.be/api/access/datafile/15268"
curl -fL -o docs/DAT_english.pdf "https://dataverse.uliege.be/api/access/datafile/15209"

echo "$(ls cicero | wc -l) Cicero files (expected 80). You can now delete $ZIP."
