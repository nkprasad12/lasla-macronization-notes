# LASLA Cicero × Morceus macronization: final report

**Goal.** Use LASLA's lemma and part-of-speech tags, with Morceus as the engine, to give each LASLA token its macronized form. This report maps where that fails. No Morceus code was changed.

**Data.** 80 Cicero files, 478,569 tokens.
- **4,193 tokens are excluded by design:** 3,950 abbreviations, 198 Roman numerals, 29 fragment tokens LASLA left unanalysed, 16 Greek words.
- That leaves **474,376 analysed tokens**.
- I checked the excluded tokens by hand: they are 44 genuine abbreviations and nothing else. One gap: `M'.` (37 tokens) should be excluded but isn't.

## Results

| | Tokens | % of analysed |
|---|---:|---:|
| Exactly one macron reading | 447,470 | **94.3%** |
| … estimated correct (hand audit, 500 common + 100 proper tokens) | | **≈93%** (92.5–94%) |
| Several readings remain | 948 | 0.2% |
| Lemma found, LASLA tags don't fit | 3,308 | 0.7% |
| No usable Morceus lemma | 22,650 | 4.8% |
| **Projection** after allowlisting aliases and ignoring noun gender | ≈466.6k | **≈98.4%** unique |

**The two original questions:**
- **(A) Coverage:** 84% of tokens match a Morceus lemma by name. Another 16% become reachable once LASLA→Morceus aliases are added.
- **(B) Ambiguous lemmata:** only 99 lemmata (5.4k tokens) have homographs whose choice changes the macrons. Voting and LASLA's homonym numbers resolve all but 237 tokens.

## Where it fails (largest first)

1. **Lemma aliases** (≈16.8k tokens, 872 lemmata)
   - LASLA's lemma choices (`ac`→atque, `quod`→qui, `uos`→tu).
   - Spelling variants (`intelligo`).
   - Adverbs and participle-adjectives lemmatised apart from their base word.
   - These **must be curated**: e.g. `ueneo`→venio would give the wrong vēnīre/venīre.
2. **Morceus data gaps** (≈3k tokens)
   - Adverbs that are case forms: `primum`, `solum`, `forte`, … (≈2.4k tokens).
   - Missing proper nouns (274).
   - Unassimilated prefixes (`adsentior`) and shortened perfects (`audisse`).
   - Vocative -ī of -ius names; some pronoun forms; Greek endings (`Socraten`).
3. **Wrong macrons inside the "one reading" set** (about 1%)
   - Interrogative `-ne` always rendered nē (830 tokens); it is short. A mechanical fix via `PartType=Int`.
   - Unmarked hidden quantities: before *ns/nf* (`mens`, `confero`) and before *nct/nx* (`sanctus`, `cunctus`), ≈1k tokens.
   - Poetic `Ītalia` (231 tokens).
   - A few misfires of LASLA's homonym-numbering rule (≈50 tokens).
4. **Policy decisions**
   - Vowels Morceus marks as doubtful quantity (`_^`, 5.3k tokens, mostly short vowels before stop + l/r, as in pătria).
   - LASLA noun and proper-noun gender is sometimes wrong, so it should be ignored for nouns.
   - `idem` is tagged masculine-or-neuter, so both īdem and idem fit (258 tokens).

The full register of items for review is in `latinist_review_register.md`. Step-by-step details are in `step4_lemma_mapping.md`, `step5_buckets.md` and `step6_audit.md`.

## Expert review: time estimate (deliberately conservative)

**Assumptions.**
- The reviewer is a classics graduate student with strong Latin.
- They get pre-filled sheets (lemma, forms, token count, proposed macrons) and check reference works (OLD, L&S, Gaffiot, and Pape–Benseler for names).
- They manage about 5 productive review hours per day.
- The estimates include look-up time. The final row adds overhead for onboarding, questions and re-checks.

| Review item | Example / what the reviewer does | Units | Rate (with look-ups) | Hours |
|---|---|---:|---:|---:|
| Lemma aliases: top 200 (90% of alias tokens) | Confirm LASLA `nec` = Morceus `neque`; `intelligo` = `intellego`; `certe` is the adverb of `certus` | 200 lemmata | 3 min | 10 |
| Lemma aliases: remaining | Same, for rarer ones. Reject bad ones, e.g. `ueneo` ("be sold") ≠ `venio` (vēnīre vs venīre) | 672 lemmata | 3 min | 34 |
| Adverbs that are case forms (quantities, or approve a rule) | Give the quantities for `primum` → prīmum, `forte` → fortĕ, `paulo` → paulō, or approve "use the neuter/ablative form's quantities" | ~60 | 6 min | 6 |
| Missing proper nouns (quantities; often uncertain) | Supply quantities for names Morceus lacks, e.g. `Philodamus`, `Habonius`, `Alfenus`, or mark "unknown" | 274 | 12 min | 55 |
| Missing common words | Add entries Morceus lacks, e.g. `insum` (īnsum), `obsum`, `gratis` (grātīs), `noctu` (noctū) | ~105 | 6 min | 11 |
| Homographs: unresolved, numbering-rule and voting cases | Pick the right homograph: `plaga1` in Cicero is plāga "blow", not plăga "net"; `odio` is odiō, not the rare ōdium | 57 lemmata | 6 min | 6 |
| Several readings within one lemma (`utrum`, `fide`, `oritur`) | Morceus offers both `oritur` and `orītur`: pick the classical prose form | 43 lemmata | 10 min | 7 |
| `idem` īdem/idem, token by token in context | LASLA tags `idem` as masculine-or-neuter: decide from context whether it is īdem (masc.) or idem (neut.) | 258 tokens | 1.5 min | 7 |
| Doubtful-quantity (`_^`) policy, plus the list of lemmata affected | Morceus marks `patria`, `mihi` as "doubtful". Approve "print no macron" (pătria, mihi), and flag true longs such as `Āsia` | 174 lemmata | 3 min | 9 |
| Hidden-quantity rules (ns/nf, nct/nx), plus exceptions and disputed items | Approve "vowel before ns/nf or nct/nx is long" (mēns, cōnferō, sānctus, cūnctus); settle disputed cases such as `strictus`, `cessi` | 90 lemmata + ~5 | 4 min | 8 |
| Morceus paradigm gaps and policies (prefixes, perfects, vocatives, Greek endings, compounds, `Ītalia`, gender) | Confirm: `adsentior` has the same quantities as `assentior`; `audisse` = audīsse; vocative Laelī; `Socratēn`; prose Ĭtalia | ~14 decisions | 1 h | 14 |
| Validation sample of "one reading" output, to confirm my hand audit | Re-check my 600 audited words in context, e.g. confirm `exstinctam` → exstīnctam, `alterius` → alterĭus not alterīus | 600 tokens | 1 min | 10 |
| **Subtotal** | | | | **177** |
| Overhead (+25%): onboarding, questions, re-checks | | | | 44 |
| **Total** | | | | **≈220 h ≈ 9 weeks at 5 h/day** |

**Tiered option.** A first pass that covers most of the token impact would take **≈90 h, about 3.5–4 weeks**. It includes:
- the top-200 aliases;
- adverbs that are case forms;
- hidden quantity and doubtful-quantity policy;
- homographs;
- paradigm gaps and policies;
- the validation sample.

The long tail (remaining aliases, proper nouns, rare words) can follow later. It is mostly low-frequency, but the proper nouns are the slowest part per item.
