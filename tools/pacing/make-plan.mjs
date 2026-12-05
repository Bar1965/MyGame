// Pacing tools: writes a plan for measure.mjs / probe.mjs to stdout. Every pair of the given
// cores plays `seeds` duels per side on hashed seeds, so the same arguments always give the
// same plan, and two rulesets can be compared seed for seed.
//   --rules=3            ruleset id (default: 3)
//   --cores=0,1,2,3,4,5,7  ARCHETYPES indices (default: the Season 2 league: launch six + WILDCARD)
//   --seeds=4            duels per pair and side (default 4, so 8 per pair)
//   --from=plan.json     re-use another plan's duels, only swapping in --rules
// Usage: node tools/pacing/make-plan.mjs [flags] > plan.json
import fs from "node:fs";
import { parseArgs } from "./lib.mjs";

const { flags } = parseArgs();
const rules = Number(flags.rules || 3);
let plan;
if (flags.from) {
  plan = JSON.parse(fs.readFileSync(flags.from, "utf8")).map((j) => ({ ...j, rules }));
} else {
  const cores = String(flags.cores || "0,1,2,3,4,5,7").split(",").map(Number);
  const per = Number(flags.seeds || 4);
  plan = [];
  let k = 0;
  for (let i = 0; i < cores.length; i++) for (let j = i + 1; j < cores.length; j++) {
    for (const [a, b] of [[cores[i], cores[j]], [cores[j], cores[i]]]) {
      for (let s = 0; s < per; s++) plan.push({ a, b, seed: 1 + ((Math.imul(++k, 2654435761) >>> 0) % 999999), rules });
    }
  }
}
process.stdout.write(JSON.stringify(plan) + "\n");
