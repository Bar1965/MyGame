// Pacing tools, step 4: the acceptance table for a ruleset idea, from measure.mjs output.
// Same definitions as analyze-mf.mjs / analyze2.mjs: FIGHT = end of the face-off, middle =
// [FIGHT + 8 s, KO - 8 s], contact = melee hit (even fully blocked), parry or counter,
// far = centres > 200 px apart, lead change = sign flip of the HP-share lead with 4%
// hysteresis on 0.25 s samples. Also counts every fxMoment kind per match (how often each
// mechanic fires) and each core's own skill cadence.
// Season 2 baseline (168 ruleset-2 duels): far outside clashes in the middle 61.7%, contact
// in the middle 1.17/s, lead changes 1.89/match, 18.5% without one, longest no-contact
// stretch p50 2.43 s, clashes 6.35/match, AEGIS-CRIMSON 46 named moments/min.
// Usage: node tools/pacing/summary.mjs <runs.jsonl> [<baseline runs.jsonl>] [--json=out.json]
import fs from "node:fs";
import { parseArgs } from "./lib.mjs";

const { flags, args } = parseArgs();
const q = (arr, p) => { const s = arr.filter(Number.isFinite).sort((a, b) => a - b); if (!s.length) return null; const i = (s.length - 1) * p; const lo = Math.floor(i), hi = Math.ceil(i); return +(s[lo] + (s[hi] - s[lo]) * (i - lo)).toFixed(2); };
const mean = (arr) => { const s = arr.filter(Number.isFinite); return s.length ? +(s.reduce((a, b) => a + b, 0) / s.length).toFixed(3) : null; };
const NAMED_FX = new Set(["fx:skill", "fx:crit", "fx:blackFlash", "fx:comboBreaker", "fx:wallSlam", "fx:clashStart", "fx:clashLock", "fx:guardBreak", "fx:phaseBreak", "fx:overdrive", "fx:miracle", "fx:domain", "fx:wcLand", "fx:wcRoll", "fx:finalShowdown", "fx:suddenDeath", "fx:lethal", "fx:lastHit", "fx:deflect", "fx:stagger", "fx:counter", "fx:wallStep"]);
const SKILL_SRC = new Set(["skill", "cleave", "beam", "lance", "jackpot", "singularity", "proj", "deflect"]);

function perRun(r) {
  const ev = r.ev.map((e) => ({ t: e[0] / 1000, k: e[1], a: e[2], x: e[3], hp: e[5], abs: e[6] }));
  const T0 = (ev.find((e) => e.k === "fx:fight") || {}).t ?? r.live.fightAt;
  const KO = r.live.koAt;
  const L = KO - T0;
  const fr = r.frames.map((f) => ({ t: f[1] / 1000, d: f[2], bits: f[3], s0: f[5] / 1000, s1: f[6] / 1000 }));
  const m0 = Math.min(KO, T0 + 8), m1 = Math.max(m0, KO - 8);
  const isContact = (e) => (e.k === "dmg" && (e.x === "melee" || e.x === "counter") && (e.hp > 0.01 || e.abs > 0.01)) || e.k === "parry";
  const contact = ev.filter(isContact).map((e) => e.t);
  const cs = ev.filter((e) => e.k === "fx:clashStart").map((e) => e.t);
  const gb = ev.filter((e) => e.k === "fx:guardBreak").map((e) => e.t);
  const spans = cs.map((s) => [s, gb.find((g) => g >= s) ?? s + 1.85]);
  const gaps = (ts, a0, a1) => { const x = ts.filter((t) => t >= a0 && t <= a1); for (const [s, e] of spans) for (let t = Math.max(a0, s); t <= Math.min(a1, e); t += 0.25) x.push(t); x.push(a0, a1); x.sort((p, c) => p - c); let m = 0; for (let i = 1; i < x.length; i++) m = Math.max(m, x[i] - x[i - 1]); return m; };
  // Middle window, clash time excluded (sim-time weighted).
  let nc = 0, ncFar = 0;
  for (let i = 1; i < fr.length; i++) { const p = fr[i - 1], c = fr[i]; if (p.t < m0 || p.t >= m1 || (c.bits & 1)) continue; const ds = c.t - p.t; nc += ds; if (c.d > 200) ncFar += ds; }
  let sign = 0, flips = 0, nextS = T0;
  for (const f of fr) { if (f.t < nextS || f.t > KO) continue; nextS = f.t + 0.25; const lead = f.s0 - f.s1; const sg = lead > 0.04 ? 1 : lead < -0.04 ? -1 : sign; if (sign !== 0 && sg !== sign) flips++; sign = sg; }
  const midLen = m1 - m0;
  const namedNoClash = ev.filter((e) => e.t >= m0 && e.t < m1 && (NAMED_FX.has(e.k) || e.k === "orb-") && !e.k.startsWith("fx:clash") && e.k !== "fx:guardBreak").length;
  const fx = {};
  for (const e of ev) if (e.k.startsWith("fx:")) fx[e.k.slice(3)] = (fx[e.k.slice(3)] || 0) + 1;
  const dmgBy = {};
  for (const e of ev) if (e.k === "dmg" && e.hp > 0) dmgBy[e.x] = (dmgBy[e.x] || 0) + e.hp;
  const skillGap = [0, 1].map((sl) => { const ts = ev.filter((e) => e.k === "fx:skill" && e.a === sl).map((e) => e.t); const g = []; let prev = T0; for (const t of ts) { g.push(t - prev); prev = t; } return mean(g); });
  return {
    names: r.meta.names, pair: r.meta.names.slice().sort().join("-"), det: r.check.match, L,
    nc, ncFar, midLen,
    midContactPerS: midLen > 0.5 ? contact.filter((t) => t >= m0 && t < m1).length / midLen : null,
    flips, longestNoContact: gaps(contact, T0, KO),
    clashes: cs.length, namedNoClashPerMin: midLen > 0.5 ? (namedNoClash / midLen) * 60 : null,
    fx, dmgBy, skillGap,
  };
}

