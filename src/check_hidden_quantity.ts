/**
 * Does Morceus mark hidden-quantity long vowels? Spot-check a few forms whose
 * vowel length is not in doubt (long vowel in a heavy syllable), plus some
 * controls that should stay short.
 *
 *   npm run tsnp <this file>
 */

import { MorceusTables } from "@/morceus/cruncher_tables";
import { MorceusCruncher } from "@/morceus/crunch";

const cruncher = MorceusCruncher.make(MorceusTables.CACHED.get());

// [form, expected long-marked rendering, note]
const SAMPLES: [string, string, string][] = [
  ["actus", "āctus", "Lachmann: ago"],
  ["lectus", "lēctus", "Lachmann: lego (participle)"],
  ["rexit", "rēxit", "rego perfect"],
  ["consul", "cōnsul", "vowel before ns"],
  ["infero", "īnferō", "vowel before nf"],
  ["mensis", "mēnsis", "vowel before ns"],
  ["dictus", "dictus", "control: short (root *deik-, voiceless)"],
  ["factus", "factus", "control: short (facio, voiceless)"],
];

for (const [form, expected, note] of SAMPLES) {
  const renderings = new Set<string>();
  for (const analysis of cruncher(form)) {
    for (const inflected of analysis.inflectedForms) {
      // Keep macra only (drop explicit breves, as in the final product).
      const longsOnly = inflected.form
        .replaceAll("^", "")
        .replace(/([aeiouy])_/gi, (_, v: string) => `${v}\u0304`)
        .normalize("NFC");
      renderings.add(`${longsOnly} <${analysis.lemma}>`);
    }
  }
  const ok = [...renderings].some((r) => r.startsWith(expected + " "));
  console.log(
    `${ok ? "OK  " : "MISS"} ${form.padEnd(8)} want ${expected.padEnd(8)} got: ${
      [...renderings].join(", ") || "(no analysis)"
    }   (${note})`
  );
}
