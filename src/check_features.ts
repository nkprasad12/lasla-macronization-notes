/**
 * Step 3 checks for the LASLA -> Morceus feature mapping.
 *
 *   1. Unit assertions on hand-picked FEATS strings.
 *   2. A sweep over every Cicero token: every FEATS string must map without
 *      error (or be a pass-through token).
 *   3. (--morceus) A small integration check against real Morceus output.
 *
 * Run from the repo root:
 *   npm run tsnp <this file> -- [--morceus]
 */

import assert from "node:assert/strict";
import path from "path";
import {
  LatinCase,
  LatinDegree,
  LatinGender,
  LatinMood,
  LatinNumber,
  LatinPerson,
  LatinTense,
  LatinVoice,
  type WordInflectionData,
} from "@/morceus/types";
import { readConllupDir } from "./conllup";
import {
  conflictingFields,
  isCompatible,
  mapLaslaFeatures,
  passThroughReason,
  UnmappedFeatureError,
} from "./lasla_features";

const CICERO_DIR = path.join(__dirname, "..", "cicero");

function feats(raw: string): Map<string, string> {
  return new Map(
    raw.split("|").map((kv) => kv.split("=") as [string, string])
  );
}

let passed = 0;
function check(name: string, fn: () => void) {
  try {
    fn();
    passed++;
  } catch (e) {
    console.error(`FAIL: ${name}`);
    throw e;
  }
}

// ---------------------------------------------------------------------------
// 1. Unit assertions
// ---------------------------------------------------------------------------

check("imperfect indicative (mandabam)", () => {
  assert.deepEqual(
    mapLaslaFeatures(
      feats(
        "Aspect=Imp|InflClass=LatA|Mood=Ind|Number=Sing|Person=1|Tense=Past|VerbForm=Fin|Voice=Act"
      )
    ),
    {
      mood: LatinMood.Indicative,
      tense: LatinTense.Imperfect,
      number: LatinNumber.Singular,
      person: LatinPerson.FIRST,
      voice: LatinVoice.Active,
    }
  );
});

check("finite tense/aspect table", () => {
  const cases: [string, LatinTense][] = [
    ["Tense=Pres|Aspect=Imp", LatinTense.Present],
    ["Tense=Past|Aspect=Imp", LatinTense.Imperfect],
    ["Tense=Fut|Aspect=Imp", LatinTense.Future],
    ["Tense=Past|Aspect=Perf", LatinTense.Perfect],
    ["Tense=Pqp|Aspect=Perf", LatinTense.Pluperfect],
    ["Tense=Fut|Aspect=Perf", LatinTense.FuturePerfect],
  ];
  for (const [raw, expected] of cases) {
    const result = mapLaslaFeatures(feats(`${raw}|VerbForm=Fin|Mood=Ind`));
    assert.equal(result.tense, expected, raw);
  }
});

check("participles by aspect", () => {
  assert.equal(
    mapLaslaFeatures(feats("VerbForm=Part|Aspect=Imp")).tense,
    LatinTense.Present
  );
  assert.equal(
    mapLaslaFeatures(feats("VerbForm=Part|Aspect=Perf")).tense,
    LatinTense.Perfect
  );
  assert.equal(
    mapLaslaFeatures(feats("VerbForm=Part|Aspect=Prosp")).tense,
    LatinTense.Future
  );
});

check("infinitives by aspect", () => {
  const perf = mapLaslaFeatures(feats("VerbForm=Inf|Aspect=Perf|Voice=Act"));
  assert.equal(perf.mood, LatinMood.Infinitive);
  assert.equal(perf.tense, LatinTense.Perfect);
});

check("gerund -> neuter gerundive, no voice/degree", () => {
  assert.deepEqual(
    mapLaslaFeatures(
      feats(
        "Aspect=Prosp|Case=Gen|Degree=Pos|InflClass=LatX|Number=Sing|VerbForm=Ger|Voice=Pass"
      )
    ),
    {
      case: LatinCase.Genitive,
      number: LatinNumber.Singular,
      gender: LatinGender.Neuter,
      mood: LatinMood.Gerundive,
    }
  );
});

