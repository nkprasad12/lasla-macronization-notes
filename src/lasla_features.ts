/**
 * Maps LASLA (UD-style) FEATS onto Morceus `WordInflectionData`, and decides
 * whether a Morceus analysis is compatible with a LASLA annotation.
 *
 * Design decisions (see the investigation notes for the evidence):
 *
 * - Tense is split across two keys in LASLA: `Tense` + `Aspect`.
 *     Pres+Imp -> Present      Past+Imp -> Imperfect   Fut+Imp  -> Future
 *     Past+Perf -> Perfect     Pqp+Perf -> Pluperfect  Fut+Perf -> FuturePerfect
 *   Non-finite forms carry only `Aspect`:
 *     Part: Imp -> Present, Perf -> Perfect, Prosp -> Future
 *     Inf:  Imp -> Present, Perf -> Perfect
 * - Gerunds (`VerbForm=Ger`): Morceus has no gerund mood; gerunds are generated
 *   as neuter singular gerundives. We map to Gerundive + Neuter and drop the
 *   (always `Pass`) voice LASLA assigns.
 * - Gerundives: Morceus has no voice/tense for them, so both are dropped.
 * - Supines: Morceus tags `-um` as `nom` while LASLA tags it `Acc`, so case is
 *   dropped for supines. The two supines differ in spelling, so this cannot
 *   create false ambiguity.
 * - `Degree=Abs` is LASLA's superlative (maxime, optimi, summa, ...).
 * - `Number=Plural` (570 cardinal numerals) is a variant spelling of `Plur`.
 * - Multi-valued genders (`Fem,Masc`) become arrays.
 * - `Case=Loc` also matches Gen/Dat/Abl, since Morceus rarely generates
 *   locatives and the locative always shares a spelling (and quantities) with
 *   one of those. `isLocative` keeps these tokens reportable separately.
 *
 * Compatibility is field-wise: a field missing on either side is a wildcard;
 * otherwise the two value sets must intersect.
 */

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
import type { LaslaToken } from "./conllup";

/** FEATS keys that carry no information relevant to choosing a form. */
const IGNORED_KEYS = new Set([
  "InflClass",
  "InflClass[nominal]",
  "NumType",
  "NumForm",
  "PronType",
  "Poss",
  "Reflex",
  "Person[psor]",
  "Number[psor]",
  "Polarity",
  "PartType",
  "AdpType",
  "ConjType",
  "Variant",
  "Abbr",
  "Foreign",
]);

/** Keys we understand. Anything else is an error, so nothing is silently lost. */
const HANDLED_KEYS = new Set([
  "Case",
  "Number",
  "Gender",
  "Person",
  "Voice",
  "Degree",
  "Mood",
  "Tense",
  "Aspect",
  "VerbForm",
]);

const CASES: Record<string, LatinCase> = {
  Nom: LatinCase.Nominative,
  Acc: LatinCase.Accusative,
  Dat: LatinCase.Dative,
  Gen: LatinCase.Genitive,
  Abl: LatinCase.Ablative,
  Voc: LatinCase.Vocative,
  Loc: LatinCase.Locative,
};
const NUMBERS: Record<string, LatinNumber> = {
  Sing: LatinNumber.Singular,
  Plur: LatinNumber.Plural,
  Plural: LatinNumber.Plural,
};
const GENDERS: Record<string, LatinGender> = {
  Masc: LatinGender.Masculine,
  Fem: LatinGender.Feminine,
  Neut: LatinGender.Neuter,
};
const PERSONS: Record<string, LatinPerson> = {
  "1": LatinPerson.FIRST,
  "2": LatinPerson.SECOND,
  "3": LatinPerson.THIRD,
};
const VOICES: Record<string, LatinVoice> = {
  Act: LatinVoice.Active,
  Pass: LatinVoice.Passive,
};
const DEGREES: Record<string, LatinDegree> = {
  Pos: LatinDegree.Positive,
  Cmp: LatinDegree.Comparative,
  Abs: LatinDegree.Superlative,
};
const MOODS: Record<string, LatinMood> = {
  Ind: LatinMood.Indicative,
  Sub: LatinMood.Subjunctive,
  Imp: LatinMood.Imperative,
};
const FINITE_TENSES: Record<string, LatinTense> = {
  "Pres+Imp": LatinTense.Present,
  "Past+Imp": LatinTense.Imperfect,
  "Fut+Imp": LatinTense.Future,
  "Past+Perf": LatinTense.Perfect,
  "Pqp+Perf": LatinTense.Pluperfect,
  "Fut+Perf": LatinTense.FuturePerfect,
};
const PARTICIPLE_TENSES: Record<string, LatinTense> = {
  Imp: LatinTense.Present,
  Perf: LatinTense.Perfect,
  Prosp: LatinTense.Future,
};
const INFINITIVE_TENSES: Record<string, LatinTense> = {
  Imp: LatinTense.Present,
  Perf: LatinTense.Perfect,
};

export class UnmappedFeatureError extends Error {}

function lookup<T>(table: Record<string, T>, key: string, value: string): T {
  // Own-property check: never resolve `__proto__`, `constructor`, etc.
  if (!Object.prototype.hasOwnProperty.call(table, value)) {
    throw new UnmappedFeatureError(`Unmapped ${key}=${value}`);
  }
  return table[value];
}

