/**
 * Picks 400 new `1/direct` samples (from out_audit2) that were not in the
 * original 100-sample audit (out/), and prints them with context.
 */
import fs from "fs";
import path from "path";

const ROOT = path.join(__dirname, "..");
const load = (d: string) =>
  JSON.parse(fs.readFileSync(path.join(ROOT, d, "bucket_samples.json"), "utf8"))["1/direct"];

const old = load("out");
const neu = load("out_audit2");
const key = (it: any) => `${it.sentId}|${it.form}|${it.lemma}`;
const oldKeys = new Set(old.items.map(key));
const picked = neu.items.filter((it: any) => !oldKeys.has(key(it))).slice(0, 400);
console.error(`old=${old.items.length} new pool=${neu.items.length} overlap=${neu.items.length - neu.items.filter((it: any) => !oldKeys.has(key(it))).length} picked=${picked.length}`);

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
  const words = (texts.get(sentId) ?? "").split(/\s+/);
  const i = words.findIndex((w) => w.replace(/[^\p{L}'.]/gu, "") === form);
  if (i < 0) return (texts.get(sentId) ?? "").slice(0, 70);
  return words.slice(Math.max(0, i - 4), i + 5).join(" ");
}
picked.forEach((it: any, n: number) => {
  const feats = (it.feats ?? "")
    .replace(/InflClass[^|]*\|?/g, "")
    .replace(/PronType=\w+\|?/g, "")
    .replace(/\|$/, "");
  console.log(
    `${n + 1}. ${it.form} [${it.lemma} ${it.upos} ${feats}] => ${(it.renderings ?? []).join(" / ")}  … ${context(it.sentId, it.form)}`
  );
});
fs.writeFileSync(path.join(ROOT, "out_audit2", "direct_400.json"), JSON.stringify(picked, null, 1));
