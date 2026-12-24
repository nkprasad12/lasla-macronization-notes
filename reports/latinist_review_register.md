# Latinist review register (allowlists and Morceus additions)

This is a running list of places where the LASLA → Morceus pipeline needs human judgement. Each row is sized from the Step 4 Cicero run (474,376 tokens) and gives the question to put to a Latinist.

It is **not implemented yet**. For every area, the scripts can produce a pre-filled candidate sheet (LASLA lemma, forms, token count, the macron readings Morceus proposes), so the reviewer confirms or corrects rather than writing from scratch.

Fix types:
- **AL**: LASLA→Morceus alias allowlist
- **MD**: add to or fix Morceus data
- **RULE**: a general policy, decided once
- **UP**: report upstream to LASLA

## 1. Lemma aliases: no name match, but Morceus analyses the form under another lemma

**Total: 800 lemmata, 15,768 tokens.**

| # | Sub-area | Size (types / tokens) | Examples | Fix | Question for the Latinist |
|---|---|---|---|---|---|
| 1a | LASLA lemmatisation conventions | ~15 / ~7.5k (CCONJ, SCONJ, PRON, a few VERB) | `ac`→atque, `nec`→neque, `quod`→qui, `uos`→tu (and `uester`), `inquio`→inquam | AL | Confirm each alias. The list is short but covers many tokens. |
| 1b | Spelling variants | many / ~1–2k | `intelligo`/intellego, `negligo`/neglego, `adolescens`/adulescens, `numus`/nummus, `cotidie`/cottidie, `teter`/taeter, `recupero`/recipero, `assum`/adsum | AL (can be auto-proposed) | Spot-check only. Confirm the variant spelling has the same quantities. |
| 1c | Substantivised adjectives and participial adjectives | ADJ 205 / 2,153 and NOUN 119 / 1,912 (mixed with 1b) | `ceteri`→ceterus, `boni`→bonus, `propinqui`, `comitia`→comitium; `perditus`→perdo, `iratus`→irascor, `praestans`→praesto, `meritus`→mereo, `contentus`→contendo **or** contineo | RULE and AL | Policy: is taking the quantities from the verb's participle always safe? Review cases where the verb is ambiguous (`contentus`: contendo vs contineo). |
| 1d | Adverbs lemmatised separately from their adjective | ADV 262 / 3,514 | `certe`→certus, `longe`, `recte`, `sane`, `publice`, `plane`, `male`; `facile`→facilis (154 tokens unanalysed) | RULE | Policy: map an adverb to its adjective and rely on Morceus's adverb forms. **Flag:** neuter-accusative adverbs (`facile` with short -e, `multum`, `potius`) vs adverbs in long -ē: confirm Morceus gives the right one. |
| 1e | Proper-noun aliases | 145 / 1,061 | `sylla`→Sulla, `quirites`→Quiris, `clodius`→Claudius (?) | AL | Is the alias the same name? `Clodius` vs `Claudius` is a separate form. Check the macrons match the LASLA spelling. |

## 2. Adverbs that are really case forms of another word, with no Morceus adverb reading

**Total: about 60 lemmata, about 2.4k tokens.** This is the largest group of unanalysed common words.

- **Examples:** `solum` 490, `primum` 414, `forte` 151, `tantum` 132 (plus 26), `paulo` 132, `multum` 124, `repente` 90, `potius` 80, `prius` 79, `nimium` 63, `iure` 61, `minus` 53, `gratis` 31, `natu` 26, `tanto` 21, `noctu` 20, `ecquid`, `nihilo`.
- **Fix: MD (preferred) or AL.** Adding them to Morceus as indeclinable entries helps every Morceus user. An allowlist only helps this pipeline.
- **Question for the Latinist:** give the quantity of each form (sōlum, prīmum, fortĕ, paulō, repentĕ, iūre, grātīs, noctū, nātū, …). Also decide whether a general rule is acceptable instead: "a LASLA adverb with no Morceus adverb reading takes the neuter accusative/ablative singular of the related word."

## 3. Missing from Morceus entirely

| Sub-area | Size | Examples | Fix | Question |
|---|---|---|---|---|
| Proper nouns | 274 lemmata / 704 tokens | Alfenus, Vulcatius, Philodamus, Habonius, Aurius, Agyrinenses, Halaesini, Asuvius, Panurgus, Aeschrio | MD | Quantities for each name. These are often uncertain, so the reviewer should be able to answer "unknown / leave unmarked". |
| Common words | ~60 lemmata / ~300 tokens | `insum`, `obsum`, `basis`, `diiunctus`, `uillicus`; LASLA writes `Xuiri` for decemviri | MD (or AL for the LASLA notation) | Confirm the entries and their quantities. |

## 4. Choosing between homographs

| Sub-area | Size | Examples | Fix | Question |
|---|---|---|---|---|
| No signal decides | 237 tokens / 6 lemmata | `odium#2` (ōdium), `pristinus#2`, `mora#4`, `quadruplator`, `meum`, `morosus` | AL or a deny-list of rare dictionary homographs | Confirm the rare homograph can be ignored for Cicero-era prose. |
| Decided only by LASLA's numbering rule (homonym 1 = short vowel) | ~2.3k tokens | `populus1` (1,527 tokens), `leuis1`, `accido1`, `parens1`, `incido1`, `rapina1` | RULE, then spot-check | The rule is 93% consistent with voting and every disagreement I found was an exception to it (`os1` = ōs). Check a sample. |
| Decided by voting with no LASLA homonym number | e.g. `totus` (555 tokens) | tōtus vs tŏtus | RULE, then spot-check | Confirm the voting winner is the common word. |

