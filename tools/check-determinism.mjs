#!/usr/bin/env node
// Aura Clash determinism check.
//
// A seed must always play the same match. League episodes, locked seeds, the Find Best
// Duel scanner and the pre-fight odds all rely on it, and the presentation layer (effects,
// Reels frame, auto tempo, recording) must never change a result. This script opens
// duel.html in headless Chrome/Edge and checks three things:
//
//   1. Off-screen duels (several modes and maps) still give the saved results, for every
//      ruleset (balance patch) the game knows: each ruleset keeps its own saved results in
//      tools/golden-results.json (`duels: { "<ruleset id>": { "<case id>": result } }`),
//      and the page plays the cases on that ruleset through AC_DEBUG.forceRules.
//   2. Live matches with ragged frame times, Clip mode, auto tempo and full drawing every
//      frame end exactly like the off-screen run, and drawing never consumes the match RNG
//      (all live cases on the newest ruleset, one on each older ruleset from 2 on).
//   3. Every saved league season replays to the same table, playoffs and champion.
//
// Usage:
//   node tools/check-determinism.mjs                check every ruleset against its results
//   node tools/check-determinism.mjs --rules=2,3    check only these rulesets' duels (the
//                                                   league seasons are always checked)
//   node tools/check-determinism.mjs --update       save results for a ruleset that has none
//                                                   yet (a NEW patch), new duel cases, and
//                                                   league seasons not saved yet
//   node tools/check-determinism.mjs --update --redo=3
//                                                   re-save the NEWEST ruleset's duels while
//                                                   that patch is still being tuned (refused
//                                                   for older rulesets)
// Saved results of a released ruleset and saved league seasons are never overwritten: one
// that stops replaying is a bug. Files saved before per-ruleset results (`duels: { rules,
// cases }`) are converted on the next run, keeping their results as they are.
// Needs Node 22+ and Chrome or Edge (set CHROME_PATH to use another browser).

import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const GOLDEN = path.join(ROOT, "tools", "golden-results.json");
const UPDATE = process.argv.includes("--update");
const argList = (name) => {
  const a = process.argv.find((x) => x.startsWith(`--${name}=`));
  return a ? a.slice(name.length + 3).split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0) : null;
};
const ONLY_RULES = argList("rules");
const REDO = argList("redo") || [];

const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml", ".ogg": "audio/ogg", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".json": "application/json",
};

function findBrowser() {
  const env = process.env.CHROME_PATH;
  if (env && fs.existsSync(env)) return env;
  const pf = process.env.PROGRAMFILES || "C:/Program Files";
  const pf86 = process.env["PROGRAMFILES(X86)"] || "C:/Program Files (x86)";
  const local = process.env.LOCALAPPDATA || "";
  const candidates = [
    path.join(pf, "Google/Chrome/Application/chrome.exe"),
    path.join(pf86, "Google/Chrome/Application/chrome.exe"),
    local && path.join(local, "Google/Chrome/Application/chrome.exe"),
    path.join(pf86, "Microsoft/Edge/Application/msedge.exe"),
    path.join(pf, "Microsoft/Edge/Application/msedge.exe"),
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || null;
}

// Static server for the repo on a free local port (never 3000 or 8080).
function startServer() {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p === "/") p = "/duel.html";
    const fp = path.resolve(ROOT, "." + p);
    if (!fp.startsWith(ROOT) || path.basename(fp).startsWith(".")) { res.writeHead(403); return res.end(); }
    fs.readFile(fp, (err, buf) => {
      if (err) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { "Content-Type": MIME[path.extname(fp).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-store" });
      res.end(buf);
    });
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

async function launchBrowser(exe, profile) {
  const proc = spawn(exe, [
    "--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run",
    "--no-default-browser-check", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "about:blank",
  ], { stdio: "ignore" });
  const portFile = path.join(profile, "DevToolsActivePort");
  for (let i = 0; i < 200 && !fs.existsSync(portFile); i++) await sleep(100);
  if (!fs.existsSync(portFile)) throw new Error("the browser did not start (no DevToolsActivePort)");
  const port = fs.readFileSync(portFile, "utf8").split("\n")[0].trim();
  let target = null;
  for (let i = 0; i < 50 && !target; i++) {
    try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page"); } catch {}
    if (!target) await sleep(100);
  }
  if (!target) throw new Error("no page target in the browser");
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  const errors = [];
  let onLoad = null;
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { resolve, reject } = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) reject(new Error(JSON.stringify(m.error))); else resolve(m.result);
      return;
    }
    if (m.method === "Runtime.exceptionThrown") {
      const d = m.params.exceptionDetails;
      errors.push((d.exception?.description || d.text || "").split("\n").slice(0, 3).join(" | "));
    } else if (m.method === "Page.javascriptDialogOpening") {
      send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {});
    } else if (m.method === "Page.loadEventFired" && onLoad) {
      onLoad();
      onLoad = null;
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const i = ++id;
    pending.set(i, { resolve, reject });
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  await send("Page.enable");
  await send("Runtime.enable");
  const evaluate = async (expr) => {
    const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true, userGesture: true });
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text || "").split("\n").slice(0, 4).join(" | "));
    return r.result.value;
  };
  const nav = async (url) => {
    const loaded = new Promise((r) => { onLoad = r; });
    await send("Page.navigate", { url });
    await Promise.race([loaded, sleep(20000)]);
    for (let i = 0; i < 100; i++) {
      if (await evaluate(`Boolean(window.AC_DEBUG)`)) return;
      await sleep(100);
    }
    throw new Error("duel.html loaded without window.AC_DEBUG");
  };
  const close = async () => {
    try { await send("Browser.close"); } catch {}
    await sleep(300);
    try { proc.kill(); } catch {}
  };
  return { evaluate, nav, close, errors };
}

