// Pacing tools, step 3: per-duel pacing (contact, quiet stretches, distance, lead changes,
// clashes, skills, popups, segments) of measure.mjs output, plus means by core and pairing.
// Usage: node tools/pacing/analyze-mf.mjs <runs.jsonl> <out.json>  (also writes <out>-rows.json)
import fs from "node:fs";
const [inFile, outFile] = process.argv.slice(2);
const runs = fs.readFileSync(inFile, "utf8").trim().split("\n").map((l) => JSON.parse(l));
const FAR = 200; // px centre-to-centre: beyond weapon-tip contact (~150-165 px) and the AI's 168 px "approach" band
const FAR2 = 168;
const q = (arr, p) => { const s = arr.filter(Number.isFinite).sort((a, b) => a - b); if (!s.length) return null; const i = (s.length - 1) * p; const lo = Math.floor(i), hi = Math.ceil(i); return +(s[lo] + (s[hi] - s[lo]) * (i - lo)).toFixed(2); };
const mean = (arr) => { const s = arr.filter(Number.isFinite); return s.length ? +(s.reduce((a, b) => a + b, 0) / s.length).toFixed(3) : null; };
const SKILL_SRC = new Set(["skill", "cleave", "beam", "lance", "jackpot", "singularity"]);
const NAMES = { aether: "AETHER", crimson: "CRIMSON", tempest: "TEMPEST", abyss: "ABYSS", solar: "SOLAR", aegis: "AEGIS", wildcard: "WILDCARD", zenith: "ZENITH" };

