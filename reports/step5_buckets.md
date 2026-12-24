# Step 5: token buckets (Cicero, LASLA v1.0.1)

- Script: `src/buckets.ts`
- Full output: `out/buckets.txt`
- Seeded samples for Step 6: `out/bucket_samples.json`

## Headline

| Bucket | Tokens | % of all | % of analysed | Proper-noun tokens |
|---|---:|---:|---:|---:|
| **1: one macron reading** | 447,470 | 93.50% | **94.33%** | 15,787 |
| 2: still ambiguous | 948 | 0.20% | 0.20% | 27 |
| 3: lemma found, LASLA tags don't fit | 3,308 | 0.69% | 0.70% | 455 |
| 4: no usable lemma (strict, no aliases) | 22,650 | 4.73% | 4.77% | 1,922 |
| P: pass-through | 4,193 | 0.88% | n/a | n/a |
| **Total** | **478,569** | | 474,376 analysed | |

**Excluded-token check.** The pass-through tokens break down as abbreviations 3,950, Roman numerals 198, unanalysed 29 and foreign 16, for 4,193 in total. That matches the Step 3 count exactly: 478,569 = 474,376 + 4,193.

**How bucket 1 was reached:** 444,076 tokens directly, 1,058 by lexeme voting, and 2,336 by LASLA's short-first numbering rule.

**Projection.** Two changes would lift bucket 1 to about **466.6k tokens (98.4% of analysed)**:
- **Allowlisting the aliases** (18,750 tokens) puts 18,544 of them into bucket 1.
- **Ignoring noun gender** (608 bucket-3 tokens with a gender conflict) puts 602 of them into bucket 1.

> [!WARNING]
> "Bucket 1" means *unique*, not *verified correct*. Step 6 checks this. In addition, 5,324 bucket-1 tokens contain a vowel that Morceus marks as doubtful quantity (`_^`); see below.

## Rule changes made while building this step

These were fixes to my matching logic, not changes to Morceus. Together they cut bucket 2 from 1,686 to 948 tokens.

1. **Adverb analyses only match LASLA adverbs.** For example, `audītē` had been counted as a reading of the imperative `audite`.
2. **Prefer specific analyses within a lemma.** Where LASLA gives a case (or mood) and a lemma has an analysis that also gives one, I drop that lemma's untagged indeclinable entries. For example, the adverb `hīc` no longer competes with the pronoun `hic` (nominative masculine).
3. **Two tagging-convention differences between LASLA and Morceus:**
   - `fio`: LASLA tags it active, Morceus passive (574 tokens).
   - `fore`: LASLA tags it as a present infinitive, Morceus as a future one (179 tokens).
4. **Rendering comparison.** Morceus's diaeresis marker `+` is ignored (Pompeius: `Pompe_i+o_` = `Pompe_io_`). `_^` is kept as a separate "doubtful" marker instead of being read as long.

## Bucket 2: still ambiguous (948)

| Cause | Tokens | Main examples |
|---|---:|---|
| Morceus gives several readings for the same analysis | 419 | `utrum` ŭtrum/ū̆trum (195); `fide` fide/fidē (102); `uenierat` uēnīerat/uēnierat (29); `nauarchorum` nā-/na- (19); `duplex`, `supra` (doubtful ū̆); `oritur`/`moritur` orītur vs oritur |
| LASLA tags too vague | 289 | `idem` tagged `Gender=Masc,Neut`, so both īdem and idem fit (258); Greek proper nouns (`Orestem`, `Xerxem`: -ēm vs -em) |
| Lemma choice | 240 | Rare dictionary homographs: `odium#2` (159), `pristinus#2` (38), `mora#4` (33), plus `quadruplator`, `quadratus` vs `Quadratus` |

## Bucket 3: lemma found, LASLA tags don't fit (3,308)

Grouped by the fields that conflict:

| Conflict | Tokens | What's behind it |
|---|---:|---|
| gender | 1,357 | **Adverbs that are case forms** where the name matched (`solum` 490, `nimium` 63, `uerum` 60, `qui` 79, `mane` 13). **LASLA noun-gender errors** (`soror` Masc, `poeta` Fem, `senex`, `maiestas`, `crux`, `iugerum`, `Murena`): ignoring noun gender recovers 602 of 608 noun tokens. Superlatives in -errimus (`acerrimi`, `celeberrimos`) |
| case | 996 | **Morceus gaps:** `iis` has no ablative (173); pronoun forms `qua`, `aliqua`, `cuiquam`, `qui`; `duo` (64); **no vocative for 3rd-declension names** (`Caesar` 53, `Laterensis`); **no vocative -ī for -ius names** (`Aquili`, `Laeli`, `Fanni`, `Naeui`, `Cassi`, `Domiti`; corrected in Step 6: these are vocatives, not genitives); `pari` |
| number | 649 | `quis` tagged `quae` feminine singular and `qui` (Morceus's `quis` lacks these; its `qui` has them with the same macrons) (544); `idem` plural |
| degree | 48 | `deterrimus` under `deterior`, and similar |
| other verbal | ~70 | Scattered cases; still to be characterised |

## Bucket 4: no usable lemma (22,650)

| Sub-category | Tokens | Nature |
|---|---:|---|
| No name match, alias available | 15,214 | Needs an allowlist (see register §1): `ac`, `uos`, `quod`, `nec`, `intelligo`, `certe`, … |
| Name matched, form found only under another lemma (alias available) | 3,536 | Suppletive and variant forms: `maxime`→magis (376), `minime`/`optime`, `adfuisti`→adsum (264), `quam` under quis (241), `decumis`, superlatives of participle-adjectives (`ornatissimam`, `sanctissimi`) |
| No name match, form known but tags don't fit | 1,797 | **Adverbs that are case forms** (`primum` 414, `forte`, `facile`, `tantum`, `paulo`, `multum`, `repente`, `prius`, `iure`, `minus`, `gratis`, `noctu`, `natu`) |
| Name matched, form known but tags don't fit | 315 | `minus`→parum (257), and small cases |
| No name match, form unknown | 1,005 | Proper nouns missing from Morceus (most of it); `insum`/`obsum` (89); `Xuiri` (78) |
| Name matched, form not generated | 783 | Several patterns, below |

Patterns in the last row (form not generated):
- **Syncopated perfects:** `audisse` (138), `quaesisse`, `concupisse`.
- **Unassimilated prefix spellings:** `adsentior`, `inlustras`, `adripui`, `conlaudandam`, `adprobauerunt`, `inruerit`, `adligatos`, …
- **Spelling variants:** `facinerosi`, `peruolgatus`, `Ptolomaeum`, `myrmillone`.
- **`M'.`** (Manius, 37): an abbreviation that LASLA doesn't flag `Abbr=Yes`, so it escaped pass-through.

## Locatives (508)

- **477 are in bucket 1**, via the genitive/dative/ablative match.
- 18 have an alias available (bucket 4), 4 are in bucket 3, and 9 have forms Morceus doesn't know or tags that don't fit.

## Doubtful-quantity vowels (`_^`) in bucket 1: 5,324 tokens

These are mostly vowels before a stop plus liquid (`pă-tria`, `să-crum`, `lŭ-crum`, `celĕbro`) and the final -i of `mihi`, `tibi`, `sibi`, `ubi`, `ibi`. Morceus marks them as *metrically variable*, but the vowel itself is short. A few are genuinely doubtful vowels (`Āsia`, `Apronius`). Treating `_^` as "no macron" gets almost all of these right, but it is a policy decision for a Latinist (added to the register).
