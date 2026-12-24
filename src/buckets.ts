/**
 * Step 5: classify every Cicero token into a bucket.
 *
 *   1  unique       exactly one long-only rendering survives
 *   2  ambiguous    several renderings survive (cause: lemma / features / variants)
 *   3  features     a candidate lemma generates the form, but no analysis fits LASLA's tags
 *   4  no lemma     no candidate lemma generates the form
 *   P  pass-through abbreviations, roman numerals, foreign, unanalysed
 *
 * Lemma resolution (from Step 4): name match -> capitalisation / stem-code
 * narrowing -> lexeme voting -> LASLA short-first index rule. Aliases are NOT
 * applied in the strict run (they count as bucket 4, "alias-available"); a
 * second, projected classification shows what aliasing would yield.
 *
 * Run from the repo root:
 *   npm run tsnp <this file>
 */

import fs from "fs";
import path from "path";
import { MorceusTables } from "@/morceus/cruncher_tables";
import { MorceusCruncher } from "@/morceus/crunch";
import { CruncherOptions } from "@/morceus/cruncher_types";
import { LatinGender, type WordInflectionData } from "@/morceus/types";
import { readConllupDir, type LaslaToken } from "./conllup";
import {
  conflictingFields,
  FIELDS,
  isCompatible,
  isLocative,
  mapLaslaFeatures,
  passThroughReason,
} from "./lasla_features";
import { isProper, morceusIndex, normalizeLemma } from "./lemma_map";
import {
  capFits,
  choiceMatters,
  longCount,
  longOnly,
  stemCodes,
  uposFits,
  type Readings,
} from "./lemma_crunch";

const CICERO_DIR = path.join(__dirname, "..", "cicero");
const OUT_DIR = path.join(__dirname, "..", process.env.OUT ?? "out");
const SAMPLES_PER_CATEGORY = Number(process.env.SAMPLES ?? 40);

interface Analysis {
  lemma: string;
  key: string; // long-only, lowercase, i/u normalised
  gd: WordInflectionData;
  gdKey: string;
}

interface Lexeme {
  key: string;
  lemma: string;
  index: string;
  upos: string;
  proper: boolean;
  tokenIdx: number[];
  strictCands: string[];
  aliasCands: string[];
  strictVote?: string;
  aliasVote?: string;
}

type Method = "direct" | "vote" | "short-first";
interface Result {
  bucket: "1" | "2" | "3" | "4" | "P";
  sub: string; // finer category
  renderings?: string[];
  lemmas?: string[];
  detail?: string;
}

// ---------------------------------------------------------------------------

function display(key: string): string {
  return key.replace(/_/g, "\u0304").replace(/~/g, "\u0304\u0306").normalize("NFC");
}

/**
 * Mapping-layer conventions where LASLA and Morceus tag the same form
 * differently (not errors on either side).
 */
const overrideCounts = new Map<string, number>();
function applyConventions(t: LaslaToken, lasla: WordInflectionData): WordInflectionData {
  // LASLA tags fio as active; Morceus tags its forms (fieri) as passive.
  if (t.lemma === "fio" && lasla.voice !== undefined) {
    overrideCounts.set("fio: ignore voice", (overrideCounts.get("fio: ignore voice") ?? 0) + 1);
    const { voice: _v, ...rest } = lasla;
    return rest;
  }
  // LASLA tags `fore` as a present (Aspect=Imp) infinitive of sum; Morceus as future.
  if (t.lemma === "sum" && t.form.toLowerCase() === "fore") {
    overrideCounts.set("sum/fore: ignore tense", (overrideCounts.get("sum/fore: ignore tense") ?? 0) + 1);
    const { tense: _t, ...rest } = lasla;
    return rest;
  }
  return lasla;
}

/**
 * Compatible analyses, with two tightenings of the "missing = wildcard" rule:
 *  - Morceus adverbial analyses (gender=Adverbial) only match LASLA ADV.
 *  - If LASLA specifies case (or mood) and some compatible analysis also
 *    specifies it, analyses that leave it unspecified (indeclinable entries
 *    such as adverbial `hīc`) are dropped. Indeclinable nouns still match
 *    when nothing more specific exists.
 */