function analyzeRun(r) {
  const ev = r.ev.map((e) => ({ t: e[0] / 1000, k: e[1], a: e[2], x: e[3], v: e[4], hp: e[5], abs: e[6], crit: e[7] }));
  const fight = ev.find((e) => e.k === "fx:fight");
  const T0 = fight ? fight.t : r.live.fightAt;
  const KO = r.live.koAt;
  const L = KO - T0;
  const frames = r.frames.map((f) => ({ real: f[0] / 1000, t: f[1] / 1000, d: f[2], bits: f[3], tempo: f[4] / 100, s0: f[5] / 1000, s1: f[6] / 1000, proj: f[7], ten0: f[8], ten1: f[9], inset: f[10], ph: f[11] }));
  // sim -> real time map (first frame whose sim time reaches t)
  const realAt = (t) => { let lo = 0, hi = frames.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (frames[m].t >= t - 1e-9) hi = m; else lo = m + 1; } return frames[lo].real; };
  const realT0 = realAt(T0), realKO = realAt(KO);
  // clash spans from fx events
  const clashStarts = ev.filter((e) => e.k === "fx:clashStart").map((e) => e.t);
  const guardBreaks = ev.filter((e) => e.k === "fx:guardBreak").map((e) => e.t);
  const clashSpans = clashStarts.map((s) => [s, guardBreaks.find((g) => g >= s) ?? s + 1.85]);
  // dedupe popups like spawnText does (same label within 0.2 s is dropped)
  const texts = [];
  const lastText = new Map();
  for (const e of ev) if (e.k === "text") { const lt = lastText.get(e.x); if (lt !== undefined && e.t - lt < 0.2) continue; lastText.set(e.x, e.t); texts.push(e); }
  const isHit = (e) => e.k === "dmg" && e.x !== "dot" && (e.hp > 0.01 || e.abs > 0.01);
  const contact = ev.filter((e) => (e.k === "dmg" && (e.x === "melee" || e.x === "counter") && (e.hp > 0.01 || e.abs > 0.01)) || e.k === "parry");
  const SAL = new Set(["parry", "fx:skill", "fx:crit", "fx:blackFlash", "fx:clashStart", "fx:clashLock", "fx:guardBreak", "fx:phaseBreak", "fx:wallSlam", "fx:bodySlam", "orb-", "fx:overdrive", "fx:miracle", "fx:domain", "fx:comboBreaker", "fx:wcRoll", "fx:wcLand", "fx:finalShowdown", "fx:suddenDeath", "fx:lethal", "fx:lastHit", "fx:deflect", "fx:stagger", "fx:counter", "fx:wallStep"]);
  const salient = ev.filter((e) => (isHit(e) || SAL.has(e.k) || e.k.startsWith("banner:"))).concat(texts);
  const gapsOf = (list, a0, a1, spans) => {
    const ts = list.map((e) => e.t).filter((t) => t >= a0 && t <= a1);
    // busy spans count as continuous activity: add their ends + mid points
    for (const [s, e] of spans) for (let t = Math.max(a0, s); t <= Math.min(a1, e); t += 0.25) ts.push(t);
    ts.push(a0, a1);
    ts.sort((x, y) => x - y);
    const g = [];
    for (let i = 1; i < ts.length; i++) g.push([ts[i - 1], ts[i] - ts[i - 1]]);
    return g;
  };
  const gAny = gapsOf(salient, T0, KO, clashSpans);
  const gContact = gapsOf(contact, T0, KO, clashSpans);
  const longest = (g) => g.reduce((m, x) => Math.max(m, x[1]), 0);
  const stretches = (g, min) => g.filter((x) => x[1] >= min).map((x) => x[1]);
  // gap lengths in video seconds
  const gReal = (g) => g.map(([s, len]) => [s, realAt(s + len) - realAt(s)]);
  // distance & time fractions over the live fight (weighted by sim dt and by real dt)
  let simT = 0, realTot = 0, farSim = 0, far2Sim = 0, farReal = 0, clashSim = 0, domSim = 0, projSim = 0, ffReal = 0, engagedSim = 0;
  const reachSum = r.meta.radius[0] + r.meta.reach[0] + r.meta.radius[1] + r.meta.reach[1];
  const dec = Array.from({ length: 10 }, () => ({ far: 0, t: 0 }));
  for (let i = 1; i < frames.length; i++) {
    const f = frames[i], p = frames[i - 1];
    if (p.t < T0 || p.t >= KO) continue;
    const ds = f.t - p.t, dr = f.real - p.real;
    simT += ds; realTot += dr;
    const isFar = f.d > FAR;
    if (isFar) { farSim += ds; farReal += dr; }
    if (f.d > FAR2) far2Sim += ds;
    if (f.d <= reachSum) engagedSim += ds;
    if (f.bits & 1) clashSim += ds;
    if (f.bits & 2) domSim += ds;
    if (f.proj > 0) projSim += ds;
    if (f.tempo > 1.5) ffReal += dr;
    const di = Math.min(9, Math.floor(((p.t - T0) / L) * 10));
    dec[di].t += ds; if (isFar) dec[di].far += ds;
  }
  // lead changes on 0.25 s sim samples with 4% hysteresis (same rule as simulateDuel)
  let sign = 0, flips = 0, nextS = T0;
  for (const f of frames) {
    if (f.t < nextS || f.t > KO) continue;
    nextS = f.t + 0.25;
    const lead = f.s0 - f.s1;
    const sg = lead > 0.04 ? 1 : lead < -0.04 ? -1 : sign;
    if (sign !== 0 && sg !== sign) flips++;
    sign = sg;
  }
  const count = (pred) => ev.filter(pred).length;
  const pb = ev.filter((e) => e.k === "fx:phaseBreak").map((e) => e.t);
  const fsT = (ev.find((e) => e.k === "fx:finalShowdown") || {}).t ?? null;
  const sdT = (ev.find((e) => e.k === "fx:suddenDeath") || {}).t ?? null;
  // segments
  const segs = {
    opening: [T0, Math.min(KO, T0 + 8)],
    middle: [Math.min(KO, T0 + 8), Math.max(Math.min(KO, T0 + 8), KO - 8)],
    finale: [Math.max(T0, KO - 8), KO],
    phase1: [T0, pb[0] ?? KO],
    phase2: [pb[0] ?? KO, fsT ?? KO],
    showdown: [fsT ?? KO, KO],
  };
  const segStats = {};
  for (const [name, [a0, a1]] of Object.entries(segs)) {
    const len = a1 - a0;
    if (len <= 0.5) { segStats[name] = null; continue; }
    const inS = (e) => e.t >= a0 && e.t < a1;
    const spans = clashSpans.filter(([s, e]) => e > a0 && s < a1);
    const gA = gapsOf(salient, a0, a1, spans);
    const gC = gapsOf(contact, a0, a1, spans);
    let far = 0, tt = 0;
    for (let i = 1; i < frames.length; i++) { const f = frames[i], p = frames[i - 1]; if (p.t < a0 || p.t >= a1) continue; const ds = f.t - p.t; tt += ds; if (f.d > FAR) far += ds; }
    segStats[name] = {
      len: +len.toFixed(2),
      contactPerS: +(contact.filter(inS).length / len).toFixed(3),
      hitsPerS: +(ev.filter((e) => inS(e) && isHit(e)).length / len).toFixed(3),
      parryPerS: +(ev.filter((e) => inS(e) && e.k === "parry").length / len).toFixed(3),
      skillPerS: +(ev.filter((e) => inS(e) && e.k === "fx:skill").length / len).toFixed(3),
      salientPerS: +(salient.filter(inS).length / len).toFixed(3),
      popupPerS: +(texts.filter(inS).length / len).toFixed(3),
      clashes: clashStarts.filter((t) => t >= a0 && t < a1).length,
      longestQuietAny: +longest(gA).toFixed(2),
      longestQuietContact: +longest(gC).toFixed(2),
      quietContact2sShare: +(stretches(gC, 2).reduce((a, b) => a + b, 0) / len).toFixed(3),
      farShare: tt ? +(far / tt).toFixed(3) : null,
    };
  }
  // what is on screen during long no-contact stretches (>= 2 s)
  let qTot = 0, qFar = 0, qProj = 0, qKnock = 0, qDash = 0;
  for (const [s, len] of gContact) {
    if (len < 2) continue;
    for (let i = 1; i < frames.length; i++) {
      const f = frames[i], p = frames[i - 1];
      if (p.t < s || p.t >= s + len) continue;
      const ds = f.t - p.t;
      qTot += ds;
      if (f.d > FAR) qFar += ds;
      if (f.proj > 0) qProj += ds;
      if (f.bits & 3072) qKnock += ds;
      if (f.bits & 768) qDash += ds;
    }
  }
  const skillBy = [0, 1].map((sl) => ev.filter((e) => e.k === "fx:skill" && e.a === sl).map((e) => e.t));
  const skillGaps = skillBy.map((ts) => { const g = []; let prev = T0; for (const t of ts) { g.push(t - prev); prev = t; } return g; });
  const firstHit = ev.find((e) => isHit(e) && e.t >= T0);
  const firstMeleeLanded = ev.find((e) => e.k === "dmg" && e.x === "melee" && e.hp > 0.5 && e.t >= T0);
  const firstContact = contact.find((e) => e.t >= T0);
  return {
    pair: r.meta.names.slice().sort().join("-"), names: r.meta.names, rules: r.meta.rules, seed: r.meta.seed,
    deterministic: r.check.match,
    matchLen: +KO.toFixed(2), fightLen: +L.toFixed(2), videoLen: +r.live.realEnd.toFixed(2), videoFight: +(realKO - realT0).toFixed(2), videoPreFight: +realT0.toFixed(2),
    firstHit: firstHit ? +(firstHit.t - T0).toFixed(2) : null,
    firstMeleeLanded: firstMeleeLanded ? +(firstMeleeLanded.t - T0).toFixed(2) : null,
    firstContact: firstContact ? +(firstContact.t - T0).toFixed(2) : null,
    counts: {
      meleeHits: count((e) => e.k === "dmg" && e.x === "melee" && (e.hp > 0.01 || e.abs > 0.01)),
      meleeFullyBlocked: count((e) => e.k === "dmg" && e.x === "melee" && e.hp <= 0.5 && e.abs > 0.01),
      parries: count((e) => e.k === "parry"),
      headOnParries: texts.filter((e) => e.x === "HEAD-ON PARRY!").length,
      skillFires: count((e) => e.k === "fx:skill"),
      skillDmgHits: count((e) => e.k === "dmg" && SKILL_SRC.has(e.x)),
      projSpawned: count((e) => e.k === "proj+"),
      projHits: count((e) => e.k === "dmg" && e.x === "proj"),
      crits: count((e) => e.k === "fx:crit"),
      blackFlash: count((e) => e.k === "fx:blackFlash"),
      comboBreaker: count((e) => e.k === "fx:comboBreaker"),
      wallSlams: count((e) => e.k === "fx:wallSlam"),
      bodySlams: count((e) => e.k === "fx:bodySlam"),
      clashes: clashStarts.length,
      phaseBreaks: pb.length,
      domains: count((e) => e.k === "fx:domain"),
      domainClash: ev.some((e) => e.k === "domain+" && e.x === "clash") ? 1 : 0,
      critOverdrive: count((e) => e.k === "fx:overdrive"),
      miracle: count((e) => e.k === "fx:miracle"),
      orbSpawn: count((e) => e.k === "orb+" && e.x !== "relic"),
      orbPick: count((e) => e.k === "orb-" && e.x !== "relic"),
      relicSpawn: count((e) => e.k === "orb+" && e.x === "relic"),
      relicPick: count((e) => e.k === "orb-" && e.x === "relic"),
      wells: count((e) => e.k === "well+"),
      beams: count((e) => e.k === "beam+"),
      dotTicks: count((e) => e.k === "dmg" && e.x === "dot"),
      domainTicks: count((e) => e.k === "dmg" && e.x === "domain"),
      popups: texts.length,
      secretBanners: count((e) => e.k === "banner:secret"),
      alertBanners: count((e) => e.k === "banner:alert"),
      lethal: count((e) => e.k === "fx:lethal"),
      lastHit: count((e) => e.k === "fx:lastHit"),
      wcRolls: count((e) => e.k === "fx:wcRoll"),
    },
    clashTimes: clashStarts.map((t) => +(t - T0).toFixed(1)),
    clashFrac: clashStarts.map((t) => +((t - T0) / L).toFixed(3)),
    phaseBreakTimes: pb.map((t) => +(t - T0).toFixed(1)),
    showdownAt: fsT !== null ? +(fsT - T0).toFixed(1) : null,
    suddenAt: sdT !== null ? +(sdT - T0).toFixed(1) : null,
    longestQuietAny: +longest(gAny).toFixed(2),
    medianQuietAny1s: q(stretches(gAny, 1), 0.5),
    longestQuietContact: +longest(gContact).toFixed(2),
    medianQuietContact1s: q(stretches(gContact, 1), 0.5),
    nQuietContact2s: stretches(gContact, 2).length,
    quietContact2sShare: +(stretches(gContact, 2).reduce((a, b) => a + b, 0) / L).toFixed(3),
    longestQuietContactVideo: +longest(gReal(gContact)).toFixed(2),
    longestQuietAnyVideo: +longest(gReal(gAny)).toFixed(2),
    medianGapContact: q(gContact.map((x) => x[1]), 0.5),
    farShareSim: +(farSim / simT).toFixed(3), far168ShareSim: +(far2Sim / simT).toFixed(3), farShareVideo: +(farReal / realTot).toFixed(3), engagedShareSim: +(engagedSim / simT).toFixed(3),
    clashShareSim: +(clashSim / simT).toFixed(3), domainShareSim: +(domSim / simT).toFixed(3), projOnFieldShare: +(projSim / simT).toFixed(3), fastForwardShareVideo: +(ffReal / realTot).toFixed(3),
    farByDecile: dec.map((x) => (x.t ? +(x.far / x.t).toFixed(3) : null)),
    flips: flips, engineFlips: r.check.flips,
    quietOnScreen: qTot ? { secs: +qTot.toFixed(1), far: +(qFar / qTot).toFixed(3), projectile: +(qProj / qTot).toFixed(3), knocked: +(qKnock / qTot).toFixed(3), dashing: +(qDash / qTot).toFixed(3) } : null,
    skillGapMean: skillGaps.map((g) => mean(g)),
    skillCount: skillBy.map((x) => x.length),
    segs: segStats,
    // per-decile event density (contact & salient per s)
    decContact: Array.from({ length: 10 }, (_, i) => { const a0 = T0 + (L * i) / 10, a1 = T0 + (L * (i + 1)) / 10; return +(contact.filter((e) => e.t >= a0 && e.t < a1).length / (a1 - a0)).toFixed(3); }),
    decSalient: Array.from({ length: 10 }, (_, i) => { const a0 = T0 + (L * i) / 10, a1 = T0 + (L * (i + 1)) / 10; return +(salient.filter((e) => e.t >= a0 && e.t < a1).length / (a1 - a0)).toFixed(3); }),
    decSkill: Array.from({ length: 10 }, (_, i) => { const a0 = T0 + (L * i) / 10, a1 = T0 + (L * (i + 1)) / 10; return +(ev.filter((e) => e.k === "fx:skill" && e.t >= a0 && e.t < a1).length / (a1 - a0)).toFixed(3); }),
    decClash: Array.from({ length: 10 }, (_, i) => { const a0 = T0 + (L * i) / 10, a1 = T0 + (L * (i + 1)) / 10; return clashStarts.filter((t) => t >= a0 && t < a1).length; }),
    // contact-gap list in the middle window, for the "what does quiet look like" pass
    textKinds: (() => { const m = {}; for (const e of texts) { const k = e.x.replace(/[0-9]+/g, "N"); m[k] = (m[k] || 0) + 1; } return m; })(),
  };
}

