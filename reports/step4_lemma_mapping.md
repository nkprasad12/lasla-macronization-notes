# Step 4: LASLA lemma → Morceus lemma mapping (Cicero)

Scripts: `src/lemma_map.ts` (name matching), `src/lemma_crunch.ts` (checks each form with the cruncher and tests the disambiguation signals), `src/crunch_words.ts` (debug helper). The full output is in `out/lemma_crunch.txt` and `lemma_map_crunch.json`.

Scope: 474,376 tokens after pass-through exclusions (abbreviations 3,950, Roman numerals 198, unanalysed 29, foreign 16; 4,193 in total).

## 0. Bug found along the way

`MorceusCruncher.make(tables)(word)` with **no options** does **no** u/v, i/j or capitalisation relaxation. `CruncherOptions.DEFAULT` is not applied automatically. Before I passed it explicitly, `uideo`, `iam` and `uir` got zero analyses, and 48k tokens looked unanalysable. All numbers below use `CruncherOptions.DEFAULT`.

## 1. Lexeme key

- The key is (LASLA lemma, homonym index, UPOS), which gives **9,601 lexemes**.
- LiLa ids are too noisy to use in the key:
  - 40 (lemma, index) pairs carry more than one LiLa id (e.g. `facio`, `res`, `qui`).
  - 220 LiLa ids cover more than one (lemma, index) pair. For example, `atque`/`ac` share one id across 6 pairs, and `ubi1/2/3` share one id.

## 2. Mapping outcome

"Name match" = normalised lemma string equality: lowercase, `#n` stripped, v→u, j→i. "Confirmed" = the cruncher gives a feature-compatible analysis under that lemma for at least one token of the lexeme.

| Class | Types | Tokens | % tokens | of which proper (types / tokens) |
|---|---:|---:|---:|---:|
| Exactly 1 name match, confirmed | 7,721 | 399,151 | 84.1% | 1,348 / 14,538 |
| >1 name matches confirmed (homographs) | 481 | 54,900 | 11.6% | 119 / 1,654 |
| No name match, but form analysed under another lemma ("alias") | 800 | 15,768 | 3.3% | 145 / 1,061 |
| Name match, but form only analysed under another lemma | 72 | 1,021 | 0.2% | 11 / 17 |
| Name match, no compatible analysis | 148 | 1,288 | 0.3% | 63 / 217 |
| No name match, no analysis | 379 | 2,248 | 0.5% | 274 / 704 |

- **6,217 tokens (1.3%)** get no feature-compatible analysis under *any* lemma. These are Step 5 bucket 3/4 material.

## 3. Question (B): does the lemma choice change macrons?

- Among the >1 name-match cases, the choice matters for **99 lexemes and 5,364 tokens (1.1%)**.
- In all other homograph cases (e.g. `qui#1/#2`, `cum#1/#2`, `quis#1/#2`), every candidate lemma gives the same macrons, so the choice is irrelevant for our goal.

Disambiguation signals, applied in turn:

| Signal | Remaining tokens |
|---|---:|
| Choice changes macrons | 5,364 |
| + capitalisation (proper vs common) + Morceus stem code vs UPOS | 3,735 |
| + **lexeme voting** (candidate compatible with the most tokens of the lexeme) → resolves 1,161 | |
| + **LASLA short-first index rule** (index 1 = fewer longs, ≥2 = more) → resolves 2,942 | |
| Either rule | **237 unresolved** (6 lexemes) |

- **Checking the short-first rule against voting**: where both apply, they agree on 564 of 605 tokens (93%). All 41 disagreements are cases where voting is right:
  - `os1` = ōs "mouth" (LASLA orders by inflection class before vowel length);
  - `pario2 paritur`.
- Voting should therefore take precedence, with short-first as the fallback.
- Short-first alone decides `populus1` (1,527 tokens), `leuis1`, `accido1`, `parens1`, `incido1`, and others. Spot checks all look right.
- **The 237 unresolved tokens** involve rare L&S homographs that have no signal:
  - `odium#2` ōdium (159);
  - `pristinus#2` (38);
  - `mora#4` (33);
  - `quadruplator`, `meum`, `morosus`.
- A "prefer the lemma with more stems / a curated deny-list of rare L&S homographs" rule would fix these.

## 4. Why lemmata fail to match by name (from the top examples)

1. **LASLA lemma conventions**
   - Examples: `ac`→atque, `nec`→neque, `quod`→qui, `uos`→tu, `inquio`→inquam.
   - Substantivised plurals: `ceteri`, `boni`, `propinqui`, `comitia`.
   - Participial adjectives: `perditus`, `iratus`, `praestans`, `meritus`, `contentus`, `sceleratus`.
2. **Separately lemmatised adverbs**
   - Examples: `certe`, `facile`, `longe`, `recte`, `sane`, `publice`, `plane`, `male`.
   - Morceus generates most of these from the adjective (gender = adverbial), so they are found by alias.
3. **Adverbs that are case forms**
   - Examples: `primum` 414, `solum` 490, `forte` 151, `tantum`, `paulo`, `repente`, `prius`, `iure`, `minus`, `multum`, `potius`.
   - Morceus has no adverbial reading. The macrons are those of the neuter acc/abl form, but my ADV→Adverbial rule rejects that form.
   - This is the largest single no-analysis group among common words.
4. **Spelling variants**
   - Examples: `intelligo`/intellego, `negligo`/neglego, `adolescens`/adulescens, `numus`/nummus, `cotidie`/cottidie, `teter`/taeter, `recupero`/recipero, `sylla`/Sulla, `assum`/adsum.
   - LASLA also writes `Xuiri` for decemviri.
5. **Missing in Morceus**
   - Mostly proper nouns (274 of 379 no-analysis types): Alfenus, Vulcatius, Philodamus, Habonius, …
   - A few common words: `insum`, `obsum`, `gratis`, `natu`, `basis`, `noctu`.
6. **LASLA tagging errors** (e.g. `soror` tagged `Gender=Masc`, 61 tokens). LASLA noun gender is otherwise lexical and reliable (checked for uirtus, lex, res, manus, domus, mater).

## 5. Implications for Step 5

- Resolve lemmata in this order: exact name match → capitalisation/stem-code filter → lexeme voting → short-first index rule.
- For unmatched lexemes, use any lemma the cruncher confirms ("alias"), as long as all such lemmas give the same macrons.
- Decision needed on **adverbs that are case forms**: should LASLA ADV without Degree>Pos also accept Morceus neuter acc/abl sg (or abl for `forte`/`repente`) analyses? That would recover about 1.5k+ tokens.
