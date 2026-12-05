// Pacing tools, step 3b: "named moment" gaps (stretches with only generic hits/parries/blocks), video-time
// composition of the middle window, gap histograms, clash cadence vs tension.
// Usage: node tools/pacing/analyze2.mjs <runs.jsonl> <out.json>
import fs from "node:fs";
const [inFile, outFile] = process.argv.slice(2);
const runs = fs.readFileSync(inFile, "utf8").trim().split("\n").map((l) => JSON.parse(l));
const q = (arr, p) => { const s = arr.filter(Number.isFinite).sort((a, b) => a - b); if (!s.length) return null; const i = (s.length - 1) * p; const lo = Math.floor(i), hi = Math.ceil(i); return +(s[lo] + (s[hi] - s[lo]) * (i - lo)).toFixed(2); };
const mean = (arr) => { const s = arr.filter(Number.isFinite); return s.length ? +(s.reduce((a, b) => a + b, 0) / s.length).toFixed(3) : null; };
const NAMED_FX = new Set(["fx:skill", "fx:crit", "fx:blackFlash", "fx:comboBreaker", "fx:wallSlam", "fx:clashStart", "fx:clashLock", "fx:guardBreak", "fx:phaseBreak", "fx:overdrive", "fx:miracle", "fx:domain", "fx:wcLand", "fx:wcRoll", "fx:finalShowdown", "fx:suddenDeath", "fx:lethal", "fx:lastHit", "fx:deflect", "fx:stagger", "fx:counter", "fx:wallStep"]);
const SKILL_SRC = new Set(["skill", "cleave", "beam", "lance", "jackpot", "singularity", "proj", "deflect"]);
const rows = [];
const gapHist = { contact: Array(8).fill(0), named: Array(12).fill(0) };
for (const r of runs) {
  const ev = r.ev.map((e) => ({ t: e[0] / 1000, k: e[1], a: e[2], x: e[3], hp: e[5], abs: e[6] }));
  const T0 = ev.find((e) => e.k === "fx:fight").t;
  const KO = r.live.koAt;
  const frames = r.frames.map((f) => ({ real: f[0] / 1000, t: f[1] / 1000, d: f[2], bits: f[3], tempo: f[4] / 100, ten0: f[8], ten1: f[9] }));
  const realAt = (t) => { let lo = 0, hi = frames.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (frames[m].t >= t - 1e-9) hi = m; else lo = m + 1; } return frames[lo].real; };
  const named = ev.filter((e) => NAMED_FX.has(e.k) || (e.k === "orb-") || (e.k === "dmg" && SKILL_SRC.has(e.x) && (e.hp > 0.01 || e.abs > 0.01))).map((e) => e.t);
  const contact = ev.filter((e) => (e.k === "dmg" && (e.x === "melee" || e.x === "counter") && (e.hp > 0.01 || e.abs > 0.01)) || e.k === "parry").map((e) => e.t);
  const cs = ev.filter((e) => e.k === "fx:clashStart").map((e) => e.t);
  const gb = ev.filter((e) => e.k === "fx:guardBreak").map((e) => e.t);
  const spans = cs.map((s) => [s, gb.find((g) => g >= s) ?? s + 1.85]);
  const m0 = Math.min(KO, T0 + 8), m1 = Math.max(m0, KO - 8);
  const gaps = (ts, a0, a1) => { const x = ts.filter((t) => t >= a0 && t <= a1); for (const [s, e] of spans) for (let t = Math.max(a0, s); t <= Math.min(a1, e); t += 0.25) x.push(t); x.push(a0, a1); x.sort((p, c) => p - c); const g = []; for (let i = 1; i < x.length; i++) g.push([x[i - 1], x[i] - x[i - 1]]); return g; };
  const gN = gaps(named, T0, KO), gNm = gaps(named, m0, m1), gCm = gaps(contact, m0, m1);
  for (const [, l] of gCm) if (l >= 1) gapHist.contact[Math.min(7, Math.floor(l))] += 1;
  for (const [, l] of gNm) if (l >= 1) gapHist.named[Math.min(11, Math.floor(l))] += 1;
  const lng = (g) => g.reduce((m, x) => Math.max(m, x[1]), 0);
  const lngReal = (g) => g.reduce((m, [s, l]) => Math.max(m, realAt(s + l) - realAt(s)), 0);
  // middle window composition in video seconds
  let mReal = 0, mClash = 0, mFF = 0, mFar = 0, mDom = 0, mSim = 0, mFarClose = 0;
  for (let i = 1; i < frames.length; i++) {
    const f = frames[i], p = frames[i - 1];
    if (p.t < m0 || p.t >= m1) continue;
    const dr = f.real - p.real;
    mReal += dr; mSim += f.t - p.t;
    if (f.bits & 1) mClash += dr;
    if (f.bits & 2) mDom += dr;
    if (f.tempo > 1.5) mFF += dr;
    if (f.d > 200 && !(f.bits & 1)) mFar += dr;
  }
  // named-moment gap >= 4 s share of middle (sim)
  const longNamed = gNm.filter((x) => x[1] >= 4).reduce((a, x) => a + x[1], 0);
  // clash cadence: tension when a clash starts is 100/100 by rule; time from previous clash end to the next start
  const between = spans.slice(1).map(([s], i) => s - spans[i][1]);
  rows.push({
    names: r.meta.names, L: KO - T0,
    namedPerMinMiddle: (named.filter((t) => t >= m0 && t < m1).length / Math.max(1, m1 - m0)) * 60,
    namedNoClashPerMinMiddle: (ev.filter((e) => e.t >= m0 && e.t < m1 && (NAMED_FX.has(e.k) || e.k === "orb-") && !e.k.startsWith("fx:clash") && e.k !== "fx:guardBreak").length / Math.max(1, m1 - m0)) * 60,
    longestNamedGap: lng(gN), longestNamedGapMiddle: lng(gNm), longestNamedGapMiddleVideo: lngReal(gNm),
    longestContactGapMiddle: lng(gCm),
    namedGap4sShareMiddle: m1 > m0 ? longNamed / (m1 - m0) : null,
    middleVideo: mReal, middleSim: mSim, middleClashVideoShare: mReal ? mClash / mReal : null, middleFFVideoShare: mReal ? mFF / mReal : null, middleFarVideoShare: mReal ? mFar / mReal : null, middleDomainVideoShare: mReal ? mDom / mReal : null,
    clashesMiddle: cs.filter((t) => t >= m0 && t < m1).length,
    betweenClash: between,
    clashWinnerSlot: [], // not reported
  });
}
const pick = (k) => rows.map((x) => x[k]);
const res = {
  n: rows.length,
  namedPerMinMiddle: { mean: mean(pick("namedPerMinMiddle")), p10: q(pick("namedPerMinMiddle"), 0.1), p90: q(pick("namedPerMinMiddle"), 0.9) },
  namedNoClashPerMinMiddle: { mean: mean(pick("namedNoClashPerMinMiddle")) },
  longestNamedGap: { p50: q(pick("longestNamedGap"), 0.5), p90: q(pick("longestNamedGap"), 0.9), max: q(pick("longestNamedGap"), 1) },
  longestNamedGapMiddle: { p50: q(pick("longestNamedGapMiddle"), 0.5), p90: q(pick("longestNamedGapMiddle"), 0.9), max: q(pick("longestNamedGapMiddle"), 1) },
  longestNamedGapMiddleVideo: { p50: q(pick("longestNamedGapMiddleVideo"), 0.5), p90: q(pick("longestNamedGapMiddleVideo"), 0.9) },
  longestContactGapMiddle: { p50: q(pick("longestContactGapMiddle"), 0.5), p90: q(pick("longestContactGapMiddle"), 0.9), max: q(pick("longestContactGapMiddle"), 1) },
  namedGap4sShareMiddle: mean(pick("namedGap4sShareMiddle")),
  middleVideo: { p50: q(pick("middleVideo"), 0.5) }, middleSim: { p50: q(pick("middleSim"), 0.5) },
  middleClashVideoShare: mean(pick("middleClashVideoShare")), middleFFVideoShare: mean(pick("middleFFVideoShare")), middleFarNoClashVideoShare: mean(pick("middleFarVideoShare")), middleDomainVideoShare: mean(pick("middleDomainVideoShare")),
  clashesMiddle: mean(pick("clashesMiddle")),
  betweenClash: { p10: q(rows.flatMap((x) => x.betweenClash), 0.1), p50: q(rows.flatMap((x) => x.betweenClash), 0.5), p90: q(rows.flatMap((x) => x.betweenClash), 0.9) },
  gapHistMiddle: { contactGapsBySecondFrom1s: gapHist.contact, namedGapsBySecondFrom1s: gapHist.named },
};
const byCore = {};
for (const id of [...new Set(rows.flatMap((x) => x.names))]) {
  const rr = rows.filter((x) => x.names.includes(id));
  byCore[id] = { n: rr.length, namedPerMinMiddle: mean(rr.map((x) => x.namedPerMinMiddle)), namedNoClashPerMinMiddle: mean(rr.map((x) => x.namedNoClashPerMinMiddle)), longestNamedGapMiddleP50: q(rr.map((x) => x.longestNamedGapMiddle), 0.5), namedGap4sShareMiddle: mean(rr.map((x) => x.namedGap4sShareMiddle)) };
}
const byPair = {};
for (const p of [...new Set(rows.map((x) => x.names.slice().sort().join("-")))]) {
  const rr = rows.filter((x) => x.names.slice().sort().join("-") === p);
  byPair[p] = { n: rr.length, namedPerMinMiddle: mean(rr.map((x) => x.namedPerMinMiddle)), namedNoClashPerMinMiddle: mean(rr.map((x) => x.namedNoClashPerMinMiddle)), longestNamedGapMiddleP50: q(rr.map((x) => x.longestNamedGapMiddle), 0.5), namedGap4sShareMiddle: mean(rr.map((x) => x.namedGap4sShareMiddle)) };
}
res.byCore = byCore;
res.byPairEmptiestFirst = Object.fromEntries(Object.entries(byPair).sort((a, b) => a[1].namedNoClashPerMinMiddle - b[1].namedNoClashPerMinMiddle));
fs.writeFileSync(outFile, JSON.stringify(res, null, 1));
console.log(JSON.stringify(res, null, 0));