check("supine drops case", () => {
  const result = mapLaslaFeatures(
    feats("Aspect=Prosp|Case=Abl|InflClass=LatX|VerbForm=Sup")
  );
  assert.deepEqual(result, { mood: LatinMood.Supine });
});

check("multi-valued gender, Degree=Abs, Number=Plural", () => {
  const result = mapLaslaFeatures(
    feats("Case=Nom|Degree=Abs|Gender=Fem,Masc|Number=Plural")
  );
  assert.deepEqual(result.gender, [LatinGender.Feminine, LatinGender.Masculine]);
  assert.equal(result.degree, LatinDegree.Superlative);
  assert.equal(result.number, LatinNumber.Plural);
});

check("unknown values and keys are errors, incl. prototype keys", () => {
  assert.throws(() => mapLaslaFeatures(feats("Case=Ins")), UnmappedFeatureError);
  assert.throws(
    () => mapLaslaFeatures(feats("Case=__proto__")),
    UnmappedFeatureError
  );
  assert.throws(
    () => mapLaslaFeatures(feats("Tense=Past|Aspect=Perf|VerbForm=Fin")),
    UnmappedFeatureError,
    "finite verb with no Mood"
  );
  assert.throws(() => mapLaslaFeatures(feats("Clitic=Yes")), UnmappedFeatureError);
});

check("compatibility: missing is wildcard, sets must intersect", () => {
  const lasla: WordInflectionData = {
    case: LatinCase.Ablative,
    number: LatinNumber.Singular,
    gender: [LatinGender.Masculine, LatinGender.Neuter],
  };
  // Morceus often lists several cases and omits degree.
  assert.ok(
    isCompatible(lasla, {
      case: [LatinCase.Dative, LatinCase.Ablative],
      number: LatinNumber.Singular,
      gender: LatinGender.Neuter,
    })
  );
  assert.deepEqual(
    conflictingFields(lasla, {
      case: LatinCase.Nominative,
      number: LatinNumber.Singular,
    }),
    ["case"]
  );
  // Positive degree must reject an explicit comparative.
  assert.ok(
    !isCompatible(
      { degree: LatinDegree.Positive },
      { degree: LatinDegree.Comparative }
    )
  );
  assert.ok(isCompatible({ degree: LatinDegree.Positive }, {}));
});

check("adverbs without case require Morceus gender=Adverbial", () => {
  const adv = mapLaslaFeatures(feats("Degree=Abs"), "ADV");
  assert.equal(adv.gender, LatinGender.Adverbial);
  assert.ok(!isCompatible(adv, { case: LatinCase.Vocative, gender: LatinGender.Masculine }));
  assert.ok(isCompatible(adv, { gender: LatinGender.Adverbial, degree: LatinDegree.Superlative }));
  // Indeclinable adverbs (no gender in Morceus) still match.
  assert.ok(isCompatible(adv, {}));
});

check("locative also matches genitive/dative/ablative", () => {
  const loc = mapLaslaFeatures(feats("Case=Loc|Gender=Fem|Number=Sing"));
  assert.ok(isCompatible(loc, { case: LatinCase.Genitive, number: LatinNumber.Singular }));
  assert.ok(isCompatible(loc, { case: [LatinCase.Dative, LatinCase.Ablative] }));
  assert.ok(!isCompatible(loc, { case: LatinCase.Nominative }));
});

check("spelled-out numerals are not passed through", () => {
  const token = { feats: feats("InflClass=Ind|NumType=Card|Number=Plural"), form: "quinque", lemma: "quinque" };
  assert.equal(passThroughReason(token as never), undefined);
  const roman = { feats: feats("NumForm=Roman|NumType=Card"), form: "XX", lemma: "uiginti" };
  assert.equal(passThroughReason(roman as never), "roman-numeral");
});

console.log(`Unit assertions: ${passed} passed.`);

// ---------------------------------------------------------------------------
// 2. Full-corpus sweep
// ---------------------------------------------------------------------------

