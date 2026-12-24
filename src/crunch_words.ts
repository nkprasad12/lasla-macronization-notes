import { MorceusTables } from "@/morceus/cruncher_tables";
import { MorceusCruncher } from "@/morceus/crunch";
import { CruncherOptions } from "@/morceus/cruncher_types";

const cruncher = MorceusCruncher.make(MorceusTables.CACHED.get());
for (const w of process.argv.slice(2)) {
  console.log(`== ${w}`);
  for (const a of cruncher(w, CruncherOptions.DEFAULT)) {
    for (const f of a.inflectedForms) {
      console.log(
        `  ${a.lemma}\t${f.form}\t` +
          f.inflectionData
            .map((d) => JSON.stringify(d.grammaticalData) + (d.enclitic ? `+${d.enclitic}` : ""))
            .join(" ")
      );
    }
  }
}
