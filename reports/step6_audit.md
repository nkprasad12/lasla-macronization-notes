# Step 6: hand audit

**How the audit was done.**
- Seeded samples of up to **100 tokens per category** (`SAMPLES=100`), printed with sentence context by `src/audit.ts`. The full listing is in `out/audit.txt`.
- The vote and short-first rules were reviewed **per lexeme**, covering all 19 and 32 lexemes they resolve.
- The whole of bucket 1 also went through an **automatic hidden-quantity check**, using `out/bucket1_renderings.tsv`.
- All judgements are mine unless marked "for Latinist". This is a reviewer's pass, not a Latinist's verdict.

## 1. Is bucket 1 (a single reading) actually correct?

| Sample | Checked | Clear errors | Uncertain (for Latinist) |
|---|---:|---:|---|
| Common words, resolved directly | 500 (100 + 400 follow-up) | **3**: `exstinctam` → exstīnctam; `praesens` → praesēns; interrogative `-ne` → ne, not nē | `alterīus` (usually alterĭus), `dēstrictīs` (strīctus?), `discessit` (discēssit?) |
| Proper nouns, resolved directly | 100 | **1**: `Ītaliā`; prose has Ĭtalia, and Morceus follows the poetic ī | `Sēstius`, `Cīmōn`, `Stāiēnus` |
| Resolved by lexeme voting (all 19 lexemes, 1,058 tokens) | 19 lexemes | 0 | `edo1` → ēdo (plausible from its forms) |
| Resolved by short-first (all 32 lexemes, 2,336 tokens) | 32 lexemes | **4–5 lexemes, ~53 tokens (2.3%)** | See below |

**Short-first failures.**
- `cedo2` (INTJ, 19 tokens) gets cēdō; it should be cĕdo.
- `malum3` (INTJ, 7 tokens) gets mālum; it should be mălum.
- `plaga1` (18 tokens) gets plăga, but the context ("Lacedaemoniis plaga") means plāga, "blow". `plaga3` (3 tokens) is the mirror case.
- `specula1` (6 tokens) is probably wrong: "in speculis" means spēculīs, "watchtowers".

**What the failures mean.**
- The two INTJ cases are **different parts of speech**. LASLA numbers homonyms by part of speech before vowel length, so short-first should only compare homonyms that share a UPOS. That is a mechanical fix.
- `plaga` and `specula` are LASLA exceptions to short-first and belong in an allowlist.

**Automatic hidden-quantity check over all of bucket 1.** Two rules were tested: a vowel before *ns/nf* is always long, and a vowel before *nct/nx* is long in these stems.

| Rule | Bucket-1 tokens affected | Tokens left unmarked | Examples |
|---|---:|---:|---|
| Vowel before ns / nf | 9,025 | **493 (5.5%)** | `mens`, `gens`, `fons`, `frons`; nominatives in -ns (`praesens`, `vehemens`, `sapiens`, `frequens`, `parens`); all forms of `confero`; `mansit` |
| Vowel before nct / nx | 626 | **493 (79%)** | `cunctus`, `coniunctio`, `sanctus`, `exstinctus`, `iunxit`, `punctum`, `vinctum`, `sanxit` |

- This is the **largest error class inside bucket 1**, about 1k tokens.
- The cause is in the Morceus stem data, e.g. `:vs:ex-stinx perfstem` carries no quantity marks.
- Both rules are deterministic, so they are good candidates for a data fix once a Latinist signs off.

**Follow-up: 400 more common-word samples** (different seed, excluding the first 100; listing in `out_audit2/direct_400.txt`).
- **2 clear errors in 400**:
  - `praesens` (acc. neut.): the hidden-quantity ns gap again.
  - `ne` in `nullaene`, which LASLA tags `PART PartType=Int` (the enclitic question particle). Morceus renders it nē.
- **This `-ne` error is systematic.** Every LASLA `ne` gets nē, whatever its homonym number. The question particle is short, so all **830 tokens** of `ne`/`ne2 PART PartType=Int` are wrong. The other senses are right: `ne4` SCONJ (917 tokens, purpose clause) and `ne3` (664 tokens, *nē … quidem*) are both nē. Morceus has no short enclitic `ne` lemma. Fix: map `PartType=Int` to "ne" in the pipeline, or add the lemma to Morceus.
- **1 likely error for a Latinist**: `alterius` → alterīus (58 tokens). Grammars give alterĭus as the regular form.
- **Not counted as errors**: vowels before *gn* (`magnae`, `signō`) and *x* (`maximīs`), `litterās`, and `reī`. These are convention questions the Latinist should settle once.
- Everything else was right, including the doubtful-quantity forms (`patriīs`, `mihi`, `ibi`, `tibi`), which print without a macron under the agreed policy.