const tokens = readConllupDir(CICERO_DIR, "Cicero_");
const passThrough = new Map<string, number>();
const errors = new Map<string, { count: number; example: string }>();
let mapped = 0;
for (const token of tokens) {
  const reason = passThroughReason(token);
  if (reason !== undefined) {
    passThrough.set(reason, (passThrough.get(reason) ?? 0) + 1);
    continue;
  }
  try {
    mapLaslaFeatures(token.feats, token.upos);
    mapped++;
  } catch (e) {
    if (!(e instanceof UnmappedFeatureError)) {
      throw e;
    }
    const entry = errors.get(e.message) ?? {
      count: 0,
      example: `${token.form} (${token.lemma}, ${token.upos}) ${token.file}`,
    };
    entry.count++;
    errors.set(e.message, entry);
  }
}
console.log(`\nCorpus sweep over ${tokens.length} tokens:`);
console.log(`  mapped:       ${mapped}`);
for (const [reason, count] of passThrough) {
  console.log(`  pass-through: ${reason} = ${count}`);
}
const errorTotal = [...errors.values()].reduce((a, e) => a + e.count, 0);
console.log(`  unmapped:     ${errorTotal}`);
for (const [message, { count, example }] of [...errors].sort(
  (a, b) => b[1].count - a[1].count
)) {
  console.log(`    ${count}\t${message}\te.g. ${example}`);
}

// ---------------------------------------------------------------------------
// 3. Morceus integration spot-check
// ---------------------------------------------------------------------------

async function morceusCheck() {
  const { MorceusTables } = await import("@/morceus/cruncher_tables");
  const { MorceusCruncher } = await import("@/morceus/crunch");
  const start = performance.now();
  const cruncher = MorceusCruncher.make(MorceusTables.CACHED.get());
  console.log(
    `\nMorceus tables loaded in ${((performance.now() - start) / 1000).toFixed(1)}s`
  );

  // [form, LASLA FEATS]
  // [form, LASLA FEATS, UPOS]
  const samples: [string, string, string?][] = [
    ["mandabam", "Aspect=Imp|Mood=Ind|Number=Sing|Person=1|Tense=Past|VerbForm=Fin|Voice=Act"],
    ["uenit", "Aspect=Imp|Mood=Ind|Number=Sing|Person=3|Tense=Pres|VerbForm=Fin|Voice=Act"],
    ["uenit", "Aspect=Perf|Mood=Ind|Number=Sing|Person=3|Tense=Past|VerbForm=Fin|Voice=Act"],
    ["rosa", "Case=Abl|Gender=Fem|Number=Sing"],
    ["dicta", "Aspect=Perf|Case=Acc|Degree=Pos|Gender=Neut|Number=Plur|VerbForm=Part|Voice=Pass"],
    ["dicendi", "Aspect=Prosp|Case=Gen|Degree=Pos|Number=Sing|VerbForm=Ger|Voice=Pass"],
    ["dictu", "Aspect=Prosp|Case=Abl|VerbForm=Sup"],
    ["loqui", "Aspect=Imp|VerbForm=Inf|Voice=Pass"],
    ["maxime", "Degree=Abs", "ADV"],
    ["Romae", "Case=Loc|Gender=Fem|Number=Sing"],
    ["quinque", "InflClass=Ind|NumType=Card|Number=Plural", "NUM"],
  ];
  for (const [form, raw, upos] of samples) {
    const lasla = mapLaslaFeatures(feats(raw), upos);
    const analyses = cruncher(form);
    const kept: string[] = [];
    const rejected = new Map<string, number>();
    for (const analysis of analyses) {
      for (const inflected of analysis.inflectedForms) {
        for (const data of inflected.inflectionData) {
          const conflicts = conflictingFields(lasla, data.grammaticalData);
          if (conflicts.length === 0) {
            kept.push(`${inflected.form} <${analysis.lemma}>`);
          } else {
            const key = conflicts.join("+");
            rejected.set(key, (rejected.get(key) ?? 0) + 1);
          }
        }
      }
    }
    console.log(
      `  ${form.padEnd(9)} kept: ${[...new Set(kept)].join(", ") || "(none)"}` +
        `   rejected by: ${[...rejected].map(([k, v]) => `${k}×${v}`).join(", ") || "-"}`
    );
  }
}

if (process.argv.includes("--morceus")) {
  morceusCheck();
}
