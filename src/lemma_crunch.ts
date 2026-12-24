/**
 * Step 4b: crunch-based LASLA lexeme -> Morceus lemma mapping.
 *
 * For every (non pass-through) token we crunch the form once (cached), keep
 * analyses compatible with the LASLA features, and group them by Morceus
 * lemma id -> set of long-only renderings (breves stripped).
 *
 * Per lexeme (lemma, index, UPOS) we then report:
 *   - static name candidates (from lemma_map.ts) vs crunch-compatible lemmas;
 *   - whether choosing between candidate lemmas changes the macrons;
 *   - how far simple signals (capitalisation, stem code vs UPOS) narrow it.
 *
 * Run from the repo root:
 *   npm run tsnp <this file>
 */

import fs from "fs";
import path from "path";
import { MorceusTables } from "@/morceus/cruncher_tables";
import { MorceusCruncher } from "@/morceus/crunch";
import { CruncherOptions } from "@/morceus/cruncher_types";
import type { Lemma } from "@/morceus/stem_parsing";
import { readConllupDir, type LaslaToken } from "./conllup";
import { isCompatible, mapLaslaFeatures, passThroughReason } from "./lasla_features";
import { isProper, morceusIndex, normalizeLemma } from "./lemma_map";

const CICERO_DIR = path.join(__dirname, "..", "cicero");
const OUT_DIR = path.join(__dirname, "..", "out");

/** Morceus lemma id -> long-only renderings. */
export type Readings = Map<string, Set<string>>;

export function longOnly(form: string): string {
  // Case, i/j, u/v, diaeresis (`+`) and `-` are not macron differences.
  // `_^` / `^_` mark a vowel of doubtful quantity: keep it distinct as `~`.
  return form
    .replace(/_\^|\^_/g, "~")
    .replace(/[\^+\-]/g, "")
    .toLowerCase()
    .replaceAll("j", "i")
    .replaceAll("v", "u");
}

export function stemCodes(lemmata: Lemma[] | undefined): Set<string> {
  const codes = new Set<string>();
  for (const l of lemmata ?? []) {
    for (const s of l.stems ?? []) codes.add(s.code ?? "?");
    for (const f of l.irregularForms ?? []) codes.add(f.code ?? "?");
  }
  return codes;
}

const UPOS_CODES: Record<string, string[]> = {
  NOUN: ["no"],
  PROPN: ["no", "aj"],
  ADJ: ["aj"],
  DET: ["aj", "wd", "?"],
  PRON: ["wd", "?", "aj", "no"],
  VERB: ["vs", "vb", "de"],
  AUX: ["vs", "vb", "de"],
  NUM: ["aj", "wd", "?", "no"],
};

export function uposFits(upos: string, codes: Set<string>): boolean {
  const wanted = UPOS_CODES[upos];
  if (wanted === undefined) {
    // ADV, ADP, CCONJ, SCONJ, PART, INTJ: indeclinables, but adverbs are
    // also generated from adjectives (aj).
    return codes.has("wd") || codes.has("?") || (upos === "ADV" && codes.has("aj"));
  }
  return wanted.some((c) => codes.has(c));
}

export function capFits(proper: boolean, id: string): boolean {
  return proper === /^[A-Z]/.test(id);
}

/** Distinct renderings across a set of candidate lemmas; >1 set => choice matters. */
export function choiceMatters(readings: Readings, cands: Iterable<string>): boolean {
  const seen = new Set<string>();
  for (const c of cands) {
    const r = readings.get(c);
    if (r === undefined) continue;
    seen.add([...r].sort().join("/"));
  }
  return seen.size > 1;
}

interface LexStats {
  lemma: string;
  index: string;
  upos: string;
  proper: boolean;
  tokens: number;
  staticCands: string[];
  /** Crunch-compatible lemma id -> token count. */
  compatible: Map<string, number>;
  /** Tokens with no compatible analysis at all. */
  noAnalysis: number;
  /** Tokens where >1 static∩compatible candidate exists and choice changes macrons. */
  choiceMattersTokens: number;
  /** Same, after narrowing by capitalisation + stem code. */
  choiceMattersNarrowed: number;
  examples: string[];
  /** Compatible readings for every token of the lexeme (empty map = none). */
  allReadings: Readings[];
  /** Tokens still ambiguous (macron-wise) after capitalisation + stem narrowing. */
  residual: { form: string; cands: string[]; readings: Readings }[];
}

