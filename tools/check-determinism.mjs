#!/usr/bin/env node
// Aura Clash determinism check.
//
// A seed must always play the same match. League episodes, locked seeds, the Find Best
// Duel scanner and the pre-fight odds all rely on it, and the presentation layer (effects,
// Reels frame, auto tempo, recording) must never change a result. This script opens
// duel.html in headless Chrome/Edge and checks three things:
//
//   1. Off-screen duels (several modes and maps) still give the saved results for the
//      current ruleset (tools/golden-results.json).
//   2. Live matches with ragged frame times, Clip mode, auto tempo and full drawing every
//      frame end exactly like the off-screen run, and drawing never consumes the match RNG.
//   3. Every saved league season replays to the same table, playoffs and champion.
//
// Usage:
//   node tools/check-determinism.mjs            check against the saved results
//   node tools/check-determinism.mjs --update   save results for a NEW ruleset (balance
//                                               patch) and for league seasons not saved yet
// Saved league seasons are never overwritten: a season that stops replaying is a bug.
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

// Off-screen cases: every round-robin pair once, plus the other modes and maps.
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
];
// Live cases: ragged frames, Clip mode + auto tempo, drawing every frame.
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
  try {
    await b.nav(base);
    await b.evaluate(`localStorage.clear(); true`);
    await b.nav(base);
    await b.evaluate(PAGE_HELPERS);
    const rules = await b.evaluate(`AC_DEBUG.rules ? AC_DEBUG.rules().latest : 1`);

    // 1) Off-screen duels for the current ruleset.
    const sims = {};
    for (const c of CASES) sims[c.id] = await b.evaluate(`__sim(${JSON.stringify(c)})`);
    const g = golden.duels;
    if (!g || g.rules !== rules) {
      if (UPDATE) {
        golden.duels = { rules, cases: sims };
        changed = true;
        notes.push(`Saved ${CASES.length} duel results for ruleset ${rules}.`);
      } else if (!g) {
        failures.push(`No saved duel results yet. Run with --update once to create ${path.relative(ROOT, GOLDEN)}.`);
      } else {
        failures.push(`Saved duel results are for ruleset ${g.rules}, the game is on ruleset ${rules}. If that patch is intended, run with --update.`);
      }
    } else {
      for (const c of CASES) {
        if (!g.cases[c.id]) { notes.push(`${c.id}: new case, not in the saved results (run --update to add it).`); continue; }
        if (!same(g.cases[c.id], sims[c.id])) failures.push(`${c.id} (seed ${c.seed}) changed: saved ${fmt(g.cases[c.id])} -> now ${fmt(sims[c.id])}`);
      }
      if (UPDATE) {
        const added = CASES.filter((c) => !g.cases[c.id]);
        for (const c of added) g.cases[c.id] = sims[c.id];
        if (added.length) { changed = true; notes.push(`Added ${added.length} new duel case(s).`); }
      }
    }

    // 2) Live driver == off-screen, and drawing never touches the match RNG.
    for (const id of LIVE) {
      const c = CASES.find((x) => x.id === id);
      const live = await b.evaluate(`__live(${JSON.stringify(c)})`);
      const ref = sims[id];
      const want = { t: ref.t, hp: ref.hp, ph: ref.ph, alive: ref.alive, fin: ref.fin };
      if (!same(want, live.snap)) failures.push(`${id}: the live match ended differently from the off-screen run: ${fmt(want)} vs ${fmt(live.snap)}`);
      if (!live.canDraw) notes.push("AC_DEBUG.drawFrame is missing: drawing was not checked.");
      else if (live.rngInDraw > 0) failures.push(`${id}: drawing used the match RNG on ${live.rngInDraw} frame(s). Visual randomness must use Math.random.`);
    }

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
  console.log(`\nOK: ${CASES.length} off-screen duels, ${LIVE.length} live matches with drawing, league season(s) ${Object.keys(golden.league).join(", ") || "1"} replay identically.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(2);
});
