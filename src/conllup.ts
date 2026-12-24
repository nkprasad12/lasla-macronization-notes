/**
 * Minimal reader for the LASLA CoNLL-U Plus (`.conllup`) files published by
 * CIRCSE (Zenodo 10.5281/zenodo.8370759, v1.0.1).
 *
 * Column layout (from the `# global.columns` header):
 *   ID FORM LEMMA UPOS XPOS FEATS HEAD DEPREL DEPS MISC
 *   LILA:FLCAT LILA:SENTID LILA:LINE  + (lila lemma id) + (token URI)
 *
 * Multiword range lines (e.g. `15-16 fierique`) are not analysed tokens; the
 * enclitic split is already present on the following lines, so we only keep
 * the surface form of the range for context.
 */

import fs from "fs";
import path from "path";

export interface LaslaToken {
  file: string;
  sentId: string;
  /** Surface form of the analysed token (after enclitic splitting). */
  form: string;
  /** LASLA lemma (lowercase, u for v). `_` if unanalysed. */
  lemma: string;
  upos: string;
  /** Original LASLA morphological code, e.g. `B1`, `A3`. */
  xpos: string;
  /** Parsed FEATS. A Map so that arbitrary keys can never pollute prototypes. */
  feats: Map<string, string>;
  /** Parsed MISC column. */
  misc: Map<string, string>;
  /** LASLA homonym index (column 18 of the DAT format): 1, 2, ..., N, A, C. */
  lemmaIndex?: string;
  /** LiLa lemma or hypolemma id, e.g. `lilaLemma:97201`. */
  lilaId?: string;
  /** Surface form of the enclosing multiword token, if any (e.g. `fierique`). */
  multiwordForm?: string;
}

function parseKeyValues(raw: string | undefined): Map<string, string> {
  const result = new Map<string, string>();
  if (raw === undefined || raw === "_" || raw === "") {
    return result;
  }
  for (const part of raw.split("|")) {
    const eq = part.indexOf("=");
    if (eq <= 0) {
      continue;
    }
    result.set(part.substring(0, eq), part.substring(eq + 1));
  }
  return result;
}

export function parseConllup(content: string, file: string): LaslaToken[] {
  const tokens: LaslaToken[] = [];
  let sentId = "";
  // [start, end, surface] of the currently open multiword range.
  let range: [number, number, string] | undefined = undefined;
  for (const rawLine of content.split("\n")) {
    const line = rawLine.replace(/\r$/, "");
    if (line.trim() === "") {
      range = undefined;
      continue;
    }
    if (line.startsWith("#")) {
      const match = line.match(/^# sent_id = (.*)$/);
      if (match !== null) {
        sentId = match[1].trim();
      }
      continue;
    }
    const cols = line.split("\t");
    const id = cols[0];
    const rangeMatch = id.match(/^(\d+)-(\d+)$/);
    if (rangeMatch !== null) {
      range = [parseInt(rangeMatch[1]), parseInt(rangeMatch[2]), cols[1]];
      continue;
    }
    if (!/^\d+$/.test(id)) {
      // Empty nodes (e.g. `3.1`) are not used by LASLA, but skip defensively.
      continue;
    }
    const numericId = parseInt(id);
    const misc = parseKeyValues(cols[9]);
    const lilaId = cols[13] !== undefined && cols[13] !== "_" ? cols[13] : undefined;
    tokens.push({
      file,
      sentId,
      form: cols[1],
      lemma: cols[2],
      upos: cols[3],
      xpos: cols[4],
      feats: parseKeyValues(cols[5]),
      misc,
      lemmaIndex: misc.get("LASLAVariant"),
      lilaId,
      multiwordForm:
        range !== undefined && numericId >= range[0] && numericId <= range[1]
          ? range[2]
          : undefined,
    });
  }
  return tokens;
}

export function readConllupDir(dir: string, prefix = ""): LaslaToken[] {
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".conllup") && f.startsWith(prefix))
    .sort();
  return files.flatMap((f) =>
    parseConllup(fs.readFileSync(path.join(dir, f), "utf8"), f)
  );
}
