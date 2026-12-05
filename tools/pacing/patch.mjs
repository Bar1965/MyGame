// Pacing tools, step 1: copies the game (duel.html and what it loads) from this repo into
// <copyDir> and instruments the COPY of duel-engine.js with read-only hooks. Every hook only
// pushes a record into window.__MF and returns, so a seed plays out exactly as before
// (measure.mjs checks each live run against an off-screen replay). Never run it on the repo.
// Usage: node tools/pacing/patch.mjs <copyDir>
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const dest = process.argv[2] && path.resolve(process.argv[2]);
if (!dest) { console.error("Usage: node tools/pacing/patch.mjs <copyDir>"); process.exit(2); }
if (dest === REPO || REPO.startsWith(dest + path.sep)) { console.error("Refusing to patch the repo itself: give a scratch folder."); process.exit(2); }

const FILES = ["duel.html", "duel.css", "duel-engine.js", "duel-roster.js", "sfx-bank.js", "thumb-maker.js", "mp4-fix.js"];
fs.mkdirSync(dest, { recursive: true });
for (const f of FILES) fs.copyFileSync(path.join(REPO, f), path.join(dest, f));
fs.cpSync(path.join(REPO, "assets"), path.join(dest, "assets"), { recursive: true });

const file = path.join(dest, "duel-engine.js");
let src = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
const subs = [
  // Ruleset override for measurements (any ruleset outside league mode).
  ["  function activeRulesId() {\n", "  function activeRulesId() {\n    if (window.__MF_RULES) return window.__MF_RULES;\n"],
  ["  function fxMoment(kind, d = {}) {\n    if (HEADLESS) return;", "  function fxMoment(kind, d = {}) {\n    if (window.__MF) window.__MF.fx(kind, d, state.elapsed);\n    if (HEADLESS) return;"],
  ["  function spawnText(x, y, text, color = \"#ffffff\", scale = 1, life = 0.85, alpha = 1) {\n    if (HEADLESS) return;", "  function spawnText(x, y, text, color = \"#ffffff\", scale = 1, life = 0.85, alpha = 1) {\n    if (window.__MF) window.__MF.text(text, state.elapsed);\n    if (HEADLESS) return;"],
  ["  function triggerSecretBanner(text, color) {\n    if (HEADLESS) return;", "  function triggerSecretBanner(text, color) {\n    if (window.__MF) window.__MF.banner(\"secret\", text, state.elapsed);\n    if (HEADLESS) return;"],
  ["  function triggerAlertBanner(msg) {\n", "  function triggerAlertBanner(msg) {\n    if (window.__MF) window.__MF.banner(\"alert\", msg, state.elapsed);\n"],
  ["    target.hp = Math.max(0, target.hp - hpDmg);\n    target.flashTimer = 0.11;\n", "    target.hp = Math.max(0, target.hp - hpDmg);\n    target.flashTimer = 0.11;\n    if (window.__MF) window.__MF.dmg(attacker && attacker !== target ? attacker.slot : -1, target.slot, hpDmg, absorbed, sourceKind, isCrit, state.elapsed);\n"],
  // Extra debug handles (read-only access to the match state + the fixed tick).
  ["  window.AC_DEBUG = {\n", "  window.AC_DEBUG = {\n    __mf: {\n      state: () => state,\n      reset: (seed) => resetMatch(true, false, seed),\n      tick: () => { simTick(); updateVisuals(FIXED_DT, FIXED_DT); },\n      sim: (seed, w) => simulateDuel(seed, w),\n      rngState: () => rngState,\n      share: (f) => remainingHp(f) / totalHpFor(f),\n      tune: () => ({ ...TUNE }),\n      FIXED_DT,\n      TEMPO,\n    },\n"],
];
for (const [a, b] of subs) {
  const n = src.split(a).length - 1;
  if (n !== 1) { console.error("anchor count", n, JSON.stringify(a.slice(0, 80))); process.exit(1); }
  src = src.replace(a, b);
}
fs.writeFileSync(file, src);
console.log(`copied the game to ${dest} and patched ${subs.length} anchors`);
