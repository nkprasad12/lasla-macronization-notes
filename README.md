# Macronizing LASLA with Morceus

LASLA tags every word of Cicero with a lemma and a morphological analysis.
[Morceus](https://github.com/nkprasad12/morcus-net) generates macronized forms
from a lemma and an analysis. This investigation asks: if we put the two
together, how many words get exactly one macronized form, how often is it right,
and what needs review by a skilled Latinist?

**Start with [`reports/final_report.md`](reports/final_report.md).** In short:
94.3% of the 474,376 analysed tokens get exactly one reading, and an estimated
93% are correct.

## Method

1. **Parse LASLA** (`conllup.ts`). 80 Cicero files, 478,569 tokens.
2. **Set aside tokens that need no macrons**: abbreviations, Roman numerals,
   Greek, and fragments LASLA left unanalysed (4,193 tokens). Counted, so
   nothing is dropped silently.
3. **Translate the tags** (`lasla_features.ts`). LASLA's features become Morceus
   features. The header comment lists the places where the two disagree, such as
   gerunds, supines and tense. Locatives may match a genitive, dative or ablative.
4. **Match lemmata** (`lemma_map.ts`, `lemma_crunch.ts`). A LASLA lexeme is
   (lemma, homonym number, part of speech). It is matched by normalized name to
   Morceus lemmata. When several match and the choice changes the macrons, narrow
   by, in order:
   - capitalization and part of speech;
   - voting: the Morceus lemma that explains the most tokens of the lexeme;
   - LASLA's numbering, which usually puts the short vowel before the long one.
5. **Bucket every token** (`buckets.ts`). Analyse the form with Morceus, keep the
   analyses that fit both the lemma and the tags, and count distinct macronized
   forms (breves are ignored):

   | Bucket | Meaning |
   |---|---|
   | 1 | exactly one form |
   | 2 | several forms remain |
   | 3 | the lemma matches, but no analysis fits LASLA's tags |
   | 4 | no matching Morceus lemma produces the form |
   | P | set aside in step 2 |

6. **Audit by hand** (`audit.ts`, `audit2_pick.ts`). Read random samples in
   context, because one reading is not necessarily the right one. The audit was
   done by an AI agent, not a Latinist.

## Setup

You need a [morcus-net](https://github.com/nkprasad12/morcus-net) checkout with
`npm install` done and a `.env` file at its root (an empty one is enough). The
Morceus data is already in that repo.

```bash
./download.sh                          # LASLA data and reference PDFs (~190 MB)
export MORCUS_NET=~/path/to/morcus-net # defaults to ../morcus-net
```

## Running

Each script takes about 10 to 35 seconds. Output goes to `out/`, which is
gitignored.

```bash
./run.sh lemma_map.ts                                 # step 4: match by name
./run.sh lemma_crunch.ts > out/lemma_crunch.txt       # step 4: match by form
SAMPLES=100 ./run.sh buckets.ts > out/buckets.txt     # step 5
./run.sh audit.ts > out/audit.txt                     # step 6: samples in context
./run.sh audit.ts 1/direct                            # ... one category only

# The 400-word follow-up audit (run the SAMPLES=100 step first)
SAMPLES=450 SEED=777 OUT=out_audit2 ./run.sh buckets.ts > /dev/null
./run.sh audit2_pick.ts > out_audit2/direct_400.txt
```

Helpers: `crunch_words.ts <word>...` prints every Morceus analysis of a word,
`check_features.ts [--morceus]` tests the tag translation, and
`check_hidden_quantity.ts` spot-checks long vowels in heavy syllables.

The reports describe Morceus as of September 2026 (morcus-net `2d2536a4`). Later
versions give slightly different counts: in December 2026 (`a511a264`), 447,525
tokens had exactly one reading, against 447,470 in the reports.

The lists of audited words are not in this repo (see the license note below), but
the findings are in [`reports/step6_audit.md`](reports/step6_audit.md). To
recreate the exact lists, run the commands above with morcus-net at `2d2536a4`;
other versions may draw different samples.

## Not done yet

- **`-ne`**: the question particle comes out as nē (830 tokens). Use
  `PartType=Int` to force ne.
- **Numbering rule**: only compare homonyms with the same part of speech.
- **Unnumbered homographs**: prefer Morceus `#1` (fixes `odium`).
- **Adverbs**: LASLA adverbs must not match analyses with a mood or case.
- **`M'.`**: treat as an abbreviation (37 tokens).
- **Gender**: ignore LASLA's gender for nouns; it is sometimes wrong.
- **Allowlists and expert review**: see
  [`reports/latinist_review_register.md`](reports/latinist_review_register.md).

## Data license

The LASLA corpus ([CIRCSE/LASLA v1.0.1](https://doi.org/10.5281/zenodo.8370759))
is CC BY-NC-SA 4.0. The data and the generated output, which quotes it, are kept
out of this repo.