export function longCount(r: Set<string>): number {
  return Math.max(...[...r].map((f) => (f.match(/_/g) ?? []).length));
}

/**
 * Evaluates two signals on residual tokens:
 *  - voting: the candidate compatible with the most tokens of the lexeme
 *    (strictly more than any rival) wins for every token of that lexeme.
 *  - short-first: LASLA numbers homographs short-vowel first, so index 1
 *    picks the candidate with the fewest long marks, index >= 2 the most.
 * Where both apply, their agreement estimates short-first's accuracy.
 */
function evaluateSignals(lexemes: Map<string, LexStats>) {
  let residual = 0;
  let byVote = 0;
  let byShortFirst = 0;
  let byEither = 0;
  let bothApply = 0;
  let agree = 0;
  const disagreements: string[] = [];
  const unresolved = new Map<string, { n: number; example: string }>();
  for (const lex of lexemes.values()) {
    if (lex.residual.length === 0) continue;
    const cands = [...new Set(lex.residual.flatMap((r) => r.cands))];
    const coverage = cands.map(
      (c) => [c, lex.allReadings.filter((r) => r.has(c)).length] as const
    );
    coverage.sort((a, b) => b[1] - a[1]);
    const voteWinner =
      coverage.length > 0 && (coverage.length === 1 || coverage[0][1] > coverage[1][1])
        ? coverage[0][0]
        : undefined;
    const numeric = /^\d+$/.test(lex.index);
    for (const r of lex.residual) {
      residual++;
      const vote = voteWinner !== undefined && r.readings.has(voteWinner) ? voteWinner : undefined;
      let sf: string | undefined = undefined;
      if (numeric) {
        const scored = r.cands.map((c) => [c, longCount(r.readings.get(c)!)] as const);
        const target =
          lex.index === "1"
            ? Math.min(...scored.map((s) => s[1]))
            : Math.max(...scored.map((s) => s[1]));
        const picks = scored.filter((s) => s[1] === target).map((s) => s[0]);
        if (!choiceMatters(r.readings, picks)) sf = picks[0];
      }
      if (vote) byVote++;
      if (sf) byShortFirst++;
      if (vote || sf) byEither++;
      if (vote && sf) {
        bothApply++;
        const same = !choiceMatters(r.readings, [vote, sf]);
        if (same) agree++;
        else if (disagreements.length < 25)
          disagreements.push(
            `${lex.lemma}${lex.index} ${r.form}: vote=${vote}=${[...r.readings.get(vote)!]} shortFirst=${sf}=${[...r.readings.get(sf)!]}  coverage=${coverage.map(([c, n]) => `${c}:${n}`).join(",")}`
          );
      }
      if (!vote && !sf) {
        const key = `${lex.lemma}${lex.index} ${lex.upos}`;
        const u = unresolved.get(key) ?? {
          n: 0,
          example: `${r.form}: ${r.cands.map((c) => `${c}=${[...r.readings.get(c)!].join("/")}`).join(" ")}  coverage=${coverage.map(([c, n]) => `${c}:${n}`).join(",")}`,
        };
        u.n++;
        unresolved.set(key, u);
      }
    }
  }
  console.log(`\nResidual macron-changing tokens after narrowing: ${residual}`);
  console.log(`  resolved by lexeme voting:     ${byVote}`);
  console.log(`  resolved by short-first index: ${byShortFirst}`);
  console.log(`  resolved by either:            ${byEither}`);
  console.log(`  both apply: ${bothApply}, agree: ${agree}`);
  for (const d of disagreements) console.log(`    DISAGREE ${d}`);
  const unresolvedTotal = [...unresolved.values()].reduce((a, u) => a + u.n, 0);
  console.log(`  unresolved: ${unresolvedTotal} tokens in ${unresolved.size} lexemes`);
  for (const [k, u] of [...unresolved].sort((a, b) => b[1].n - a[1].n).slice(0, 40)) {
    console.log(`    ${u.n}\t${k}\t${u.example}`);
  }
}