// Off-screen cases: every round-robin pair once, plus the other modes and maps. A case
// with `minRules` only runs on that ruleset and later ones (WILDCARD joined in Season 2).
const PAIRS = [];
for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) PAIRS.push([a, b]);
const CASES = [
  ...PAIRS.map(([a, b], i) => ({ id: `duel-${a}v${b}`, mode: "standard", map: "sanctum", p: [a, b], seed: 300001 + i * 7919 })),
  { id: "duel-pinball", mode: "standard", map: "pinball", p: [2, 4], seed: 412345 },
  { id: "duel-core", mode: "standard", map: "core", p: [3, 1], seed: 523456 },
  { id: "duel-no-mods", mode: "standard", map: "sanctum", p: [0, 5], seed: 634567, mods: { orbs: false, shrink: false, secrets: false } },
  { id: "boss", mode: "boss", map: "sanctum", p: [5, 2], seed: 745678 },
  { id: "hyper", mode: "hyper", map: "sanctum", p: [4, 0], seed: 856789 },
  { id: "royale-6", mode: "royale", map: "sanctum", royale: 6, seed: 967890 },
  { id: "royale-9", mode: "royale", map: "sanctum", royale: 9, seed: 178901 },
  { id: "duel-7v0", mode: "standard", map: "sanctum", p: [7, 0], seed: 281923, minRules: 2 },
  { id: "duel-1v7", mode: "standard", map: "sanctum", p: [1, 7], seed: 392034, minRules: 2 },
  { id: "duel-7v4", mode: "standard", map: "sanctum", p: [7, 4], seed: 503145, minRules: 2 },
];
const casesFor = (rules) => CASES.filter((c) => !c.minRules || rules >= c.minRules);
// Live cases: ragged frames, Clip mode + auto tempo, drawing every frame. All of them run
// on the newest ruleset, the first one on every older ruleset from 2 on.
const LIVE = ["duel-2v5", "duel-0v3", "royale-6"];

const PAGE_HELPERS = `(() => {
  const press = (sel) => { const el = document.querySelector(sel); if (!el) throw new Error("missing " + sel); el.click(); };
  const setToggle = (id, on) => { const el = document.getElementById(id); if (!el) return; if ((el.getAttribute("aria-pressed") === "true") !== on) el.click(); };
  window.__setup = (c) => {
    press('[data-mode="' + c.mode + '"]');
    press('[data-map="' + c.map + '"]');
    const mods = Object.assign({ orbs: true, shrink: true, secrets: true }, c.mods || {});
    setToggle("modOrbs", mods.orbs); setToggle("modShrink", mods.shrink); setToggle("modSecrets", mods.secrets);
    if (c.royale) {
      const inp = document.getElementById("royaleCountInput");
      inp.value = String(c.royale);
      inp.dispatchEvent(new Event("input", { bubbles: true }));
      inp.dispatchEvent(new Event("change", { bubbles: true }));
    }
    if (c.p) {
      document.querySelectorAll("#duelP1Pills button")[c.p[0]].click();
      document.querySelectorAll("#duelP2Pills button")[c.p[1]].click();
    }
  };
  window.__snap = () => {
    const s = AC_DEBUG.getState();
    return { t: s.elapsed.toFixed(4), hp: s.fighters.map((f) => +f.hp.toFixed(3)), ph: s.fighters.map((f) => f.phasesLeft), alive: s.fighters.map((f) => f.alive), fin: s.lastHitSource || null };
  };
  window.__sim = (c) => {
    __setup(c);
    const r = AC_DEBUG.simulateDuel(c.seed);
    return Object.assign({ w: r.winner }, __snap());
  };
  window.__live = (c) => {
    __setup(c);
    if (!document.body.classList.contains("clip-mode")) document.getElementById("btnClip").click();
    setToggle("modTempo", true);
    AC_DEBUG.lockSeed(c.seed);
    document.getElementById("btnStart").click();
    const canDraw = typeof AC_DEBUG.drawFrame === "function";
    let n = 0, rnd = 24680, rngInDraw = 0, koSnap = null;
    const r01 = () => { rnd = (rnd * 1103515245 + 12345) % 2147483648; return rnd / 2147483648; };
    while (!AC_DEBUG.getState().finished && n < 200000) {
      AC_DEBUG.frameStep(0.004 + r01() * 0.03);
      if (canDraw && AC_DEBUG.drawFrame()) rngInDraw += 1;
      if (!koSnap && AC_DEBUG.getState().koPending) koSnap = __snap();
      n += 1;
    }
    document.getElementById("btnClip").click();
    AC_DEBUG.unlockSeed();
    return { snap: koSnap || __snap(), frames: n, canDraw, rngInDraw };
  };
  return true;
})()`;

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const fmt = (r) => (r ? `winner ${r.w ?? "?"}, ${r.t} s, hp ${JSON.stringify(r.hp)}` : "none");

