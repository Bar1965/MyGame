// Pacing tools, step 2: runs the duels of a plan on the instrumented copy (patch.mjs) the way
// a REC plays them: league conditions (Sanctum, orbs + shrink + secrets, standard 3 phases),
// the real-time driver (AC_DEBUG.frameStep at 1/60 s) with Clip mode, auto tempo and the
// skill intro on, so the forecast, hit-stop, drama slow-mo and the 2x fast-forward behave as
// in a recording. Logs every hook event with its sim time and one sample per 60 fps frame
// (distance, flags, tempo, HP shares, projectiles, tension, wall inset), then replays the
// seed off-screen (simulateDuel) to check that the instrumented live run ended identically.
//
// Workflow (all paths relative to the repo root; use a scratch folder outside the repo):
//   node tools/pacing/patch.mjs ../scratch/game                 copy + instrument the game
//   node tools/pacing/make-plan.mjs --rules=3 > ../scratch/plan.json   (see its header)
//   node tools/pacing/measure.mjs ../scratch/game ../scratch/r3 ../scratch/plan.json
//   node tools/pacing/analyze-mf.mjs ../scratch/r3/runs.jsonl ../scratch/r3/analysis.json
//   node tools/pacing/analyze2.mjs ../scratch/r3/runs.jsonl ../scratch/r3/analysis2.json
//   node tools/pacing/summary.mjs ../scratch/r3/runs.jsonl [../scratch/r2/runs.jsonl]
//   node tools/pacing/probe.mjs ../scratch/game ../scratch/probe ../scratch/plan.json
// plan.json: [{ "a": 0, "b": 1, "seed": 410634, "rules": 3 }, ...] (core indices of
// duel-roster.js ARCHETYPES; "map" defaults to "sanctum"). See plan-example.json.
// Usage: node tools/pacing/measure.mjs <gameCopy> <outDir> <plan.json> [--port=0] [--dbg=0]
import fs from "node:fs";
import { launch, parseArgs } from "./lib.mjs";
const { flags, args } = parseArgs();
const [root, out, planFile] = args;
const plan = JSON.parse(fs.readFileSync(planFile, "utf8"));
fs.mkdirSync(out, { recursive: true });
const b = await launch({ root, port: flags.port, dbg: flags.dbg });
await b.nav("duel.html");