const A = runs.map(analyzeRun);
const agg = (rows) => {
  const fl = rows.map((r) => r.fightLen);
  const perS = (k) => mean(rows.map((r) => r.counts[k] / r.fightLen));
  const perMatch = (k) => mean(rows.map((r) => r.counts[k]));
  const share = (pred) => +(rows.filter(pred).length / rows.length).toFixed(3);
  const keys = Object.keys(rows[0].counts);
  const segAgg = {};
  for (const s of Object.keys(rows[0].segs)) {
    const xs = rows.map((r) => r.segs[s]).filter(Boolean);
    segAgg[s] = {};
    for (const k of Object.keys(xs[0] || {})) segAgg[s][k] = k.startsWith("longest") ? { mean: mean(xs.map((x) => x[k])), p50: q(xs.map((x) => x[k]), 0.5), p90: q(xs.map((x) => x[k]), 0.9) } : mean(xs.map((x) => x[k]));
    segAgg[s].n = xs.length;
  }
  const clashT = rows.flatMap((r) => r.clashTimes);
  const clashF = rows.flatMap((r) => r.clashFrac);
  const firstClash = rows.map((r) => (r.clashTimes.length ? r.clashTimes[0] : null)).filter((x) => x !== null);
  const interClash = rows.flatMap((r) => r.clashTimes.slice(1).map((t, i) => t - r.clashTimes[i]));
  const qs = rows.map((r) => r.quietOnScreen).filter(Boolean);
  const qsW = qs.reduce((a, x) => a + x.secs, 0);
  return {
    n: rows.length, deterministic: rows.every((r) => r.deterministic),
    matchLen: { p10: q(rows.map((r) => r.matchLen), 0.1), p50: q(rows.map((r) => r.matchLen), 0.5), p90: q(rows.map((r) => r.matchLen), 0.9), mean: mean(rows.map((r) => r.matchLen)) },
    fightLen: { p10: q(fl, 0.1), p50: q(fl, 0.5), p90: q(fl, 0.9), min: q(fl, 0), max: q(fl, 1) },
    videoLen: { p10: q(rows.map((r) => r.videoLen), 0.1), p50: q(rows.map((r) => r.videoLen), 0.5), p90: q(rows.map((r) => r.videoLen), 0.9) },
    videoFight: { p50: q(rows.map((r) => r.videoFight), 0.5) }, videoPreFight: { p50: q(rows.map((r) => r.videoPreFight), 0.5) },
    firstHit: { p50: q(rows.map((r) => r.firstHit), 0.5), p90: q(rows.map((r) => r.firstHit), 0.9), max: q(rows.map((r) => r.firstHit), 1) },
    firstMeleeLanded: { p50: q(rows.map((r) => r.firstMeleeLanded), 0.5), p90: q(rows.map((r) => r.firstMeleeLanded), 0.9) },
    firstContact: { p50: q(rows.map((r) => r.firstContact), 0.5), p90: q(rows.map((r) => r.firstContact), 0.9) },
    perSecond: Object.fromEntries(keys.map((k) => [k, perS(k)])),
    perMatch: Object.fromEntries(keys.map((k) => [k, perMatch(k)])),
    matchesWith: Object.fromEntries(["blackFlash", "comboBreaker", "critOverdrive", "miracle", "domains", "domainClash", "relicPick", "wells", "projHits", "lastHit", "lethal"].map((k) => [k, share((r) => r.counts[k] > 0)])),
    longestQuietAny: { p50: q(rows.map((r) => r.longestQuietAny), 0.5), p90: q(rows.map((r) => r.longestQuietAny), 0.9), max: q(rows.map((r) => r.longestQuietAny), 1) },
    medianQuietAny1s: { p50: q(rows.map((r) => r.medianQuietAny1s), 0.5) },
    longestQuietContact: { p10: q(rows.map((r) => r.longestQuietContact), 0.1), p50: q(rows.map((r) => r.longestQuietContact), 0.5), p90: q(rows.map((r) => r.longestQuietContact), 0.9), max: q(rows.map((r) => r.longestQuietContact), 1) },
    medianQuietContact1s: { p50: q(rows.map((r) => r.medianQuietContact1s), 0.5), p90: q(rows.map((r) => r.medianQuietContact1s), 0.9) },
    medianGapContact: { p50: q(rows.map((r) => r.medianGapContact), 0.5) },
    nQuietContact2s: mean(rows.map((r) => r.nQuietContact2s)),
    quietContact2sShare: { mean: mean(rows.map((r) => r.quietContact2sShare)), p90: q(rows.map((r) => r.quietContact2sShare), 0.9) },
    longestQuietContactVideo: { p50: q(rows.map((r) => r.longestQuietContactVideo), 0.5), p90: q(rows.map((r) => r.longestQuietContactVideo), 0.9) },
    longestQuietAnyVideo: { p50: q(rows.map((r) => r.longestQuietAnyVideo), 0.5), p90: q(rows.map((r) => r.longestQuietAnyVideo), 0.9) },
    farShareSim: { mean: mean(rows.map((r) => r.farShareSim)), p10: q(rows.map((r) => r.farShareSim), 0.1), p90: q(rows.map((r) => r.farShareSim), 0.9) },
    far168ShareSim: mean(rows.map((r) => r.far168ShareSim)), farShareVideo: mean(rows.map((r) => r.farShareVideo)), engagedShareSim: mean(rows.map((r) => r.engagedShareSim)),
    clashShareSim: mean(rows.map((r) => r.clashShareSim)), domainShareSim: mean(rows.map((r) => r.domainShareSim)), projOnFieldShare: mean(rows.map((r) => r.projOnFieldShare)), fastForwardShareVideo: mean(rows.map((r) => r.fastForwardShareVideo)),
    farByDecile: Array.from({ length: 10 }, (_, i) => mean(rows.map((r) => r.farByDecile[i]))),
    decContact: Array.from({ length: 10 }, (_, i) => mean(rows.map((r) => r.decContact[i]))),
    decSalient: Array.from({ length: 10 }, (_, i) => mean(rows.map((r) => r.decSalient[i]))),
    decSkill: Array.from({ length: 10 }, (_, i) => mean(rows.map((r) => r.decSkill[i]))),
    decClash: Array.from({ length: 10 }, (_, i) => mean(rows.map((r) => r.decClash[i]))),
    flips: { mean: mean(rows.map((r) => r.flips)), zero: share((r) => r.flips === 0), engineMean: mean(rows.map((r) => r.engineFlips)) },
    clashes: { mean: mean(rows.map((r) => r.counts.clashes)), min: q(rows.map((r) => r.counts.clashes), 0), max: q(rows.map((r) => r.counts.clashes), 1), firstAt: { p10: q(firstClash, 0.1), p50: q(firstClash, 0.5), p90: q(firstClash, 0.9) }, interval: { p10: q(interClash, 0.1), p50: q(interClash, 0.5), p90: q(interClash, 0.9) }, fracHist: Array.from({ length: 10 }, (_, i) => clashF.filter((f) => f >= i / 10 && f < (i + 1) / 10).length), allTimesP50: q(clashT, 0.5) },
    showdownAt: { p50: q(rows.map((r) => r.showdownAt), 0.5) }, suddenShare: share((r) => r.suddenAt !== null), firstPhaseBreak: { p50: q(rows.map((r) => r.phaseBreakTimes[0]), 0.5) },
    quietOnScreen: qs.length ? { secs: +qsW.toFixed(0), far: +(qs.reduce((a, x) => a + x.far * x.secs, 0) / qsW).toFixed(3), projectile: +(qs.reduce((a, x) => a + x.projectile * x.secs, 0) / qsW).toFixed(3), knocked: +(qs.reduce((a, x) => a + x.knocked * x.secs, 0) / qsW).toFixed(3), dashing: +(qs.reduce((a, x) => a + x.dashing * x.secs, 0) / qsW).toFixed(3) } : null,
    segs: segAgg,
  };
};
const overall = agg(A);
const byCore = {};
for (const id of [...new Set(A.flatMap((r) => r.names))]) {
  const rows = A.filter((r) => r.names.includes(id));
  const a = agg(rows);
  // the core's own skill cadence
  const own = A.flatMap((r) => r.names.map((n, sl) => (n === id ? { c: r.skillCount[sl], L: r.fightLen, g: r.skillGapMean[sl] } : null)).filter(Boolean));
  byCore[NAMES[id] || id] = { n: rows.length, midContactPerS: a.segs.middle.contactPerS, midSalientPerS: a.segs.middle.salientPerS, midLongestQuietContact: a.segs.middle.longestQuietContact, midFar: a.segs.middle.farShare, longestQuietContactP50: a.longestQuietContact.p50, farShare: a.farShareSim.mean, clashes: a.clashes.mean, fightP50: a.fightLen.p50, ownSkillsPerMin: mean(own.map((x) => (x.c / x.L) * 60)), ownSkillsPerMatch: mean(own.map((x) => x.c)), ownSkillMeanGap: mean(own.map((x) => x.g)) };
}
const byPair = {};
for (const p of [...new Set(A.map((r) => r.pair))]) {
  const rows = A.filter((r) => r.pair === p);
  const a = agg(rows);
  byPair[p.split("-").map((x) => NAMES[x] || x).join("-")] = { n: rows.length, midContactPerS: a.segs.middle.contactPerS, midSalientPerS: a.segs.middle.salientPerS, midLongestQuietContactP50: a.segs.middle.longestQuietContact.p50, midQuiet2sShare: a.segs.middle.quietContact2sShare, midFar: a.segs.middle.farShare, longestQuietContactP50: a.longestQuietContact.p50, fightP50: a.fightLen.p50, clashes: a.clashes.mean, flips: a.flips.mean };
}
const pairRank = Object.entries(byPair).sort((x, y) => x[1].midContactPerS - y[1].midContactPerS);
const res = { file: inFile, FAR, overall, byCore, byPairEmptiestFirst: Object.fromEntries(pairRank), textKinds: (() => { const m = {}; for (const r of A) for (const [k, v] of Object.entries(r.textKinds)) m[k] = (m[k] || 0) + v; return Object.fromEntries(Object.entries(m).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, +(v / A.length).toFixed(2)])); })() };
fs.writeFileSync(outFile, JSON.stringify(res, null, 1));
fs.writeFileSync(outFile.replace(/\.json$/, "-rows.json"), JSON.stringify(A));
console.log(JSON.stringify(res, null, 1).slice(0, 200000));
