/**
 * Step 4a: static name mapping from LASLA lexemes to Morceus lemma ids.
 *
 *   1. Profile Morceus lemma ids (homograph markers, quantity marks, case).
 *   2. Build LASLA lexemes = (lemma, index, UPOS, LiLa id) with token counts,
 *      and check (lemma, index) <-> LiLa id consistency.
 *   3. Normalise both sides and count 0 / 1 / >1 Morceus candidates, by type
 *      and by token, split by proper / common.
 *
 * Run from the repo root:
 *   npm run tsnp <this file>
 */

import fs from "fs";
import path from "path";
import { MorceusTables } from "@/morceus/cruncher_tables";
import type { Lemma } from "@/morceus/stem_parsing";
import { readConllupDir, type LaslaToken } from "./conllup";
import { passThroughReason } from "./lasla_features";

const CICERO_DIR = path.join(__dirname, "..", "cicero");
const OUT_DIR = path.join(__dirname, "..", "out");

export function normalizeLemma(raw: string): string {
  return raw
    .replace(/#\d+$/, "")
    .replace(/[_^\-+]/g, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replaceAll("v", "u")
    .replaceAll("j", "i");
}

export interface Lexeme {
  lemma: string;
  index: string;
  upos: string;
  lilaId: string;
  tokens: number;
  forms: Map<string, number>;
}

export function lexemeKey(t: LaslaToken): string {
  return [t.lemma, t.lemmaIndex ?? "", t.upos, t.lilaId ?? ""].join("|");
}

export function isProper(lex: { upos: string; index: string }): boolean {
  return lex.upos === "PROPN" || ["N", "A", "C"].includes(lex.index);
}

export function collectLexemes(tokens: LaslaToken[]): Map<string, Lexeme> {
  const lexemes = new Map<string, Lexeme>();
  for (const t of tokens) {
    if (passThroughReason(t) !== undefined) continue;
    const key = lexemeKey(t);
    let lex = lexemes.get(key);
    if (lex === undefined) {
      lex = {
        lemma: t.lemma,
        index: t.lemmaIndex ?? "",
        upos: t.upos,
        lilaId: t.lilaId ?? "",
        tokens: 0,
        forms: new Map(),
      };
      lexemes.set(key, lex);
    }
    lex.tokens++;
    const form = t.form.toLowerCase();
    lex.forms.set(form, (lex.forms.get(form) ?? 0) + 1);
  }
  return lexemes;
}

export function morceusIndex(
  rawLemmata: Map<string, Lemma[]>
): Map<string, Set<string>> {
  const byNorm = new Map<string, Set<string>>();
  for (const id of rawLemmata.keys()) {
    const norm = normalizeLemma(id);
    if (!byNorm.has(norm)) byNorm.set(norm, new Set());
    byNorm.get(norm)!.add(id);
  }
  return byNorm;
}

function stemCodes(lemmata: Lemma[]): string[] {
  const codes = new Set<string>();
  for (const l of lemmata) {
    for (const s of l.stems ?? []) codes.add(s.code ?? "?");
    for (const f of l.irregularForms ?? []) codes.add(f.code ?? "?");
  }
  return [...codes].sort();
}

function pct(n: number, d: number): string {
  return `${((100 * n) / d).toFixed(1)}%`;
}

function main() {
  const tables = MorceusTables.CACHED.get();
  const raw = tables.rawLemmata;

  // 1. Profile Morceus ids.
  const ids = [...raw.keys()];
  const count = (re: RegExp) => ids.filter((id) => re.test(id)).length;
  console.log(`Morceus lemma ids: ${ids.length}`);
  console.log(`  with #n:        ${count(/#\d+$/)}`);
  console.log(`  with _ or ^:    ${count(/[_^]/)}`);
  console.log(`  with - or +:    ${count(/[-+]/)}`);
  console.log(`  capitalised:    ${count(/^[A-Z]/)}`);
  console.log(`  with v or j:    ${count(/[vjVJ]/)}`);
  console.log(`  multi Lemma[]:  ${ids.filter((id) => raw.get(id)!.length > 1).length}`);
  const sample = ids.filter((_, i) => i % Math.floor(ids.length / 25) === 0);
  console.log(`  sample: ${sample.join(", ")}`);
  console.log(
    `  odd chars: ${[...new Set(ids.join("").replace(/[a-zA-Z#0-9_^\-+]/g, ""))].join(" ")}`
  );

  const byNorm = morceusIndex(raw);
  console.log(`  distinct normalised: ${byNorm.size}`);

  // 2. LASLA lexemes.
  const tokens = readConllupDir(CICERO_DIR, "Cicero_");
  const lexemes = collectLexemes(tokens);
  const total = [...lexemes.values()].reduce((a, l) => a + l.tokens, 0);
  console.log(`\nLASLA lexemes: ${lexemes.size} over ${total} tokens`);

  const lilaByLemmaIndex = new Map<string, Set<string>>();
  const lemmaIndexByLila = new Map<string, Set<string>>();
  for (const lex of lexemes.values()) {
    const li = `${lex.lemma}|${lex.index}`;
    if (!lilaByLemmaIndex.has(li)) lilaByLemmaIndex.set(li, new Set());
    lilaByLemmaIndex.get(li)!.add(lex.lilaId);
    if (!lemmaIndexByLila.has(lex.lilaId)) lemmaIndexByLila.set(lex.lilaId, new Set());
    lemmaIndexByLila.get(lex.lilaId)!.add(li);
  }
  const multiLila = [...lilaByLemmaIndex].filter(([, s]) => s.size > 1);
  const multiLi = [...lemmaIndexByLila].filter(([, s]) => s.size > 1);
  console.log(`  (lemma,index) with >1 LiLa id: ${multiLila.length}`);
  for (const [k, s] of multiLila.slice(0, 15)) console.log(`    ${k} -> ${[...s].join(" ")}`);
  console.log(`  LiLa id with >1 (lemma,index): ${multiLi.length}`);
  for (const [k, s] of multiLi.slice(0, 15)) console.log(`    ${k} -> ${[...s].join(" ")}`);

  // 3. Candidate counts.
  type Bucket = "0" | "1" | ">1";
  const stats = new Map<string, { types: number; tokens: number }>();
  const bump = (key: string, lex: Lexeme) => {
    const s = stats.get(key) ?? { types: 0, tokens: 0 };
    s.types++;
    s.tokens += lex.tokens;
    stats.set(key, s);
  };
  const rows: object[] = [];
  const zero: Lexeme[] = [];
  const multi: [Lexeme, string[]][] = [];
  for (const lex of lexemes.values()) {
    const cands = [...(byNorm.get(normalizeLemma(lex.lemma)) ?? [])].sort();
    const bucket: Bucket = cands.length === 0 ? "0" : cands.length === 1 ? "1" : ">1";
    const kind = isProper(lex) ? "proper" : "common";
    bump(`${kind}:${bucket}`, lex);
    bump(`all:${bucket}`, lex);
    if (bucket === "0") zero.push(lex);
    if (bucket === ">1") multi.push([lex, cands]);
    rows.push({
      lemma: lex.lemma,
      index: lex.index,
      upos: lex.upos,
      lilaId: lex.lilaId,
      tokens: lex.tokens,
      candidates: cands.map((c) => ({ id: c, codes: stemCodes(raw.get(c)!) })),
      forms: Object.fromEntries(lex.forms),
    });
  }
  console.log(`\nStatic candidate counts (types / tokens):`);
  for (const kind of ["all", "common", "proper"]) {
    const kTypes = ["0", "1", ">1"].reduce((a, b) => a + (stats.get(`${kind}:${b}`)?.types ?? 0), 0);
    const kTokens = ["0", "1", ">1"].reduce((a, b) => a + (stats.get(`${kind}:${b}`)?.tokens ?? 0), 0);
    console.log(`  ${kind} (${kTypes} types, ${kTokens} tokens)`);
    for (const b of ["0", "1", ">1"]) {
      const s = stats.get(`${kind}:${b}`) ?? { types: 0, tokens: 0 };
      console.log(
        `    ${b.padEnd(3)} ${String(s.types).padStart(6)} (${pct(s.types, kTypes)})  ${String(s.tokens).padStart(7)} (${pct(s.tokens, kTokens)})`
      );
    }
  }

  zero.sort((a, b) => b.tokens - a.tokens);
  console.log(`\nTop 0-candidate lexemes:`);
  for (const lex of zero.slice(0, 60)) {
    const forms = [...lex.forms].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([f]) => f);
    console.log(`  ${lex.tokens}\t${lex.lemma}${lex.index} ${lex.upos}\t${forms.join(", ")}`);
  }
  multi.sort((a, b) => b[0].tokens - a[0].tokens);
  console.log(`\nTop >1-candidate lexemes:`);
  for (const [lex, cands] of multi.slice(0, 40)) {
    const desc = cands.map((c) => `${c}[${stemCodes(raw.get(c)!).join("")}]`);
    console.log(`  ${lex.tokens}\t${lex.lemma}${lex.index} ${lex.upos}\t${desc.join(" ")}`);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, "lemma_map_static.json"), JSON.stringify(rows, null, 1));
  console.log(`\nWrote ${path.join(OUT_DIR, "lemma_map_static.json")}`);
}

if (require.main === module) {
  main();
}
