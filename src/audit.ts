/**
 * Step 6 helper: prints bucket samples with sentence context for hand audit.
 *
 * Run from the repo root:
 *   npm run tsnp <this file> -- [category-prefix ...]
 */

import fs from "fs";
import path from "path";

const ROOT = path.join(__dirname, "..");
const samples: Record<string, { total: number; items: any[] }> = JSON.parse(
  fs.readFileSync(path.join(ROOT, process.env.OUT ?? "out", "bucket_samples.json"), "utf8")
);

// sentId -> text, from `# text =` lines.
const texts = new Map<string, string>();
for (const f of fs.readdirSync(path.join(ROOT, "cicero"))) {
  let sent = "";
  for (const line of fs.readFileSync(path.join(ROOT, "cicero", f), "utf8").split(/\r?\n/)) {
    const s = line.match(/^# sent_id = (.*)$/);
    if (s) sent = s[1].trim();
    const t = line.match(/^# text = (.*)$/);
    if (t) texts.set(sent, t[1].trim());
  }
}

function context(sentId: string, form: string): string {
  const text = texts.get(sentId) ?? "";
  const words = text.split(/\s+/);
  const i = words.findIndex((w) => w.replace(/[^\p{L}'.]/gu, "") === form);
  if (i < 0) return text.slice(0, 90);
  return words.slice(Math.max(0, i - 5), i + 6).join(" ");
}

const prefixes = process.argv.slice(2);
for (const [cat, { total, items }] of Object.entries(samples).sort()) {
  if (prefixes.length > 0 && !prefixes.some((p) => cat.startsWith(p))) continue;
  console.log(`\n=== ${cat} (${total} tokens, ${items.length} sampled)`);
  items.forEach((it, n) => {
    const feats = (it.feats ?? "").replace(/InflClass[^|]*\|?/g, "").replace(/PronType=\w+\|?/g, "");
    console.log(
      `${String(n + 1).padStart(3)}. ${it.form} [${it.lemma} ${it.upos} ${feats}] => ${(it.renderings ?? []).join(" / ") || "-"}` +
        `${it.lemmas ? ` <${it.lemmas.join(",")}>` : ""}${it.sub && !String(it.sub).match(/^(direct|vote|short-first)$/) ? ` {${it.sub}}` : ""}` +
        (it.sentId ? `\n       … ${context(it.sentId, it.form)}` : "")
    );
  });
}