**Estimated accuracy.**
- Bucket 1 covers 94.3% of analysed tokens.
- Common words, resolved directly: 3 clear errors in 500 (0.6%), or 4 (0.8%) if `alterīus` counts. The 95% upper bound is about 2%. This rate already includes hidden-quantity errors.
- My estimate is that **about 93% of analysed tokens (range 92.5–94%) are macronized correctly today**, before any fixes. Fixing `-ne` and the ns/nf and nct/nx rules would remove most of the errors found.

## 2. Pass-through (checking for accidental exclusions)

- **Abbreviations:** 3,950 tokens, **44 distinct forms**, all genuine (C., L., M., P., Cn., Q., HS, Sex., …, kal., coss.). No real words were wrongly excluded.
- **Roman numerals:** 198 tokens, all genuine, except `q..` (2 tokens, a LASLA oddity, harmless).
- **Foreign:** 16 Greek tokens. **Unanalysed:** 29 lacuna fragments, as found in Step 3.
- **The reverse gap:** `M'.` (Manius, 37 tokens) should be passed through but isn't.

## 3. Buckets 2–4: are the stated causes real?

I spot-checked 100 tokens from each sub-category.
- **No classification bugs found.**
- **One Step 5 diagnosis corrected.** `Laeli`, `Fanni`, `Aquili`, `Cassi` and similar are **vocatives**. Morceus is missing the vocative -ī of -ius names, not the genitive (Morceus has `Laelī` only as a genitive). The Step 5 report and the register are updated.

New categories that showed up in the samples:
- **Greek declension forms:** `Socraten`, `Euripiden`, `Tigranen`, `Phalarin`, `Charybdin`, `Serapim`, `Aristidi`.
- **Compounds written as one word:** `republica`, `huiusmodi`, `unaquaque`, `quidlibet`, `quantuscumque`, `nihildum`.
- **LASLA notation:** `Xuiri`, `Cuiros` (decem-/centumviri).
- **Syncopated future perfects:** `mitigarit`, `commutarit`. Morceus tags these differently.
- **Vocatives missing in more Morceus paradigms:** `laus`, `Ceres`, `Caesar`.
- **LASLA proper-noun gender is often the inflection class's gender, not the person's:** `Glabrionem` Fem, `Kaeso` Fem, `Agamemnon` Neut, `Xenophon` Neut, `Pythagoram` Fem. This supports ignoring gender for PROPN as well as NOUN (the Step 5 projection already did this).

## 4. Alias projection: what allowlisting would produce

- The 100 sampled "would become bucket 1" tokens are mostly right (`ac`, `vōs`, `quod`, `inquit`, `rēctē`, `certē`, `adulēscentis`, `īrātī`). `clodius`→Claudius gives the correct **Clōdius**.
- **One dangerous alias:** `ueneo` (vēneō, "be sold") maps to venio, giving `venīre` where it should be vēnīre. **Aliases must be curated, not accepted automatically.**
- **A matching fix I still need to make:** a LASLA ADV still matches Morceus imperatives such as `ōrnāte` alongside the adverb `ōrnātē` (40 tokens). An ADV should reject analyses that carry a mood or a case.

## 5. Fixes this audit feeds back

| Fix | Owner | Size |
|---|---|---|
| Apply short-first only among LASLA homonyms with the same UPOS | Pipeline rule | ~26 tokens |
| Allowlist the short-first exceptions (`plaga`, `specula`) | Latinist and allowlist | ~27 tokens |
| Hidden quantity before ns/nf and nct/nx | Morceus data (rule) | ~1k tokens |
| `Ītalia` should be Ĭtalia in prose | Morceus data | 231 tokens |
| ADV must not match analyses with mood or case | Pipeline rule | ~40 tokens |
| `M'.` should be passed through | Pipeline rule | 37 tokens |
| Ignore gender for NOUN and PROPN (already in the Step 5 projection) | Pipeline rule | 602 tokens |
| Curate aliases (e.g. reject `ueneo`→venio) | Latinist | 18.7k tokens to review |