function summarize(file) {
  const runs = fs.readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const R = runs.map(perRun);
  const fxKeys = [...new Set(R.flatMap((x) => Object.keys(x.fx)))].sort();
  const srcKeys = [...new Set(R.flatMap((x) => Object.keys(x.dmgBy)))].sort();
  const byCore = {};
  for (const id of [...new Set(R.flatMap((x) => x.names))]) {
    const own = R.flatMap((x) => x.names.map((n, sl) => (n === id ? x.skillGap[sl] : null)).filter((v) => v !== null));
    byCore[id] = { n: own.length, ownSkillMeanGap: mean(own) };
  }
  const ac = R.filter((x) => x.pair === "aegis-crimson");
  return {
    file, n: R.length, deterministic: R.every((x) => x.det),
    fightP50: q(R.map((x) => x.L), 0.5),
    middleFarNoClash: +(R.reduce((a, x) => a + x.ncFar, 0) / R.reduce((a, x) => a + x.nc, 0)).toFixed(3),
    midContactPerS: mean(R.map((x) => x.midContactPerS)),
    leadChanges: mean(R.map((x) => x.flips)),
    noLeadChange: +(R.filter((x) => x.flips === 0).length / R.length).toFixed(3),
    longestNoContactP50: q(R.map((x) => x.longestNoContact), 0.5),
    clashes: mean(R.map((x) => x.clashes)),
    aegisCrimsonNamedPerMin: ac.length ? mean(ac.map((x) => x.namedNoClashPerMin)) : null,
    namedNoClashPerMin: mean(R.map((x) => x.namedNoClashPerMin)),
    fxPerMatch: Object.fromEntries(fxKeys.map((k) => [k, mean(R.map((x) => x.fx[k] || 0))])),
    hpDamagePerMatchBySource: Object.fromEntries(srcKeys.map((k) => [k, +mean(R.map((x) => x.dmgBy[k] || 0)).toFixed(1)])),
    byCore,
  };
}

const res = args.map(summarize);
const rows = [
  ["duels", "n"], ["far outside clashes, middle", "middleFarNoClash"], ["contact/s, middle", "midContactPerS"],
  ["lead changes/match", "leadChanges"], ["no lead change", "noLeadChange"], ["longest no-contact p50 (s)", "longestNoContactP50"],
  ["clashes/match", "clashes"], ["AEGIS-CRIMSON named/min", "aegisCrimsonNamedPerMin"], ["named non-clash/min, middle", "namedNoClashPerMin"], ["FIGHT->KO p50 (s)", "fightP50"],
];
console.log(["metric", ...res.map((r, i) => (i === 0 ? "this" : "baseline"))].join(" | "));
for (const [label, k] of rows) console.log([label, ...res.map((r) => r[k])].join(" | "));
for (const r of res) {
  console.log(`\n${r.file} (deterministic: ${r.deterministic})`);
  console.log("fx per match:", JSON.stringify(r.fxPerMatch));
  console.log("HP damage per match by source:", JSON.stringify(r.hpDamagePerMatchBySource));
  console.log("own skill mean gap (s):", JSON.stringify(Object.fromEntries(Object.entries(r.byCore).map(([k, v]) => [k, v.ownSkillMeanGap]))));
}
if (flags.json) fs.writeFileSync(flags.json, JSON.stringify(res, null, 1));