export function mapLaslaFeatures(
  feats: ReadonlyMap<string, string>,
  upos?: string
): WordInflectionData {
  for (const key of feats.keys()) {
    if (!HANDLED_KEYS.has(key) && !IGNORED_KEYS.has(key)) {
      throw new UnmappedFeatureError(`Unknown FEATS key: ${key}`);
    }
  }
  const result: WordInflectionData = {};
  // LASLA adverbs carry only Degree. Without a constraint, Morceus adjective
  // forms that happen to be homographs (e.g. vocative `maxime`) look
  // compatible. Morceus tags adjective-derived adverbs with gender=Adverbial;
  // plain indeclinable adverbs have no gender and still match (wildcard).
  if (upos === "ADV" && !feats.has("Case")) {
    result.gender = LatinGender.Adverbial;
  }

  const caseValue = feats.get("Case");
  if (caseValue !== undefined) {
    const mappedCase = lookup(CASES, "Case", caseValue);
    // Morceus generally has no locative analyses. A locative is always spelled
    // like the genitive, dative or ablative of the same word, with the same
    // vowel quantities, so let it match those. Callers use `isLocative` to keep
    // these tokens countable as a separate category.
    result.case =
      mappedCase === LatinCase.Locative
        ? [
            LatinCase.Locative,
            LatinCase.Genitive,
            LatinCase.Dative,
            LatinCase.Ablative,
          ]
        : mappedCase;
  }
  const numberValue = feats.get("Number");
  if (numberValue !== undefined) {
    result.number = lookup(NUMBERS, "Number", numberValue);
  }
  const genderValue = feats.get("Gender");
  if (genderValue !== undefined) {
    const genders = genderValue
      .split(",")
      .map((g) => lookup(GENDERS, "Gender", g));
    result.gender = genders.length === 1 ? genders[0] : genders;
  }
  const personValue = feats.get("Person");
  if (personValue !== undefined) {
    result.person = lookup(PERSONS, "Person", personValue);
  }
  const voiceValue = feats.get("Voice");
  if (voiceValue !== undefined) {
    result.voice = lookup(VOICES, "Voice", voiceValue);
  }
  const degreeValue = feats.get("Degree");
  if (degreeValue !== undefined) {
    result.degree = lookup(DEGREES, "Degree", degreeValue);
  }

  const verbForm = feats.get("VerbForm");
  const tense = feats.get("Tense");
  const aspect = feats.get("Aspect");
  const mood = feats.get("Mood");
  switch (verbForm) {
    case undefined:
      if (tense !== undefined || aspect !== undefined || mood !== undefined) {
        throw new UnmappedFeatureError(
          `Verbal features without VerbForm: ${[...feats].join("|")}`
        );
      }
      break;
    case "Fin":
      result.mood = lookup(MOODS, "Mood", mood ?? "<missing>");
      result.tense = lookup(
        FINITE_TENSES,
        "Tense+Aspect",
        `${tense ?? "?"}+${aspect ?? "?"}`
      );
      break;
    case "Part":
      result.mood = LatinMood.Participle;
      result.tense = lookup(
        PARTICIPLE_TENSES,
        "Part Aspect",
        aspect ?? "<missing>"
      );
      break;
    case "Inf":
      result.mood = LatinMood.Infinitive;
      result.tense = lookup(
        INFINITIVE_TENSES,
        "Inf Aspect",
        aspect ?? "<missing>"
      );
      break;
    case "Gdv":
      result.mood = LatinMood.Gerundive;
      delete result.voice;
      delete result.degree;
      break;
    case "Ger":
      result.mood = LatinMood.Gerundive;
      result.gender = LatinGender.Neuter;
      delete result.voice;
      delete result.degree;
      break;
    case "Sup":
      result.mood = LatinMood.Supine;
      delete result.case;
      break;
    default:
      throw new UnmappedFeatureError(`Unmapped VerbForm=${verbForm}`);
  }
  return result;
}

function asArray<T>(value: T | T[] | undefined): T[] | undefined {
  if (value === undefined) {
    return undefined;
  }
  return Array.isArray(value) ? value : [value];
}

function fieldCompatible<T>(
  lasla: T | T[] | undefined,
  morceus: T | T[] | undefined
): boolean {
  const first = asArray(lasla);
  const second = asArray(morceus);
  if (first === undefined || second === undefined) {
    return true;
  }
  return first.some((x) => second.includes(x));
}

export type Field = keyof WordInflectionData;
export const FIELDS: Field[] = [
  "case",
  "number",
  "gender",
  "person",
  "voice",
  "mood",
  "tense",
  "degree",
];

/** Returns the fields on which the two analyses conflict (empty = compatible). */
export function conflictingFields(
  lasla: WordInflectionData,
  morceus: WordInflectionData
): Field[] {
  return FIELDS.filter((f) => !fieldCompatible(lasla[f], morceus[f]));
}

export function isCompatible(
  lasla: WordInflectionData,
  morceus: WordInflectionData
): boolean {
  return conflictingFields(lasla, morceus).length === 0;
}

/** True if LASLA tags the token as locative (tracked as its own category). */
export function isLocative(token: LaslaToken): boolean {
  return token.feats.get("Case") === "Loc";
}

export type PassThroughReason =
  | "abbreviation"
  | "foreign"
  | "roman-numeral"
  | "unanalysed";

/**
 * Tokens that don't need macronization. Spelled-out numerals (quinque, decem)
 * are *not* passed through: they are ordinary Latin words with vowel quantities.
 */
export function passThroughReason(
  token: LaslaToken
): PassThroughReason | undefined {
  if (token.feats.get("Abbr") === "Yes") {
    return "abbreviation";
  }
  if (token.feats.get("Foreign") === "Yes" || /[\u0370-\u03ff\u1f00-\u1fff]/.test(token.form)) {
    return "foreign";
  }
  if (token.feats.get("NumForm") === "Roman") {
    return "roman-numeral";
  }
  if (token.lemma === "_") {
    return "unanalysed";
  }
  return undefined;
}