async function main() {
  const exe = findBrowser();
  if (!exe) {
    console.error("No Chrome or Edge found. Set CHROME_PATH to a Chromium-based browser.");
    process.exit(2);
  }
  const golden = fs.existsSync(GOLDEN) ? JSON.parse(fs.readFileSync(GOLDEN, "utf8")) : { duels: null, league: {} };
  golden.league = golden.league || {};
  const server = await startServer();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "aura-det-"));
  const b = await launchBrowser(exe, profile);
  const base = `http://127.0.0.1:${server.address().port}/duel.html`;
  const failures = [];
  const notes = [];
  let changed = false;
  const summary = { sims: {}, liveRuns: 0 };
  try {
    await b.nav(base);
    await b.evaluate(`localStorage.clear(); true`);
    await b.nav(base);
    await b.evaluate(PAGE_HELPERS);
    const info = await b.evaluate(`AC_DEBUG.rules ? AC_DEBUG.rules() : { latest: 1, list: [{ id: 1 }] }`);
    const latest = info.latest;
    const canForce = await b.evaluate(`typeof AC_DEBUG.forceRules === "function"`);
    // Saved before per-ruleset results: { rules, cases } becomes { [rules]: cases }.
    if (golden.duels && Number.isInteger(golden.duels.rules) && golden.duels.cases) {
      golden.duels = { [golden.duels.rules]: golden.duels.cases };
      changed = true;
      notes.push(`Converted the saved duel results to per-ruleset results (ruleset ${Object.keys(golden.duels)[0]}, unchanged).`);
    }
    golden.duels = golden.duels || {};
    let rulesToCheck = canForce ? info.list.map((r) => r.id) : [latest];
    if (!canForce) notes.push("AC_DEBUG.forceRules is missing: only the newest ruleset was checked.");
    if (ONLY_RULES) rulesToCheck = rulesToCheck.filter((r) => ONLY_RULES.includes(r));
    for (const r of REDO) {
      if (r !== latest) failures.push(`--redo=${r} refused: only the newest ruleset (${latest}) may be re-saved; ruleset ${r} is released.`);
      else if (!UPDATE) failures.push(`--redo=${r} needs --update.`);
    }

    // 1) Off-screen duels, ruleset by ruleset.
    for (const rules of rulesToCheck) {
      if (canForce) await b.evaluate(`AC_DEBUG.forceRules(${rules})`);
      const cases = casesFor(rules);
      const res = (summary.sims[rules] = {});
      for (const c of cases) res[c.id] = await b.evaluate(`__sim(${JSON.stringify(c)})`);
      const g = golden.duels[rules];
      if (!g || (UPDATE && REDO.includes(rules) && rules === latest)) {
        if (UPDATE) {
          golden.duels[rules] = res;
          changed = true;
          notes.push(`Saved ${cases.length} duel results for ruleset ${rules}.`);
        } else {
          failures.push(`No saved duel results for ruleset ${rules}. If that patch is intended, run with --update once to save them.`);
        }
        continue;
      }
      for (const c of cases) {
        if (!g[c.id]) { if (!UPDATE) notes.push(`ruleset ${rules} ${c.id}: new case, not in the saved results (run --update to add it).`); continue; }
        if (!same(g[c.id], res[c.id])) failures.push(`ruleset ${rules} ${c.id} (seed ${c.seed}) changed: saved ${fmt(g[c.id])} -> now ${fmt(res[c.id])}`);
      }
      if (UPDATE) {
        const added = cases.filter((c) => !g[c.id]);
        for (const c of added) g[c.id] = res[c.id];
        if (added.length) { changed = true; notes.push(`Added ${added.length} new duel case(s) to ruleset ${rules}.`); }
      }
    }

    // 2) Live driver == off-screen, and drawing never touches the match RNG.
    for (const rules of rulesToCheck) {
      if (rules < 2 && rules !== latest) continue; // ruleset 1 plays live in the league check below
      for (const id of rules === latest ? LIVE : LIVE.slice(0, 1)) {
        const c = CASES.find((x) => x.id === id);
        if (canForce) await b.evaluate(`AC_DEBUG.forceRules(${rules})`);
        const live = await b.evaluate(`__live(${JSON.stringify(c)})`);
        summary.liveRuns += 1;
        const ref = summary.sims[rules][id];
        const want = { t: ref.t, hp: ref.hp, ph: ref.ph, alive: ref.alive, fin: ref.fin };
        if (!same(want, live.snap)) failures.push(`ruleset ${rules} ${id}: the live match ended differently from the off-screen run: ${fmt(want)} vs ${fmt(live.snap)}`);
        if (!live.canDraw) notes.push("AC_DEBUG.drawFrame is missing: drawing was not checked.");
        else if (live.rngInDraw > 0) failures.push(`ruleset ${rules} ${id}: drawing used the match RNG on ${live.rngInDraw} frame(s). Visual randomness must use Math.random.`);
      }
    }
    if (canForce) await b.evaluate(`AC_DEBUG.forceRules(null)`);

    // 3) League seasons replay the same table and champion.
    const seasons = Object.keys(golden.league).map(Number).filter((n) => n > 0);
    if (!seasons.includes(1)) seasons.unshift(1);
    for (const season of seasons.sort((x, y) => x - y)) {
      await b.evaluate(`localStorage.clear(); true`);
      await b.nav(base);
      await b.evaluate(PAGE_HELPERS);
      const played = await b.evaluate(`(() => {
        if (${season} > 1) {
          if (!AC_DEBUG.startSeason) return { error: "AC_DEBUG.startSeason is missing" };
          AC_DEBUG.startSeason(${season});
        }
        document.querySelector('[data-mode="league"]').click();
        for (let k = 0; k < 20; k++) {
          const btn = document.getElementById("btnLeaguePlay");
          if (btn.disabled) break;
          btn.click();
          let n = 0;
          while (!AC_DEBUG.getState().finished && n < 200000) { AC_DEBUG.frameStep(1 / 30); n += 1; }
        }
        const lg = AC_DEBUG.league();
        return { season: lg.season, rules: lg.rules ?? 1, episodes: lg.episodes.map((e) => ({ ep: e.ep, stage: e.stage, a: e.a, b: e.b, seed: e.seed, r: e.result && { w: e.result.w, l: e.result.l, margin: e.result.margin, time: e.result.time, finish: e.result.finish || null } })) };
      })()`);
      if (played.error) { failures.push(`Season ${season}: ${played.error}`); continue; }
      const saved = golden.league[season];
      if (!saved) {
        if (UPDATE) { golden.league[season] = played; changed = true; notes.push(`Saved league Season ${season} (${played.episodes.length} episodes, ruleset ${played.rules}).`); }
        else failures.push(`League Season ${season} has no saved results. Run with --update once.`);
        continue;
      }
      if (played.episodes.length !== saved.episodes.length) failures.push(`League Season ${season}: ${played.episodes.length} episodes, saved ${saved.episodes.length}.`);
      if ((saved.rules ?? 1) !== played.rules) failures.push(`League Season ${season} now plays on ruleset ${played.rules}, it was saved on ruleset ${saved.rules ?? 1}.`);
      saved.episodes.forEach((e, i) => {
        const p = played.episodes[i];
        if (!same(e, p)) failures.push(`League S${season} EP${e.ep} (${e.stage}) changed: saved ${JSON.stringify(e)} -> now ${JSON.stringify(p || null)}`);
      });
    }
    if (b.errors.length) failures.push(...b.errors.slice(0, 5).map((e) => `Page error: ${e}`));
  } finally {
    await b.close();
    server.close();
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
  }

  if (changed) fs.writeFileSync(GOLDEN, JSON.stringify(golden, null, 1) + "\n");
  for (const n of notes) console.log("note: " + n);
  if (failures.length) {
    console.log(`\nFAIL (${failures.length})`);
    for (const f of failures) console.log(" - " + f);
    process.exit(1);
  }
  const duelCount = Object.values(summary.sims).reduce((n, x) => n + Object.keys(x).length, 0);
  console.log(`\nOK: ${duelCount} off-screen duels on ruleset(s) ${Object.keys(summary.sims).join(", ")}, ${summary.liveRuns} live matches with drawing, league season(s) ${Object.keys(golden.league).join(", ") || "1"} replay identically.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(2);
});