function main() {
  const tables = MorceusTables.CACHED.get();
  const cruncher = MorceusCruncher.make(tables);
  const byNorm = morceusIndex(tables.rawLemmata);
  const tokens = readConllupDir(CICERO_DIR, "Cicero_");

  const crunchCache = new Map<string, ReturnType<typeof cruncher>>();
  const crunch = (form: string) => {
    let r = crunchCache.get(form);
    if (r === undefined) {
      r = cruncher(form, CruncherOptions.DEFAULT);
      crunchCache.set(form, r);
    }
    return r;
  };

  const lexemes = new Map<string, LexStats>();
  const start = performance.now();
  for (const t of tokens) {
    if (passThroughReason(t) !== undefined) continue;
    const key = `${t.lemma}|${t.lemmaIndex ?? ""}|${t.upos}`;
    let lex = lexemes.get(key);
    if (lex === undefined) {
      lex = {
        lemma: t.lemma,
        index: t.lemmaIndex ?? "",
        upos: t.upos,
        proper: isProper({ upos: t.upos, index: t.lemmaIndex ?? "" }),
        tokens: 0,
        staticCands: [...(byNorm.get(normalizeLemma(t.lemma)) ?? [])].sort(),
        compatible: new Map(),
        noAnalysis: 0,
        choiceMattersTokens: 0,
        choiceMattersNarrowed: 0,
        examples: [],
        allReadings: [],
        residual: [],
      };
      lexemes.set(key, lex);
    }
    lex.tokens++;
    const readings = compatibleReadings(t, crunch);
    lex.allReadings.push(readings);
    if (readings.size === 0) {
      lex.noAnalysis++;
      continue;
    }
    for (const id of readings.keys()) {
      lex.compatible.set(id, (lex.compatible.get(id) ?? 0) + 1);
    }
    const inStatic = lex.staticCands.filter((c) => readings.has(c));
    if (inStatic.length > 1 && choiceMatters(readings, inStatic)) {
      lex.choiceMattersTokens++;
      const narrowed = inStatic.filter(
        (c) =>
          capFits(lex!.proper, c) && uposFits(t.upos, stemCodes(tables.rawLemmata.get(c)))
      );
      const still = narrowed.length === 0 ? inStatic : narrowed;
      if (still.length > 1 && choiceMatters(readings, still)) {
        lex.choiceMattersNarrowed++;
        lex.residual.push({ form: t.form, cands: still, readings });
      }
      if (lex.examples.length < 3) {
        lex.examples.push(
          `${t.form}: ` +
            inStatic.map((c) => `${c}=${[...readings.get(c)!].join("/")}`).join(" ")
        );
      }
    }
  }
  console.log(
    `Crunched ${crunchCache.size} distinct forms in ${((performance.now() - start) / 1000).toFixed(1)}s`
  );
  evaluateSignals(lexemes);

  // Classify lexemes.
  type Cls =
    | "static1-confirmed"
    | "static>1-confirmed"
    | "static-name-but-form-under-other-lemma"
    | "static-name-no-analysis"
    | "static0-alias-found"
    | "static0-no-analysis";
  const cls = new Map<Cls, { types: number; tokens: number; lex: LexStats[] }>();
  for (const lex of lexemes.values()) {
    const confirmed = lex.staticCands.filter((c) => lex.compatible.has(c));
    let c: Cls;
    if (lex.staticCands.length > 0) {
      if (confirmed.length === 1) c = "static1-confirmed";
      else if (confirmed.length > 1) c = "static>1-confirmed";
      else if (lex.compatible.size > 0) c = "static-name-but-form-under-other-lemma";
      else c = "static-name-no-analysis";
    } else {
      c = lex.compatible.size > 0 ? "static0-alias-found" : "static0-no-analysis";
    }
    const e = cls.get(c) ?? { types: 0, tokens: 0, lex: [] };
    e.types++;
    e.tokens += lex.tokens;
    e.lex.push(lex);
    cls.set(c, e);
  }
  const total = [...lexemes.values()].reduce((a, l) => a + l.tokens, 0);
  console.log(`\nLexemes: ${lexemes.size}, tokens: ${total}`);
  for (const [c, e] of cls) {
    const proper = e.lex.filter((l) => l.proper);
    console.log(
      `  ${c.padEnd(40)} ${String(e.types).padStart(5)} types ${String(e.tokens).padStart(7)} tokens` +
        `  (proper: ${proper.length} / ${proper.reduce((a, l) => a + l.tokens, 0)})`
    );
  }

  const noAnalysisTokens = [...lexemes.values()].reduce((a, l) => a + l.noAnalysis, 0);
  const cm = [...lexemes.values()].reduce((a, l) => a + l.choiceMattersTokens, 0);
  const cmn = [...lexemes.values()].reduce((a, l) => a + l.choiceMattersNarrowed, 0);
  console.log(`\nTokens with no compatible analysis under any lemma: ${noAnalysisTokens}`);
  console.log(`Tokens where >1 name-matched lemma fits and the choice changes macrons: ${cm}`);
  console.log(`  ... after capitalisation + stem-code narrowing: ${cmn}`);

  const top = (c: Cls, n: number, fmt: (l: LexStats) => string) => {
    const e = cls.get(c);
    if (!e) return;
    console.log(`\nTop ${c}:`);
    for (const l of [...e.lex].sort((a, b) => b.tokens - a.tokens).slice(0, n)) {
      console.log(`  ${l.tokens}\t${l.lemma}${l.index} ${l.upos}\t${fmt(l)}`);
    }
  };
  const compat = (l: LexStats) =>
    [...l.compatible]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id, n]) => `${id}×${n}`)
      .join(" ") + (l.noAnalysis ? `  [no analysis ×${l.noAnalysis}]` : "");
  top("static0-alias-found", 50, compat);
  top("static0-no-analysis", 30, () => "");
  top("static-name-but-form-under-other-lemma", 30, (l) => `static=${l.staticCands.join(",")}  compat=${compat(l)}`);
  top("static-name-no-analysis", 20, (l) => `static=${l.staticCands.join(",")}`);

  const mattering = [...lexemes.values()].filter((l) => l.choiceMattersTokens > 0);
  console.log(
    `\nLexemes where lemma choice changes macrons: ${mattering.length} types` +
      ` (${mattering.filter((l) => l.choiceMattersNarrowed > 0).length} after narrowing)`
  );
  for (const l of mattering
    .sort((a, b) => b.choiceMattersTokens - a.choiceMattersTokens)
    .slice(0, 70)) {
    console.log(
      `  ${l.choiceMattersTokens}/${l.tokens} (narrowed ${l.choiceMattersNarrowed})\t${l.lemma}${l.index} ${l.upos}\t${l.examples.join(" | ")}`
    );
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const out = [...lexemes.values()].map(({ allReadings: _a, residual: _r, ...l }) => ({
    ...l,
    compatible: Object.fromEntries(l.compatible),
  }));
  fs.writeFileSync(path.join(OUT_DIR, "lemma_map_crunch.json"), JSON.stringify(out, null, 1));
}

function compatibleReadings(
  t: LaslaToken,
  crunch: (form: string) => ReturnType<ReturnType<typeof MorceusCruncher.make>>
): Readings {
  const lasla = mapLaslaFeatures(t.feats, t.upos);
  const readings: Readings = new Map();
  for (const analysis of crunch(t.form)) {
    for (const inflected of analysis.inflectedForms) {
      for (const data of inflected.inflectionData) {
        // LASLA has already split enclitics.
        if (data.enclitic !== undefined) continue;
        if (!isCompatible(lasla, data.grammaticalData)) continue;
        if (!readings.has(analysis.lemma)) readings.set(analysis.lemma, new Set());
        readings.get(analysis.lemma)!.add(longOnly(inflected.form));
      }
    }
  }
  return readings;
}

if (require.main === module) {
  main();
}