## 5. Upstream LASLA tagging problems

| Issue | Size | Fix | Note |
|---|---|---|---|
| Wrong noun gender: `soror` Masc, `poeta` Fem, `senex`, `maiestas`, `crux`, `iugerum`, `Murena`, `agricola`, `supplex`, … | 608 bucket-3 tokens | UP; locally, **RULE: ignore gender for nouns** (recovers 602) | Gender never changes macrons within one noun lemma. Confirm the rule is safe. |
| `M'.` (Manius) not flagged `Abbr=Yes` | 37 tokens | Local pass-through rule | No Latinist input needed. |
| `idem` tagged `Case=Nom\|Gender=Masc,Neut`, which allows both īdem and idem | 258 tokens | Needs context, or a Latinist picks per token | Genuinely underspecified in LASLA. |

## 6. Gaps in Morceus forms and data (found in Step 5)

| # | Gap | Size | Examples | Fix | Question |
|---|---|---|---|---|---|
| 6a | **Unassimilated prefix spellings** not generated | many verbs, ~several hundred tokens | `adsentior`, `inlustras`, `adripui`, `conlaudandam`, `adprobauerunt`, `inruerit`, `adligatos` | MD (general rule) | Confirm quantities match the assimilated form (they should). |
| 6b | **Syncopated perfects** not generated | ~200 | `audisse` 138, `quaesisse`, `concupisse` | MD (general rule) | Confirm quantities (audīsse, quaesīsse). |
| 6c | **Vocative -ī of -ius names** missing (Morceus only has the genitive -ī) | ~150 | `Laeli`, `Fanni`, `Cassi`, `Domiti`, `Aquili`, `Gelli`, `Caecili` | MD | None; standard form (Laelī). |
| 6d | **Vocative missing for some 3rd-declension names** | ~80 | `Caesar`, `Laterensis`, `Verres` | MD | None. |
| 6e | **Pronoun forms missing** | ~900 | `iis` ablative (173), `quis` → fem. sg. `quae` / `qui` (544), `qua`, `aliqua`, `cuiquam`, `duo` | MD | Mostly mechanical, but a Latinist should confirm the paradigm entries. |
| 6f | **Several readings within one lemma** | 419 | `utrum` ŭ/ū̆ (195), `fide` fidē/fide (102), `uenierat`, `nauarchorum`, `oritur`/`orītur`, `moritur`/`morītur` | MD, or Latinist picks | Which reading is right for classical prose? |
| 6g | Spelling variants not generated | small | `facinerosi`, `peruolgatus`, `Uolcacius`, `Ptolomaeum`, `myrmillone` | AL or MD | Spot-check. |
| 6h | Superlatives in -errimus conflict on gender or case | ~30 | `acerrimi`, `celeberrimos` | Investigate (possible Morceus tagging bug) | None until diagnosed. |

## 7. Policy: vowels marked "doubtful" (`_^`)

- **Size:** 5,324 bucket-1 tokens.
- **Examples:** `pă-tria`, `să-crum`, `lŭ-crum`, `celĕbro` (before stop + liquid); final -i of `mihi`, `tibi`, `sibi`, `ubi`, `ibi`.
- **Fix: RULE.** Morceus marks these as metrically variable, but the vowel itself is short. Proposed rule: never print a macron for `_^`.
- **Question for the Latinist:**
  - Is the rule acceptable?
  - Review the few genuinely doubtful vowels, such as `Āsia` and `Apronius`, which would lose a long mark.

## 8. Found in the Step 6 audit

| # | Item | Size | Examples | Fix | Question for the Latinist |
|---|---|---|---|---|---|
| 8a | **Hidden quantity before ns/nf** not marked | 493 bucket-1 tokens | `mens`, `gens`, `praesens`, `vehemens`, `confero`, `mansit` | MD (rule: always long) | Confirm the rule has no exceptions we care about. |
| 8b | **Hidden quantity before nct/nx** not marked | 493 bucket-1 tokens (79% of such tokens) | `cunctus`, `sanctus`, `coniunctio`, `exstinctus`, `iunxit`, `punctum` | MD (rule, or per stem) | Confirm the rule, and list any exceptions. |
| 8c | Other disputed hidden quantities | a few | `strictus` (strīctus?), `cessī`/`discessit` (cēssī?), `Sestius` (Sēstius?), `Cimon`, `Staienus` | MD | Rule per item. |
| 8d | **Poetic quantity used in prose**: `Ītalia` | 231 tokens | Ĭtalia in prose | MD | Confirm the prose form; are there other poetic lengthenings like this? |
| 8e | **Exceptions to short-first** (LASLA numbering doesn't follow the short-before-long rule) | ~27 tokens | `plaga1` = plāga "blow"; `specula1` probably spēcula | AL | Confirm; scan the other short-first lexemes (32 in total, listed in `out/buckets.txt`). |
| 8f | **Dangerous aliases** | e.g. `ueneo`→venio (vēnīre vs venīre) | | AL review | Every alias must be checked; don't accept them automatically. |
| 8g | Greek declension forms | not yet counted | `Socraten`, `Euripiden`, `Phalarin`, `Charybdin`, `Serapim` | MD | Quantities of the Greek endings (-ēn, -in, -im). |
| 8h | Compounds written as one word | not yet counted | `republica`, `huiusmodi`, `unaquaque`, `quidlibet` | MD or a splitting rule | None (quantities follow the parts). |

Pipeline-only fixes (no Latinist needed):
- apply short-first only among same-UPOS homonyms (`cedo2`, `malum3` INTJ);
- ADV must not match analyses with mood or case;
- pass through `M'.`;
- ignore gender for NOUN and PROPN.