function compatibleFor(upos: string, lasla: WordInflectionData, all: Analysis[]): Analysis[] {
  const isAdverbial = (a: Analysis) =>
    [a.gd.gender].flat().includes(LatinGender.Adverbial);
  const kept = all.filter(
    (a) => isCompatible(lasla, a.gd) && !(upos !== "ADV" && isAdverbial(a))
  );
  const byLemma = new Map<string, Analysis[]>();
  for (const a of kept) {
    if (!byLemma.has(a.lemma)) byLemma.set(a.lemma, []);
    byLemma.get(a.lemma)!.push(a);
  }
  const result: Analysis[] = [];
  for (let group of byLemma.values()) {
    for (const field of ["case", "mood"] as const) {
      if (lasla[field] === undefined) continue;
      if (group.some((a) => a.gd[field] !== undefined)) {
        group = group.filter((a) => a.gd[field] !== undefined);
      }
    }
    result.push(...group);
  }
  return result;
}

function featsString(t: LaslaToken): string {
  return [...t.feats].map(([k, v]) => `${k}=${v}`).join("|");
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function voteWinner(
  cands: string[],
  compatiblePerToken: Analysis[][]
): string | undefined {
  const coverage = cands
    .map((c) => [c, compatiblePerToken.filter((as) => as.some((a) => a.lemma === c)).length] as const)
    .sort((a, b) => b[1] - a[1]);
  if (coverage.length === 0 || coverage[0][1] === 0) return undefined;
  if (coverage.length === 1 || coverage[0][1] > coverage[1][1]) return coverage[0][0];
  return undefined;
}

function toReadings(as: Analysis[]): Readings {
  const r: Readings = new Map();
  for (const a of as) {
    if (!r.has(a.lemma)) r.set(a.lemma, new Set());
    r.get(a.lemma)!.add(a.key);
  }
  return r;
}

/** Fields on which analyses with different renderings differ. */
function differingFields(as: Analysis[]): string {
  const byKey = new Map<string, Analysis[]>();
  for (const a of as) {
    if (!byKey.has(a.key)) byKey.set(a.key, []);
    byKey.get(a.key)!.push(a);
  }
  const groups = [...byKey.values()];
  const diff = new Set<string>();
  for (let i = 0; i < groups.length; i++) {
    for (let j = i + 1; j < groups.length; j++) {
      for (const f of FIELDS) {
        const vi = new Set(groups[i].map((a) => JSON.stringify(a.gd[f] ?? null)));
        const vj = new Set(groups[j].map((a) => JSON.stringify(a.gd[f] ?? null)));
        const same = vi.size === vj.size && [...vi].every((v) => vj.has(v));
        if (!same) diff.add(f);
      }
    }
  }
  return [...diff].join("+") || "(none)";
}

function classify(
  t: LaslaToken,
  lex: Lexeme,
  all: Analysis[],
  compatible: Analysis[],
  cands: string[],
  vote: string | undefined,
  lasla: WordInflectionData
): Result {
  const candSet = new Set(cands);
  const inCands = compatible.filter((a) => candSet.has(a.lemma));
  if (inCands.length === 0) {
    const underCands = all.filter((a) => candSet.has(a.lemma));
    if (underCands.length > 0) {
      const conflicts = underCands.map((a) => conflictingFields(lasla, a.gd));
      const min = Math.min(...conflicts.map((c) => c.length));
      const keys = [...new Set(conflicts.filter((c) => c.length === min).map((c) => c.join("+")))];
      return { bucket: "3", sub: keys.sort().join(" | "), lemmas: [...new Set(underCands.map((a) => a.lemma))] };
    }
    const where = cands.length === 0 ? "no-name-match" : "form-not-under-lemma";
    const why =
      compatible.length > 0 ? "alias-available" : all.length > 0 ? "form-known-incompatible" : "form-unknown";
    return {
      bucket: "4",
      sub: `${where}/${why}`,
      lemmas: [...new Set(compatible.map((a) => a.lemma))],
    };
  }

  const readings = toReadings(inCands);
  let chosen = [...readings.keys()];
  let method: Method = "direct";
  if (chosen.length > 1 && choiceMatters(readings, chosen)) {
    if (vote !== undefined && readings.has(vote)) {
      chosen = [vote];
      method = "vote";
    } else if (/^\d+$/.test(lex.index)) {
      const scored = chosen.map((c) => [c, longCount(readings.get(c)!)] as const);
      const target =
        lex.index === "1" ? Math.min(...scored.map((s) => s[1])) : Math.max(...scored.map((s) => s[1]));
      const picks = scored.filter((s) => s[1] === target).map((s) => s[0]);
      if (!choiceMatters(readings, picks)) {
        chosen = picks;
        method = "short-first";
      }
    }
    if (choiceMatters(readings, chosen)) {
      return {
        bucket: "2",
        sub: "lemma",
        lemmas: chosen,
        renderings: [...new Set(inCands.map((a) => a.key))],
      };
    }
  }
  const chosenSet = new Set(chosen);
  const final = inCands.filter((a) => chosenSet.has(a.lemma));
  const renderings = [...new Set(final.map((a) => a.key))].sort();
  if (renderings.length === 1) {
    return { bucket: "1", sub: method, renderings, lemmas: chosen };
  }
  // Same analysis with several renderings => Morceus variants.
  const byGd = new Map<string, Set<string>>();
  for (const a of final) {
    if (!byGd.has(a.gdKey)) byGd.set(a.gdKey, new Set());
    byGd.get(a.gdKey)!.add(a.key);
  }
  const variants = [...byGd.values()].some((s) => s.size > 1);
  return {
    bucket: "2",
    sub: variants ? "morceus-variants" : `features:${differingFields(final)}`,
    renderings,
    lemmas: chosen,
  };
}

// ---------------------------------------------------------------------------

function main() {
  const tables = MorceusTables.CACHED.get();
  const cruncher = MorceusCruncher.make(tables);
  const byNorm = morceusIndex(tables.rawLemmata);
  const tokens = readConllupDir(CICERO_DIR, "Cicero_");

  const cache = new Map<string, Analysis[]>();
  const analyse = (form: string): Analysis[] => {
    let r = cache.get(form);
    if (r === undefined) {
      r = [];
      for (const analysis of cruncher(form, CruncherOptions.DEFAULT)) {
        for (const inflected of analysis.inflectedForms) {
          for (const data of inflected.inflectionData) {
            if (data.enclitic !== undefined) continue; // LASLA already split enclitics.
            r.push({
              lemma: analysis.lemma,
              key: longOnly(inflected.form),
              gd: data.grammaticalData,
              gdKey: JSON.stringify(data.grammaticalData),
            });
          }
        }
      }
      cache.set(form, r);
    }
    return r;
  };

  // Pass 1: per-token analyses and lexemes.
  const start = performance.now();
  const laslaData: (WordInflectionData | undefined)[] = [];
  const compat: Analysis[][] = [];
  const lexemes = new Map<string, Lexeme>();
  const tokenLex: (Lexeme | undefined)[] = [];
  tokens.forEach((t, i) => {
    if (passThroughReason(t) !== undefined) {
      laslaData.push(undefined);
      compat.push([]);
      tokenLex.push(undefined);
      return;
    }
    const lasla = applyConventions(t, mapLaslaFeatures(t.feats, t.upos));
    laslaData.push(lasla);
    compat.push(compatibleFor(t.upos, lasla, analyse(t.form)));
    const key = `${t.lemma}|${t.lemmaIndex ?? ""}|${t.upos}`;
    let lex = lexemes.get(key);
    if (lex === undefined) {
      const proper = isProper({ upos: t.upos, index: t.lemmaIndex ?? "" });
      const stat = [...(byNorm.get(normalizeLemma(t.lemma)) ?? [])].sort();
      const narrowed = stat.filter(
        (c) => capFits(proper, c) && uposFits(t.upos, stemCodes(tables.rawLemmata.get(c)))
      );
      lex = {
        key,
        lemma: t.lemma,
        index: t.lemmaIndex ?? "",
        upos: t.upos,
        proper,
        tokenIdx: [],
        strictCands: narrowed.length > 0 ? narrowed : stat,
        aliasCands: [],
      };
      lexemes.set(key, lex);
    }
    lex.tokenIdx.push(i);
    tokenLex.push(lex);
  });
  for (const lex of lexemes.values()) {
    const perToken = lex.tokenIdx.map((i) => compat[i]);
    lex.strictVote = voteWinner(lex.strictCands, perToken);
    // Alias candidates: every lemma compatible with some token, narrowed.
    const seen = [...new Set(perToken.flat().map((a) => a.lemma))];
    const narrowed = seen.filter(
      (c) => capFits(lex.proper, c) && uposFits(lex.upos, stemCodes(tables.rawLemmata.get(c)))
    );
    lex.aliasCands = narrowed.length > 0 ? narrowed : seen;
    lex.aliasVote = voteWinner(lex.aliasCands, perToken);
  }
  console.log(
    `Analysed ${tokens.length} tokens (${cache.size} distinct forms) in ${((performance.now() - start) / 1000).toFixed(1)}s`
  );

  // Pass 2: classify.
  interface Tally {
    tokens: number;
    types: Set<string>;
    proper: number;
    locative: number;
  }
  const tally = new Map<string, Tally>();
  const bump = (k: string, typeKey: string, proper: boolean, loc: boolean) => {
    const e = tally.get(k) ?? { tokens: 0, types: new Set(), proper: 0, locative: 0 };
    e.tokens++;
    e.types.add(typeKey);
    if (proper) e.proper++;
    if (loc) e.locative++;
    tally.set(k, e);
  };
  const rng = mulberry32(Number(process.env.SEED ?? 20260924));
  const samples = new Map<string, { seen: number; items: object[] }>();
  const sample = (k: string, item: () => object) => {
    const s = samples.get(k) ?? { seen: 0, items: [] };
    s.seen++;
    if (s.items.length < SAMPLES_PER_CATEGORY) s.items.push(item());
    else {
      const j = Math.floor(rng() * s.seen);
      if (j < SAMPLES_PER_CATEGORY) s.items[j] = item();
    }
    samples.set(k, s);
  };
  const byLexeme = new Map<string, Map<string, { n: number; example: string }>>();
  const noteLexeme = (bucket: string, lexKey: string, sub: string, example: string) => {
    const m = byLexeme.get(bucket) ?? new Map();
    const k = `${lexKey}\t${sub}`;
    const e = m.get(k) ?? { n: 0, example };
    e.n++;
    m.set(k, e);
    byLexeme.set(bucket, m);
  };
  const projected = new Map<string, number>();
  const locBuckets = new Map<string, number>();
  const genderProjected = new Map<string, number>();
  let doubtful = 0;
  const bucket1 = new Map<string, number>();

  tokens.forEach((t, i) => {
    const reason = passThroughReason(t);
    const typeKey = `${t.lemma}|${t.lemmaIndex ?? ""}|${t.upos}|${t.form.toLowerCase()}`;
    if (reason !== undefined) {
      bump("P", typeKey, false, false);
      bump(`P/${reason}`, typeKey, false, false);
      sample(`P/${reason}`, () => ({ file: t.file, sentId: t.sentId, form: t.form, lemma: t.lemma, upos: t.upos, feats: featsString(t) }));
      return;
    }
    const lex = tokenLex[i]!;
    const lasla = laslaData[i]!;
    const all = analyse(t.form);
    const r = classify(t, lex, all, compat[i], lex.strictCands, lex.strictVote, lasla);
    const loc = isLocative(t);
    const sub = r.bucket === "3" ? "features" : r.sub.split(":")[0];
    bump(r.bucket, typeKey, lex.proper, loc);
    bump(`${r.bucket}/${sub}`, typeKey, lex.proper, loc);
    if (r.bucket === "2" && r.sub.startsWith("features:")) bump(`2/${r.sub}`, typeKey, lex.proper, loc);
    if (r.bucket === "3") bump(`3:${r.sub}`, typeKey, lex.proper, loc);
    if (loc) locBuckets.set(`${r.bucket}/${sub}`, (locBuckets.get(`${r.bucket}/${sub}`) ?? 0) + 1);

    const lexLabel = `${lex.lemma}${lex.index} ${lex.upos}${lex.proper ? " (proper)" : ""}`;
    const example =
      `${t.form}` +
      (r.renderings ? ` -> ${r.renderings.map(display).join(" / ")}` : "") +
      (r.lemmas && r.lemmas.length ? ` <${r.lemmas.join(",")}>` : "");
    if (r.bucket !== "1") noteLexeme(r.bucket, lexLabel, r.sub, example);
    else if (r.sub !== "direct") noteLexeme(`1-${r.sub}`, lexLabel, r.sub, example);
    sample(`${r.bucket}/${sub}${lex.proper ? "/proper" : ""}`, () => ({
      file: t.file,
      sentId: t.sentId,
      form: t.form,
      lemma: `${t.lemma}${t.lemmaIndex ?? ""}`,
      upos: t.upos,
      feats: featsString(t),
      sub: r.sub,
      renderings: r.renderings?.map(display),
      lemmas: r.lemmas,
    }));

    if (r.bucket === "4" && r.sub.endsWith("alias-available")) {
      const p = classify(t, lex, all, compat[i], lex.aliasCands, lex.aliasVote, lasla);
      const pk = `${p.bucket}/${p.bucket === "3" ? "features" : p.sub.split(":")[0]}`;
      projected.set(pk, (projected.get(pk) ?? 0) + 1);
      sample(`alias-projected/${pk}`, () => ({
        form: t.form,
        lemma: `${t.lemma}${t.lemmaIndex ?? ""}`,
        upos: t.upos,
        renderings: p.renderings?.map(display),
        lemmas: p.lemmas,
      }));
    }
    // Nouns: LASLA noun gender is occasionally wrong (soror=Masc, poeta=Fem)
    // and gender never changes macrons within one noun lemma.
    if (r.bucket === "3" && (t.upos === "NOUN" || t.upos === "PROPN") && r.sub.includes("gender")) {
      const { gender: _g, ...noGender } = lasla;
      const p = classify(t, lex, all, compatibleFor(t.upos, noGender, all), lex.strictCands, lex.strictVote, noGender);
      const pk = `${p.bucket}/${p.bucket === "3" ? "features" : p.sub.split(":")[0]}`;
      genderProjected.set(pk, (genderProjected.get(pk) ?? 0) + 1);
    }
    if (r.bucket === "1") {
      const k = `${r.renderings![0]}\t${t.form.toLowerCase()}\t${r.lemmas!.join(",")}\t${lex.lemma}${lex.index} ${lex.upos}`;
      bucket1.set(k, (bucket1.get(k) ?? 0) + 1);
    }
    if (r.bucket === "1" && r.renderings![0].includes("~")) {
      doubtful++;
      noteLexeme("1~", lexLabel, "doubtful", example);
    }
  });

  // Report.
  const total = tokens.length;
  const pct = (n: number) => `${((100 * n) / total).toFixed(2)}%`;
  const line = (k: string, indent = "") => {
    const e = tally.get(k);
    if (!e) return;
    console.log(
      `${indent}${k.padEnd(48 - indent.length)} ${String(e.tokens).padStart(7)} ${pct(e.tokens).padStart(7)}  types ${String(e.types.size).padStart(6)}  proper ${String(e.proper).padStart(5)}  loc ${e.locative}`
    );
  };
  console.log(`\nConvention adjustments: ${[...overrideCounts].map(([k, n]) => `${k} ×${n}`).join(", ")}`);
  console.log(`\nAll tokens: ${total}`);
  const keys = [...tally.keys()].sort();
  const byTokens = (a: string, b: string) => tally.get(b)!.tokens - tally.get(a)!.tokens;
  for (const top of ["1", "2", "3", "4", "P"]) {
    line(top);
    const subs = keys.filter((k) => k.startsWith(`${top}/`) && !k.includes(":")).sort(byTokens);
    for (const k of subs) line(k, "  ");
    const detail = keys.filter((k) => k.startsWith(`${top}/features:`) || k.startsWith(`${top}:`)).sort(byTokens).slice(0, 15);
    for (const k of detail) line(k, "      ");
  }
  console.log(`\nBucket-1 tokens whose single rendering has a doubtful-quantity vowel (_^): ${doubtful}`);

  console.log(`\nLocative tokens by bucket:`);
  for (const [k, n] of [...locBuckets].sort((a, b) => b[1] - a[1])) console.log(`  ${k}\t${n}`);

  console.log(`\nProjected outcome for bucket-4 alias-available tokens if aliases were allowlisted:`);
  for (const [k, n] of [...projected].sort((a, b) => b[1] - a[1])) console.log(`  ${k}\t${n}`);

  console.log(`\nProjected outcome for bucket-3 noun tokens with a gender conflict, if noun gender were ignored:`);
  for (const [k, n] of [...genderProjected].sort((a, b) => b[1] - a[1])) console.log(`  ${k}\t${n}`);

  for (const bucket of ["2", "3", "4", "1~", "1-vote", "1-short-first"]) {
    console.log(`\nTop lexemes in bucket ${bucket}:`);
    const m = byLexeme.get(bucket) ?? new Map();
    for (const [k, e] of [...m].sort((a, b) => b[1].n - a[1].n).slice(0, 45)) {
      console.log(`  ${e.n}\t${k}\t${e.example}`);
    }
  }
  for (const sub of [
    "no-name-match/form-known-incompatible",
    "form-not-under-lemma/form-known-incompatible",
    "no-name-match/form-unknown",
    "form-not-under-lemma/form-unknown",
  ]) {
    console.log(`\nTop lexemes in bucket 4 / ${sub}:`);
    const m = byLexeme.get("4") ?? new Map();
    for (const [k, e] of [...m]
      .filter(([k]) => k.endsWith(`\t${sub}`))
      .sort((a, b) => b[1].n - a[1].n)
      .slice(0, 30)) {
      console.log(`  ${e.n}\t${k.split("\t")[0]}\t${e.example}`);
    }
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(
    path.join(OUT_DIR, "bucket_samples.json"),
    JSON.stringify(Object.fromEntries([...samples].map(([k, v]) => [k, { total: v.seen, items: v.items }])), null, 1)
  );
  fs.writeFileSync(path.join(OUT_DIR, "bucket1_renderings.tsv"), [...bucket1].map(([k, n]) => `${n}\t${k}`).join("\n"));
  console.log(`\nWrote samples for ${samples.size} categories to out/bucket_samples.json`);
}

main();
