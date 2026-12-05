// Pacing tools: spatial probe in fixed sim ticks (1/120 s, no tempo) on the instrumented copy
// (patch.mjs): wall bounces per core, corner/edge occupancy, dashes and dash whiffs,
// near-misses (an enemy blade passing within 14 px of the body edge with no hit), projectiles
// that cross an enemy blade, and how long the knocked state lasts. Read-only polling.
// Usage: node tools/pacing/probe.mjs <gameCopy> <outDir> <plan.json> [--port=0] [--dbg=0]
import fs from "node:fs";
import { launch, parseArgs } from "./lib.mjs";
const { flags, args } = parseArgs();
const [root, out, planFile] = args;
const plan = JSON.parse(fs.readFileSync(planFile, "utf8"));
fs.mkdirSync(out, { recursive: true });
const b = await launch({ root, port: flags.port, dbg: flags.dbg });
await b.nav("duel.html");
await b.evaluate(`window.__probe = function (a, c, seed, rules) {
  const D = AC_DEBUG.__mf, S = D.state();
  window.__MF = null; window.__MF_RULES = rules;
  S.mode = "standard"; S.leagueEp = null; S.duelPair = [a, c]; S.map = "sanctum";
  S.mods.orbs = S.mods.shrink = S.mods.secrets = true; S.clipMode = false; S.lockedSeed = null;
  D.reset(seed);
  const ev = [];
  window.__MF = { fx: (k, d, t) => ev.push([t, "fx:" + k]), text: (x, t) => {}, banner: () => {}, dmg: (as, ts, hp, abs, src, crit, t) => ev.push([t, "dmg", as, src, ts]) };
  const fs = S.fighters;
  const segDist = (px, py, x1, y1, x2, y2) => { const vx = x2 - x1, vy = y2 - y1; const l2 = vx * vx + vy * vy || 1; let u = ((px - x1) * vx + (py - y1) * vy) / l2; u = Math.max(0, Math.min(1, u)); return Math.hypot(px - (x1 + u * vx), py - (y1 + u * vy)); };
  let walls = [0, 0], corner = 0, edge = 0, simT = 0, nearMiss = 0, nm = [0, 0];
  const prevV = fs.map((f) => [f.vx, f.vy]);
  const dash = [null, null], whiffs = [0, 0], dashes = [0, 0], closeWhiffs = [0, 0];
  const knock = [[], []], kStart = [null, null];
  let lastHitT = [-9, -9], lastParryT = -9, prevParries = 0;
  const nmCool = [0, 0];
  const pSeen = new Map(); let projN = 0, projTouched = 0, projHitBody = 0, projTouchedThenHit = 0, projHitTick = 0;
  let fightAt = null;
  while (!S.koPending && !S.finished && S.elapsed < 150) {
    D.tick();
    const t = S.elapsed;
    if (S.intro.active) continue;
    if (fightAt === null) fightAt = t;
    if (S.clash.active) { fs.forEach((f, i) => { prevV[i] = [f.vx, f.vy]; }); continue; }
    simT += D.FIXED_DT;
    if (S.parries !== prevParries) { prevParries = S.parries; lastParryT = t; }
    projHitTick = 0;
    for (const e of ev.splice(0)) { if (e[1] === "dmg" && e[3] === "melee") lastHitT[e[4]] = t; if (e[1] === "dmg" && e[3] === "proj") projHitTick++; }
    for (const p of S.projectiles) { if (!pSeen.has(p)) { pSeen.set(p, { touched: false }); projN++; } const rec = pSeen.get(p); if (!rec.touched) { const def = fs.find((f) => f !== p.owner && f.alive); if (def) { for (const ang of def.weaponAngles) { const ca = Math.cos(ang), sa = Math.sin(ang); if (segDist(p.x, p.y, def.x + ca * def.radius, def.y + sa * def.radius, def.x + ca * (def.radius + def.weaponReach), def.y + sa * (def.radius + def.weaponReach)) <= p.r + 4) { rec.touched = true; projTouched++; break; } } } } }
    for (const [p, rec] of pSeen) { if (!S.projectiles.includes(p)) { if (projHitTick > 0) { projHitBody++; projHitTick--; if (rec.touched) projTouchedThenHit++; } pSeen.delete(p); } }
    const inset = S.wallInset;
    fs.forEach((f, i) => {
      const lo = inset + f.radius + 0.5, hi = 580 - inset - f.radius - 0.5;
      const atWall = f.x <= lo || f.x >= hi || f.y <= lo || f.y >= hi;
      const flipped = (Math.sign(f.vx) !== Math.sign(prevV[i][0]) && (f.x <= lo || f.x >= hi)) || (Math.sign(f.vy) !== Math.sign(prevV[i][1]) && (f.y <= lo || f.y >= hi));
      if (atWall && flipped) walls[i]++;
      prevV[i] = [f.vx, f.vy];
      const nx = Math.min(f.x - inset, 580 - inset - f.x), ny = Math.min(f.y - inset, 580 - inset - f.y);
      if (nx < 90 && ny < 90) corner += D.FIXED_DT / 2; else if (nx < 90 || ny < 90) edge += D.FIXED_DT / 2;
      // dash tracking
      if (f.moveState === "dash" && !dash[i]) { dash[i] = { t0: t, minD: 1e9, contact: false }; dashes[i]++; }
      if (dash[i]) {
        const o = fs[1 - i];
        dash[i].minD = Math.min(dash[i].minD, Math.hypot(f.x - o.x, f.y - o.y));
        if (lastParryT >= dash[i].t0 || lastHitT[0] >= dash[i].t0 || lastHitT[1] >= dash[i].t0) dash[i].contact = true;
        if (f.moveState !== "dash") { if (!dash[i].contact) { whiffs[i]++; if (dash[i].minD < 120) closeWhiffs[i]++; } dash[i] = null; }
      }
      // knocked spans
      if (f.knockedTimer > 0 && kStart[i] === null) kStart[i] = t;
      if (f.knockedTimer <= 0 && kStart[i] !== null) { knock[i].push(+(t - kStart[i]).toFixed(3)); kStart[i] = null; }
      // near-miss: enemy blade within 14 px of this body's hit radius, no hit on it in the last 0.25 s
      const o = fs[1 - i];
      if (nmCool[i] > 0) nmCool[i] -= D.FIXED_DT;
      else if (o.id !== "aegis") {
        let md = 1e9;
        for (const ang of o.weaponAngles) { const ca = Math.cos(ang), sa = Math.sin(ang); md = Math.min(md, segDist(f.x, f.y, o.x + ca * o.radius, o.y + sa * o.radius, o.x + ca * (o.radius + o.weaponReach), o.y + sa * (o.radius + o.weaponReach))); }
        const edgeD = md - (f.radius + 7);
        if (edgeD > 0 && edgeD <= 14 && t - lastHitT[i] > 0.25 && t - lastParryT > 0.25) { nearMiss++; nm[i]++; nmCool[i] = 0.4; }
      }
    });
  }
  window.__MF = null;
  return { projN, projTouched, projHitBody, projTouchedThenHit, names: fs.map((f) => f.id), fight: S.elapsed - fightAt, simT, walls, corner, edge, dashes, whiffs, closeWhiffs, nearMiss, nm, knock };
}; true`);
const rows = [];
for (const j of plan) {
  const r = await b.evaluate(`window.__probe(${j.a}, ${j.b}, ${j.seed}, ${j.rules})`);
  if (r.__evalError) { console.log(r.__evalError); break; }
  rows.push(r);
}
fs.writeFileSync(`${out}/probe.json`, JSON.stringify(rows));
const mean = (a) => +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(3);
const q = (arr, p) => { const s = [...arr].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null; };
const kn = rows.flatMap((r) => r.knock.flat());
console.log(JSON.stringify({
  n: rows.length,
  wallBouncesPerCorePerMin: mean(rows.flatMap((r) => r.walls.map((w) => (w / r.simT) * 60))),
  wallBouncesPerMatch: mean(rows.map((r) => r.walls[0] + r.walls[1])),
  cornerShare: mean(rows.map((r) => r.corner / r.simT)), edgeShare: mean(rows.map((r) => r.edge / r.simT)),
  dashesPerCorePerMin: mean(rows.flatMap((r) => r.dashes.map((d) => (d / r.simT) * 60))),
  whiffShare: mean(rows.flatMap((r) => r.dashes.map((d, i) => (d ? r.whiffs[i] / d : 0)))),
  closeWhiffsPerMatch: mean(rows.map((r) => r.closeWhiffs[0] + r.closeWhiffs[1])),
  nearMissPerMatch: mean(rows.map((r) => r.nearMiss)), nearMissPerMin: mean(rows.map((r) => (r.nearMiss / r.simT) * 60)),
  projPerMatch: mean(rows.map((r) => r.projN)), projTouchedByEnemyBladeShare: +(rows.reduce((a, r) => a + r.projTouched, 0) / Math.max(1, rows.reduce((a, r) => a + r.projN, 0))).toFixed(3), projTouchedPerMatch: mean(rows.map((r) => r.projTouched)), projHitBodyPerMatch: mean(rows.map((r) => r.projHitBody)), projHitsThatTouchedBladeFirst: +(rows.reduce((a, r) => a + r.projTouchedThenHit, 0) / Math.max(1, rows.reduce((a, r) => a + r.projHitBody, 0))).toFixed(3),
  knockedSpan: { n: kn.length, p50: q(kn, 0.5), p90: q(kn, 0.9) },
}, null, 1));
await b.close();
process.exit(0);