const RUNNER = `window.__runLive = function (a, c, seed, rules, map) {
  const D = AC_DEBUG.__mf;
  const S = D.state();
  window.__MF = null;
  window.__MF_RULES = rules;
  S.mode = "standard"; S.leagueEp = null; S.duelPair = [a, c]; S.map = map || "sanctum";
  S.mods.orbs = true; S.mods.shrink = true; S.mods.secrets = true;
  S.clipMode = true; S.autoTempo = true; S.showOdds = false; S.skillIntro = true; S.simSpeed = 1; S.paused = false;
  S.lockedSeed = null;
  D.reset(seed);
  const fc = S.forecast ? { time: S.forecast.time, winner: S.forecast.winner, moments: S.forecast.moments.slice() } : null;
  const ev = [];
  const R = (x) => Math.round(x * 1000);
  window.__MF = {
    fx: (kind, d, t) => { const f = d && (d.f || d.target); ev.push([R(t), "fx:" + kind, f ? f.slot : (d && d.slot != null ? d.slot : -1), f ? f.id : ""]); },
    text: (text, t) => ev.push([R(t), "text", -1, text]),
    banner: (kind, text, t) => ev.push([R(t), "banner:" + kind, -1, text]),
    dmg: (as, ts, hp, abs, src, crit, t) => ev.push([R(t), "dmg", as, src, ts, +hp.toFixed(2), +abs.toFixed(2), crit ? 1 : 0]),
  };
  const fs = S.fighters;
  const meta = { a, c, seed, rules, map: S.map, names: fs.map((f) => f.id), radius: fs.map((f) => f.radius), reach: fs.map((f) => f.weaponReach) };
  const frames = [];
  const seen = new WeakSet();
  let real = 0;
  let prevParries = 0, prevClashes = 0, prevBF = 0, prevDomain = false, prevOrbs = [];
  let koAt = null, fightAt = null;
  for (const o of S.orbs) seen.add(o);
  const dtF = 1 / 60;
  while (!S.finished && real < 400) {
    AC_DEBUG.frameStep(dtF);
    real += dtF;
    const t = S.elapsed;
    // New projectiles / wells / beams / orbs (frame granularity; the sim time is t).
    for (const p of S.projectiles) if (!seen.has(p)) { seen.add(p); ev.push([R(t), "proj+", p.owner ? p.owner.slot : -1, p.kind]); }
    for (const w of S.wells) if (!seen.has(w)) { seen.add(w); ev.push([R(t), "well+", w.owner ? w.owner.slot : -1, ""]); }
    for (const bm of S.beams) if (!seen.has(bm)) { seen.add(bm); ev.push([R(t), "beam+", -1, bm.kind]); }
    for (const o of S.orbs) if (!seen.has(o)) { seen.add(o); ev.push([R(t), "orb+", -1, o.kind]); }
    for (const o of prevOrbs) if (!S.orbs.includes(o)) ev.push([R(t), "orb-", -1, o.kind]);
    prevOrbs = S.orbs.slice();
    if (S.parries !== prevParries) { for (let k = prevParries; k < S.parries; k++) ev.push([R(t), "parry", -1, S.parryStreak]); prevParries = S.parries; }
    if (S.clashes !== prevClashes) { prevClashes = S.clashes; }
    if (S.blackFlashes !== prevBF) { prevBF = S.blackFlashes; }
    if (S.domain.active !== prevDomain) { ev.push([R(t), S.domain.active ? "domain+" : "domain-", -1, S.domain.clash ? "clash" : "solo"]); prevDomain = S.domain.active; }
    if (fightAt === null && !S.intro.active && !S.preroll.active && t > 0.5) fightAt = t;
    if (S.koPending && koAt === null) koAt = t;
    const f0 = fs[0], f1 = fs[1];
    const d = Math.hypot(f0.x - f1.x, f0.y - f1.y);
    const bits = (S.clash.active ? 1 : 0) | (S.domain.active ? 2 : 0) | (S.koPending ? 4 : 0) | (S.intro.active ? 8 : 0) | (S.preroll.active ? 16 : 0) | (S.dramaSlow.timer > 0 ? 32 : 0) | (S.hitStop > 0 ? 64 : 0) | (S.finalShowdownTriggered ? 128 : 0) | (f0.moveState === "dash" ? 256 : 0) | (f1.moveState === "dash" ? 512 : 0) | (f0.knockedTimer > 0 ? 1024 : 0) | (f1.knockedTimer > 0 ? 2048 : 0) | (f0.staggerTimer > 0 ? 4096 : 0) | (f1.staggerTimer > 0 ? 8192 : 0);
    frames.push([Math.round(real * 1000), R(t), Math.round(d), bits, Math.round(S.tempo.mul * 100), Math.round(D.share(f0) * 1000), Math.round(D.share(f1) * 1000), S.projectiles.length, Math.round(f0.tension), Math.round(f1.tension), Math.round(S.wallInset), f0.phasesLeft * 10 + f1.phasesLeft]);
  }
  window.__MF = null;
  const live = { winner: fs[0].alive && !fs[1].alive ? 0 : fs[1].alive && !fs[0].alive ? 1 : -1, koAt, fightAt, realEnd: real, parries: S.parries, clashes: S.clashes, bf: S.blackFlashes, finish: S.lastHitSource,
    skills: fs.map((f) => f.skillCount), crits: fs.map((f) => f.critsLanded), clashWon: fs.map((f) => f.clashesWon), phasesLeft: fs.map((f) => f.phasesLeft), dealt: fs.map((f) => Math.round(f.damageDealt)) };
  // Determinism check: the same seed off-screen.
  const h = D.sim(seed);
  const check = { winner: h.winner, time: +h.time.toFixed(4), match: h.winner === live.winner && Math.abs(h.time - koAt) < 1e-6, flips: h.flips, finish: h.finish };
  return { meta, fc, live, check, ev, frames };
}; true`;

const r0 = await b.evaluate(RUNNER);
if (r0 !== true) { console.log("runner err", r0); process.exit(1); }
const t0 = Date.now();
const outFile = `${out}/runs.jsonl`;
fs.writeFileSync(outFile, "");
let n = 0, mism = 0;
for (const job of plan) {
  const res = await b.evaluate(`window.__runLive(${job.a}, ${job.b}, ${job.seed}, ${job.rules}, ${JSON.stringify(job.map || "sanctum")})`);
  if (!res || res.__evalError) { console.log("ERR", job, res && res.__evalError); continue; }
  n++;
  if (!res.check.match) mism++;
  fs.appendFileSync(outFile, JSON.stringify(res) + "\n");
  if (n % 10 === 0 || n === plan.length) console.log(`${n}/${plan.length} ${Math.round((Date.now() - t0) / 1000)}s mism=${mism} last: ${res.meta.names.join("-")} ko=${res.live.koAt && res.live.koAt.toFixed(1)} real=${res.live.realEnd.toFixed(1)} frames=${res.frames.length} ev=${res.ev.length}`);
}
console.log("done", n, "runs, mismatches", mism, "secs", Math.round((Date.now() - t0) / 1000));
if (b.events.length) console.log("page events:", JSON.stringify(b.events.slice(0, 8)));
await b.close();
process.exit(0);
