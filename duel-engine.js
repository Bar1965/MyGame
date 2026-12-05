(function () {
  const { ARCHETYPES, TRAITS, findRivalry, drawCoreFighter, drawAfterimageGhost, drawDie, DuelSoundEngine } = window.AC;

  const ARENA_SIZE = 580;
  const WALL_PAD = 18;
  const TWO_PI = Math.PI * 2;
  const STATS_KEY = "aura_clash_stats_v1";
  const PRESET_KEY = "aura_clash_custom_preset_v1";

  // Balance & pacing values (tuned with headless simulations of thousands of duels).
  // They belong to the active ruleset (see RULESETS below), so read them through TUNE.
  const TUNE = {
    galeTempoCooldown: 4, // s between TEMPEST Gale Tempo releases
    thermalReleaseCooldown: 4, // s before SOLAR can charge Thermal Release again
    overdriveStart: 45, // s when Sudden Overdrive damage escalation begins
    overdriveRamp: 0.085, // damage multiplier gained per second of overdrive
    // "Sengit" pacing: early phases are lighter and the last phase heavier (same
    // total HP), so the Final Showdown lasts ~8s instead of evaporating in ~4s.
    earlyPhaseHpMul: 0.8,
    finalPhaseHpMul: 1.4,
    // Season 3 mechanics. Off here so rulesets 1-2 run the exact same code path (and the
    // same rng() calls) as before; ruleset 3 switches them on.
    ults: false, // per-core ultimates on their own ULT meter (see ULT_DEFS)
    ultFill: null, // ULT meter at the start, per HP dealt, per HP taken (incl. blocked), per parry, per Phase Break taken
    ultRate: null, // per-core meter multiplier, { coreId: x }
    ultPower: null, // per-core ultimate damage multiplier, { coreId: x }
    ultEvade: 0, // px/s^2 a free target steers out of a locked ultimate zone
    clashV3: false, // clash push comes from the visible HP race + overdrive, small luck term
    clashBehindW: 0, // push toward the core that is behind, per share of total HP
    clashLuck: 0, // half-width of the luck term (rulesets 1-2: 0.425 plus the |bias| floor)
    tensionPassiveMul: 1, // passive tension gain
    tensionContactMul: 1, // tension from parries, hits dealt and hits taken
    // Season 3 mechanics (ruleset 3). Every one is off here, so rulesets 1-2 never reach
    // their code and replay exactly; the numbers only matter while a flag is on.
    deflect: false, // a facing blade bats an enemy projectile back at its shooter
    deflectArc: 0.5, // cos of the widest blade-to-path angle that still deflects
    deflectRally: 3, // returns before the next blade bursts the projectile
    deflectSpeed: 1.12, // speed gained per return
    deflectCooldown: 0, // s before a blade can win another fresh projectile
    deflectDamage: 1, // damage multiplier of a returned projectile
    wallSkillAegis: 0, // wall bounces without a skill that fire AEGIS's skill (0 = off)
    wallSkillCrimson: 0, // same for CRIMSON
    wallSkillPower: 1, // damage (and AEGIS heal) multiplier of a wall-fired skill
    wallStep: 0, // px the arena wall closes at each Phase Break (0 = off)
    crackStagger: false, // a wall slam while "cracked" (just lost a phase) staggers
    crackedTime: 4, // s a core stays cracked after losing a phase
    staggerTime: 1.4, // s a stagger lasts at most (the first hit taken ends it)
    earnedCounter: false, // a parry-streak finisher gives a READ: the next dash in is countered
    readTime: 2.5, // s a READ lasts
    counterDamage: 12, // damage of the counter strike
  };

  // Rulesets ("patches"). A balance patch changes the result of every seed, so each
  // patch is a ruleset and every league season keeps the ruleset it was created with:
  // Season 1 keeps replaying the same duels after a later patch, and a new season
  // starts on the newest ruleset for its number. Ruleset 1 is the game as it was when
  // rulesets were introduced. A patch lists only what it changes, on top of the one
  // before it: `kits` overrides fields of a core in duel-roster.js (numbers or the
  // skill text shown on screen), `tune` overrides TUNE.
  //   { id: 2, fromSeason: 2, name: "Season 2 patch", kits: { tempest: { damage: 9.5 } }, tune: {} }
  // After adding one, run `node tools/check-determinism.mjs --update` to save the new
  // ruleset's results; saved league seasons must keep passing unchanged.
  const RULESETS = [
    { id: 1, fromSeason: 1, name: "Launch rules", kits: {}, tune: {} },
    // Season 2 patch: skill thresholds only (no stat changes). TEMPEST needs one more
    // parry, ABYSS drops its Void Well one hit sooner, CRIMSON cleaves one hit sooner.
    {
      id: 2,
      fromSeason: 2,
      name: "S2 Patch",
      kits: {
        tempest: {
          threshold: 3,
          skillShort: "3+ Parries: Wind Slash & +5% Crit (4s CD)",
          skillDesc: "On 3+ Parry Streak: releases Wind Shock Slashes & +5% Crit Chance for 3.5s, at most once every 4s (accelerates on Parry).",
        },
        abyss: {
          threshold: 2,
          skillShort: "2 Hits Taken: Void Well + 40% Drain",
          skillDesc: "Every 2 hits taken: drops a pulling Void Well & empowers next Warp Strike with 40% Lifesteal.",
        },
        crimson: {
          threshold: 3,
          skillShort: "3 Strikes: Cross Cleave + Pierce",
          skillDesc: "Every 3 hits (even blocked): slashes Cross Cleave & permanently gains +8% Barrier Pierce (max 64%).",
        },
      },
      tune: {},
      // Shown on the Patch Notes card: [core id, what changed, before, after, "buff" | "nerf"].
      notes: [
        ["tempest", "Gale Tempo parry streak", "2", "3", "nerf"],
        ["abyss", "Void Well every N hits taken", "3", "2", "buff"],
        ["crimson", "Cross Cleave every N strikes", "4", "3", "buff"],
      ],
      // Optional last beat of the Patch Notes video: a core id from duel-roster.js drawn
      // big, a title and one line. Presentation only; it never changes a match.
      teaser: { core: "wildcard", title: "NEW CHALLENGER", line: "EPISODE 1 • RELEGATION MATCH" },
    },
    // Season 3 patch: every core gets a signature ultimate on its own ULT meter, the Blade
    // Storm Clash comes about half as often, decided by the HP race the viewer sees, and
    // the middle of a fight gets new mechanics, each behind its own TUNE flag (deflect,
    // wall-bounce skills, wall step, cracked stagger, earned counter), tuned with
    // off-screen duels of the league cores. Deflect costs AETHER most of all (its orbs meet
    // the rival's blade head-on), so its Reverse Pulse comes one block sooner; the closing
    // wall and wall-fired Novas favour AEGIS, so its blade hits a little lighter. CRIMSON's
    // blade hits a little lighter too and its wall Cleave takes 10 bounces; SOLAR's Thermal
    // Release recharges in 3 s instead of 4.
    // No patch notes yet, so the Patch Notes video keeps showing Season 2's.
    {
      id: 3,
      fromSeason: 3,
      name: "S3 Patch",
      kits: {
        aether: {
          threshold: 3,
          skillShort: "3 Blocks: 10% Heal + Repel Orbs",
          skillDesc: "Every 3 Repel Barrier blocks: heals 10% HP (max 2x/phase) & fires Convergence + Divergence Orbs.",
        },
        aegis: {
          damage: 12.5,
          skillDesc: "Heavy non-reversing core. After blocking 38 DMG: erupts Bastion Nova + heals 12% HP (max 2x/phase). Every 10 wall bounces: a half-power Nova.",
        },
        crimson: {
          damage: 14,
          skillDesc: "Every 3 hits (even blocked): slashes Cross Cleave & permanently gains +8% Barrier Pierce (max 64%). Every 10 wall bounces: a half-power Cleave.",
        },
        solar: {
          skillShort: "6 Heat: Flares + Plasma Beam (3s CD)",
          skillDesc: "Every 6 hits, parries or body clashes: fires ricochet Solar Flares & sweeps a Heavy Plasma Beam (recharges for 3s after firing).",
        },
      },
      tune: {
        ults: true,
        // Meter: about 1.6 ultimates per core a match, the first ~21 s after FIGHT (AEGIS's
        // ~28 s). A Phase Break taken fills a big chunk, so the core that is behind often
        // answers with its ultimate (a comeback the viewer can see coming on the ULT gauge).
        ultFill: { start: 30, dealt: 0.085, taken: 0.06, parry: 1.0, phaseBreak: 45 },
        // ULT_DEFS give every ultimate the same expected damage; these two are the balance
        // levers. AETHER usually leads at clash time and loses most comeback clashes, so its
        // ultimate comes sooner and hits harder; AEGIS's rush is the hardest to punish.
        ultRate: { aether: 1.3, crimson: 1.1, tempest: 0.9, aegis: 0.8 },
        ultPower: { aether: 1.35, crimson: 1.2, tempest: 0.9, aegis: 0.8 },
        ultEvade: 900,
        // Clash: tension fills at ~0.38x (about 3 clashes a match instead of ~6), and the
        // push follows the HP race (the core behind wins about 2 in 3) plus Crit Overdrive
        // and a little luck, so a clash is a likely comeback, not a sure one.
        clashV3: true,
        clashBehindW: 1.1,
        clashLuck: 0.25,
        tensionPassiveMul: 0.38,
        tensionContactMul: 0.38,
        // Mid-fight mechanics (deflect, wall-bounce skills, wall step, stagger, counter).
        deflect: true, deflectCooldown: 3, deflectDamage: 0.6,
        wallSkillAegis: 10, wallSkillCrimson: 10, wallSkillPower: 0.5,
        wallStep: 12, crackStagger: true, earnedCounter: true, counterDamage: 20,
        thermalReleaseCooldown: 3,
      },
    },
  ];
  const LATEST_RULES = RULESETS[RULESETS.length - 1].id;
  // The league is the six launch cores; a core added later (ZENITH concept) plays every
  // other mode but stays out of the league until a season roster includes it.
  const LEAGUE_CORES = 6;
  // A new core enters the league through a relegation match that opens the season:
  // the previous season's last place (round-robin table) against the challenger. The
  // winner takes the league spot for the season, the loser sits it out.
  const LEAGUE_CHALLENGERS = { 2: "wildcard" };
  const BASE_TUNE = { ...TUNE };
  const BASE_KITS = ARCHETYPES.map((k) => ({ ...k }));
  let appliedRules = 0;

  function knownRules(id) {
    return RULESETS.some((r) => r.id === id);
  }

  // The newest ruleset a season number may use.
  function rulesForSeason(season) {
    let id = RULESETS[0].id;
    for (const r of RULESETS) if (r.fromSeason <= season) id = r.id;
    return id;
  }

  // Puts the cores and TUNE in the state of ruleset `id`: base values, then every patch
  // up to it in order. Cores are patched in place so `ARCHETYPES.indexOf(kit)` and
  // every screen that shows a core's numbers keep working.
  function applyRules(id) {
    if (id === appliedRules) return;
    ARCHETYPES.forEach((k, i) => Object.assign(k, BASE_KITS[i]));
    Object.assign(TUNE, BASE_TUNE);
    for (const r of RULESETS) {
      if (r.id > id) break;
      for (const [kitId, patch] of Object.entries(r.kits || {})) {
        const k = ARCHETYPES.find((x) => x.id === kitId);
        if (k) Object.assign(k, patch);
      }
      Object.assign(TUNE, r.tune || {});
    }
    appliedRules = id;
  }

  // Skill intro: a real-time screen describing both fighters' skills, shown in the
  // Reels frame before the face-off. It runs on wall-clock time and never ticks the
  // simulation, so seeds, scanner picks and league results are unaffected.
  const PREROLL_DUR = 2.8;

  // Fixed-step simulation: the duel always advances in 1/120 s ticks, whatever the
  // display refresh rate or speed setting. Together with the seeded RNG below this
  // makes a seed replay the exact same duel (scanner picks, league episodes).
  const FIXED_DT = 1 / 120;
  const MAX_TICKS_PER_FRAME = 24;

  // Reels director (Clip/REC only). Before the match starts its seed is played once
  // off-screen to learn when the big moments and the KO happen; the live match then
  // fast-forwards the quiet stretches. Tempo only changes how many fixed ticks run per
  // real second, never what a tick does, so results, locked seeds and league episodes
  // are identical with it on or off.
  const TEMPO = {
    // Measured on 12 standard duels (1/60 s frames): FIGHT-to-KO 66 s -> 47.5 s real time,
    // a REC clip about 71 s -> 52 s. Going past 2x saved little more (2.4x: 50.6 s).
    fast: 2.0, // quiet stretches play at this speed
    hook: 2, // s of match time at real speed after FIGHT (skill intro + face-off come first)
    finale: 8, // s of match time at real speed before the KO (then the KO slow-mo)
    lead: 0.6, // real speed this long before a phase break / elimination / showdown...
    tail: 1.3, // ...and this long after it
    // Blade Storm clashes come ~6 times a match. The first and the last (forecast) play at
    // real speed from just before the lock to early in the Guard Break signature, so their
    // choreography reads; the ones in between pay that back at the fast-forward speed (was
    // 1.6x). Measured on 34 Clip duels and league episodes: REC +0.2-0.3 s on average, and
    // clips that ran close to 60 s stay within ~0.1 s of their old length.
    clash: 2.0,
    clashLead: 0.15,
    clashTail: 2.2, // the Guard Break comes 1.85 s into the clash
    domain: 1.8, // an Awakened Domain is only eased
    up: 1.6, // tempo gained per real second (eases into fast-forward)
    down: 8, // tempo lost per real second (snaps back toward real speed)
  };
  // Pre-fight win odds: this many off-screen duels of the same setup on fixed seeds,
  // so a setup always shows the same odds. A winner at or under UPSET_ODDS is an upset.
  const ODDS_SIMS = 48;
  const UPSET_ODDS = 0.35;

  // Seeded RNG (mulberry32) for every random roll that can change a match: AI
  // timing, crits, clash rolls, orb drops, relics. Visual-only randomness
  // (particles, shake, scars) keeps Math.random so it never shifts the sequence.
  let rngState = 1;
  function seedRng(seed) {
    rngState = (Number(seed) >>> 0) || 1;
  }
  function rng() {
    rngState = (rngState + 0x6d2b79f5) >>> 0;
    let t = rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  // Seeds are 6-digit numbers so they are easy to read, note down and type.
  // While the Preview tab is on, seeds come from a range above it (see PREVIEW_SEED_BASE).
  function randomSeed() {
    return (preview.on ? PREVIEW_SEED_BASE : 0) + 1 + Math.floor(Math.random() * 999999);
  }
  function seedFromText(text) {
    let h = 2166136261;
    for (const ch of String(text)) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
    return 1 + (h % 999999);
  }

  // Preview tab (sandbox for a coming season's features, see PREVIEW LAB further down).
  // Declared up here because randomSeed(), activeRulesId() and arenaSkin() read it.
  // Every league seed is seedFromText(...) = 1..999999; preview seeds are this base plus
  // such a number, so a preview can never replay a real league episode.
  const PREVIEW_SEED_BASE = 1000000;
  const preview = {
    on: false, // the real league is parked in `saved` and the sandbox is in `league`
    kind: null, // "duel" (ruleset duel) | "league" (sandbox season scene)
    saved: null, // { league, mode, leagueEp, duelPair, map, mods, lockedSeed, lockKey }
    rules: LATEST_RULES, // ruleset of preview duels, applied only while one is set up
    skin: "s2", // arena look of preview duels: "classic" | "s2"
    pair: [0, 1],
    tag: true, // PREVIEW mark on the 9:16 frame for ruleset duels (sandbox: always)
    season: 2,
    champ: -1, // pretend champion / last place of the made-up previous season
    last: -1,
    sandbox: null, // throwaway league (never saved), rebuilt when the picks change
    script: [], // made-up results the sandbox scenes are filled with, per episode index
    scenes: null, // [{ idx, stage, a, b, label, hook }] of the sandbox, for the scene picker
  };
  // Every sandbox league object -> the salt of its seeds. Kept off the object itself, so a
  // sandbox looks exactly like a league and nothing saved or imported can claim to be one.
  const sandboxSalt = new WeakMap();
  function previewDuelOn() {
    return preview.on && preview.kind === "duel" && state.mode === "standard";
  }

  // Off-screen simulation (Find Best Duel scanner): skips particles, text, sound
  // and DOM work. Gameplay code runs unchanged.
  let HEADLESS = false;

  const canvas = document.getElementById("duelCanvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  const sound = new DuelSoundEngine();

  // Persistent Battle Scars Layer (cleared on resetMatch)
  const scarCanvas = document.createElement("canvas");
  scarCanvas.width = ARENA_SIZE;
  scarCanvas.height = ARENA_SIZE;
  const scarCtx = scarCanvas.getContext("2d");

  function clearScars() {
    scarCtx.clearRect(0, 0, ARENA_SIZE, ARENA_SIZE);
  }

  function stampScar(kind, x1, y1, x2, y2, color, radius = 48) {
    if (HEADLESS) return;
    scarCtx.save();
    scarCtx.beginPath();
    scarCtx.rect(WALL_PAD + 2, WALL_PAD + 2, ARENA_SIZE - WALL_PAD * 2 - 4, ARENA_SIZE - WALL_PAD * 2 - 4);
    scarCtx.clip();
    if (kind === "line") {
      scarCtx.lineCap = "round";
      scarCtx.globalAlpha = 0.22;
      scarCtx.strokeStyle = color;
      scarCtx.lineWidth = Math.max(3, radius * 0.2);
      scarCtx.beginPath();
      scarCtx.moveTo(x1, y1);
      scarCtx.lineTo(x2, y2);
      scarCtx.stroke();
      scarCtx.globalAlpha = 0.36;
      scarCtx.strokeStyle = "#020617";
      scarCtx.lineWidth = 1.1;
      scarCtx.stroke();
    } else if (kind === "scorch") {
      const g = scarCtx.createRadialGradient(x1, y1, 2, x1, y1, radius);
      g.addColorStop(0, "rgba(2, 6, 23, 0.52)");
      g.addColorStop(0.45, "rgba(15, 23, 42, 0.20)");
      g.addColorStop(1, "rgba(0, 0, 0, 0)");
      scarCtx.globalAlpha = 1;
      scarCtx.fillStyle = g;
      scarCtx.beginPath();
      scarCtx.arc(x1, y1, radius, 0, TWO_PI);
      scarCtx.fill();
      scarCtx.globalAlpha = 0.14;
      scarCtx.fillStyle = color;
      scarCtx.beginPath();
      scarCtx.arc(x1, y1, radius * 0.42, 0, TWO_PI);
      scarCtx.fill();
      // Asymmetric hairline radial fractures rather than uniform spoke lines
      scarCtx.lineCap = "butt";
      scarCtx.lineJoin = "miter";
      scarCtx.strokeStyle = color;
      scarCtx.globalAlpha = 0.24;
      scarCtx.lineWidth = 1.1;
      for (let k = 0; k < 6; k++) {
        const a = Math.random() * TWO_PI;
        const r0 = 5 + Math.random() * 6;
        const r1 = radius * (0.42 + Math.random() * 0.44);
        const midA = a + (Math.random() - 0.5) * 0.28;
        scarCtx.beginPath();
        scarCtx.moveTo(x1 + Math.cos(a) * r0, y1 + Math.sin(a) * r0);
        scarCtx.lineTo(x1 + Math.cos(midA) * ((r0 + r1) * 0.52), y1 + Math.sin(midA) * ((r0 + r1) * 0.52));
        scarCtx.lineTo(x1 + Math.cos(a + (Math.random() - 0.5) * 0.18) * r1, y1 + Math.sin(a + (Math.random() - 0.5) * 0.18) * r1);
        scarCtx.stroke();
      }
    } else if (kind === "crack") {
      scarCtx.lineCap = "butt";
      scarCtx.lineJoin = "miter";
      const baseAng = x2 || 0;
      const veins = [];
      for (let k = 0; k < 5; k++) {
        let a = baseAng + (k - 2) * 0.44 + (Math.random() - 0.5) * 0.22;
        const segs = 3;
        const total = 18 + Math.random() * 28;
        const pts = [[x1, y1]];
        let px = x1;
        let py = y1;
        for (let s = 0; s < segs; s++) {
          a += (Math.random() - 0.5) * 0.55;
          px += Math.cos(a) * (total / segs);
          py += Math.sin(a) * (total / segs);
          pts.push([px, py]);
        }
        veins.push(pts);
      }
      scarCtx.beginPath();
      for (const v of veins) {
        scarCtx.moveTo(v[0][0], v[0][1]);
        for (let s = 1; s < v.length; s++) scarCtx.lineTo(v[s][0], v[s][1]);
      }
      scarCtx.strokeStyle = "#0f172a";
      scarCtx.globalAlpha = 0.46;
      scarCtx.lineWidth = 1.6;
      scarCtx.stroke();
      scarCtx.strokeStyle = color;
      scarCtx.globalAlpha = 0.22;
      scarCtx.lineWidth = 0.85;
      scarCtx.stroke();
    }
    scarCtx.restore();
  }

  let DPR = 1;
  // Clip mode composites the arena into an 840px-wide region of a 1080x1920 frame.
  // 1.5x (870px) covers those 840px one to one while avoiding 2x pixel-fill stutter.
  let forceHiDpiArena = false;
  function setupCanvas() {
    const want = forceHiDpiArena ? 1.5 : Math.min(window.devicePixelRatio || 1, 2);
    if (want === DPR && canvas.width === Math.round(ARENA_SIZE * want)) return;
    DPR = want;
    canvas.width = Math.round(ARENA_SIZE * DPR);
    canvas.height = Math.round(ARENA_SIZE * DPR);
    if (typeof ctx.setTransform === "function") ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  setupCanvas();
  window.addEventListener("resize", setupCanvas);

  const SVG_PLAY = `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M6 4l14 8-14 8V4z"/></svg>`;
  const SVG_PAUSE = `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>`;
  const SVG_SOUND_ON = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>`;
  const SVG_SOUND_OFF = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="m22 9-6 6M16 9l6 6"/></svg>`;
  const SVG_SUN = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>`;
  const SVG_MOON = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>`;

  const ui = {
    modeGroup: document.getElementById("modeGroup"),
    speedGroup: document.getElementById("speedGroup"),
    btnMods: document.getElementById("btnMods"),
    modsBar: document.getElementById("modsBar"),
    btnTheme: document.getElementById("btnTheme"),
    btnClip: document.getElementById("btnClip"),
    btnClean: document.getElementById("btnClean"),
    btnRecord: document.getElementById("btnRecord"),
    btnShowUi: document.getElementById("btnShowUi"),
    btnIntro: document.getElementById("btnIntro"),
    btnStart: document.getElementById("btnStart"),
    btnPause: document.getElementById("btnPause"),
    btnReset: document.getElementById("btnReset"),
    btnSound: document.getElementById("btnSound"),
    btnForceClash: document.getElementById("btnForceClash"),
    btnSpawnOrb: document.getElementById("btnSpawnOrb"),

    mapGroup: document.getElementById("mapGroup"),
    skinGroup: document.getElementById("skinGroup"),
    modOrbs: document.getElementById("modOrbs"),
    modShrink: document.getElementById("modShrink"),
    modSecrets: document.getElementById("modSecrets"),
    modPulse: document.getElementById("modPulse"),
    modSkillIntro: document.getElementById("modSkillIntro"),
    modTempo: document.getElementById("modTempo"),
    modOdds: document.getElementById("modOdds"),
    modAnnouncer: document.getElementById("modAnnouncer"),
    modBgm: document.getElementById("modBgm"),
    btnBgmFile: document.getElementById("btnBgmFile"),
    btnBgmSynth: document.getElementById("btnBgmSynth"),
    bgmFileInput: document.getElementById("bgmFileInput"),
    btnShuffle: document.getElementById("btnShuffle"),

    liveDot: document.getElementById("liveDot"),
    matchTimer: document.getElementById("matchTimer"),
    parryPill: document.getElementById("parryPill"),
    predictPill: document.getElementById("predictPill"),
    hitVignette: document.getElementById("hitVignette"),
    duelAlertBanner: document.getElementById("duelAlertBanner"),
    zoneBanner: document.getElementById("zoneBanner"),
    killFeed: document.getElementById("killFeed"),
    slowMoBadge: document.getElementById("slowMoBadge"),
    hpTugBar: document.getElementById("hpTugBar"),
    duelCards: document.getElementById("duelCards"),

    readyOverlay: document.getElementById("readyOverlay"),
    btnCloseReady: document.getElementById("btnCloseReady"),
    introTabGroup: document.getElementById("introTabGroup"),
    introRosterView: document.getElementById("introRosterView"),
    introCustomView: document.getElementById("introCustomView"),
    introHistoryView: document.getElementById("introHistoryView"),
    duelP1Pills: document.getElementById("duelP1Pills"),
    duelP2Pills: document.getElementById("duelP2Pills"),
    btnPickP1: document.getElementById("btnPickP1"),
    btnPickP2: document.getElementById("btnPickP2"),
    readyRoster: document.getElementById("readyRoster"),
    btnOverlayStart: document.getElementById("btnOverlayStart"),

    // Custom Editor elements
    cP1Name: document.getElementById("cP1Name"),
    cP1Kit: document.getElementById("cP1Kit"),
    cP1Color: document.getElementById("cP1Color"),
    cP1Phases: document.getElementById("cP1Phases"),
    cP1Hp: document.getElementById("cP1Hp"),
    cP1Trait: document.getElementById("cP1Trait"),
    cP2Name: document.getElementById("cP2Name"),
    cP2Kit: document.getElementById("cP2Kit"),
    cP2Color: document.getElementById("cP2Color"),
    cP2Phases: document.getElementById("cP2Phases"),
    cP2Hp: document.getElementById("cP2Hp"),
    cP2Trait: document.getElementById("cP2Trait"),
    cSpeedMul: document.getElementById("cSpeedMul"),
    valSpeedMul: document.getElementById("valSpeedMul"),
    cUltMul: document.getElementById("cUltMul"),
    valUltMul: document.getElementById("valUltMul"),
    cCritRate: document.getElementById("cCritRate"),
    valCritRate: document.getElementById("valCritRate"),
    cFighterCount: document.getElementById("cFighterCount"),
    valFighterCount: document.getElementById("valFighterCount"),
    btnSavePreset: document.getElementById("btnSavePreset"),
    btnLoadPreset: document.getElementById("btnLoadPreset"),
    btnExportCode: document.getElementById("btnExportCode"),
    btnImportCode: document.getElementById("btnImportCode"),
    cShareCode: document.getElementById("cShareCode"),
    cStatusMsg: document.getElementById("cStatusMsg"),
    btnApplyCustom: document.getElementById("btnApplyCustom"),

    // History & Winner
    historySummary: document.getElementById("historySummary"),
    historyList: document.getElementById("historyList"),
    btnClearStats: document.getElementById("btnClearStats"),
    btnBackRoster: document.getElementById("btnBackRoster"),
    winnerOverlay: document.getElementById("winnerOverlay"),
    btnCloseWinX: document.getElementById("btnCloseWinX"),
    winnerAvatar: document.getElementById("winnerAvatar"),
    winnerTitle: document.getElementById("winnerTitle"),
    winnerFinishBadge: document.getElementById("winnerFinishBadge"),
    winnerSub: document.getElementById("winnerSub"),
    winnerPredictBanner: document.getElementById("winnerPredictBanner"),
    winnerStatsGrid: document.getElementById("winnerStatsGrid"),
    winnerBreakdown: document.getElementById("winnerBreakdown"),
    btnRematch: document.getElementById("btnRematch"),
    btnWinnerSetup: document.getElementById("btnWinnerSetup"),
    btnCloseWin: document.getElementById("btnCloseWin"),
    tourneyOverlay: document.getElementById("tourneyOverlay"),
    tourneyBadge: document.getElementById("tourneyBadge"),
    tourneyTitle: document.getElementById("tourneyTitle"),
    tourneySub: document.getElementById("tourneySub"),
    tourneyBracketGrid: document.getElementById("tourneyBracketGrid"),

    // Battle Royale & Matchup Controls
    royaleBar: document.getElementById("royaleBar"),
    royaleSizeGroup: document.getElementById("royaleSizeGroup"),
    btnRoyaleMinus: document.getElementById("btnRoyaleMinus"),
    royaleCountInput: document.getElementById("royaleCountInput"),
    btnRoyalePlus: document.getElementById("btnRoyalePlus"),
    btnShuffleRoyale: document.getElementById("btnShuffleRoyale"),
    duelPickerBox: document.getElementById("duelPickerBox"),
    royaleRosterBox: document.getElementById("royaleRosterBox"),
    royaleLineupPills: document.getElementById("royaleLineupPills"),
    btnSetupShuffleRoyale: document.getElementById("btnSetupShuffleRoyale"),

    // Auto Thumbnail Maker controls
    btnThumb: document.getElementById("btnThumb"),
    btnWinThumb: document.getElementById("btnWinThumb"),
    btnWinCaptions: document.getElementById("btnWinCaptions"),
    btnLeagueCaptions: document.getElementById("btnLeagueCaptions"),
    btnThumbCaptions: document.getElementById("btnThumbCaptions"),
    thumbModal: document.getElementById("thumbModal"),
    socialModal: document.getElementById("socialModal"),
    btnCloseSocial: document.getElementById("btnCloseSocial"),
    socialTitle: document.getElementById("socialTitle"),
    socialSub: document.getElementById("socialSub"),
    socialSpoilerGroup: document.getElementById("socialSpoilerGroup"),
    scTitleOptGroup: document.getElementById("scTitleOptGroup"),
    scYtTitle: document.getElementById("scYtTitle"),
    scYtDesc: document.getElementById("scYtDesc"),
    scIg: document.getElementById("scIg"),
    scTt: document.getElementById("scTt"),
    scPin: document.getElementById("scPin"),
    btnCopyYtTitle: document.getElementById("btnCopyYtTitle"),
    btnCopyYtDesc: document.getElementById("btnCopyYtDesc"),
    btnCopyIg: document.getElementById("btnCopyIg"),
    btnCopyTt: document.getElementById("btnCopyTt"),
    btnCopyPin: document.getElementById("btnCopyPin"),
    btnCopyAllSocial: document.getElementById("btnCopyAllSocial"),
    scStatus: document.getElementById("scStatus"),
    btnCloseThumb: document.getElementById("btnCloseThumb"),
    thumbPeakBadge: document.getElementById("thumbPeakBadge"),
    thumbCanvas: document.getElementById("thumbCanvas"),
    thumbRatioGroup: document.getElementById("thumbRatioGroup"),
    thumbStyleGroup: document.getElementById("thumbStyleGroup"),
    thumbSourceGroup: document.getElementById("thumbSourceGroup"),
    tEyebrow: document.getElementById("tEyebrow"),
    tHeadline: document.getElementById("tHeadline"),
    tSubhook: document.getElementById("tSubhook"),
    btnRandHook: document.getElementById("btnRandHook"),
    tShowPortraits: document.getElementById("tShowPortraits"),
    btnRegenThumb: document.getElementById("btnRegenThumb"),
    btnCopyThumb: document.getElementById("btnCopyThumb"),
    btnDownloadThumb: document.getElementById("btnDownloadThumb"),
    thumbStatus: document.getElementById("thumbStatus"),

    // Seeds, Find Best Duel & League
    seedPill: document.getElementById("seedPill"),
    btnScan: document.getElementById("btnScan"),
    scanStatus: document.getElementById("scanStatus"),
    scanResults: document.getElementById("scanResults"),
    introLeagueView: document.getElementById("introLeagueView"),
    leagueTitle: document.getElementById("leagueTitle"),
    leagueTable: document.getElementById("leagueTable"),
    leagueNext: document.getElementById("leagueNext"),
    leagueEpisodes: document.getElementById("leagueEpisodes"),
    leagueArchive: document.getElementById("leagueArchive"),
    btnLeaguePlay: document.getElementById("btnLeaguePlay"),
    btnLeagueRec: document.getElementById("btnLeagueRec"),
    btnLeagueRedoEp: document.getElementById("btnLeagueRedoEp"),
    btnLeagueReset: document.getElementById("btnLeagueReset"),
    btnLeagueRestart: document.getElementById("btnLeagueRestart"),
    leaguePatchBar: document.getElementById("leaguePatchBar"),
    leaguePatchInfo: document.getElementById("leaguePatchInfo"),
    btnPatchNotes: document.getElementById("btnPatchNotes"),
    btnPatchNotesRec: document.getElementById("btnPatchNotesRec"),
    btnWinRedoEp: document.getElementById("btnWinRedoEp"),
    leagueSaveStatus: document.getElementById("leagueSaveStatus"),
    btnLeagueExport: document.getElementById("btnLeagueExport"),
    btnLeagueImport: document.getElementById("btnLeagueImport"),
    leagueImportInput: document.getElementById("leagueImportInput"),
  };

  function defaultCustomConfig() {
    return {
      p1: { kit: 0, name: "AETHER", color: "#38bdf8", phases: 3, hpPerPhase: 150, trait: "none" },
      p2: { kit: 1, name: "CRIMSON", color: "#f43f5e", phases: 3, hpPerPhase: 150, trait: "none" },
      fighterCount: 2,
      speedMul: 1.0,
      ultMul: 1.0,
      critRate: 12,
    };
  }

  // Share codes and saved presets are untrusted input: names end up in HTML and
  // phases/HP drive DOM size and loop length, so every field is coerced and bounded.
  const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;
  const MAX_NAME_LEN = 14;

  function formatParryPill() {
    const p = state.parries;
    const c = state.clashes;
    return `${p} ${p === 1 ? "Parry" : "Parries"} • ${c} ${c === 1 ? "Clash" : "Clashes"}`;
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }

  function safeColor(value, fallback = "#94a3b8") {
    return HEX_COLOR_RE.test(String(value)) ? String(value) : fallback;
  }

  function cleanFighterName(value, fallback) {
    const cleaned = String(value ?? "").replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, MAX_NAME_LEN);
    return cleaned || fallback;
  }

  function boundedInt(value, min, max, fallback) {
    const n = Number.parseInt(value, 10);
    return Number.isFinite(n) ? clamp(n, min, max) : fallback;
  }

  function sanitizeFighterConfig(raw, def) {
    const src = raw && typeof raw === "object" ? raw : {};
    return {
      kit: boundedInt(src.kit, 0, ARCHETYPES.length - 1, def.kit),
      name: cleanFighterName(src.name, def.name),
      color: safeColor(src.color, def.color),
      phases: boundedInt(src.phases, 1, 5, def.phases),
      hpPerPhase: boundedInt(src.hpPerPhase, 80, 600, def.hpPerPhase),
      trait: TRAITS.some((t) => t.id === src.trait) ? src.trait : "none",
    };
  }

  const state = {
    mode: "standard",
    map: "sanctum",
    simSpeed: 1,
    darkTheme: true,
    clipMode: false,
    cleanMode: false,
    setupTab: "roster",
    duelPair: [0, 1],
    royaleCount: 4,
    royaleOrder: [0, 1, 2, 3, 4, 5],
    koCount: 0,
    pickedSide: null, // 0..N-1
    mods: {
      orbs: true,
      shrink: true,
      secrets: true,
      pulse: true,
    },
    custom: defaultCustomConfig(),
    running: false,
    paused: false,
    finished: false,
    koPending: false,
    koTimer: 0,
    koDuration: 2.0,
    koFocus: { x: ARENA_SIZE / 2, y: ARENA_SIZE / 2 },
    wonSplash: null,

    elapsed: 0,
    stepAcc: 0, // sim time not yet consumed by fixed ticks
    seed: 0, // seed of the current match
    lockedSeed: null, // when set, every reset / rematch / REC replays this seed
    lockKey: "", // setup the locked seed belongs to; changing the setup unlocks it
    scanning: false,
    scan: null, // Find Best Duel results for the current setup
    leagueEp: null, // league episode being played (index into the schedule)
    skillIntro: true, // show the skill description screen before the face-off (Clip/REC)
    autoTempo: true, // Clip/REC: fast-forward the quiet stretches (presentation only)
    showOdds: true, // Clip/REC: pre-fight win odds on the intro, UPSET! on the winner card
    arenaSkin: "auto", // Mods "Arena Skin": "auto" | "classic" | "s2" (presentation only, see arenaSkin())
    tempo: { mul: 1 }, // current auto-tempo multiplier (render side)
    forecast: null, // { seed, time, winner, moments, odds, live } for the current Clip/REC match
    preroll: { active: false, t: 0, dur: PREROLL_DUR, used: false },
    wallInset: WALL_PAD,
    wallTarget: WALL_PAD,
    wallStepAt: -1,
    wallFlash: 0,
    parries: 0,
    parryStreak: 0,
    clashes: 0,
    blackFlashes: 0,
    orbTimer: 5.5,
    relicSpawnedCount: 0,
    relicTriggerTime: 20,
    hitStop: 0,
    shakeTime: 0,
    shakeIntensity: 0,
    impactFrameTimer: 0,
    impactBoltSeeds: [],
    blackFlashCooldown: 0,
    overdriveZoneShown: false,
    finalShowdownTriggered: false,
    finalShowdownAt: null, // elapsed time when both fighters entered their last phase
    leadSwing: [0, 0], // largest HP-share deficit each fighter faced (winner card COMEBACK tag)
    lastPhaseBreak: null, // { victim, breaker, at } for the Reels phase-break pulse
    promptAt: null, // when the Reels "call it" prompt started (visual only)
    leagueOutro: null, // league result animation: { at, counted, before, after, cue flags }
    secretBanner: null, // { text, color, life, maxLife }
    duelAlertTimer: 0,
    lastHitSource: "melee",
    hudDirty: false,
    cam: { x: ARENA_SIZE * 0.5, y: ARENA_SIZE * 0.5, zoom: 1, tilt: 0, focusX: ARENA_SIZE * 0.5, focusY: ARENA_SIZE * 0.5, focusZoom: 0, focusTimer: 0, focusDur: 0.4, cinemaBars: 0, sengitPulse: 0 },
    dramaSlow: { timer: 0, dur: 0.36, minScale: 0.3 },

    intro: {
      active: false,
      timer: 0,
      duration: 1.1,
      rivalry: null,
      drawPlayed: false,
    },

    domain: {
      active: false,
      timer: 0,
      maxTime: 8.0,
      p1Id: null,
      p2Id: null,
      owner1: -1,
      owner2: -1,
      clash: false,
      cleaveTimer: 0,
      pullTimer: 0,
    },

    crystal: null,
    tourney: null,
    tourneyTimerId: null,

    clash: {
      active: false,
      p1Idx: 0,
      p2Idx: 1,
      timer: 0,
      duration: 2.2,
      balance: 0, // -1 (P1 loses) to +1 (P1 wins)
      bias: 0, // seeded + stat-weighted target momentum for Act 2 tug-of-war
      resolvedWinner: null,
      tickAudioTimer: 0,
      lockImpactDone: false,
      preBreakTriggered: false,
      midX: ARENA_SIZE * 0.5,
      midY: ARENA_SIZE * 0.5,
      axisAng: 0,
    },
    ult: newUltState(), // the one ultimate on screen (ruleset 3), see stepUlt

    fighters: [],
    hudNodes: [],
    tugNodes: [],
    bumpers: [],
    orbs: [],
    projectiles: [],
    wells: [],
    beams: [],
    slashes: [],
    impacts: [],
    shockwaves: [],
    ripples: [],
    afterimages: [],
    shatterCracks: [],
    shatterShards: [],
    particles: [],
    texts: [],
    killFeedItems: [],
    lastFrame: performance.now(),
  };

  // --- Reels frame effects (render only) ---
  // Big moments shake, flash and punch the whole 9:16 frame, and shards or confetti
  // fly out of the arena over the HUD. All of it runs on the render clock with
  // Math.random and never touches the match or its seeded RNG, so a seed replays the
  // same duel with or without effects. Only used while the Reels frame is on screen
  // or being recorded.
  const reelFx = {
    last: 0,
    shake: { at: -1e9, dur: 0, mag: 0 },
    punch: { at: -1e9, dur: 0, amt: 0, x: 540, y: 824 },
    speedBurst: { at: -1e9, dur: 0, color: "#ffffff", x: 540, y: 824 },
    flashes: [], // { at, dur, peak, color, mode: "full" | "edge" }
    rings: [], // { at, dur, x, y, r0, r1, color, width }
    stamp: null, // { at, dur, text, color, size, y }
    shards: [],
    confetti: [],
    embers: [],
    comboVoiceAt: -1e9, // sim time of the last "COMBO BREAKER" call (one per 20 s)
    koLook: null, // Season 2 KO look in progress (startKoLook)
  };

  // Render-clock juice for Desktop Arena mode (!clipMode && !recording) so desktop
  // play also gets punch zoom, edge flashes, shockwave rings, and speed-line bursts.
  const arenaFx = {
    last: 0,
    punch: { at: -1e9, dur: 0, amt: 0, x: ARENA_SIZE * 0.5, y: ARENA_SIZE * 0.5 },
    speedBurst: { at: -1e9, dur: 0, color: "#ffffff", x: ARENA_SIZE * 0.5, y: ARENA_SIZE * 0.5 },
    flashes: [],
    rings: [],
    koLook: null,
  };

  // Tension, presentation only like reelFx (reads the match, never writes it). Once a
  // core is on its last legs (final phase under 30% HP) a heartbeat takes over from the
  // Pulse rhythm and speeds up as that HP drains, a low drone swells under it and the
  // frame around the arena darkens. A core one big hit from a KO (15%) gets a red
  // lock-on ring; when both cores are that close (25%), "LAST HIT WINS!" in slow motion.
  // The KO then holds its frame for a beat before the slow motion.
  const TENSION = { danger: 0.3, lethal: 0.15, lastHit: 0.25, koFreeze: 0.22 };
  const tensionFx = {
    level: 0, // smoothed 0..1: drone volume and how dark the frame gets
    heart: 0, // heartbeat strength right now (0 = no heartbeat)
    beatAt: -1e9, // render-clock ms of the last "lub"
    nextBeat: 0,
    lethalAt: [-1e9, -1e9], // when each core entered KO range (the ring snaps in)
    lethalSeen: [false, false], // lock-on moment: once per core per match
    lastHitShown: false,
    koFreeze: 0, // seconds left of the KO hold
  };

  function resetTension() {
    tensionFx.level = 0;
    tensionFx.heart = 0;
    tensionFx.beatAt = -1e9;
    tensionFx.nextBeat = 0;
    tensionFx.lethalAt = [-1e9, -1e9];
    tensionFx.lethalSeen = [false, false];
    tensionFx.lastHitShown = false;
    tensionFx.koFreeze = 0;
    sound.stopTensionBed(false);
  }

  // HP share left in a core's final phase (1 while it still has phases to lose).
  function lastLegsShare(f) {
    return f && f.alive && f.phasesLeft === 1 ? clamp(f.hp / Math.max(1, f.maxHp), 0, 1) : 1;
  }

  function tensionLive() {
    return !HEADLESS && state.running && !state.paused && !state.finished && !state.koPending && !state.preroll.active && introClock() === null;
  }

  // Heartbeat envelope (0..1) on the render clock: the "lub", then a softer "dub".
  function heartEnv(now = animNow()) {
    const t = now - tensionFx.beatAt;
    if (t < 0 || t > 1200) return 0;
    const dub = t >= 190 ? 0.7 * Math.exp(-(t - 190) / 110) : 0;
    return clamp(Math.exp(-t / 110) + dub, 0, 1);
  }

  // Heartbeat strength for one core's HUD and side of the frame (0 when it is safe).
  function dangerBeat(f) {
    return tensionFx.heart > 0 && lastLegsShare(f) < TENSION.danger ? heartEnv() : 0;
  }

  // Red lock-on ring around a core in KO range: snaps in from wide, turns slowly and
  // tightens on every heartbeat. Arena coordinates (drawn right after the core).
  function drawLethalLock(g, f, slot, isLight) {
    // Duels only, like the rest of the tension pack (its state is sized for two cores);
    // in Royale every low core got a ring without the beep, flash or snap-in.
    if (state.fighters.length !== 2 || slot > 1) return;
    if (!tensionLive() || !f.alive || lastLegsShare(f) > TENSION.lethal) return;
    const now = animNow();
    const since = (now - tensionFx.lethalAt[slot]) / 1000;
    const snap = since < 0.3 ? 1 + 1.4 * (1 - easeOutCubic(clamp(since / 0.3, 0, 1))) : 1;
    const env = heartEnv(now);
    const R = (f.radius + 18 + 9 * (1 - env)) * snap;
    g.save();
    g.translate(f.x + (f.renderOffsetX || 0), f.y + (f.renderOffsetY || 0));
    g.rotate(now * 0.0011);
    g.globalAlpha = clamp(since / 0.12, 0, 1) * (0.72 + 0.28 * env);
    g.strokeStyle = isLight ? "#dc2626" : "#ef4444";
    g.lineCap = "round";
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      g.lineWidth = 3.2;
      g.beginPath();
      g.arc(0, 0, R, a - 0.42, a + 0.42);
      g.stroke();
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(Math.cos(a) * (R - 8), Math.sin(a) * (R - 8));
      g.lineTo(Math.cos(a) * (R + 8), Math.sin(a) * (R + 8));
      g.stroke();
    }
    g.restore();
  }

  // --- Effect tiers outside the Blade Storm Clash (presentation only) ---
  // Three weights instead of ~150 equal ones a match: T1 hits and parries stay small and
  // short, T2 (skills, crits, the end of a parry streak) gets a medium freeze and flash,
  // and only T3 (Guard Break, Phase Break, KO) gets camera zoom punches, cinema bars,
  // drama slow motion and a long freeze, so the biggest moments read as the peaks.
  // Hitstop only delays fixed ticks in the live driver (no tick runs while
  // state.hitStop > 0) and the off-screen simulation never reads it, so none of these
  // sizes can change a result.
  const HITSTOP = {
    hit: 0.018, // T1: a melee hit
    proj: 0.012, // T1: a projectile hit
    parry: [0.016, 0.03, 0.04], // T1 rising to T2 with the parry streak (1, 2, 3+)
    headOn: 0.03,
    crit: 0.045, // T2
    comboBreaker: 0.045,
    blackFlash: 0.05,
    overdrive: 0.045,
    phaseBreak: 0.11, // T3
    miracle: 0.11,
  };

  // Indicators and cues drawn on and around each core. One indicator layer per core, the
  // most important one only: the red KO lock-on (drawLethalLock) > GUARD BROKEN > CLASH
  // READY > SKILL READY > clash charging. Beside it, event cues that replace generic
  // popups ("BLOCK N" becomes a shield flash, "+N HP" a heal glow), the BLACK FLASH? tease
  // and CLOSE CALL. Render only like reelFx: written from the simulation only outside
  // HEADLESS, Math.random and the render clock only, never read back by the match.
  const GUARD_BROKEN_SEC = 0.45; // the knocked window a Guard Break gives its loser
  // band: how near (px past the rival's hit radius, which is body + 7) a blade pass must come
  // to be tracked; gap: the pass that gets the CLOSE CALL treatment; grace: how long after the
  // pass a hit or parry still cancels it. Clean passes are rarer than the raw 14 px count
  // suggests (most of those are a blade closing in a tick before it lands): measured on
  // 20 live league-condition duels, dash passes within 22 px come ~1 a match.
  const CLOSE_CALL = { band: 24, gap: 22, maxPerMatch: 3, spacing: 8, grace: 0.15, from: 4 };
  const coreFx = {
    slots: [],
    gbClash: 0, // state.clashes of the last Guard Break noticed
    gbSlot: -1, // the core that lost it
    gbAt: -1e9, // sim time of that Guard Break
    label: null, // the one transient label: { kind, text, color, x, y, at, dur }
    close: { shown: 0, lastAt: -1e9, track: [null, null], parries: 0, clashes: 0, hitCd: [0, 0], contactAt: [-1e9, -1e9], near: 0, cands: 0, gaps: [] },
  };

  function resetCoreFx() {
    coreFx.slots.length = 0;
    coreFx.gbClash = 0;
    coreFx.gbSlot = -1;
    coreFx.gbAt = -1e9;
    coreFx.label = null;
    const cc = coreFx.close;
    cc.shown = 0;
    cc.lastAt = -1e9;
    cc.track[0] = null;
    cc.track[1] = null;
    cc.parries = 0;
    cc.clashes = 0;
    cc.hitCd[0] = 0;
    cc.hitCd[1] = 0;
    cc.contactAt[0] = -1e9;
    cc.contactAt[1] = -1e9;
    cc.near = 0;
    cc.cands = 0;
    cc.gaps.length = 0;
  }

  function slotFx(f) {
    if (!coreFx.slots[f.slot]) coreFx.slots[f.slot] = { blockAt: -1e9, blockAng: 0, blockAmt: 0, blockBroke: false, healAt: -1e9, healAmt: 0 };
    return coreFx.slots[f.slot];
  }

  // Shield flash in place of the "BLOCK N" popup: the shield ring lights up on the side
  // that was hit, wider for a bigger block, and bursts when the block emptied it.
  function cueShieldBlock(target, hitX, hitY, absorbed) {
    if (HEADLESS) return;
    const s = slotFx(target);
    s.blockAt = animNow();
    s.blockAng = Math.atan2(hitY - target.y, hitX - target.x);
    s.blockAmt = absorbed;
    s.blockBroke = target.shield <= 0.01;
  }

  // Heal glow in place of the "+N HP" popup: a green aura and rising sparks, bigger for a
  // bigger heal. Two heals close together (Guard Break + Black Flash) add up.
  function cueHeal(f, gained) {
    if (HEADLESS) return;
    const s = slotFx(f);
    const now = animNow();
    s.healAmt = (now - s.healAt < 500 ? s.healAmt : 0) + gained;
    s.healAt = now;
  }

  // The one transient label of the core layer (BLACK FLASH?, CLOSE!); a new one replaces it.
  // The one transient label also carries the Season 3 calls (DEFLECT!, RALLY, READ!,
  // STAGGER!, COUNTER!), so they never pile onto each other or onto the popups. A new label
  // takes the slot unless a more important one is still young (first 60% of its time).
  const FX_LABEL_PRIO = { bf: 1, close: 1, deflect: 2, read: 2, rally: 3, stagger: 4, counter: 5 };
  // Season 3 calls sit under the core they belong to (under its name tag): hit and skill
  // popups rise above the contact point, so the call does not pile onto them. Above the
  // core instead when the bottom wall, or the rival's body or name tag, is in the way.
  const S3_LABEL_BELOW = 40; // px from the core's rim to the call: under its name tag
  const S3_LABEL_ABOVE = 44; // or over the core, clear of the STAGGER stars
  function showS3Label(kind, f, text, color, dur, size) {
    if (HEADLESS) return;
    const x = clamp(f.x, WALL_PAD + 92, ARENA_SIZE - WALL_PAD - 92);
    const hw = text.length * size * 0.31 + 6;
    const hh = size * 0.6;
    const blocked = (y) => {
      if (y < WALL_PAD + 30 || y > ARENA_SIZE - WALL_PAD - 26) return true;
      for (const o of state.fighters) {
        if (o === f || !o.alive) continue;
        const qx = clamp(o.x, x - hw, x + hw);
        const qy = clamp(o.y, y - hh, y + hh);
        if (Math.hypot(o.x - qx, o.y - qy) < o.radius + 4) return true; // the rival's body
        if (Math.abs(o.x - x) < hw + 55 && Math.abs(o.y + o.radius + 13 - y) < hh + 8) return true; // its name tag
      }
      return false;
    };
    const below = f.y + f.radius + S3_LABEL_BELOW;
    const above = f.y - f.radius - S3_LABEL_ABOVE;
    let y = !blocked(below) ? below : !blocked(above) ? above : null;
    if (y === null) y = below <= ARENA_SIZE - WALL_PAD - 26 ? below : above;
    showFxLabel(kind, text, color, x, y, dur, size, f);
  }

  function showFxLabel(kind, text, color, x, y, dur, size = 25, follow = null) {
    if (HEADLESS) return;
    const cur = coreFx.label;
    if (cur && cur.cutAt === null && (FX_LABEL_PRIO[cur.kind] || 1) > (FX_LABEL_PRIO[kind] || 1) && fxLabelAge(cur) < cur.dur * 0.6) return;
    // The GUARD BREAK / WALL SLAM plaques share the slot. A STAGGER! is the news of the wall
    // slam it comes with, so it takes that plaque's place; any other label waits until a
    // fresh plaque has been read (PLAQUE_READ s); a BLACK FLASH? or CLOSE! is only worth it
    // right away, so it is skipped instead.
    if (kind === "stagger") dropPlaques("WALL SLAM");
    const wait = Math.max(0, PLAQUE_READ - youngestPlaqueAge());
    if (wait > 0 && (kind === "bf" || kind === "close")) return;
    coreFx.label = {
      kind, text, color, dur, size,
      x: clamp(x, WALL_PAD + 92, ARENA_SIZE - WALL_PAD - 92),
      y: clamp(y, WALL_PAD + 30, ARENA_SIZE - WALL_PAD - 26),
      at: animNow(),
      wait,
      cutAt: null,
      // A Season 3 call rides with its core (same side of it) while the core drifts.
      follow,
      dy: follow ? y - follow.y : 0,
    };
  }

  // Seconds a label has been on screen (negative while it waits for a plaque).
  function fxLabelAge(L) {
    return (animNow() - L.at) / 1000 - (L.wait || 0);
  }

  // GUARD BREAK / WALL SLAM plaques (impactFx.bursts, visual only) are transient labels too:
  // one at a time, the newest replaces the last, and a plaque cuts a label that is showing.
  // Only a STAGGER! or COUNTER! still young keeps the slot from a WALL SLAM, and a fresh
  // GUARD BREAK (the clash payoff) keeps it from the WALL SLAM of the launch it caused.
  const PLAQUE_READ = 0.5;
  function youngestPlaqueAge() {
    let age = Infinity;
    for (const b of impactFx.bursts) age = Math.min(age, b.maxLife - b.life);
    return age;
  }

  function dropPlaques(text) {
    for (let i = impactFx.bursts.length - 1; i >= 0; i--) {
      if (impactFx.bursts[i].text === text && impactFx.bursts[i].maxLife - impactFx.bursts[i].life < PLAQUE_READ) impactFx.bursts.splice(i, 1);
    }
  }

  function pushPlaque(b) {
    if (HEADLESS) return;
    const L = coreFx.label;
    if (b.text === "WALL SLAM") {
      if (impactFx.bursts.some((o) => o.text === "GUARD BREAK" && o.maxLife - o.life < PLAQUE_READ)) return;
      if (L && L.cutAt === null && (FX_LABEL_PRIO[L.kind] || 1) >= 4 && fxLabelAge(L) < L.dur * 0.6) return;
    }
    if (L && L.cutAt === null) {
      const age = fxLabelAge(L);
      if (age < 0) coreFx.label = null; // still waiting: it never shows
      else L.cutAt = age;
    }
    impactFx.bursts.length = 0;
    impactFx.bursts.push(b);
  }

  // Parry streak escalation: each parry of a streak throws a bigger spark, a higher note
  // and a longer freeze (see the parry check). Only the streak is labelled. At x2 with
  // Black Flash off cooldown the next parry (or a crit) triggers it, so the frame teases
  // it first; a parry that fires Black Flash leaves the words to BLACK FLASH! itself.
  function cueParryStreak(px, py, streak, willFlash) {
    if (HEADLESS || streak < 2 || willFlash) return;
    if (streak === 2 && state.blackFlashCooldown <= 0.25) {
      showFxLabel("bf", "BLACK FLASH?", "#ef4444", px, py, 1.1);
    } else {
      spawnText(px, py - 12, `PARRY x${streak}!`, "#fde047", 1.0);
    }
  }

  // CLOSE CALL: a blade passes within CLOSE_CALL.band px of the rival's hit radius with no
  // hit on it and no parry from 0.25 s before the pass to CLOSE_CALL.grace after it (a clean
  // near-miss). Only passes made while a core is dashing count, and only the tightest get the
  // treatment: at most 3 a match, spaced out. Called once per tick by the live simulation
  // (never in HEADLESS); it only reads the match.
  function trackCloseCalls(allPts) {
    const fs = state.fighters;
    const cc = coreFx.close;
    const now = state.elapsed;
    // The ticks of a clash skip this call, so a pass from before it must not finish after it.
    const newClash = cc.clashes !== state.clashes;
    cc.clashes = state.clashes;
    if (newClash || fs.length !== 2 || !fs[0].alive || !fs[1].alive || state.clash.active || state.intro.active || state.koPending || state.finished) {
      cc.track[0] = null;
      cc.track[1] = null;
      cc.parries = state.parries;
      cc.contactAt[0] = now;
      cc.contactAt[1] = now;
      return;
    }
    const parried = state.parries !== cc.parries;
    cc.parries = state.parries;
    const dashing = fs[0].moveState === "dash" || fs[1].moveState === "dash";
    for (let s = 0; s < 2; s++) {
      const A = fs[s];
      const D = fs[1 - s];
      // This blade landing on this rival, any parry, or the rival flying knocked makes it an
      // exchange, not a dodge. (The rival striking back is fine: that is a dodge and counter.)
      const struck = A.hitCooldown > cc.hitCd[s] + 1e-6;
      cc.hitCd[s] = A.hitCooldown;
      if (parried || struck || D.knockedTimer > 0) cc.contactAt[s] = now;
      let gap = Infinity;
      let best = null;
      for (const seg of allPts[s] || []) {
        const g = distPointToSeg(D.x, D.y, seg.x1, seg.y1, seg.x2, seg.y2) - (D.radius + 7);
        if (g < gap) {
          gap = g;
          best = seg;
        }
      }
      const inBand = gap <= CLOSE_CALL.band;
      let t = cc.track[s];
      if (!t && inBand) {
        t = cc.track[s] = { minGap: Infinity, closedAt: null, dash: false, spoiled: now - cc.contactAt[s] < 0.25, x: 0, y: 0, tipX: 0, tipY: 0, ang: 0, angles: null };
      }
      if (!t) continue;
      if (inBand) {
        t.closedAt = null; // a second pass inside the grace joins the same near-miss
        if (dashing) t.dash = true;
        if (gap <= 0) t.spoiled = true; // the blade overlaps the body: it reads as a hit
        if (gap < t.minGap) {
          t.minGap = gap;
          t.x = D.x;
          t.y = D.y;
          t.tipX = best.x2;
          t.tipY = best.y2;
          t.ang = best.ang;
          t.angles = D.weaponAngles.slice();
        }
      } else if (t.closedAt === null) {
        t.closedAt = now;
      }
      if (cc.contactAt[s] === now) t.spoiled = true;
      if (t.closedAt === null || now - t.closedAt < CLOSE_CALL.grace) continue;
      cc.track[s] = null;
      if (t.spoiled) continue;
      cc.near += 1;
      if (!t.dash) continue;
      cc.cands += 1;
      if (cc.gaps.length < 64) cc.gaps.push(Math.round(t.minGap * 10) / 10);
      if (t.minGap <= CLOSE_CALL.gap && cc.shown < CLOSE_CALL.maxPerMatch && now - cc.lastAt >= CLOSE_CALL.spacing && now >= CLOSE_CALL.from) {
        cc.shown += 1;
        cc.lastAt = now;
        cueCloseCall(D, t);
      }
    }
  }

  // A white afterimage of the core where the blade grazed it, the blade's swipe, a whoosh
  // and a short CLOSE! label.
  function cueCloseCall(D, t) {
    state.afterimages.push({
      x: t.x, y: t.y, color: "#ffffff", radius: D.radius, scaleX: 1, scaleY: 1,
      weaponAngles: t.angles || [...D.weaponAngles], weaponReach: D.weaponReach,
      relicKind: null, id: D.id, phaseStage: D.phaseStage, auraSpin: D.auraSpin,
      alpha: 0.6, life: 0.45, maxLife: 0.45,
    });
    if (state.afterimages.length > 24) state.afterimages.shift();
    state.slashes.push({ x: t.tipX, y: t.tipY, ang: t.ang + Math.PI / 2, color: "#e2e8f0", life: 0.24, maxLife: 0.24 });
    sound.playCloseCall(D.x < ARENA_SIZE / 2 ? -0.5 : 0.5);
    showFxLabel("close", "CLOSE!", "#ffffff", D.x, D.y - D.radius - 34, 0.8);
  }

  // SKILL READY: one trigger away from the core's own skill (the last pip of n, or 72%+ of
  // AEGIS's block target). ABYSS (2 hits taken) sits at 1 of 2 for half the match, so it
  // is left out; its charged Warp Strike already has its own ring.
  function skillReadyCue(f) {
    const m = skillMeter(f);
    if (m.cooling || m.ready) return false;
    if (m.n === 0) return m.frac >= 0.72;
    return m.n >= 3 && m.filled === m.n - 1;
  }

  // The next parry (or a crit) fires Black Flash: a streak of 2+ with its cooldown done.
  // Duels only, outside a clash, like the BLACK FLASH? label.
  function blackFlashPrimed() {
    return state.parryStreak >= 2 && state.blackFlashCooldown <= 0.25 && !state.clash.active && state.fighters.length === 2 && !state.koPending;
  }

  // Notices a Guard Break on the first live tick after a clash ended with a winner (sim
  // time, so a frame drawn late, after a preroll for example, cannot start a stale dizzy).
  function noteGuardBreak() {
    const cl = state.clash;
    if (cl.active || cl.resolvedWinner === null || coreFx.gbClash === state.clashes) return;
    coreFx.gbClash = state.clashes;
    coreFx.gbSlot = cl.resolvedWinner === 0 ? cl.p2Idx : cl.p1Idx;
    coreFx.gbAt = state.elapsed;
  }

  // The one indicator a core shows right now, or null. Every layer that marks a core reads
  // it (drawCoreFx, drawSeason3Marks, the ultimate's READY ring in drawUltTop), so a core
  // never wears two at once. Priority: the red KO lock-on > STAGGER > GUARD BROKEN > READ >
  // ULT READY > cracked > CLASH READY > SKILL READY > clash charging. READ ranks above ULT
  // READY because the ULT gauge on the skill card already shows READY, while a READ (the
  // counter waiting for a dash) shows nowhere else. The Season 3 kinds only exist on
  // ruleset 3; the FX kinds are duels only, like the lock-on.
  function coreIndicator(f) {
    if (!f.alive || state.clash.active || state.koPending || state.finished || state.intro.active || state.preroll.active) return null;
    const duel = state.fighters.length === 2;
    if (duel && tensionLive() && lastLegsShare(f) <= TENSION.lethal) return null; // the red KO lock-on owns this core
    if (f.staggerTimer > 0) return "stagger";
    if (duel && coreFx.gbSlot === f.slot && state.elapsed - coreFx.gbAt < GUARD_BROKEN_SEC) return "dizzy";
    if (f.readTimer > 0) return "read";
    if (TUNE.ults && f.ultReady && !f.ultCasting) return "ult";
    if (f.crackedTimer > 0) return "cracked";
    if (!duel) return null;
    if (f.overcharged) return "clash";
    if (skillReadyCue(f)) return "skill";
    if (f.tension >= 85) return "charge";
    return null;
  }

  const glowSprites = new Map();
  // Soft round glow as a cached sprite (one gradient per colour, ever).
  function glowSprite(rgb) {
    let c = glowSprites.get(rgb);
    if (c) return c;
    c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const cg = c.getContext("2d");
    const gr = cg.createRadialGradient(64, 64, 6, 64, 64, 64);
    gr.addColorStop(0, `rgba(${rgb}, 0.85)`);
    gr.addColorStop(0.45, `rgba(${rgb}, 0.38)`);
    gr.addColorStop(1, `rgba(${rgb}, 0)`);
    cg.fillStyle = gr;
    cg.fillRect(0, 0, 128, 128);
    glowSprites.set(rgb, c);
    return c;
  }

  // Under the core: the heal glow.
  function drawCoreUnderFx(g, f, isLight) {
    const s = coreFx.slots[f.slot];
    if (!s || !f.alive) return;
    const age = (animNow() - s.healAt) / 1000;
    if (age >= 0.8 || age < 0) return;
    const k = 1 - age / 0.8;
    const cx = f.x + (f.renderOffsetX || 0);
    const cy = f.y + (f.renderOffsetY || 0);
    const size = f.radius * (2.3 + Math.min(1.3, s.healAmt / 16));
    g.save();
    if (!isLight) g.globalCompositeOperation = "lighter";
    g.globalAlpha = k * (isLight ? 0.7 : 0.95);
    g.drawImage(glowSprite("74, 222, 128"), cx - size, cy - size, size * 2, size * 2);
    g.restore();
  }

  // Over the core: the shield flash, the heal sparks and the one indicator.
  function drawCoreFx(g, f, kind, isLight) {
    if (!f.alive) return;
    const now = animNow();
    const r = f.radius;
    const cx = f.x + (f.renderOffsetX || 0);
    const cy = f.y + (f.renderOffsetY || 0);
    const under = isLight ? "rgba(15, 23, 42, 0.3)" : "rgba(2, 6, 23, 0.6)";
    g.save();
    g.translate(cx, cy);
    g.lineCap = "round";
    g.lineJoin = "round";
    const s = coreFx.slots[f.slot];

    if (s) {
      const bAge = (now - s.blockAt) / 1000;
      if (bAge >= 0 && bAge < 0.28) {
        const k = 1 - bAge / 0.28;
        const col = f.id === "aegis" ? "#fb923c" : "#38bdf8";
        const span = 0.55 + Math.min(1.0, s.blockAmt * 0.07);
        const R = r + 10 + 7 * (1 - k);
        g.globalAlpha = k;
        g.strokeStyle = col;
        g.lineWidth = (4 + Math.min(5, s.blockAmt * 0.35)) * (0.6 + 0.4 * k);
        g.beginPath();
        g.arc(0, 0, R, s.blockAng - span, s.blockAng + span);
        g.stroke();
        g.strokeStyle = "#ffffff";
        g.lineWidth *= 0.45;
        g.stroke();
        if (s.blockBroke) {
          // The block emptied the shield: the ring bursts outward in pieces.
          g.strokeStyle = col;
          g.lineWidth = 3;
          for (let i = 0; i < 6; i++) {
            const a = s.blockAng + (i - 2.5) * 0.5;
            const r0 = R + 2 + 14 * (1 - k);
            g.beginPath();
            g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
            g.lineTo(Math.cos(a) * (r0 + 7), Math.sin(a) * (r0 + 7));
            g.stroke();
          }
        }
        g.globalAlpha = 1;
      }
      const hAge = (now - s.healAt) / 1000;
      if (hAge >= 0 && hAge < 0.8) {
        // Rising "+" sparks (shapes, not text), three for a small heal, five for a big one.
        const n = s.healAmt >= 12 ? 5 : 3;
        g.globalAlpha = clamp((0.8 - hAge) / 0.3, 0, 1);
        for (let i = 0; i < n; i++) {
          const ph = (i * 0.37) % 1;
          const x = (i - (n - 1) / 2) * r * 0.55;
          const y = -r * 0.4 - (hAge * 70 + ph * 14);
          const sz = 4.5 + (i % 2) * 1.5;
          g.lineWidth = 5;
          g.strokeStyle = under;
          g.beginPath();
          g.moveTo(x - sz, y); g.lineTo(x + sz, y);
          g.moveTo(x, y - sz); g.lineTo(x, y + sz);
          g.stroke();
          g.lineWidth = 2.6;
          g.strokeStyle = "#4ade80";
          g.stroke();
        }
        g.globalAlpha = 1;
      }
    }

    if (kind === "dizzy") {
      // GUARD BROKEN (the clash loser's short knocked window): its guard ring bursts into
      // six white shards that fly out and fade, each with a jagged break at its end. No
      // stars, so it never reads as a STAGGER (grey core, swirl and stars).
      const age = state.elapsed - coreFx.gbAt;
      const p = clamp(age / GUARD_BROKEN_SEC, 0, 1);
      g.globalAlpha = clamp(age / 0.04, 0, 1) * clamp((GUARD_BROKEN_SEC - age) / 0.16, 0, 1);
      const R = r + 12 + 22 * easeOutCubic(p);
      const span = 0.62 - 0.22 * p;
      const turn = 0.35 * p;
      g.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k * TWO_PI) / 6 + turn;
        g.moveTo(Math.cos(a - span / 2) * R, Math.sin(a - span / 2) * R);
        g.arc(0, 0, R, a - span / 2, a + span / 2);
        // The break: a short zig-zag off the shard's leading end.
        const ex = Math.cos(a + span / 2);
        const ey = Math.sin(a + span / 2);
        g.lineTo(ex * (R + 6), ey * (R + 6));
        g.lineTo(ex * (R + 2) + Math.cos(a + span / 2 + 0.35) * 5, ey * (R + 2) + Math.sin(a + span / 2 + 0.35) * 5);
      }
      g.lineWidth = 9;
      g.strokeStyle = under;
      g.stroke();
      g.lineWidth = 4.2 - 1.6 * p;
      g.strokeStyle = "#f8fafc";
      g.stroke();
    } else if (kind === "clash") {
      // CLASH READY: a spinning gold ring with sparks, pulsing while it waits for the rival.
      const pulse = 0.5 + 0.5 * Math.sin(now * 0.012);
      const R = r + 21;
      g.lineWidth = 8;
      g.strokeStyle = under;
      g.beginPath();
      g.arc(0, 0, R, 0, TWO_PI);
      g.stroke();
      g.rotate(now * 0.004);
      g.strokeStyle = "#fde047";
      g.lineWidth = 3.4 + 1.4 * pulse;
      for (let k = 0; k < 3; k++) {
        const a0 = (k * TWO_PI) / 3;
        g.beginPath();
        g.arc(0, 0, R, a0 + 0.2, a0 + TWO_PI / 3 - 0.2);
        g.stroke();
      }
      g.strokeStyle = "#ffffff";
      g.lineWidth = 2.4;
      for (let k = 0; k < 3; k++) {
        const a = (k * TWO_PI) / 3;
        const out = 7 + 6 * pulse;
        g.beginPath();
        g.moveTo(Math.cos(a) * (R - 5), Math.sin(a) * (R - 5));
        g.lineTo(Math.cos(a + 0.09) * (R + out * 0.45), Math.sin(a + 0.09) * (R + out * 0.45));
        g.lineTo(Math.cos(a - 0.05) * (R + out), Math.sin(a - 0.05) * (R + out));
        g.stroke();
      }
    } else if (kind === "charge") {
      // Clash charging (tension 85 to 100): a gold arc filling clockwise from the top.
      const p = clamp((f.tension - 85) / 15, 0, 1);
      const R = r + 21;
      g.lineWidth = 6.5;
      g.strokeStyle = under;
      g.beginPath();
      g.arc(0, 0, R, 0, TWO_PI);
      g.stroke();
      g.lineWidth = 3.2;
      g.strokeStyle = "rgba(253, 224, 71, 0.9)";
      g.beginPath();
      g.arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + TWO_PI * Math.max(0.04, p));
      g.stroke();
    } else if (kind === "skill") {
      // SKILL READY: a ring in the core's own colour that breathes, with four inward ticks.
      const breathe = 0.5 + 0.5 * Math.sin(now * 0.0095);
      const R = r + 17 + 3.5 * breathe;
      g.lineWidth = 8;
      g.strokeStyle = under;
      g.beginPath();
      g.arc(0, 0, R, 0, TWO_PI);
      g.stroke();
      g.globalAlpha = 0.7 + 0.3 * breathe;
      g.lineWidth = 3.4 + 1.6 * breathe;
      g.strokeStyle = f.color;
      g.stroke();
      g.globalAlpha = 0.5 + 0.5 * breathe;
      g.lineWidth = 1.3;
      g.strokeStyle = "#ffffff";
      g.stroke();
      g.globalAlpha = 1;
      g.rotate(now * 0.0016);
      g.fillStyle = f.color;
      g.strokeStyle = under;
      g.lineWidth = 2;
      for (let k = 0; k < 4; k++) {
        const a = (k * TWO_PI) / 4;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const tip = R - 4;
        const base = R + 8;
        g.beginPath();
        g.moveTo(ca * tip, sa * tip);
        g.lineTo(ca * base - sa * 5, sa * base + ca * 5);
        g.lineTo(ca * base + sa * 5, sa * base - ca * 5);
        g.closePath();
        g.stroke();
        g.fill();
      }
    }
    g.restore();
  }

  // BLACK FLASH? rides under the pair, below the name tags (above them when there is no room
  // below): hit and skill popups rise above the contact point, so the tease does not pile
  // onto them, and it follows the cores as they move. Returns false once the cores have
  // drifted apart: the label would float in open arena and the next parry is not near.
  function followPair(L) {
    const [a, b] = state.fighters;
    if (!a || !b || !a.alive || !b.alive || Math.hypot(a.x - b.x, a.y - b.y) > 240) return false;
    const low = Math.max(a.y + a.radius, b.y + b.radius);
    const high = Math.min(a.y - a.radius, b.y - b.radius);
    L.x = clamp((a.x + b.x) / 2, WALL_PAD + 92, ARENA_SIZE - WALL_PAD - 92);
    L.y = low + 46 <= ARENA_SIZE - WALL_PAD - 26 ? low + 46 : Math.max(WALL_PAD + 30, high - 30);
    return true;
  }

  // The transient label (BLACK FLASH?, CLOSE!, the Season 3 calls), drawn over the popups.
  function drawFxLabel(g, isLight) {
    const L = coreFx.label;
    if (!L) return;
    if (animNow() < L.at) {
      coreFx.label = null; // the render clock went back (a new match): drop it
      return;
    }
    const age = fxLabelAge(L);
    if (age < 0) return; // waiting for a plaque to be read
    if (L.follow && L.follow.alive) {
      // Its side of the core flips (and stays flipped) when the core drifts to a wall.
      const F = L.follow;
      if (L.dy > 0 && F.y + L.dy > ARENA_SIZE - WALL_PAD - 26) L.dy = -(F.radius + S3_LABEL_ABOVE);
      else if (L.dy < 0 && F.y + L.dy < WALL_PAD + 30) L.dy = F.radius + S3_LABEL_BELOW;
      L.x = clamp(F.x, WALL_PAD + 92, ARENA_SIZE - WALL_PAD - 92);
      L.y = clamp(F.y + L.dy, WALL_PAD + 30, ARENA_SIZE - WALL_PAD - 26);
    }
    // The tease goes as soon as it is answered (a hit broke the streak, or the flash fired)
    // or the cores drift apart.
    if (L.kind === "bf" && !followPair(L) && L.cutAt === null) L.cutAt = age;
    if (L.kind === "bf" && L.cutAt === null && state.parryStreak < 2) L.cutAt = age;
    const end = L.cutAt !== null ? Math.min(L.dur, L.cutAt + 0.12) : L.dur;
    if (age >= end) {
      coreFx.label = null;
      return;
    }
    const alpha = clamp(age / 0.05, 0, 1) * clamp((end - age) / 0.16, 0, 1);
    const pop = age < 0.12 ? 1.25 - 0.25 * easeOutCubic(age / 0.12) : 1;
    const flicker = L.kind === "bf" ? 0.85 + 0.15 * Math.sin(age * 60) : 1;
    g.save();
    g.globalAlpha = alpha * flicker;
    // A "PHASE N!" or secret banner covers the top of the arena (Reels frame): keep below it.
    let ly = L.y - (L.kind === "bf" ? 0 : age * 12);
    if (state.duelAlertTimer > 0 || state.secretBanner) ly = Math.max(ly, WALL_PAD + 62);
    g.translate(L.x, ly);
    g.scale(pop, pop);
    if (L.kind === "close") g.transform(1, 0, -0.18, 1, 0, 0); // a slanted, fast-looking word
    g.font = `900 ${L.kind === "bf" ? 23 : L.size || 25}px 'Segoe UI', sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.lineWidth = 6;
    g.strokeStyle = L.kind === "bf" ? "#000000" : isLight ? "#0f172a" : "rgba(7, 11, 20, 0.95)";
    g.strokeText(L.text, 0, 0);
    g.fillStyle = L.color;
    g.fillText(L.text, 0, 0);
    g.restore();
  }

  // Season 3 looks (ruleset 3), one per mechanic, drawn in the arena so they show on the
  // desktop and in the Reels frame alike. They only read the match state.
  // Cracks: [angle, bend at the middle, bend at the rim] of each crack across a core.
  const S3_CRACKS = [[-0.5, 0.35, -0.3], [1.6, -0.3, 0.4], [3.5, 0.4, -0.25]];
  // `kind` is coreIndicator(f): only the mark it names is drawn (one indicator per core).
  function drawSeason3Marks(g, f, now, kind) {
    if (!f.alive || (kind !== "stagger" && kind !== "cracked" && kind !== "read")) return;
    const x = f.x + (f.renderOffsetX || 0);
    const y = f.y + (f.renderOffsetY || 0);
    const R = f.radius;
    g.save();
    g.lineCap = "round";
    g.lineJoin = "round";
    if (kind === "stagger") {
      // Stagger (helpless until hit, up to TUNE.staggerTime): the core goes grey, a grey
      // swirl turns on it and three stars circle over it. The stars are the stagger's
      // alone: GUARD BROKEN (a clash loss) shows its guard ring bursting instead.
      g.globalAlpha = 0.62;
      g.fillStyle = "#475569";
      g.beginPath();
      g.arc(x, y, R + 1.5, 0, TWO_PI);
      g.fill();
      g.globalAlpha = 0.9;
      g.lineWidth = 3;
      g.strokeStyle = "#e2e8f0";
      const sw = -now * 0.006;
      for (let k = 0; k < 2; k++) {
        g.beginPath();
        g.arc(x, y, R * (0.35 + 0.3 * k), sw + k * Math.PI, sw + k * Math.PI + 2.4);
        g.stroke();
      }
      g.globalAlpha = 1;
      const spin = now * 0.007;
      for (let k = 0; k < 3; k++) {
        const a = spin + (k * TWO_PI) / 3;
        const sx = x + Math.cos(a) * R * 0.95;
        const sy = y - R - 16 + Math.sin(a) * 6;
        const s = 10 + 2 * Math.sin(a);
        g.beginPath();
        for (let p = 0; p < 8; p++) {
          const rr = p % 2 === 0 ? s : s * 0.38;
          const pa = (p * Math.PI) / 4 + spin * 1.6;
          if (p === 0) g.moveTo(sx + Math.cos(pa) * rr, sy + Math.sin(pa) * rr);
          else g.lineTo(sx + Math.cos(pa) * rr, sy + Math.sin(pa) * rr);
        }
        g.closePath();
        g.lineWidth = 3;
        g.strokeStyle = "rgba(2, 6, 23, 0.9)";
        g.stroke();
        g.fillStyle = "#fde047";
        g.fill();
      }
    } else if (kind === "cracked") {
      // Cracked: cracks run across the core while they spread (CRACK_ARM s), then flash
      // white while a wall slam would stagger it.
      const age = TUNE.crackedTime - f.crackedTimer;
      const grow = clamp(age / CRACK_ARM, 0, 1);
      const armed = age >= CRACK_ARM;
      const fade = clamp(f.crackedTimer / 0.5, 0, 1);
      const base = f.slot * 0.9;
      g.beginPath();
      for (const [a0, b1, b2] of S3_CRACKS) {
        const a = a0 + base;
        g.moveTo(x + Math.cos(a) * R * 0.12, y + Math.sin(a) * R * 0.12);
        g.lineTo(x + Math.cos(a + b1) * R * 0.55 * grow, y + Math.sin(a + b1) * R * 0.55 * grow);
        g.lineTo(x + Math.cos(a + b2) * R * 1.02 * grow, y + Math.sin(a + b2) * R * 1.02 * grow);
      }
      g.globalAlpha = fade * 0.85;
      g.lineWidth = 5;
      g.strokeStyle = "rgba(2, 6, 23, 0.9)";
      g.stroke();
      g.globalAlpha = fade * (armed ? 0.7 + 0.3 * Math.sin(now * 0.025) : 0.9);
      g.lineWidth = armed ? 2.6 : 2;
      g.strokeStyle = armed ? "#ffffff" : "#cbd5e1";
      g.stroke();
    }
    if (kind === "read") {
      // READ: a ring in the core's colour; the bright arc is the time left on it. Four
      // white sight ticks point out at the rival's approach (SKILL READY's ticks point in).
      const left = clamp(f.readTimer / Math.max(0.01, TUNE.readTime), 0, 1);
      const RR = R + 11 + 2 * Math.sin(now * 0.018);
      g.globalAlpha = 1;
      g.lineWidth = 7;
      g.strokeStyle = "rgba(2, 6, 23, 0.85)";
      g.beginPath();
      g.arc(x, y, RR, 0, TWO_PI);
      g.stroke();
      g.lineWidth = 2;
      g.strokeStyle = f.color;
      g.stroke();
      g.lineWidth = 4.5;
      g.strokeStyle = "#ffffff";
      g.beginPath();
      g.arc(x, y, RR, -Math.PI / 2, -Math.PI / 2 + TWO_PI * left);
      g.stroke();
      const rot = now * 0.0012 + Math.PI / 4;
      g.beginPath();
      for (let k = 0; k < 4; k++) {
        const a = rot + (k * Math.PI) / 2;
        g.moveTo(x + Math.cos(a) * (RR + 5), y + Math.sin(a) * (RR + 5));
        g.lineTo(x + Math.cos(a) * (RR + 15), y + Math.sin(a) * (RR + 15));
      }
      g.lineWidth = 6.5;
      g.strokeStyle = "rgba(2, 6, 23, 0.85)";
      g.stroke();
      g.lineWidth = 3;
      g.strokeStyle = "#ffffff";
      g.stroke();
    }
    g.restore();
  }

  // A returned projectile wears its new side's colour (set on deflect) plus white rings,
  // one per return, so a rally reads as it builds.
  function drawRallyMark(g, pr) {
    if (!pr.rally) return;
    g.save();
    g.strokeStyle = "#ffffff";
    g.lineWidth = 2.6;
    for (let k = 0; k < Math.min(3, pr.rally); k++) {
      g.globalAlpha = 0.95 - k * 0.2;
      g.beginPath();
      g.arc(pr.x, pr.y, pr.r + 4 + k * 4.5, 0, TWO_PI);
      g.stroke();
    }
    g.restore();
  }

  // Wall step: while the wall closes after a Phase Break, and for a moment after, the strip
  // it took is shaded red and arrows on each side point inward.
  function drawWallStepBand(g, W, H) {
    if (!(state.wallStepAt >= 0)) return;
    const age = state.elapsed - state.wallStepAt;
    if (age < 0 || age > 1.6) return;
    const t = 1 - age / 1.6;
    const pad = state.wallInset;
    if (pad <= WALL_PAD + 1) return;
    g.save();
    g.globalAlpha = 0.3 * t;
    g.fillStyle = "#ef4444";
    g.beginPath();
    g.rect(WALL_PAD, WALL_PAD, W - WALL_PAD * 2, H - WALL_PAD * 2);
    g.rect(pad, pad, W - pad * 2, H - pad * 2);
    g.fill("evenodd");
    g.globalAlpha = t;
    g.strokeStyle = "#ef4444";
    g.lineWidth = 2 + 4 * t;
    g.strokeRect(pad, pad, W - pad * 2, H - pad * 2);
    const push = 10 * (1 - t);
    const tri = (cx, cy, dx, dy) => {
      const px = -dy;
      const py = dx;
      g.moveTo(cx + dx * (22 + push), cy + dy * (22 + push));
      g.lineTo(cx + dx * push + px * 15, cy + dy * push + py * 15);
      g.lineTo(cx + dx * push - px * 15, cy + dy * push - py * 15);
      g.closePath();
    };
    g.beginPath();
    // The wall steps at a Phase Break, whose "PHASE N!" banner sits over the top of the
    // arena right then: the top arrow waits for a free top edge (the strip still shows).
    if (!(state.duelAlertTimer > 0) && !state.secretBanner) tri(W / 2, pad + 6, 0, 1);
    tri(W / 2, H - pad - 6, 0, -1);
    tri(pad + 6, H / 2, 1, 0);
    tri(W - pad - 6, H / 2, -1, 0);
    g.fillStyle = "#fca5a5";
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = "rgba(2, 6, 23, 0.9)";
    g.stroke();
    g.restore();
  }

  // Called every frame by the real-time driver, never by the off-screen simulation.
  function stepTension(rawDt) {
    if (HEADLESS) return;
    const alive = state.fighters.filter((f) => f.alive);
    const live = tensionLive() && alive.length === 2;
    const f0 = alive[0];
    const f1 = alive[1];
    const s0 = live && f0 ? lastLegsShare(f0) : 1;
    const s1 = live && f1 ? lastLegsShare(f1) : 1;
    let heart = 0;
    if (Math.min(s0, s1) < TENSION.danger) {
      heart = clamp((TENSION.danger - Math.min(s0, s1)) / (TENSION.danger - 0.05), 0.2, 1);
      if (s0 < TENSION.danger && s1 < TENSION.danger) heart = Math.min(1, heart + 0.2);
    }
    tensionFx.heart = heart;
    const rate = heart > tensionFx.level ? 2.5 : 4;
    tensionFx.level += (heart - tensionFx.level) * (1 - Math.exp(-rate * rawDt));
    if (tensionFx.level < 0.003) tensionFx.level = 0;

    if (live) {
      [[f0, s0], [f1, s1]].forEach(([f, s]) => {
        if (!f) return;
        const slot = f.slot;
        if (s <= TENSION.lethal && !tensionFx.lethalSeen[slot]) {
          tensionFx.lethalSeen[slot] = true;
          tensionFx.lethalAt[slot] = animNow();
          fxMoment("lethal", { target: f, slot });
        }
      });
      if (!tensionFx.lastHitShown && s0 <= TENSION.lastHit && s1 <= TENSION.lastHit) {
        tensionFx.lastHitShown = true;
        fxMoment("lastHit");
      }
    }

    const now = animNow();
    if (heart > 0) {
      if (now >= tensionFx.nextBeat) {
        tensionFx.beatAt = now;
        tensionFx.nextBeat = now + lerp(860, 400, heart); // about 70 to 150 BPM
        sound.playHeartbeat(heart);
        // The whole arena throbs faintly on the "lub".
        const amt = 0.004 + 0.008 * heart;
        if (reelFxOn()) fxPunch(amt, 0.22, ARENA_SIZE * 0.5, ARENA_SIZE * 0.5);
        else pushPunch(arenaFx, amt, 0.22, ARENA_SIZE * 0.5, ARENA_SIZE * 0.5);
      }
    } else {
      tensionFx.nextBeat = 0; // a new heartbeat starts on the spot
    }
    sound.setTensionBed(live ? tensionFx.level : 0);
  }

  // Impact dressing for walls, body slams and knockbacks. Presentation only like
  // reelFx: spawned from the physics step but never in HEADLESS, Math.random only,
  // and nothing here is read back by the match. Floor layer: plasma gouge wakes,
  // feathered shock vapor and structural cracks. Top layer: kinetic splinters,
  // razor shockwaves, localized wall laser flare and sleek tactical callout tags.
  const impactFx = { debris: [], dust: [], skids: [], glows: [], cracks: [], rings: [], bursts: [], lastPos: [null, null] };

  function resetImpactFx() {
    for (const key of ["debris", "dust", "skids", "glows", "cracks", "rings", "bursts"]) impactFx[key].length = 0;
    impactFx.lastPos = [null, null];
  }

  // Blade Storm Clash look, presentation only like reelFx. Every clash runs the same
  // fixed 2.2 s in the simulation, so the look is planned here instead: how big this
  // clash plays (its order in the match and the phase stage), the cause chips, and the
  // Guard Break signature of the winner. Filled by fxMoment (never in HEADLESS) and by
  // the clash drawing from read-only match state, with Math.random only; the match never
  // reads any of it.
  // Per tier: size of the clash art, screen flash/ring/shake weight, camera zoom weight,
  // Guard Break slow motion [min scale, real seconds] and signature length (s of play).
  const CLASH_TIER = [
    { size: 0.8, flash: 0.65, ring: 0.75, shake: 0.7, cam: 0.75, slow: [0.4, 0.26], sig: 0.55 }, // first clash: small, quick
    { size: 0.92, flash: 0.85, ring: 0.9, shake: 0.85, cam: 0.9, slow: [0.3, 0.34], sig: 0.65 },
    { size: 1.04, flash: 1, ring: 1, shake: 1, cam: 1, slow: [0.24, 0.42], sig: 0.75 },
    { size: 1.2, flash: 1.2, ring: 1.3, shake: 1.2, cam: 1.12, slow: [0.18, 0.56], sig: 0.9 }, // last phase: biggest
  ];
  const clashFx = {
    order: 0, // state.clashes of the clash this look belongs to (1 = first of the match)
    tier: 0, // index into CLASH_TIER
    last: false, // the Reels forecast says no clash comes after this one
    spin: 1, // per-clash variation: mirror and rotation offset of the art
    rot: 0,
    chips: [[], []], // cause chips per clash side: [{ text, w }]
    brk: null, // Guard Break signature playing: see startClashSignature
  };

  function resetClashFx() {
    clashFx.order = 0;
    clashFx.tier = 0;
    clashFx.last = false;
    clashFx.chips = [[], []];
    clashFx.brk = null;
  }

  // The signature runs on play time (slow motion and tempo included, frozen on pause).
  function stepClashFx(dt) {
    const b = clashFx.brk;
    if (!b) return;
    b.age += dt;
    if (b.age >= b.dur) clashFx.brk = null;
  }

  // Which tier a clash plays at: the first one small and quick, then bigger with the
  // clash count and the phase stage, the biggest once a core is on its last phase.
  function clashTierFor(p1, p2, order) {
    const lastPhase = [p1, p2].some((f) => f.totalPhases > 1 && f.phasesLeft === 1);
    if (lastPhase || state.finalShowdownTriggered) return 3;
    if (order <= 1) return 0;
    return Math.max(p1.phaseStage, p2.phaseStage) >= 2 || order >= 4 ? 2 : 1;
  }

  // Cause chips: the visible terms of the clash bias in startForceClash, each on the
  // side it favours, strongest first. The random term is never computed or shown. The
  // phase and comeback terms both come from lost phases, so one chip covers them.
  function clashCauseChips(p1, p2) {
    const edges = state.clash.edges;
    if (edges) {
      // Ruleset 3 (clashV3): the bias is the HP race toward the core that is behind plus
      // the overdrive edge, so show exactly those two (the luck term stays hidden). A gap
      // under ~5% of total HP is too small to call a comeback.
      const chips = [[], []];
      if (Math.abs(edges.behind) >= 0.07) chips[edges.behind > 0 ? 0 : 1].push({ text: "+COMEBACK", w: Math.abs(edges.behind) });
      if (Math.abs(edges.overdrive) >= 0.025) chips[edges.overdrive > 0 ? 0 : 1].push({ text: "+OVERDRIVE", w: Math.abs(edges.overdrive) });
      for (const side of chips) side.sort((a, b) => b.w - a.w);
      return chips;
    }
    const phase = (p1.phaseStage - p2.phaseStage) * 0.24;
    const comeback = (p1.comebackMul - p2.comebackMul) * 0.42;
    const terms = [
      ["+OVERDRIVE", (p1.overdriveTimer > 0 ? 0.36 : 0) - (p2.overdriveTimer > 0 ? 0.36 : 0)],
      ["+HP", (p1.hp / Math.max(1, p1.maxHp) - p2.hp / Math.max(1, p2.maxHp)) * 0.14],
    ];
    if (phase && comeback && Math.sign(phase) === Math.sign(comeback)) terms.push(["+COMEBACK", phase + comeback]);
    else terms.push(["+PHASE", phase], ["+COMEBACK", comeback]);
    const chips = [[], []];
    // Under 0.025 (an HP gap below ~18%) the edge is too small to call a cause.
    for (const [text, w] of terms) if (Math.abs(w) >= 0.025) chips[w > 0 ? 0 : 1].push({ text, w: Math.abs(w) });
    for (const side of chips) {
      side.sort((a, b) => b.w - a.w);
      side.length = Math.min(side.length, 2);
    }
    return chips;
  }

  // Plans the look of the clash that just started (fxMoment "clashStart"; the clash
  // drawing calls it too if that was missed). Reads the match, never writes it.
  function primeClashFx() {
    const cl = state.clash;
    const p1 = state.fighters[cl.p1Idx];
    const p2 = state.fighters[cl.p2Idx];
    const c = clashFx;
    c.order = state.clashes;
    if (!p1 || !p2) return c;
    c.tier = clashTierFor(p1, p2, c.order);
    const fc = state.forecast;
    c.last = Boolean(fc && fc.live && fc.seed === state.seed && fc.clashAt && fc.clashAt.length > 1 && c.order === fc.clashAt.length);
    if (c.last) c.tier = Math.max(c.tier, 2);
    c.spin = Math.random() < 0.5 ? -1 : 1;
    c.rot = Math.random() * TWO_PI;
    c.chips = clashCauseChips(p1, p2);
    c.brk = null;
    return c;
  }

  const rndIn = (a, b) => a + Math.random() * (b - a);

  // Oriented kinetic compression on a core's body (drawn by drawCoreFighter).
  function setSquash(f, ang, amt) {
    if (HEADLESS || !f) return;
    const age = (performance.now() - (f.squashAt || -1e9)) / 1000;
    if (age < 0.10 && (f.squashAmt || 0) > amt) return; // a weaker hit never cuts a stronger one
    f.squashAt = performance.now();
    f.squashAng = ang;
    f.squashAmt = amt;
  }

  // Razor metallic/crystal splinter diamond instead of blocky cartoon rubble.
  function kineticSplinterPoly(len, w) {
    return [
      [len, 0],
      [-len * 0.25, w],
      [-len * 0.85, 0],
      [-len * 0.25, -w],
    ];
  }

  // Sharp angular stress fracture polylines fanning out from an impact point.
  function crackBranches(nx, ny, count, lenMin, lenMax) {
    const base = Math.atan2(ny, nx);
    const out = [];
    for (let i = 0; i < count; i++) {
      let ang = base + rndIn(-1.25, 1.25);
      const len = rndIn(lenMin, lenMax);
      const segs = 3 + Math.floor(Math.random() * 2);
      const pts = [[0, 0]];
      let x = 0;
      let y = 0;
      for (let s = 0; s < segs; s++) {
        ang += rndIn(-0.48, 0.48);
        x += Math.cos(ang) * (len / segs);
        y += Math.sin(ang) * (len / segs);
        pts.push([x, y]);
      }
      out.push(pts);
    }
    return out;
  }

  // Cached feathered mist sprites per theme (avoids per-particle gradient overhead in 30fps REC).
  const dustSpriteCache = { dark: null, light: null };
  function getDustSprite(isLight) {
    const key = isLight ? "light" : "dark";
    if (dustSpriteCache[key]) return dustSpriteCache[key];
    const sz = 48;
    const c = document.createElement("canvas");
    c.width = sz;
    c.height = sz;
    const dg = c.getContext("2d");
    if (dg && typeof dg.createRadialGradient === "function") {
      const rgb = isLight ? "100, 116, 139" : "203, 213, 225";
      const grad = dg.createRadialGradient(sz / 2, sz / 2, 1, sz / 2, sz / 2, sz / 2);
      grad.addColorStop(0, `rgba(${rgb}, 0.55)`);
      grad.addColorStop(0.45, `rgba(${rgb}, 0.22)`);
      grad.addColorStop(1, `rgba(${rgb}, 0)`);
      dg.fillStyle = grad;
      dg.fillRect(0, 0, sz, sz);
    }
    dustSpriteCache[key] = c;
    return c;
  }

  // A core hits a wall at (wx, wy); (inX, inY) points back into the arena.
  function spawnWallImpact(f, wx, wy, inX, inY, slam, speed) {
    if (HEADLESS || !f) return;
    const l = Math.hypot(inX, inY) || 1;
    const nx = inX / l;
    const ny = inY / l;
    const tx = -ny;
    const ty = nx;
    const ang = Math.atan2(ny, nx);
    const power = slam ? 1 : clamp((speed - 140) / 520, 0.12, 0.7);
    setSquash(f, ang, slam ? 0.15 : 0.035 + 0.055 * power);
    // Localized wall strike flare flush inside the arena rim + optional inward shock cone on slam.
    impactFx.glows.push({
      x: wx + nx * 3, y: wy + ny * 3, nx, ny, tx, ty,
      len: slam ? 210 : 54 + 86 * power, color: f.color,
      life: slam ? 0.48 : 0.24, maxLife: slam ? 0.48 : 0.24, slam: !!slam,
    });
    if (impactFx.glows.length > 10) impactFx.glows.shift();
    if (!slam && power > 0.36) {
      impactFx.rings.push({ x: wx, y: wy, ang, r0: 5, r1: 38 + 26 * power, width: 2.8, color: f.color, life: 0.20, maxLife: 0.20 });
    }
    const wisps = slam ? 6 : power > 0.42 ? 2 : 0;
    for (let i = 0; i < wisps; i++) {
      const life = rndIn(0.32, 0.54) * (slam ? 1.15 : 0.8);
      const side = rndIn(-145, 145);
      impactFx.dust.push({
        x: wx + tx * rndIn(-16, 16) + nx * 5, y: wy + ty * rndIn(-16, 16) + ny * 5,
        vx: nx * rndIn(24, 82) + tx * side, vy: ny * rndIn(24, 82) + ty * side,
        r0: rndIn(5, 9), r1: rndIn(18, 30) * (slam ? 1.25 : 0.85), alpha: slam ? 0.28 : 0.16, life, maxLife: life,
      });
    }
    if (impactFx.dust.length > 60) impactFx.dust.splice(0, impactFx.dust.length - 60);
    if (!slam) return;
    for (let i = 0; i < 12; i++) {
      const spd = rndIn(210, 560);
      const side = rndIn(-1.05, 1.05);
      const life = rndIn(0.32, 0.62);
      const vx = nx * spd * rndIn(0.45, 1.0) + tx * spd * side;
      const vy = ny * spd * rndIn(0.45, 1.0) + ty * spd * side;
      impactFx.debris.push({
        x: wx + tx * rndIn(-8, 8) + nx * 3, y: wy + ty * rndIn(-8, 8) + ny * 3,
        vx, vy,
        rot: Math.atan2(vy, vx), vr: rndIn(-8, 8),
        pts: kineticSplinterPoly(rndIn(6, 13), rndIn(1.3, 2.6)),
        color: i % 3 === 0 ? "#ffffff" : i % 3 === 1 ? f.color : "#94a3b8",
        glow: i % 3 !== 2,
        life, maxLife: life,
      });
    }
    if (impactFx.debris.length > 70) impactFx.debris.splice(0, impactFx.debris.length - 70);
    impactFx.rings.push({ x: wx, y: wy, ang, r0: 10, r1: 145, width: 5.5, color: f.color, life: 0.36, maxLife: 0.36 });
    impactFx.rings.push({ x: wx, y: wy, ang, r0: 7, r1: 96, width: 2.8, color: "#ffffff", life: 0.25, maxLife: 0.25 });
    impactFx.cracks.push({ x: wx, y: wy, color: f.color, branches: crackBranches(nx, ny, 7, 24, 66), life: 3.0, maxLife: 3.0 });
    if (impactFx.cracks.length > 8) impactFx.cracks.shift();
    pushPlaque({
      x: clamp(wx + nx * 88 + tx * (wx > ARENA_SIZE * 0.5 ? -18 : 18), 86, ARENA_SIZE - 86),
      y: clamp(wy + ny * 72, 58, ARENA_SIZE - 78),
      text: "WALL SLAM", color: f.color, rot: rndIn(-0.04, 0.04), life: 0.78, maxLife: 0.78,
    });
    spawnParticles(wx, wy, "#ffffff", 8, 460, true, ang, 0.9);
    fxMoment("wallSlam", { x: wx, y: wy });
  }

  // Two cores bump bodies; (nx, ny) points from a to b, closing = approach speed.
  function spawnBodyImpact(a, b, nx, ny, closing) {
    if (HEADLESS || !a || !b) return;
    const power = clamp((closing - 60) / 380, 0, 1);
    if (power <= 0.05) return;
    const ang = Math.atan2(ny, nx);
    setSquash(a, ang, 0.04 + 0.08 * power);
    setSquash(b, ang, 0.04 + 0.08 * power);
    const cx = a.x + nx * a.radius;
    const cy = a.y + ny * a.radius;
    impactFx.rings.push({ x: cx, y: cy, ang, r0: 6, r1: 44 + 50 * power, width: 2.4 + 2.6 * power, color: "#ffffff", life: 0.22, maxLife: 0.22, full: true });
    spawnImpact(cx, cy, power > 0.55 ? "#fde047" : "#e2e8f0", 22 + 26 * power, 6 + Math.round(4 * power));
    const side = ang + Math.PI / 2;
    spawnParticles(cx, cy, a.color, 3 + Math.round(5 * power), 200 + 240 * power, true, side, 0.4);
    spawnParticles(cx, cy, b.color, 3 + Math.round(5 * power), 200 + 240 * power, true, side + Math.PI, 0.4);
    sound.playBodyBump(power);
    if (power > 0.55) {
      for (const sgn of [-1, 1]) {
        impactFx.dust.push({
          x: cx, y: cy,
          vx: Math.cos(side) * sgn * rndIn(70, 140), vy: Math.sin(side) * sgn * rndIn(70, 140),
          r0: 6, r1: 28, alpha: 0.16, life: 0.34, maxLife: 0.34,
        });
      }
      if (power > 0.8) fxMoment("bodySlam", { x: cx, y: cy });
    }
  }

  // Per frame (render side): move kinetic splinters/vapor, age everything, and leave a
  // single centered kinetic heat-gouge wake behind a core launched at high speed.
  function updateImpactFx(dt) {
    if (HEADLESS) return;
    state.fighters.forEach((f, slot) => {
      const last = impactFx.lastPos[slot];
      const spd = Math.hypot(f.vx || 0, f.vy || 0);
      if (last && f.alive && f.knockedTimer > 0 && spd > 330) {
        const dx = f.x - last.x;
        const dy = f.y - last.y;
        const d = Math.hypot(dx, dy);
        if (d < 7) return;
        if (d < 80) {
          const w = clamp(spd / 260, 1.3, 3.0);
          impactFx.skids.push({ x1: last.x, y1: last.y, x2: f.x, y2: f.y, w, color: f.color, life: 0.85, maxLife: 0.85 });
          if (Math.random() < 0.35) {
            impactFx.dust.push({
              x: f.x - (dx / d) * f.radius, y: f.y - (dy / d) * f.radius,
              vx: -(dx / d) * 65, vy: -(dy / d) * 65, r0: 4, r1: rndIn(14, 22), alpha: 0.14, life: 0.36, maxLife: 0.36,
            });
          }
        }
      }
      impactFx.lastPos[slot] = { x: f.x, y: f.y };
    });
    if (impactFx.skids.length > 100) impactFx.skids.splice(0, impactFx.skids.length - 100);
    const drag = Math.pow(0.03, dt);
    const lo = WALL_PAD + 2;
    const hi = ARENA_SIZE - WALL_PAD - 2;
    for (const d of impactFx.debris) {
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.x < lo || d.x > hi) { d.vx = -d.vx * 0.35; d.x = clamp(d.x, lo, hi); }
      if (d.y < lo || d.y > hi) { d.vy = -d.vy * 0.35; d.y = clamp(d.y, lo, hi); }
      d.vx *= drag;
      d.vy *= drag;
      const sp = Math.hypot(d.vx, d.vy);
      if (sp > 65) d.rot = Math.atan2(d.vy, d.vx);
      else d.rot += d.vr * dt;
      d.vr *= drag;
    }
    const dustDrag = Math.pow(0.14, dt);
    for (const p of impactFx.dust) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= dustDrag;
      p.vy *= dustDrag;
    }
    for (const key of ["debris", "dust", "skids", "glows", "cracks", "rings", "bursts"]) {
      const arr = impactFx[key];
      for (let i = arr.length - 1; i >= 0; i--) {
        arr[i].life -= dt;
        if (arr[i].life <= 0) arr.splice(i, 1);
      }
    }
  }

  // Floor layer: under the cores.
  function drawImpactFloor(g, isLight, useGlow) {
    if (impactFx.skids.length) {
      g.save();
      if (useGlow) g.globalCompositeOperation = "lighter";
      g.lineCap = "round";
      for (const s of impactFx.skids) {
        const a = clamp(s.life / s.maxLife, 0, 1);
        g.beginPath();
        g.moveTo(s.x1, s.y1);
        g.lineTo(s.x2, s.y2);
        g.globalAlpha = 0.24 * a;
        g.strokeStyle = isLight ? "#475569" : s.color;
        g.lineWidth = s.w + 1.2;
        g.stroke();
        g.globalAlpha = 0.36 * a;
        g.strokeStyle = isLight ? "#0f172a" : "#ffffff";
        g.lineWidth = Math.max(0.75, s.w * 0.32);
        g.stroke();
      }
      g.restore();
    }
    if (impactFx.dust.length) {
      const sprite = getDustSprite(isLight);
      g.save();
      for (const p of impactFx.dust) {
        const t = 1 - p.life / p.maxLife;
        const rr = lerp(p.r0, p.r1, easeOutCubic(t));
        if (p.ang === undefined) p.ang = Math.hypot(p.vx, p.vy) > 1 ? Math.atan2(p.vy, p.vx) : 0;
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.ang);
        g.scale(1.65, 0.64);
        g.globalAlpha = p.alpha * (isLight ? 0.72 : 1) * (1 - t);
        g.drawImage(sprite, -rr, -rr, rr * 2, rr * 2);
        g.restore();
      }
      g.restore();
    }
    for (const cr of impactFx.cracks) {
      const age = cr.maxLife - cr.life;
      const grow = clamp(age / 0.10, 0, 1);
      const heat = clamp(1 - age / 0.85, 0, 1);
      const fade = clamp(cr.life / 0.8, 0, 1);
      g.save();
      g.translate(cr.x, cr.y);
      g.lineCap = "butt";
      g.lineJoin = "miter";
      g.beginPath();
      for (const br of cr.branches) {
        const n = Math.max(1, Math.ceil((br.length - 1) * grow));
        g.moveTo(br[0][0], br[0][1]);
        for (let k = 1; k <= n; k++) g.lineTo(br[k][0], br[k][1]);
      }
      g.globalAlpha = 0.65 * fade;
      g.strokeStyle = isLight ? "#334155" : "#020617";
      g.lineWidth = 2.0;
      g.stroke();
      if (heat > 0) {
        if (useGlow) g.globalCompositeOperation = "lighter";
        g.globalAlpha = heat * fade * 0.9;
        g.strokeStyle = cr.color;
        g.lineWidth = 1.4;
        g.stroke();
        g.globalAlpha = heat * heat * fade * 0.85;
        g.strokeStyle = "#ffffff";
        g.lineWidth = 0.7;
        g.stroke();
      }
      g.restore();
    }
  }

  // Top layer: over the cores, under the combat numbers.
  function drawImpactTop(g, isLight, useGlow) {
    for (const wg of impactFx.glows) {
      const a = clamp(wg.life / wg.maxLife, 0, 1);
      const half = (wg.len / 2) * (0.68 + 0.32 * (1 - a));
      const x1 = wg.x - wg.tx * half;
      const y1 = wg.y - wg.ty * half;
      const x2 = wg.x + wg.tx * half;
      const y2 = wg.y + wg.ty * half;
      const rgb = hexToRgb(wg.color).join(",");
      g.save();
      if (useGlow) g.globalCompositeOperation = "lighter";
      if (wg.slam && useGlow) {
        const coneR = wg.len * 0.42;
        const cg = g.createRadialGradient(wg.x, wg.y, 2, wg.x + wg.nx * 18, wg.y + wg.ny * 18, coneR);
        cg.addColorStop(0, `rgba(${rgb}, ${(0.42 * a).toFixed(3)})`);
        cg.addColorStop(1, `rgba(${rgb}, 0)`);
        g.fillStyle = cg;
        g.beginPath();
        g.arc(wg.x, wg.y, coneR, 0, TWO_PI);
        g.fill();
      }
      const grad = g.createLinearGradient(x1, y1, x2, y2);
      grad.addColorStop(0, `rgba(${rgb}, 0)`);
      grad.addColorStop(0.5, `rgba(${rgb}, 1)`);
      grad.addColorStop(1, `rgba(${rgb}, 0)`);
      g.lineCap = "round";
      g.globalAlpha = a * 0.9;
      g.strokeStyle = grad;
      g.lineWidth = (wg.slam ? 4.5 : 3) + (wg.slam ? 8 : 5) * a;
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.stroke();
      const core = g.createLinearGradient(x1, y1, x2, y2);
      core.addColorStop(0.22, "rgba(255, 255, 255, 0)");
      core.addColorStop(0.5, "rgba(255, 255, 255, 1)");
      core.addColorStop(0.78, "rgba(255, 255, 255, 0)");
      g.strokeStyle = core;
      g.lineWidth = 1.2 + (wg.slam ? 2.8 : 1.6) * a;
      g.stroke();
      g.restore();
    }
    for (const rg of impactFx.rings) {
      const p = 1 - clamp(rg.life / rg.maxLife, 0, 1);
      const rr = lerp(rg.r0, rg.r1, easeOutCubic(p));
      const a0 = rg.full ? 0 : rg.ang - Math.PI * 0.44;
      const a1 = rg.full ? TWO_PI : rg.ang + Math.PI * 0.44;
      const mainCol = isLight && rg.color === "#ffffff" ? "#0f172a" : rg.color;
      g.save();
      if (useGlow) g.globalCompositeOperation = "lighter";
      g.lineCap = "round";
      g.globalAlpha = (1 - p * p) * 0.85;
      g.strokeStyle = mainCol;
      g.lineWidth = Math.max(1.2, rg.width * (1 - p));
      g.beginPath();
      g.arc(rg.x, rg.y, rr, a0, a1);
      g.stroke();
      // Razor bright filament inside the shockwave front
      g.globalAlpha = (1 - p) * 0.72;
      g.strokeStyle = isLight ? mainCol : "#ffffff";
      g.lineWidth = Math.max(0.8, rg.width * 0.28 * (1 - p));
      g.beginPath();
      g.arc(rg.x, rg.y, Math.max(4, rr * 0.94), a0, a1);
      g.stroke();
      if (rg.width >= 4.5 && rr > 18) {
        g.globalAlpha = (1 - p) * 0.35;
        g.strokeStyle = mainCol;
        g.lineWidth = 1;
        g.beginPath();
        g.arc(rg.x, rg.y, rr * 0.76, a0, a1);
        g.stroke();
      }
      g.restore();
    }
    for (const d of impactFx.debris) {
      const a = clamp(d.life / d.maxLife, 0, 1);
      g.save();
      if (useGlow && d.glow) g.globalCompositeOperation = "lighter";
      g.translate(d.x, d.y);
      g.rotate(d.rot);
      g.globalAlpha = clamp(a * 1.4, 0, 1);
      g.beginPath();
      d.pts.forEach(([px, py], k) => (k ? g.lineTo(px, py) : g.moveTo(px, py)));
      g.closePath();
      g.fillStyle = d.color;
      g.fill();
      g.restore();
    }
    for (const b of impactFx.bursts) drawImpactBurst(g, b, isLight, useGlow);
  }

  // Sleek cyber/anime kinetic callout plaque (replaces chunky comic sticker starburst).
  function drawImpactBurst(g, b, isLight = false, useGlow = true) {
    const age = b.maxLife - b.life;
    const enter = clamp(age / 0.08, 0, 1);
    const fade = clamp(b.life / 0.22, 0, 1);
    const sc = lerp(1.18, 1.0, easeOutCubic(enter));
    const slideX = (1 - easeOutCubic(enter)) * -18;
    const accent = b.color || "#38bdf8";
    // A "PHASE N!" / clash / secret banner covers the top of the arena: keep below it.
    const by = state.duelAlertTimer > 0 || state.secretBanner ? Math.max(b.y, WALL_PAD + 60) : b.y;
    g.save();
    g.translate(b.x + slideX, by);
    g.rotate(b.rot);
    g.scale(sc, sc);
    g.globalAlpha = fade * clamp(enter * 2.2, 0, 1);
    g.font = "italic 900 13px 'Segoe UI', sans-serif";
    const w = Math.max(108, g.measureText(b.text).width + 32);
    const hw = w * 0.5;
    const hh = 13;
    const skew = 7;

    // Brief horizontal laser slash sweep behind plaque on entry
    if (age < 0.22) {
      const sp = age / 0.22;
      g.save();
      if (useGlow) g.globalCompositeOperation = "lighter";
      g.globalAlpha = (1 - sp) * 0.85 * fade;
      g.strokeStyle = accent;
      g.lineWidth = 2 * (1 - sp);
      g.beginPath();
      g.moveTo(-hw - 36 * sp, 0);
      g.lineTo(hw + 36 * sp, 0);
      g.stroke();
      g.restore();
    }

    // Angled parallelogram backing
    g.beginPath();
    g.moveTo(-hw + skew, -hh);
    g.lineTo(hw + skew, -hh);
    g.lineTo(hw - skew, hh);
    g.lineTo(-hw - skew, hh);
    g.closePath();
    g.fillStyle = isLight ? "rgba(15, 23, 42, 0.90)" : "rgba(6, 10, 22, 0.88)";
    g.fill();
    g.lineWidth = 1.5;
    g.strokeStyle = accent;
    g.stroke();

    // Accent left edge notch
    g.beginPath();
    g.moveTo(-hw + skew, -hh);
    g.lineTo(-hw + skew + 5, -hh);
    g.lineTo(-hw - skew + 5, hh);
    g.lineTo(-hw - skew, hh);
    g.closePath();
    g.fillStyle = accent;
    g.fill();

    // Crisp text
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "#ffffff";
    g.fillText(b.text, 2, 0.5);
    g.restore();
  }

  function reelFxOn() {
    return !HEADLESS && (state.clipMode || recorderState.active);
  }

  function resetReelFx() {
    reelFx.shake.at = -1e9;
    reelFx.punch.at = -1e9;
    reelFx.speedBurst.at = -1e9;
    reelFx.flashes.length = 0;
    reelFx.rings.length = 0;
    reelFx.stamp = null;
    reelFx.shards.length = 0;
    reelFx.confetti.length = 0;
    reelFx.comboVoiceAt = -1e9;
    reelFx.koLook = null;

    arenaFx.koLook = null;
    arenaFx.punch.at = -1e9;
    arenaFx.speedBurst.at = -1e9;
    arenaFx.flashes.length = 0;
    arenaFx.rings.length = 0;
    resetTension();
    resetImpactFx();
    resetCoreFx();
    resetClashFx();
  }

  // Remaining strength (1 to 0) of a timed effect.
  function fxLeft(fx, now) {
    if (!fx.dur) return 0;
    return clamp(1 - (now - fx.at) / (fx.dur * 1000), 0, 1);
  }

  function fxShake(mag, dur) {
    const now = animNow();
    const s = reelFx.shake;
    if (s.mag * fxLeft(s, now) > mag) return;
    s.at = now;
    s.dur = dur;
    s.mag = mag;
  }

  function pushPunch(target, amt, dur, x, y) {
    const now = animNow();
    const p = target.punch;
    if (p.amt * fxLeft(p, now) > amt) return;
    p.at = now;
    p.dur = dur;
    p.amt = amt;
    p.x = x;
    p.y = y;
  }

  // Zoom punch on the arena picture, centred on an arena point.
  function fxPunch(amt, dur, ax, ay) {
    const [x, y] = arenaToReel(ax, ay);
    pushPunch(reelFx, amt, dur, x, y);
  }

  function fxFlash(color, peak, dur, mode = "full", target = reelFx) {
    target.flashes.push({ at: animNow(), dur, peak, color, mode });
    if (target.flashes.length > 6) target.flashes.shift();
  }

  function fxRing(target, x, y, color, r0, r1, dur, width = 8) {
    target.rings.push({ at: animNow(), dur, x, y, r0, r1, color, width });
    if (target.rings.length > 10) target.rings.shift();
  }

  function fxSpeedBurst(target, color, dur, x, y) {
    target.speedBurst.at = animNow();
    target.speedBurst.dur = dur;
    target.speedBurst.color = color;
    target.speedBurst.x = x;
    target.speedBurst.y = y;
  }

  function fxStamp(text, color, size, y, dur) {
    reelFx.stamp = { at: animNow(), text, color, size, y, dur };
  }

  // Polygon shards in Reels pixels; they are allowed to leave the arena.
  function fxShards(x, y, colors, count, speed, size, life, dirAng = null, spread = Math.PI) {
    for (let i = 0; i < count; i++) {
      const ang = dirAng === null ? Math.random() * TWO_PI : dirAng + (Math.random() - 0.5) * 2 * spread;
      const spd = speed[0] + Math.random() * (speed[1] - speed[0]);
      const r0 = size[0] + Math.random() * (size[1] - size[0]);
      const corners = 3 + Math.floor(Math.random() * 2);
      const pts = [];
      for (let k = 0; k < corners; k++) {
        const a = (k / corners) * TWO_PI + (Math.random() - 0.5) * 0.9;
        const r = r0 * (0.55 + Math.random() * 0.45);
        pts.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      const l = life * (0.75 + Math.random() * 0.4);
      reelFx.shards.push({
        x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
        rot: Math.random() * TWO_PI, vr: (Math.random() - 0.5) * 14,
        pts, color: colors[i % colors.length], life: l, maxLife: l,
      });
    }
    if (reelFx.shards.length > 120) reelFx.shards.splice(0, reelFx.shards.length - 120);
  }

  function makeConfetti(x, y, vx, vy, color, delay) {
    const life = 2.1 + Math.random() * 0.5;
    return {
      x, y, vx, vy, color, delay, life, maxLife: life,
      w: 10 + Math.random() * 10, h: 6 + Math.random() * 5,
      rot: Math.random() * TWO_PI, vr: (Math.random() - 0.5) * 12, flip: Math.random() * TWO_PI,
    };
  }

  // A burst from the winner, then a short rain from the top of the frame.
  function fxConfetti(x, y, colors) {
    for (let i = 0; i < 46; i++) {
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const spd = 520 + Math.random() * 760;
      reelFx.confetti.push(makeConfetti(x, y, Math.cos(ang) * spd, Math.sin(ang) * spd, colors[i % colors.length], 0));
    }
    for (let i = 0; i < 34; i++) {
      reelFx.confetti.push(makeConfetti(Math.random() * REEL_W, -20 - Math.random() * 160, (Math.random() - 0.5) * 120, 160 + Math.random() * 220, colors[i % colors.length], Math.random() * 0.5));
    }
    if (reelFx.confetti.length > 160) reelFx.confetti.splice(0, reelFx.confetti.length - 160);
  }

  function triggerCamFocus(x, y, zoomBoost = 0.14, dur = 0.38, tiltRad = 0) {
    if (HEADLESS) return;
    const c = state.cam;
    const curStrength = c.focusTimer > 0 ? c.focusZoom * (c.focusTimer / Math.max(0.01, c.focusDur)) : 0;
    if (curStrength > zoomBoost) return;
    c.focusX = clamp(x, ARENA_SIZE * 0.16, ARENA_SIZE * 0.84);
    c.focusY = clamp(y, ARENA_SIZE * 0.16, ARENA_SIZE * 0.84);
    c.focusZoom = zoomBoost;
    c.focusTimer = dur;
    c.focusDur = dur;
    if (tiltRad) c.tilt = clamp((c.tilt || 0) + tiltRad, -0.055, 0.055);
  }

  // Slow motion only feeds the fixed-step accumulator slower. `tier` 3 (the default) also
  // brings the cinema bars; a tier-2 slow (a big WILDCARD roll, Black Flash) does not.
  function triggerDramaSlow(minScale = 0.28, dur = 0.34, tier = 3) {
    if (HEADLESS) return;
    if (state.dramaSlow.timer > 0 && state.dramaSlow.minScale < minScale) {
      // A deeper slow is already running; a bigger moment still gets its bars.
      state.dramaSlow.tier = Math.max(state.dramaSlow.tier || 3, tier);
      return;
    }
    // A tier-2 slow that replaces a running tier-3 one must not take its bars away mid-moment.
    const prevTier = state.dramaSlow.timer > 0 ? (state.dramaSlow.tier || 3) : 0;
    state.dramaSlow.minScale = minScale;
    state.dramaSlow.dur = dur;
    state.dramaSlow.timer = dur;
    state.dramaSlow.tier = Math.max(prevTier, tier);
  }

  function getArenaCamera() {
    const W = ARENA_SIZE;
    const H = ARENA_SIZE;
    const cx = W * 0.5;
    const cy = H * 0.5;
    if (state.koPending) {
      const prog = 1 - clamp(state.koTimer / (state.koDuration || 2.0), 0, 1);
      const zoomCurve = Math.sin(prog * Math.PI);
      const zoom = 1 + 0.28 * zoomCurve;
      const fx = clamp(state.koFocus.x, W * 0.22, W * 0.78);
      const fy = clamp(state.koFocus.y, H * 0.22, H * 0.78);
      const half = cx / zoom;
      const camX = clamp(cx + (fx - cx) * 0.48 * zoomCurve, half, W - half);
      const camY = clamp(cy + (fy - cy) * 0.48 * zoomCurve, half, H - half);
      return { camX, camY, zoom, tilt: state.cam.tilt || 0 };
    }
    const c = state.cam;
    const fFrac = c.focusTimer > 0 ? clamp(c.focusTimer / Math.max(0.01, c.focusDur), 0, 1) : 0;
    const fBoost = c.focusZoom * fFrac * fFrac;
    const zoom = clamp((c.zoom || 1) + fBoost, 1.0, 1.44);
    if (zoom <= 1.001) return { camX: cx, camY: cy, zoom: 1, tilt: c.tilt || 0 };
    const fWeight = fBoost > 0.01 ? clamp(fBoost / (fBoost + Math.max(0.04, (c.zoom || 1) - 1)), 0, 0.85) : 0;
    const rawX = lerp(c.x, c.focusX, fWeight);
    const rawY = lerp(c.y, c.focusY, fWeight);
    const half = cx / zoom;
    return {
      camX: clamp(rawX, half, W - half),
      camY: clamp(rawY, half, H - half),
      zoom,
      tilt: c.tilt || 0,
    };
  }

  // Where an arena point shows up in the Reels frame, through the arena camera
  // (the KO focus zoom, climax punch zoom & camera tilt drawn by render()).
  function arenaToReel(ax, ay) {
    const W = ARENA_SIZE;
    const c = W / 2;
    const cam = getArenaCamera();
    let x = ax;
    let y = ay;
    if (cam.zoom > 1.001 || Math.abs(cam.tilt) > 0.0005) {
      const dx = (ax - cam.camX) * cam.zoom;
      const dy = (ay - cam.camY) * cam.zoom;
      const ct = Math.cos(cam.tilt);
      const st = Math.sin(cam.tilt);
      x = c + dx * ct - dy * st;
      y = c + dx * st + dy * ct;
    }
    return [REEL_ARENA.x + (x * REEL_ARENA.size) / W, REEL_ARENA.y + (y * REEL_ARENA.size) / W];
  }

  const thumbState = {
    ratio: "16:9",
    style: "cyber",
    source: "peak",
    hookIdx: 0,
    peakPriority: 0,
    peakTag: "",
    peakCanvas: null,
    liveCanvas: null,
    pendingTag: null,
    pendingPriority: 0,
    // Best moment before the KO, for covers that must not give the winner away.
    prePeakPriority: 0,
    prePeakTag: "",
    prePeakCanvas: null,
  };

  function queueThumbPeak(tag, priority) {
    if (HEADLESS) return;
    if (priority >= thumbState.pendingPriority) {
      thumbState.pendingPriority = priority;
      thumbState.pendingTag = tag;
    }
  }

  function copyArenaToCanvas(dst) {
    if (!canvas || !canvas.width || !canvas.height) return dst;
    const target = dst || document.createElement("canvas");
    if (target.width !== canvas.width || target.height !== canvas.height) {
      target.width = canvas.width;
      target.height = canvas.height;
    }
    const tg = target.getContext("2d");
    if (tg && typeof tg.drawImage === "function") {
      tg.clearRect(0, 0, target.width, target.height);
      tg.drawImage(canvas, 0, 0);
    }
    return target;
  }

  function flushThumbPeak() {
    if (HEADLESS || !thumbState.pendingPriority) return;
    if (thumbState.pendingPriority >= thumbState.peakPriority) {
      thumbState.peakPriority = thumbState.pendingPriority;
      thumbState.peakTag = thumbState.pendingTag || "";
      thumbState.peakCanvas = copyArenaToCanvas(thumbState.peakCanvas);
    }
    if (thumbState.pendingTag !== "FINAL KO" && thumbState.pendingPriority >= thumbState.prePeakPriority) {
      thumbState.prePeakPriority = thumbState.pendingPriority;
      thumbState.prePeakTag = thumbState.pendingTag || "";
      thumbState.prePeakCanvas = copyArenaToCanvas(thumbState.prePeakCanvas);
    }
    thumbState.pendingPriority = 0;
    thumbState.pendingTag = null;
  }

  function buildThumbMatchInfo() {
    const champ = state.finished ? (state.fighters.find((f) => f.alive) || state.fighters[0]) : null;
    const leagueEp = currentLeagueEpisode();
    const modeLabel = leagueEp
      ? `AURA LEAGUE S${league.season} • ${leagueStageLabel(leagueEp)}`
      : state.fighters.length > 2
        ? `${state.fighters.length}P ROYALE`
        : state.tourney?.kind === "gauntlet"
          ? "GAUNTLET 1v5"
          : state.tourney?.kind === "bracket"
            ? "4-CORE BRACKET"
            : ({ standard: "DUEL 3P", boss: "BOSS 5P", hyper: "HYPER", custom: "CUSTOM" }[state.mode] || "AURA CLASH");
    const finishTag = state.lastHitSource ? formatFinishTag(state.lastHitSource).split("//").pop().trim() : "";
    const story = leagueEp ? episodeStory(leagueEp) : null;
    return {
      mode: state.mode,
      modeLabel,
      story: story && story.kind !== "plain" ? story.hook : "",
      seed: state.seed,
      fighters: state.fighters,
      clashes: state.clashes,
      parries: state.parries,
      finished: state.finished,
      winnerName: champ ? champ.name : null,
      finishTag,
      peakMomentTag: thumbState.peakTag,
      hasPeak: Boolean(thumbState.peakCanvas && thumbState.peakPriority > 0),
      hasLive: Boolean(state.running || state.elapsed > 0.1 || state.finished),
    };
  }

  function syncThumbGroupButtons() {
    ui.thumbRatioGroup?.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.ratio === thumbState.ratio));
    ui.thumbStyleGroup?.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.style === thumbState.style));
    ui.thumbSourceGroup?.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.source === thumbState.source));
  }

  function renderThumbPreview() {
    if (HEADLESS || !ui.thumbCanvas || !window.AC_THUMB) return;
    const info = buildThumbMatchInfo();
    syncThumbGroupButtons();
    if (ui.thumbPeakBadge) {
      ui.thumbPeakBadge.textContent = info.hasPeak ? `⚡ PEAK CAPTURED: ${thumbState.peakTag}` : (info.hasLive ? "🎯 LIVE ARENA READY" : "🎬 STUDIO POSTER READY");
    }
    window.AC_THUMB.renderThumbnail(ui.thumbCanvas, {
      ratio: thumbState.ratio,
      style: thumbState.style,
      source: thumbState.source,
      eyebrow: ui.tEyebrow ? ui.tEyebrow.value : info.modeLabel,
      headline: ui.tHeadline ? ui.tHeadline.value : "",
      subhook: ui.tSubhook ? ui.tSubhook.value : "",
      showPortraits: ui.tShowPortraits ? ui.tShowPortraits.checked : true,
      fighters: state.fighters,
      peakCanvas: info.hasPeak ? thumbState.peakCanvas : null,
      liveCanvas: thumbState.liveCanvas,
    });
  }

  function applyThumbAutoPreset() {
    if (!window.AC_THUMB) return;
    const info = buildThumbMatchInfo();
    const preset = window.AC_THUMB.buildAutoPreset(info);
    if (ui.tEyebrow) ui.tEyebrow.value = preset.eyebrow;
    if (ui.tHeadline) ui.tHeadline.value = preset.headline;
    if (ui.tSubhook) ui.tSubhook.value = preset.subhook;
    thumbState.source = preset.source;
    if (ui.thumbStatus) ui.thumbStatus.textContent = "";
    renderThumbPreview();
  }

  function openThumbMaker() {
    if (HEADLESS || !ui.thumbModal) return;
    thumbState.liveCanvas = copyArenaToCanvas(thumbState.liveCanvas);
    ui.winnerOverlay?.classList.add("hidden");
    ui.thumbModal.classList.remove("hidden");
    setToggleVisual(ui.btnThumb, true);
    applyThumbAutoPreset();
  }

  function closeThumbMaker() {
    ui.thumbModal?.classList.add("hidden");
    setToggleVisual(ui.btnThumb, false);
  }

  // Creator Social Upload Pack (YouTube Shorts, Instagram Reels, TikTok, Pinned Comment)
  const socialState = { titleIdx: 0, includeWinner: false, pack: null, copiedBtn: null, copiedBaseLabel: "" };
  // The weapon icons are CC BY 3.0 (assets/duel/CREDITS.md): every caption credits them.
  const ICON_CREDIT = "Weapon icons: game-icons.net (Lorc, Delapouite, DarkZaitzev), CC BY 3.0";
  // Instagram counts at most 5 hashtags per post.
  const IG_TAGS = "#battlesimulation #weaponball #physicsgame #auraclash #indiegame";

  function buildSocialPack(includeWinner = false) {
    const ep = currentLeagueEpisode();
    // In a relegation match the roster would give its result away (the winner is already
    // in it), so both of its cores are listed as one open spot.
    const rel = ep && ep.stage === "REL" ? ep : null;
    const rosterNames = leagueRoster(league).filter((k) => !rel || (k !== rel.a && k !== rel.b)).map((k) => ARCHETYPES[k].name);
    if (rel) rosterNames.push(`${ARCHETYPES[rel.a].name}/${ARCHETYPES[rel.b].name}`);
    const rosterLine = rosterNames.join(" • ");
    const rosterComma = rosterNames.map((n, i) => (i === rosterNames.length - 1 ? `or ${n}` : n)).join(", ");

    if (ep) {
      const s = league.season;
      const stage = leagueStageLabel(ep);
      const epIdx = league.episodes.indexOf(ep);
      const k1 = ARCHETYPES[ep.a] || ARCHETYPES[0];
      const k2 = ARCHETYPES[ep.b] || ARCHETYPES[1];
      const afterEp = epIdx >= 0 ? league.episodes[epIdx + 1] : null;
      const rival = findRivalry(k1.id, k2.id);
      // The episode's pre-match story (never its result): leads title 1 and the captions.
      const story = episodeStory(ep);
      const storyHook = story && story.kind !== "plain" ? story.hook : "";
      const storyLine = story ? story.line : "";

      const res = ep.result || (state.finished ? {
        w: ARCHETYPES.indexOf((state.fighters.find((f) => f.alive) || state.fighters[0]).kit),
        margin: null,
        finish: state.lastHitSource,
      } : null);
      const winnerName = res && ARCHETYPES[res.w] ? ARCHETYPES[res.w].name : null;
      const finishLabel = res && res.finish ? formatFinishTag(res.finish).split("//").pop().trim() : "";
      const marginStr = res && Number.isFinite(res.margin) ? ` (+${res.margin}% HP)` : "";
      const hasResult = Boolean(winnerName);
      const showWinner = Boolean(includeWinner && winnerName);

      let upNextYt = "";
      let upNextPin = "";
      let upNextTt = "";
      if (ep.stage === "REL") {
        // The next pairing would give away who won the league spot.
        upNextYt = `Up Next: the Season ${s} round robin begins! 🔥`;
        upNextPin = `Next up: the Season ${s} round robin! 🔥`;
        upNextTt = "(Round robin starts next!)";
      } else if (afterEp) {
        const nextStage = leagueStageLabel(afterEp);
        const n1 = ARCHETYPES[afterEp.a].name;
        const n2 = ARCHETYPES[afterEp.b].name;
        upNextYt = `Up Next (${nextStage}): ${n1} vs ${n2} 🔥`;
        upNextPin = `Next up in ${nextStage}: ${n1} vs ${n2} 🔥`;
        upNextTt = `(${nextStage}: ${n1} vs ${n2} next!)`;
      } else if (ep.stage === "RR") {
        upNextYt = "Up Next (PLAYOFFS): Top 4 Semifinals! 🔥";
        upNextPin = "Next up: Top 4 Semifinals! 🔥";
        upNextTt = "(Top 4 Semifinals next!)";
      } else if (ep.stage === "SF1") {
        upNextYt = "Up Next (SEMIFINAL 2): Next battle for the Grand Final! 🔥";
        upNextPin = "Next up: Semifinal 2! 🔥";
        upNextTt = "(Semifinal 2 next!)";
      } else if (ep.stage === "SF2") {
        upNextYt = `Up Next (GRAND FINAL): Season ${s} Championship! 🏆`;
        upNextPin = `Next up: Season ${s} Grand Final! 🏆`;
        upNextTt = "(Grand Final next!)";
      } else {
        // A plain announcement: "follow for part 2" style asks can cost For You reach.
        upNextYt = `Season ${s} Finale! Aura League Season ${s + 1} starts soon 🏆`;
        upNextPin = `Aura League Season ${s + 1} starts soon! 🔥`;
        upNextTt = `(Season ${s + 1} starts soon!)`;
      }

      const heroLine = ep.stage === "REL"
        ? `Aura League • Season ${s} opens with a RELEGATION MATCH — the loser is out! ⚔️`
        : ep.ep === 1
        ? `Aura League • Season ${s} officially begins! ⚡🏆`
        : ep.stage === "FINAL"
          ? `Aura League • Season ${s} GRAND FINAL! 🏆🔥`
          : ep.stage.startsWith("SF")
            ? `Aura League • Season ${s} Playoffs are here! 🏆⚡`
            : `Aura League • Season ${s} continues! ⚡🏆`;

      const titleOpener = ep.ep === 1
        ? "Begins!"
        : ep.stage === "FINAL"
          ? "GRAND FINAL!"
          : `${stage}!`;

      const titles = [
        showWinner
          ? `${winnerName} Wins?! ${k1.name} vs ${k2.name} | Aura League S${s} — ${stage} 🏆 #shorts`
          : storyHook
            ? `${storyHook}${/[?!]$/.test(storyHook) ? "" : " —"} ${k1.name} vs ${k2.name} | Aura League S${s} — ${stage} ⚡ #shorts`
            : `${k1.name} vs ${k2.name} | Aura League S${s} — ${stage} ⚡ #shorts`,
        `Aura League Season ${s} ${titleOpener} ${k1.name} vs ${k2.name}${showWinner ? ` (${winnerName} 🏆)` : ""} ⚡ #shorts`,
        `${stage}: ${k1.title} vs ${k2.title} ⚡ #shorts`,
      ];

      const winnerYtLine = showWinner
        ? `\nWinner: 🏆 ${winnerName}${marginStr}${finishLabel ? ` (${finishLabel})` : ""}`
        : "";
      const ytDesc = [
        heroLine,
        ...(storyLine ? [`🔥 ${storyLine}`] : []),
        `${relegationEpisode(league) ? "Episode 1: last season's last place vs a new challenger for the last league spot. Then 6" : "6"} Aura Cores battle in a 15-match round-robin league. Top 4 advance to the Semifinals (1v4, 2v3) and Grand Final — ${leagueEpisodeTotal(league)} episodes total, fixed seed, first result only.`,
        "",
        `${stage}: ${k1.name} (${k1.title}) vs ${k2.name} (${k2.title})${rival ? ` • ${rival.tag}` : ""}${winnerYtLine}`,
        upNextYt,
        "",
        `Who is your pick to win Season ${s}? Drop your champion below! 👇`,
        `Roster: ${rosterLine}`,
        ICON_CREDIT,
        "",
        "#shorts #battlesimulation #physicsgame #weaponball #indiegame #auraclash #tournament",
      ].join("\n");

      const igLead = ep.stage === "REL"
        ? `${k1.name} vs ${k2.name}: one league spot, the loser is out.`
        : ep.ep === 1
        ? `${k1.name} vs ${k2.name} kicks off the season.`
        : ep.stage === "FINAL"
          ? `${k1.name} vs ${k2.name} battles for the Season ${s} crown!`
          : ep.stage.startsWith("SF")
            ? `${k1.name} vs ${k2.name} collides in ${stage}!`
            : `${k1.name} vs ${k2.name} clashes in Episode ${ep.ep}/${leagueEpisodeTotal(league)}.`;
      const winnerIgLine = showWinner
        ? `\n🏆 Winner: ${winnerName}${marginStr}${finishLabel ? ` • ${finishLabel}` : ""}`
        : "";
      const igCaption = [
        `Aura League • Season ${s} — ${stage} 🏆⚡`,
        "",
        `${storyLine ? `${storyLine} ` : ""}${igLead}${winnerIgLine}`,
        "6 Cores. 15 round-robin matches. Top 4 make Playoffs.",
        "",
        `Who are you backing to win Season ${s}? 👇`,
        upNextPin,
        "",
        ICON_CREDIT,
        IG_TAGS,
      ].join("\n");

      const winnerTtBit = showWinner ? ` (${winnerName} wins${finishLabel ? ` via ${finishLabel}` : ""}!)` : "";
      const ttCaption = `Aura League S${s} (${stage}) 🏆⚡ ${storyLine ? `${storyLine} ` : ""}${k1.name} vs ${k2.name}!${winnerTtBit} 6 Cores fight for Top 4 Playoffs — who's your pick to win it all? ${upNextTt} ${ICON_CREDIT}. #battlesimulation #physicsgame #weaponball #tournament #indiegame`;

      const pinPrefix = showWinner ? `${stage}: ${winnerName} takes it! 🏆` : `${stage} is live! 🏆`;
      const pinComment = `${pinPrefix} Who's your pick to win Aura League Season ${s} — ${rosterComma}? Drop your pick below! (${upNextPin})`;

      return {
        heading: `AURA LEAGUE S${s} • ${stage}`,
        sub: `${k1.name} (${k1.title}) vs ${k2.name} (${k2.title}) • Playlist: Aura League • Season ${s}`,
        hasResult,
        titles,
        ytDesc,
        igCaption,
        ttCaption,
        pinComment,
      };
    }

    // Fallback for non-League modes (1v1, Boss, Hyper, Royale, Gauntlet, Bracket, Custom)
    const fs = state.fighters;
    const isMulti = fs.length > 2;
    // Fighters carry their title on the kit (f.kit.title); reading f.title printed
    // "undefined vs undefined" in every non-league caption.
    const asCaption = (f, name, title, id) => (f ? { ...f, title: (f.kit && f.kit.title) || f.title || "" } : { name, title, id });
    const f1 = asCaption(fs[0], "AETHER", "Limitless Core", "aether");
    const f2 = asCaption(fs[1], "CRIMSON", "Cleave Core", "crimson");
    const modeTitle = isMulti
      ? `${fs.length}-Core Battle Royale`
      : ({ standard: "1v1 Force Duel", boss: "Boss 5-Phase Duel", hyper: "Hyper Duel", gauntlet: "Gauntlet 1v5", bracket: "4-Core Tournament", custom: "Custom Clash" }[state.mode] || "Aura Clash");
    const champ = state.finished ? (fs.find((f) => f.alive) || fs[0]) : null;
    const finishLabel = state.lastHitSource ? formatFinishTag(state.lastHitSource).split("//").pop().trim() : "";
    const hasResult = Boolean(champ);
    const showWinner = Boolean(includeWinner && champ);
    const rival = !isMulti && f1 && f2 ? findRivalry(f1.id, f2.id) : null;
    const matchupHeadline = isMulti ? `${fs.length} CORES BATTLE ROYALE` : `${f1.name} vs ${f2.name}`;

    const titles = isMulti
      ? [
          `${fs.length} Cores Enter — Only 1 Survives! ⚡ #shorts`,
          `Aura Clash ${modeTitle} Chaos! ${showWinner ? `(${champ.name} 🏆)` : "Who Wins?"} #shorts`,
          `${fs.map((x) => x.name).slice(0, 4).join(" vs ")} & More! ⚡ #shorts`,
        ]
      : [
          showWinner ? `${champ.name} Wins! ${matchupHeadline} | ${modeTitle} 🏆 #shorts` : `${matchupHeadline} | Aura Clash ${modeTitle} ⚡ #shorts`,
          `${f1.title} vs ${f2.title}${rival ? ` (${rival.tag})` : ""} ⚡ #shorts`,
          `Who Breaks First? ${matchupHeadline} ⚡ #shorts`,
        ];

    const winnerLine = showWinner ? `\nWinner: 🏆 ${champ.name}${finishLabel ? ` (${finishLabel})` : ""}` : "";
    const ytDesc = [
      `Aura Clash • ${modeTitle}! ⚡`,
      `${isMulti ? `${fs.length} physics-driven Aura Cores collide in the arena.` : `${f1.name} (${f1.title}) vs ${f2.name} (${f2.title})${rival ? ` — ${rival.tag}` : ""}.`}${winnerLine}`,
      "",
      "Who did you predict to win? Drop your next matchup idea below! 👇",
      ICON_CREDIT,
      "",
      "#shorts #battlesimulation #physicsgame #weaponball #indiegame #auraclash",
    ].join("\n");

    const igCaption = [
      `Aura Clash • ${modeTitle} ⚡`,
      "",
      `${matchupHeadline}!${showWinner ? `\n🏆 ${champ.name} takes the win!` : ""}`,
      "Who's your pick for the next battle? 👇",
      "",
      ICON_CREDIT,
      IG_TAGS,
    ].join("\n");

    const ttCaption = `Aura Clash ${modeTitle} ⚡ ${matchupHeadline}!${showWinner ? ` 🏆 ${champ.name} wins!` : " Who wins this clash?"} ${ICON_CREDIT}. #battlesimulation #physicsgame #weaponball #indiegame`;
    const pinComment = `Who are you backing here? 👇 Drop which two Cores should fight next! ⚡`;

    return {
      heading: matchupHeadline,
      sub: `${modeTitle} • Seed #${state.seed}`,
      hasResult,
      titles,
      ytDesc,
      igCaption,
      ttCaption,
      pinComment,
    };
  }

  function renderSocialModal() {
    if (!ui.socialModal) return;
    const pack = buildSocialPack(socialState.includeWinner);
    socialState.pack = pack;
    if (!pack.hasResult && socialState.includeWinner) socialState.includeWinner = false;

    if (ui.socialTitle) ui.socialTitle.textContent = pack.heading;
    if (ui.socialSub) ui.socialSub.textContent = pack.sub;
    if (ui.socialSpoilerGroup) {
      ui.socialSpoilerGroup.querySelectorAll(".seg-btn").forEach((b) => {
        const sp = b.dataset.spoiler === "1";
        b.disabled = sp && !pack.hasResult;
        b.title = sp && !pack.hasResult ? "Finish or select a completed episode to include the winner" : "";
        b.classList.toggle("active", sp === socialState.includeWinner);
      });
    }
    if (ui.scTitleOptGroup) {
      ui.scTitleOptGroup.querySelectorAll(".seg-btn").forEach((b) => {
        b.classList.toggle("active", Number(b.dataset.tidx) === socialState.titleIdx);
      });
    }
    if (ui.scYtTitle) ui.scYtTitle.value = pack.titles[socialState.titleIdx] || pack.titles[0] || "";
    if (ui.scYtDesc) ui.scYtDesc.value = pack.ytDesc;
    if (ui.scIg) ui.scIg.value = pack.igCaption;
    if (ui.scTt) ui.scTt.value = pack.ttCaption;
    if (ui.scPin) ui.scPin.value = pack.pinComment;
  }

  function openSocialModal() {
    if (HEADLESS || !ui.socialModal) return;
    closeThumbMaker();
    if (ui.scStatus) ui.scStatus.textContent = "";
    renderSocialModal();
    ui.socialModal.classList.remove("hidden");
  }

  function closeSocialModal() {
    ui.socialModal?.classList.add("hidden");
  }

  async function copySocialText(text, btn, label) {
    let ok = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {}
    if (!ok) {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand("copy");
        ta.remove();
      } catch {}
    }
    if (ui.scStatus) {
      ui.scStatus.textContent = ok ? `Copied ${label} to clipboard!` : `Copy blocked — select and Ctrl+C ${label}.`;
    }
    if (ok && btn) {
      if (socialState.copiedBtn && socialState.copiedBtn !== btn) {
        socialState.copiedBtn.textContent = socialState.copiedBaseLabel;
        socialState.copiedBtn.classList.remove("is-copied");
      }
      if (!btn.dataset.baseLabel) btn.dataset.baseLabel = btn.textContent;
      socialState.copiedBtn = btn;
      socialState.copiedBaseLabel = btn.dataset.baseLabel;
      btn.textContent = "✓ Copied!";
      btn.classList.add("is-copied");
      clearTimeout(btn._copyTimer);
      btn._copyTimer = setTimeout(() => {
        btn.textContent = btn.dataset.baseLabel;
        btn.classList.remove("is-copied");
      }, 1500);
    }
  }

  function saveBlobAs(blob, name, keepMs = 60000) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), keepMs);
  }

  // The whole upload pack as one text file, laid out to copy from on a phone.
  function socialPackText(pack, videoName) {
    return [
      pack.heading,
      pack.sub,
      `Video: ${videoName}`,
      socialState.includeWinner && pack.hasResult ? "Captions name the winner." : "Spoiler-free: captions don't name the winner.",
      "",
      "== YOUTUBE SHORTS: TITLE (pick one) ==",
      ...pack.titles.map((t, i) => `${i + 1}. ${t}`),
      "",
      "== YOUTUBE: DESCRIPTION ==",
      pack.ytDesc,
      "",
      "== INSTAGRAM REELS: CAPTION ==",
      pack.igCaption,
      "",
      "== TIKTOK: CAPTION ==",
      pack.ttCaption,
      "",
      "== PINNED COMMENT ==",
      pack.pinComment,
      "",
    ].join("\n");
  }

  // After a REC the clip's upload kit is saved next to the video: the caption file
  // (same text as 📋 Captions, same spoiler choice) and a 9:16 cover from the Thumbnail
  // maker. Both are taken when the recording stops, before a redo or the next episode
  // can replace the match. Without spoilers the cover uses the best moment before the
  // KO and never says who won.
  function captureRecExtras(videoName) {
    if (HEADLESS) return null;
    const extras = { text: null, cover: null };
    try {
      extras.text = socialPackText(buildSocialPack(socialState.includeWinner), videoName);
    } catch {}
    try {
      if (window.AC_THUMB) {
        const spoil = socialState.includeWinner && state.finished;
        const info = buildThumbMatchInfo();
        let peakCanvas = info.hasPeak ? thumbState.peakCanvas : null;
        if (!spoil) {
          info.finished = false;
          info.winnerName = null;
          info.finishTag = "";
          const pre = Boolean(thumbState.prePeakCanvas && thumbState.prePeakPriority > 0);
          info.peakMomentTag = pre ? thumbState.prePeakTag : "";
          info.hasPeak = pre;
          info.hasLive = false; // the arena now shows the KO
          peakCanvas = pre ? thumbState.prePeakCanvas : null;
        }
        const preset = window.AC_THUMB.buildAutoPreset(info);
        const cover = document.createElement("canvas");
        window.AC_THUMB.renderThumbnail(cover, {
          ratio: "9:16",
          style: thumbState.style,
          source: peakCanvas ? "peak" : spoil ? preset.source : "poster",
          eyebrow: preset.eyebrow,
          headline: preset.headline,
          subhook: preset.subhook,
          showPortraits: ui.tShowPortraits ? ui.tShowPortraits.checked : true,
          fighters: state.fighters,
          peakCanvas,
          liveCanvas: spoil ? copyArenaToCanvas(null) : null,
        });
        extras.cover = cover;
      }
    } catch {}
    return extras.text || extras.cover ? extras : null;
  }

  function saveRecExtras(extras, videoName) {
    if (!extras) return;
    const base = videoName.replace(/\.[^.]+$/, "");
    // Staggered: Chrome asks once per site whether it may save several files.
    if (extras.text) {
      setTimeout(() => saveBlobAs(new Blob(["﻿" + extras.text], { type: "text/plain;charset=utf-8" }), `${base} - Captions.txt`), 500);
    }
    if (extras.cover && typeof extras.cover.toBlob === "function") {
      extras.cover.toBlob((blob) => {
        if (blob) setTimeout(() => saveBlobAs(blob, `${base} - Cover.png`), 1000);
      }, "image/png");
    }
    // Patch Notes: the last frame of the video as a 1080x1920 PNG, named like the video.
    if (extras.still && typeof extras.still.toBlob === "function") {
      extras.still.toBlob((blob) => {
        if (blob) setTimeout(() => saveBlobAs(blob, `${base}.png`), 700);
      }, "image/png");
    }
  }

  // Sound and frame effects for the big moments of a match. Called from the
  // simulation, but it only plays audio and records render-side effects.
  function fxMoment(kind, d = {}) {
    if (HEADLESS) return;
    const reel = reelFxOn();
    const desktop = !reel;
    const arenaY = (share) => REEL_ARENA.y + REEL_ARENA.size * share;
    const ax = d.x ?? (d.target ? d.target.x : ARENA_SIZE * 0.5);
    const ay = d.y ?? (d.target ? d.target.y : ARENA_SIZE * 0.5);
    switch (kind) {
      case "ready":
        sound.announce("voReady");
        break;
      case "fight":
        sound.announce("voFight", true);
        sound.playBell(1);
        if (reel) {
          sound.playIntroCue("fight", 0);
          fxStamp("FIGHT!", "#fde047", 170, arenaY(0.24), 0.5);
          fxFlash("#ffffff", 0.22, 0.18);
          fxRing(reelFx, REEL_W * 0.5, REEL_ARENA.y + REEL_ARENA.size * 0.5, "#fde047", 80, 560, 0.36, 10);
          fxShake(7, 0.18);
        } else if (desktop) {
          fxFlash("#fde047", 0.24, 0.22, "edge", arenaFx);
          fxRing(arenaFx, ARENA_SIZE * 0.5, ARENA_SIZE * 0.5, "#fde047", 40, 320, 0.34, 6);
        }
        break;
      case "crit":
        // T2: a shake and a ring, no zoom (zoom punches are kept for T3).
        sound.playCrit();
        if (reel) {
          const [rx, ry] = arenaToReel(ax, ay);
          fxRing(reelFx, rx, ry, "#fde047", 24, 150, 0.2, 6);
          fxShake(5, 0.12);
        } else if (desktop) {
          fxRing(arenaFx, ax, ay, "#fde047", 14, 90, 0.2, 4);
        }
        break;
      case "blackFlash":
        // T2, the end of a parry streak: the dark impact frame, a red ring and a short
        // slow beat, but no camera zoom or cinema bars (those are the T3 signature).
        queueThumbPeak("BLACK FLASH", 4);
        triggerDramaSlow(0.55, 0.22, 2);
        if (coreFx.label && coreFx.label.kind === "bf") coreFx.label = null; // the tease is answered
        if (reel) {
          const [rx, ry] = arenaToReel(ax, ay);
          fxFlash("#000000", 0.45, 0.12);
          fxFlash("#ef4444", 0.55, 0.3, "edge");
          fxRing(reelFx, rx, ry, "#ef4444", 40, 520, 0.32, 11);
          fxSpeedBurst(reelFx, "#ef4444", 0.28, rx, ry);
          fxShake(11, 0.24);
        } else if (desktop) {
          fxFlash("#ef4444", 0.4, 0.28, "edge", arenaFx);
          fxRing(arenaFx, ax, ay, "#ef4444", 24, 300, 0.3, 7);
          fxSpeedBurst(arenaFx, "#ef4444", 0.26, ax, ay);
        }
        break;
      case "phaseBreak": {
        queueThumbPeak("PHASE BREAK", 3);
        const f = d.target;
        if (!f) break;
        triggerCamFocus(f.x, f.y, 0.17, 0.38, (f.slot === 0 ? -1 : 1) * 0.026);
        triggerDramaSlow(0.30, 0.34);
        if (reel) {
          const [rx, ry] = arenaToReel(f.x, f.y);
          fxFlash(f.color, 0.55, 0.35, "edge");
          fxRing(reelFx, rx, ry, f.color, 44, 580, 0.38, 10);
          fxSpeedBurst(reelFx, f.color, 0.28, rx, ry);
          fxShake(13, 0.28);
          fxPunch(0.05, 0.24, f.x, f.y);
          // The HP segment that just emptied breaks off the HUD.
          const seg = f.hudSegs && f.hudSegs[f.phasesLeft];
          if (seg) fxShards(seg.x + seg.w / 2, seg.y + seg.h / 2, [f.color, "#ffffff"], 12, [220, 620], [6, 14], 0.75, -Math.PI / 2, 1.2);
        } else if (desktop) {
          fxFlash(f.color, 0.42, 0.34, "edge", arenaFx);
          fxRing(arenaFx, f.x, f.y, f.color, f.radius, 310, 0.36, 7);
          fxSpeedBurst(arenaFx, f.color, 0.26, f.x, f.y);
          pushPunch(arenaFx, 0.048, 0.24, f.x, f.y);
        }
        break;
      }
      case "domain":
        triggerCamFocus(ax, ay, 0.12, 0.42, -0.018);
        triggerDramaSlow(0.40, 0.28);
        if (reel) {
          const [rx, ry] = arenaToReel(ax, ay);
          fxFlash(d.color || "#fde047", 0.38, 0.42, "edge");
          fxRing(reelFx, rx, ry, d.color || "#fde047", 50, 640, 0.42, 9);
          fxSpeedBurst(reelFx, d.color || "#fde047", 0.32, rx, ry);
        } else if (desktop) {
          fxFlash(d.color || "#fde047", 0.34, 0.40, "edge", arenaFx);
          fxRing(arenaFx, ax, ay, d.color || "#fde047", 36, 360, 0.40, 6);
        }
        break;
      case "finalShowdown":
        sound.announce("voFinalRound", true);
        sound.playCrowd(0.3, 2.4);
        triggerCamFocus(ARENA_SIZE * 0.5, ARENA_SIZE * 0.5, 0.14, 0.55, 0.022);
        triggerDramaSlow(0.35, 0.34);
        if (reel) {
          fxFlash("#fde047", 0.45, 0.5, "edge");
          fxRing(reelFx, REEL_W * 0.5, REEL_ARENA.y + REEL_ARENA.size * 0.5, "#fde047", 70, 680, 0.44, 10);
          fxSpeedBurst(reelFx, "#fde047", 0.35, REEL_W * 0.5, REEL_ARENA.y + REEL_ARENA.size * 0.5);
          fxShake(8, 0.25);
        } else if (desktop) {
          fxFlash("#fde047", 0.40, 0.45, "edge", arenaFx);
          fxRing(arenaFx, ARENA_SIZE * 0.5, ARENA_SIZE * 0.5, "#fde047", 45, 360, 0.40, 7);
        }
        break;
      case "suddenDeath":
        sound.announce("voSuddenDeath");
        if (reel) fxFlash("#ef4444", 0.4, 0.6, "edge");
        else if (desktop) fxFlash("#ef4444", 0.32, 0.5, "edge", arenaFx);
        break;
      case "comboBreaker":
        // T2: flash, ring and shake; no camera zoom.
        // Can happen several times a match; the voice would turn into a catchphrase.
        if (state.elapsed - reelFx.comboVoiceAt >= 20 && sound.announce("voComboBreaker")) reelFx.comboVoiceAt = state.elapsed;
        if (reel) {
          const [rx, ry] = arenaToReel(ax, ay);
          fxFlash("#38bdf8", 0.4, 0.3, "edge");
          fxRing(reelFx, rx, ry, "#38bdf8", 36, 480, 0.3, 8);
          fxShake(8, 0.18);
        } else if (desktop) {
          fxFlash("#38bdf8", 0.32, 0.28, "edge", arenaFx);
          fxRing(arenaFx, ax, ay, "#38bdf8", 24, 240, 0.28, 6);
        }
        break;
      case "overdrive":
        // T2 (a crit chain): flash, ring, speed lines; no camera zoom.
        if (reel) {
          const fx = d.f ? d.f.x : ARENA_SIZE * 0.5;
          const fy = d.f ? d.f.y : ARENA_SIZE * 0.5;
          const [rx, ry] = arenaToReel(fx, fy);
          fxFlash("#fde047", 0.42, 0.35, "edge");
          fxRing(reelFx, rx, ry, "#fde047", 36, 520, 0.35, 8);
          fxSpeedBurst(reelFx, "#fde047", 0.30, rx, ry);
          fxShake(9, 0.2);
        } else if (desktop && d.f) {
          fxFlash("#fde047", 0.34, 0.34, "edge", arenaFx);
          fxRing(arenaFx, d.f.x, d.f.y, "#fde047", d.f.radius, 280, 0.34, 6);
          fxSpeedBurst(arenaFx, "#fde047", 0.26, d.f.x, d.f.y);
        }
        break;
      case "miracle":
        if (d.f) triggerCamFocus(d.f.x, d.f.y, 0.19, 0.44, -0.030);
        triggerDramaSlow(0.28, 0.38);
        if (reel) {
          const fx = d.f ? d.f.x : ARENA_SIZE * 0.5;
          const fy = d.f ? d.f.y : ARENA_SIZE * 0.5;
          const [rx, ry] = arenaToReel(fx, fy);
          fxFlash("#ffffff", 0.35, 0.25);
          fxFlash("#fde047", 0.45, 0.5, "edge");
          fxRing(reelFx, rx, ry, "#fde047", 36, 620, 0.42, 10);
          fxSpeedBurst(reelFx, "#fde047", 0.34, rx, ry);
          fxShake(12, 0.26);
        } else if (desktop && d.f) {
          fxFlash("#ffffff", 0.26, 0.20, "full", arenaFx);
          fxFlash("#fde047", 0.38, 0.45, "edge", arenaFx);
          fxRing(arenaFx, d.f.x, d.f.y, "#fde047", d.f.radius, 340, 0.38, 7);
        }
        break;
      case "clashStart": {
        // Sized by the clash tier: the first clash is a quick beat, a last-phase clash
        // pulls both colours in from the frame edge.
        const cl = state.clash;
        const look = primeClashFx();
        const T = CLASH_TIER[look.tier];
        const cA = state.fighters[cl.p1Idx];
        const cB = state.fighters[cl.p2Idx];
        triggerCamFocus(cl.midX, cl.midY, 0.12 * T.cam, 0.35, (Math.random() < 0.5 ? 1 : -1) * 0.020 * T.cam);
        if (reel) {
          const [rx, ry] = arenaToReel(cl.midX, cl.midY);
          fxFlash("#ffffff", 0.2 * T.flash, 0.15);
          fxRing(reelFx, rx, ry, "#fde047", 180 * T.ring, 34, 0.32, 8 * T.ring);
          if (look.tier >= 2 && cA && cB) {
            fxRing(reelFx, rx, ry, cA.color, 250 * T.ring, 60, 0.36, 6);
            fxRing(reelFx, rx, ry, cB.color, 320 * T.ring, 80, 0.4, 6);
          }
          if (look.tier >= 3) fxFlash("#fde047", 0.4, 0.4, "edge");
          fxShake(8 * T.shake, 0.2);
        } else if (desktop) {
          fxFlash("#fde047", 0.24 * T.flash, 0.22, "edge", arenaFx);
          fxRing(arenaFx, cl.midX, cl.midY, "#fde047", 120 * T.ring, 24, 0.30, 6);
          if (look.tier >= 2 && cA && cB) {
            fxRing(arenaFx, cl.midX, cl.midY, cA.color, 170 * T.ring, 40, 0.34, 4);
            fxRing(arenaFx, cl.midX, cl.midY, cB.color, 215 * T.ring, 52, 0.38, 4);
          }
        }
        break;
      }
      case "clashLock": {
        queueThumbPeak("CLASH", 2);
        const T = CLASH_TIER[clashFx.tier];
        if (reel) {
          const [rx, ry] = arenaToReel(ax, ay);
          fxFlash("#ffffff", 0.34 * T.flash, 0.16);
          fxRing(reelFx, rx, ry, "#fde047", 28, 420 * T.ring, 0.30, 10 * T.ring);
          fxSpeedBurst(reelFx, "#fde047", 0.24 * T.ring, rx, ry);
          fxShake(12 * T.shake, 0.22);
          fxPunch(0.045 * T.cam, 0.20, ax, ay);
        } else if (desktop) {
          fxFlash("#ffffff", 0.24 * T.flash, 0.14, "full", arenaFx);
          fxRing(arenaFx, ax, ay, "#fde047", 18, 250 * T.ring, 0.28, 7);
          fxSpeedBurst(arenaFx, "#fde047", 0.22 * T.ring, ax, ay);
          pushPunch(arenaFx, 0.042 * T.cam, 0.20, ax, ay);
        }
        break;
      }
      case "guardBreak": {
        // The winner's signature takes over (drawClashSignature) and the screen effects
        // switch from the shared clash yellow to the winner's colour.
        queueThumbPeak("GUARD BREAK", 4);
        const T = CLASH_TIER[clashFx.tier];
        const win = startClashSignature(ax, ay);
        const wCol = win ? win.color : "#fde047";
        triggerCamFocus(ax, ay, 0.22 * T.cam, 0.46, (Math.random() < 0.5 ? 1 : -1) * 0.038);
        triggerDramaSlow(T.slow[0], T.slow[1]);
        if (reel) {
          const [rx, ry] = arenaToReel(ax, ay);
          fxFlash("#ffffff", 0.4 * T.flash, 0.2);
          if (clashFx.tier >= 2) fxFlash(wCol, 0.5 * T.flash, 0.4, "edge");
          fxRing(reelFx, rx, ry, wCol, 40, 620 * T.ring, 0.36, 11 * T.ring);
          fxRing(reelFx, rx, ry, "#fde047", 30, 420 * T.ring, 0.3, 6);
          fxSpeedBurst(reelFx, wCol, 0.32 * T.ring, rx, ry);
          fxShake(15 * T.shake, 0.3);
          fxPunch(0.05 * T.cam, 0.26, ax, ay);
        } else if (desktop) {
          fxFlash("#ffffff", 0.28 * T.flash, 0.16, "full", arenaFx);
          fxFlash(wCol, 0.40 * T.flash, 0.32, "edge", arenaFx);
          fxRing(arenaFx, ax, ay, wCol, 26, 330 * T.ring, 0.34, 8);
          fxSpeedBurst(arenaFx, wCol, 0.28 * T.ring, ax, ay);
          pushPunch(arenaFx, 0.05 * T.cam, 0.24, ax, ay);
        }
        break;
      }
      case "skill":
        sound.playSkillFire(d.f && d.f.slot === 0 ? -0.55 : 0.55);
        break;
      case "wcRoll": {
        // WILDCARD big roll: slow motion while the dice tumble. A skill is T2, so no camera
        // zoom and no cinema bars.
        const f = d.f;
        if (!f || !d.big) break;
        sound.playRiser();
        triggerDramaSlow(0.35, 0.95, 2);
        if (reel) {
          const [rx, ry] = arenaToReel(f.x, f.y);
          fxRing(reelFx, rx, ry, f.color, 30, 260, 0.5, 6);
        } else if (desktop) {
          fxRing(arenaFx, f.x, f.y, f.color, 20, 160, 0.45, 5);
        }
        break;
      }
      case "wcLand": {
        const f = d.f;
        if (!f) break;
        if (!d.big) {
          sound.playUiClick();
          break;
        }
        const stampY = arenaY(f.y < ARENA_SIZE / 2 ? 0.74 : 0.26);
        if (d.face === 6) {
          queueThumbPeak(d.double6 ? "DOUBLE SIX" : "JACKPOT", d.double6 ? 4 : 3);
          if (reel) {
            const [rx, ry] = arenaToReel(f.x, f.y);
            if (d.double6) fxStamp("DOUBLE SIX!", "#fbbf24", 140, stampY, 1.0);
            fxFlash("#fbbf24", 0.32, 0.3);
            fxRing(reelFx, rx, ry, "#fbbf24", 30, 560, 0.42, 10);
            fxShake(9, 0.2);
          } else if (desktop) {
            if (d.double6) triggerSecretBanner("DOUBLE SIX // JACKPOT!", "#fbbf24");
            fxFlash("#fbbf24", 0.32, 0.3, "edge", arenaFx);
            fxRing(arenaFx, f.x, f.y, "#fbbf24", 20, 320, 0.38, 7);
          }
        } else if (d.face === 1) {
          queueThumbPeak(d.snake ? "SNAKE EYES" : "BUST", d.snake ? 4 : 2);
          if (reel) {
            if (d.snake) fxStamp("SNAKE EYES!", "#ef4444", 140, stampY, 1.0);
            fxFlash("#ef4444", 0.4, 0.32, "edge");
            fxShake(12, 0.24);
          } else if (desktop) {
            if (d.snake) triggerSecretBanner("SNAKE EYES // BUST x2", "#ef4444");
            fxFlash("#ef4444", 0.4, 0.32, "edge", arenaFx);
          }
        } else if (reel) {
          const [rx, ry] = arenaToReel(f.x, f.y);
          fxRing(reelFx, rx, ry, d.face >= 4 ? "#fde68a" : f.color, 30, 380, 0.3, 7);
          fxShake(4, 0.1);
        } else if (desktop) {
          fxRing(arenaFx, f.x, f.y, d.face >= 4 ? "#fde68a" : f.color, 20, 220, 0.3, 6);
        }
        break;
      }
      case "wallSlam":
        queueThumbPeak("WALL SLAM", 1);
        // T2: a shake; the rubble and cracks live in impactFx. No zoom punch (T3 only).
        if (reel) fxShake(8, 0.18);
        break;
      case "bodySlam":
        // T1: a small shake.
        if (reel) fxShake(4, 0.12);
        break;
      case "lethal": {
        // A core is one big hit from a KO: the lock-on ring snaps onto it (drawn with
        // the fighters) with a targeting beep on its side.
        sound.playLockOn(d.slot === 0 ? -0.5 : 0.5);
        if (reel) {
          fxFlash("#ef4444", 0.25, 0.45, "edge");
          fxShake(5, 0.14);
        } else if (desktop) {
          fxFlash("#ef4444", 0.3, 0.4, "edge", arenaFx);
        }
        break;
      }
      case "lastHit": {
        // Both cores that close to a KO: a beat of slow motion, the crowd holds its breath.
        sound.playCrowd(0.42, 3.2);
        sound.playRiser();
        triggerDramaSlow(0.32, 0.7);
        const fs = state.fighters;
        const midY = fs.length ? fs.reduce((sum, f) => sum + f.y, 0) / fs.length : ARENA_SIZE / 2;
        if (reel) {
          // Same rule as the K.O. stamp: the half of the arena away from the cores.
          fxStamp("LAST HIT WINS!", "#fde047", 150, arenaY(midY < ARENA_SIZE / 2 ? 0.74 : 0.26), 1.2);
          fxFlash("#ef4444", 0.3, 0.6, "edge");
          fxRing(reelFx, REEL_W * 0.5, REEL_ARENA.y + REEL_ARENA.size * 0.5, "#fde047", 70, 700, 0.5, 10);
          fxShake(10, 0.3);
        } else if (desktop) {
          fxFlash("#ef4444", 0.38, 0.55, "edge", arenaFx);
          fxRing(arenaFx, ARENA_SIZE * 0.5, ARENA_SIZE * 0.5, "#fde047", 40, 380, 0.45, 7);
        }
        break;
      }
      case "ko": {
        queueThumbPeak("FINAL KO", 5);
        const f = d.target;
        if (!f) break;
        // Silence before the slam: heartbeat, drone and BGM stop dead, and the frame holds.
        sound.stopTensionBed(true);
        if (sound.stopBgm) sound.stopBgm(true);
        tensionFx.heart = 0;
        tensionFx.koFreeze = TENSION.koFreeze;
        triggerCamFocus(f.x, f.y, 0.18, 0.50, (f.slot === 0 ? 1 : -1) * 0.034);
        const look = koLookKind();
        if (look !== "classic") {
          startKoLook(look, f, reel, arenaY(f.y < ARENA_SIZE / 2 ? 0.74 : 0.26));
        } else if (reel) {
          fxFlash("#ffffff", 0.75, 0.3);
          fxFlash(f.color, 0.55, 0.8, "edge");
          fxShake(24, 0.45);
          fxPunch(0.08, 0.4, f.x, f.y);
          const [kx, ky] = arenaToReel(f.x, f.y);
          fxRing(reelFx, kx, ky, f.color, 36, 760, 0.50, 14);
          fxShards(kx, ky, [f.color, "#ffffff", f.color], 18, [700, 1500], [14, 34], 1.3);
          // The stamp takes the half of the arena away from the shattered core.
          fxStamp("K.O.", "#f43f5e", 220, arenaY(f.y < ARENA_SIZE / 2 ? 0.74 : 0.26), 0.75);
        } else if (desktop) {
          fxFlash("#ffffff", 0.55, 0.24, "full", arenaFx);
          fxFlash(f.color, 0.50, 0.65, "edge", arenaFx);
          fxRing(arenaFx, f.x, f.y, f.color, f.radius, 390, 0.45, 9);
          fxSpeedBurst(arenaFx, "#ffffff", 0.65, f.x, f.y);
          pushPunch(arenaFx, 0.075, 0.38, f.x, f.y);
        }
        break;
      }
      case "victory": {
        const champ = d.champ;
        if (!champ) break;
        sound.announce(winnerFlair(champ) === "FLAWLESS!" ? "voFlawless" : "voWinner", true);
        sound.playCrowd(0.5);
        if (reel) {
          const [x, y] = arenaToReel(champ.x, champ.y);
          fxConfetti(x, y, [champ.color, "#fde047", "#ffffff"]);
        }
        break;
      }
      // Season 3 mechanics (ruleset 3). Each already has its one word label (spawnText) and
      // its look on the cores (drawSeason3Marks); these only add the camera and sound beat.
      case "deflect": {
        // A first return is a small tick; a rally builds, each return a little louder.
        const big = (d.rally || 1) >= 2;
        if (reel) {
          const [rx, ry] = arenaToReel(ax, ay);
          fxRing(reelFx, rx, ry, d.f ? d.f.color : "#ffffff", 14, big ? 260 : 170, 0.24, big ? 7 : 5);
          fxShake(big ? 6 : 3, 0.1);
          if (big) fxPunch(0.02, 0.14, ax, ay);
        } else if (desktop) {
          fxRing(arenaFx, ax, ay, d.f ? d.f.color : "#ffffff", 10, big ? 150 : 100, 0.24, big ? 5 : 4);
        }
        break;
      }
      case "deflectBurst":
        queueThumbPeak("RALLY BURST", 3);
        triggerCamFocus(ax, ay, 0.12, 0.3, 0.018);
        if (reel) {
          const [rx, ry] = arenaToReel(ax, ay);
          fxFlash("#ffffff", 0.3, 0.16);
          fxRing(reelFx, rx, ry, "#ffffff", 20, 420, 0.32, 9);
          fxShake(10, 0.2);
        } else if (desktop) {
          fxFlash("#ffffff", 0.22, 0.14, "full", arenaFx);
          fxRing(arenaFx, ax, ay, "#ffffff", 16, 240, 0.3, 6);
        }
        break;
      case "wallSkill": {
        // The rim already flashes in the core's colour (state.wallFlash); the edge glow
        // ties that flash to the skill that fires with it.
        const f = d.f;
        if (!f) break;
        if (reel) {
          fxFlash(f.color, 0.36, 0.3, "edge");
          fxShake(6, 0.16);
        } else if (desktop) {
          fxFlash(f.color, 0.3, 0.28, "edge", arenaFx);
        }
        break;
      }
      case "wallStep":
        // The wall closing in: a red edge pulse and a low thud while the band slides in.
        sound.playWallSlam();
        if (reel) {
          fxFlash("#ef4444", 0.3, 0.5, "edge");
          fxShake(5, 0.3);
        } else if (desktop) {
          fxFlash("#ef4444", 0.26, 0.45, "edge", arenaFx);
        }
        break;
      case "stagger": {
        const f = d.f;
        if (!f) break;
        queueThumbPeak("STAGGER", 3);
        triggerCamFocus(f.x, f.y, 0.14, 0.4, (f.slot === 0 ? -1 : 1) * 0.02);
        sound.playCrystalBreak();
        if (reel) {
          const [rx, ry] = arenaToReel(f.x, f.y);
          fxRing(reelFx, rx, ry, "#cbd5e1", 30, 360, 0.34, 8);
          fxShake(10, 0.24);
          fxPunch(0.035, 0.2, f.x, f.y);
        } else if (desktop) {
          fxRing(arenaFx, f.x, f.y, "#cbd5e1", f.radius, 220, 0.32, 6);
          pushPunch(arenaFx, 0.03, 0.2, f.x, f.y);
        }
        break;
      }
      case "read": {
        const f = d.f;
        if (!f) break;
        sound.playLockOn(f.slot === 0 ? -0.5 : 0.5);
        if (reel) {
          const [rx, ry] = arenaToReel(f.x, f.y);
          fxRing(reelFx, rx, ry, f.color, 120, 40, 0.3, 6);
        } else if (desktop) {
          fxRing(arenaFx, f.x, f.y, f.color, 80, f.radius + 6, 0.3, 4);
        }
        break;
      }
      case "counter":
        queueThumbPeak("COUNTER", 4);
        triggerCamFocus(ax, ay, 0.18, 0.4, (d.f && d.f.slot === 0 ? -1 : 1) * 0.03);
        triggerDramaSlow(0.3, 0.3);
        sound.playBlackFlash();
        if (reel) {
          const [rx, ry] = arenaToReel(ax, ay);
          fxFlash("#ffffff", 0.36, 0.16);
          fxRing(reelFx, rx, ry, d.f ? d.f.color : "#ffffff", 30, 520, 0.34, 10);
          fxSpeedBurst(reelFx, d.f ? d.f.color : "#ffffff", 0.26, rx, ry);
          fxShake(13, 0.26);
          fxPunch(0.05, 0.22, ax, ay);
        } else if (desktop) {
          fxFlash("#ffffff", 0.24, 0.14, "full", arenaFx);
          fxRing(arenaFx, ax, ay, d.f ? d.f.color : "#ffffff", 20, 300, 0.32, 7);
          pushPunch(arenaFx, 0.045, 0.22, ax, ay);
        }
        break;
      case "result":
        sound.playBell(3);
        break;
      default:
        break;
    }
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function distPointToSeg(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const l2 = dx * dx + dy * dy;
    if (l2 <= 0.0001) return Math.hypot(px - x1, py - y1);
    const t = clamp(((px - x1) * dx + (py - y1) * dy) / l2, 0, 1);
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function hexToRgb(hex) {
    const clean = (hex || "#38bdf8").replace("#", "");
    const h = clean.length === 3 ? clean.replace(/(.)/g, "$1$1") : clean.padEnd(6, "0");
    const n = parseInt(h, 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function getContrastTextColor(hex) {
    const [r, g, b] = hexToRgb(hex).map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return L > 0.38 ? "#0f172a" : "#ffffff";
  }

  // Render-side animation clock that stops while the match is paused, so
  // sin()/rotation effects freeze instead of flickering on a paused frame.
  function animNow() {
    return state.animClock || performance.now();
  }

  const HAS_LOCAL_SAVE = !HEADLESS && typeof window !== "undefined" && Boolean(window.__AC_LOCAL_SAVE__);
  let localSaveDirty = false;
  let diskSaveReached = false;
  let leagueStatusHoldUntil = 0;

  function defaultLeagueSaveText() {
    if (!HAS_LOCAL_SAVE) return "Saved in browser (Export JSON to back up)";
    return diskSaveReached ? "Auto-saved (disk + browser)" : "Auto-save ready (disk + browser)";
  }

  function syncSaveToDisk(patch, useBeacon = false) {
    if (HEADLESS || !HAS_LOCAL_SAVE) return;
    try {
      const json = JSON.stringify(patch);
      if (useBeacon && typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
        navigator.sendBeacon("/api/save", new Blob([json], { type: "application/json" }));
        return;
      }
      fetch("/api/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: json,
        keepalive: useBeacon,
      })
        .then((res) => {
          if (res.ok) {
            diskSaveReached = true;
            if (performance.now() >= leagueStatusHoldUntil) setLeagueSaveStatus(defaultLeagueSaveText());
          }
        })
        .catch(() => {});
    } catch {}
  }

  function setLeagueSaveStatus(text, isError = false, holdMs = 0) {
    if (holdMs > 0) leagueStatusHoldUntil = performance.now() + holdMs;
    if (!ui.leagueSaveStatus) return;
    ui.leagueSaveStatus.textContent = text;
    ui.leagueSaveStatus.classList.toggle("is-error", Boolean(isError));
  }

  function createEmptyStats() {
    return { totalMatches: 0, predictTotal: 0, predictWins: 0, blackFlashes: 0, clashes: 0, history: [] };
  }

  function normalizeStats(parsed) {
    const base = createEmptyStats();
    if (!parsed || typeof parsed !== "object") return base;
    return {
      totalMatches: boundedInt(parsed.totalMatches, 0, 999999, 0),
      predictTotal: boundedInt(parsed.predictTotal, 0, 999999, 0),
      predictWins: boundedInt(parsed.predictWins, 0, 999999, 0),
      blackFlashes: boundedInt(parsed.blackFlashes, 0, 999999, 0),
      clashes: boundedInt(parsed.clashes, 0, 999999, 0),
      // Keep only well-formed rows: one null from an imported or disk save used to make
      // the History panel throw on every render from then on.
      history: Array.isArray(parsed.history)
        ? parsed.history
          .filter((h) => h && typeof h === "object")
          .slice(0, 12)
          .map((h) => ({
            winner: String(h.winner ?? "?").slice(0, 40),
            loser: String(h.loser ?? "?").slice(0, 40),
            color: typeof h.color === "string" ? h.color : "#94a3b8",
            mode: String(h.mode ?? "").slice(0, 30),
            time: String(h.time ?? "").slice(0, 12),
          }))
        : [],
    };
  }

  function loadStats() {
    try {
      const raw = localStorage.getItem(STATS_KEY);
      if (!raw) return createEmptyStats();
      return normalizeStats(JSON.parse(raw));
    } catch {
      return createEmptyStats();
    }
  }

  function saveStats(stats, syncDisk = true) {
    if (syncDisk) localSaveDirty = true;
    try {
      localStorage.setItem(STATS_KEY, JSON.stringify(stats));
    } catch {
      // ignore quota
    }
    if (syncDisk) syncSaveToDisk({ stats });
  }

  let persistentStats = loadStats();

  function setToggleVisual(btn, active, label) {
    if (!btn) return;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
    if (label) {
      const sp = btn.querySelector(".btn-label");
      if (sp) sp.textContent = label;
    }
  }

  function setSetupOpen(open) {
    if (open && state.setupTab === "preview") renderPreviewPanel(); // fresh preview status
    if (ui.readyOverlay) ui.readyOverlay.classList.toggle("hidden", !open);
    document.body.classList.toggle("setup-open", open);
    setToggleVisual(ui.btnIntro, open);
    if (ui.btnStart) ui.btnStart.classList.toggle("is-secondary-cta", open);
  }

  function pushKillFeed(text) {
    if (HEADLESS) return;
    state.killFeedItems.push({ text, life: 3.1 });
    if (state.killFeedItems.length > 4) state.killFeedItems.shift();
    renderKillFeed();
  }

  function renderKillFeed() {
    if (HEADLESS || !ui.killFeed) return;
    ui.killFeed.innerHTML = "";
    for (let i = state.killFeedItems.length - 1; i >= 0; i--) {
      const div = document.createElement("div");
      div.className = "kf-item";
      div.textContent = state.killFeedItems[i].text;
      ui.killFeed.appendChild(div);
    }
  }

  function triggerAlertBanner(msg) {
    // A secret banner (FINAL SHOWDOWN, DOMAIN CLASH...) owns the top slot; the pill
    // used to sit right on top of it and hide the biggest moment of the match.
    if (HEADLESS || (state.secretBanner && state.secretBanner.life > 0.35)) return;
    state.duelAlertTimer = 2.4;
    if (ui.duelAlertBanner) {
      ui.duelAlertBanner.textContent = msg;
      ui.duelAlertBanner.classList.add("show");
    }
  }

  let vigTimer = null;
  function flashVignette(rgbStr) {
    if (HEADLESS || !ui.hitVignette) return;
    ui.hitVignette.style.boxShadow = `inset 0 0 60px rgba(${rgbStr}, 0.55)`;
    ui.hitVignette.style.opacity = "1";
    clearTimeout(vigTimer);
    vigTimer = setTimeout(() => {
      ui.hitVignette.style.opacity = "0";
    }, 150);
  }

  function triggerShake(intensity = 6, duration = 0.14) {
    if (HEADLESS) return;
    state.shakeIntensity = Math.max(state.shakeIntensity, intensity);
    state.shakeTime = Math.max(state.shakeTime, duration);
  }

  function spawnParticles(x, y, color, count = 10, speed = 280, streak = true, dirAngle = null, spread = Math.PI) {
    if (HEADLESS) return;
    for (let i = 0; i < count; i++) {
      const ang = dirAngle !== null ? dirAngle + (Math.random() - 0.5) * 2 * spread : Math.random() * TWO_PI;
      const spd = (0.45 + Math.random() * 0.9) * speed;
      const life = 0.18 + Math.random() * 0.22;
      state.particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life, maxLife: life,
        size: 1.8 + Math.random() * 2.4,
        streak,
        color,
      });
    }
    // Strict Particle Cap for crisp 9:16 readability
    if (state.particles.length > 160) state.particles.splice(0, state.particles.length - 160);
  }

  function spawnImpact(x, y, color, radius = 34, rays = 8, dirAngle = null) {
    if (HEADLESS) return;
    state.impacts.push({
      x, y, color, radius, rays,
      rot: dirAngle !== null ? dirAngle : Math.random() * TWO_PI,
      directional: dirAngle !== null,
      life: 0.16, maxLife: 0.16,
    });
    if (state.impacts.length > 20) state.impacts.shift();
  }

  function spawnRipple(x, y, color, maxR = 36) {
    if (HEADLESS) return;
    state.ripples.push({ x, y, r: 8, maxR, color, life: 0.25, maxLife: 0.25 });
    if (state.ripples.length > 24) state.ripples.shift();
  }

  function spawnAfterimage(f, alpha = 0.24) {
    if (HEADLESS || !f || !f.alive) return;
    state.afterimages.push({
      x: f.x, y: f.y,
      color: f.overdriveTimer > 0 ? "#fde047" : f.color,
      radius: f.radius,
      scaleX: f.scaleX, scaleY: f.scaleY,
      weaponAngles: [...f.weaponAngles],
      weaponReach: f.weaponReach,
      relicKind: f.relic ? f.relic.kind : null,
      id: f.id,
      phaseStage: f.phaseStage, // the ghost keeps the core's current silhouette
      auraSpin: f.auraSpin,
      alpha,
      life: 0.17, maxLife: 0.17,
    });
    if (state.afterimages.length > 24) state.afterimages.shift();
  }

  // `life` and `alpha` let small (T1) numbers fade sooner and sit back.
  function spawnText(x, y, text, color = "#ffffff", scale = 1, life = 0.85, alpha = 1) {
    if (HEADLESS) return;
    // Same label fired again within 0.2s (e.g. PARRY! spam) adds noise, not information.
    if (state.texts.some((t) => t.text === text && t.life > t.maxLife - 0.2)) return;
    let sx = clamp(x, WALL_PAD + 48, ARENA_SIZE - WALL_PAD - 48);
    let sy = clamp(y, WALL_PAD + 28, ARENA_SIZE - WALL_PAD - 20);
    for (let pass = 0; pass < 4; pass++) {
      const hit = state.texts.some((t) => t.life > t.maxLife - 0.45 && Math.abs(t.x - sx) < 76 && Math.abs(t.y - sy) < 22);
      if (!hit) break;
      sy = Math.max(WALL_PAD + 24, sy - 22);
      sx = clamp(sx + (pass % 2 === 0 ? 14 : -14), WALL_PAD + 48, ARENA_SIZE - WALL_PAD - 48);
    }
    state.texts.push({ x: sx, y: sy, vy: -44, text, color, scale, life, maxLife: life, alpha });
    // Cap simultaneous labels; climaxes used to stack ~10 of them over the fighters.
    if (state.texts.length > 9) state.texts.shift();
  }

  function spawnShatter(f, count = 8, speedMax = 240, life = 0.65) {
    if (HEADLESS) return;
    const baseRot = Math.random() * TWO_PI;
    state.shatterCracks.push({
      x: f.x, y: f.y, r: f.radius * 1.4,
      baseRot, count, color: f.color,
      life: 0.32, maxLife: 0.32,
    });
    const slice = TWO_PI / count;
    for (let i = 0; i < count; i++) {
      const mid = baseRot + i * slice + (Math.random() - 0.5) * slice * 0.45;
      const len = f.radius * (0.42 + Math.random() * 0.48);
      const wid = f.radius * (0.12 + Math.random() * 0.14);
      const pts = [
        { x: len, y: 0 },
        { x: -len * 0.22, y: wid },
        { x: -len * 0.72, y: (Math.random() - 0.5) * wid * 0.4 },
        { x: -len * 0.22, y: -wid },
      ];
      const spd = 150 + Math.random() * speedMax;
      state.shatterShards.push({
        x: f.x + Math.cos(mid) * f.radius * 0.45,
        y: f.y + Math.sin(mid) * f.radius * 0.45,
        vx: Math.cos(mid) * spd, vy: Math.sin(mid) * spd,
        rot: mid, vRot: (Math.random() < 0.5 ? -1 : 1) * (4 + Math.random() * 8),
        pts,
        color: i % 3 === 0 ? "#ffffff" : f.color,
        stroke: "rgba(255, 255, 255, 0.7)",
        life, maxLife: life,
      });
    }
  }

  // Max HP of the phase a fighter is in when `phasesLeft` phases remain.
  function phaseHpFor(f, phasesLeft) {
    if (!f.hpShape) return f.baseHp;
    return Math.round(f.baseHp * (phasesLeft <= 1 ? TUNE.finalPhaseHpMul : TUNE.earlyPhaseHpMul));
  }

  // Total HP still standing across the current and all remaining phases.
  function remainingHp(f) {
    if (!f.alive) return 0;
    let total = Math.max(0, f.hp);
    for (let pl = f.phasesLeft - 1; pl >= 1; pl--) total += phaseHpFor(f, pl);
    return total;
  }

  const ROYALE_EXTRA_COLORS = [
    "#22d3ee", "#fb7185", "#facc15", "#34d399", "#818cf8", "#e879f9",
    "#fb923c", "#a3e635", "#2dd4bf", "#f472b6", "#38bdf8", "#f87171",
    "#c084fc", "#fde047", "#4ade80", "#f43f5e",
  ];

  function nearestEnemy(f, maxRange = Infinity) {
    if (!f) return null;
    let best = null;
    let bestD2 = maxRange * maxRange;
    for (const o of state.fighters) {
      if (!o || o === f || !o.alive) continue;
      const dx = o.x - f.x;
      const dy = o.y - f.y;
      const d2 = dx * dx + dy * dy;
      if (d2 <= bestD2) {
        bestD2 = d2;
        best = o;
      }
    }
    return best;
  }

  // Who a bleed/burn tick is credited to: the core that applied it while it lives, else
  // the last living attacker, else the nearest enemy. Crediting "whoever hit last" gave
  // Royale kills to the wrong core, sometimes one already eliminated. In a duel all three
  // are the same opponent, so duels are unchanged.
  function dotSource(f, bySlot) {
    const by = bySlot >= 0 ? state.fighters[bySlot] : null;
    if (by && by !== f && by.alive) return by;
    const last = f.lastAttackerSlot >= 0 ? state.fighters[f.lastAttackerSlot] : null;
    if (last && last !== f && last.alive) return last;
    return nearestEnemy(f);
  }

  function buildRoyaleFighterConfigs(count, opts = {}) {
    const n = clamp(Math.round(count) || 4, 3, 16);
    const phases = opts.phases ?? (n <= 6 ? 2 : n <= 9 ? 2 : 1);
    const hpPerPhase = opts.hpPerPhase ?? (n <= 4 ? 120 : n <= 6 ? 100 : n <= 9 ? 75 : 100);
    const sizeScale = n >= 11 ? 0.76 : n >= 7 ? 0.85 : n >= 5 ? 0.92 : 1.0;
    const order = opts.order || (state.royaleOrder && state.royaleOrder.length ? state.royaleOrder : [0, 1, 2, 3, 4, 5]);
    const usedNames = new Map();
    // Every core gets a colour nobody else in the line-up has: the fixed palette offset
    // used to give the 8th core of any royale AETHER's exact blue.
    const reserved = new Set((opts.reservedColors || []).map((c) => String(c).toLowerCase()));
    const usedColors = new Set(reserved);
    for (let i = 0; i < n; i++) {
      const k = ARCHETYPES[order[i % order.length] % ARCHETYPES.length];
      if (k) usedColors.add(k.color.toLowerCase());
    }
    const out = [];
    for (let i = 0; i < n; i++) {
      const kitIdx = order[i % order.length] % ARCHETYPES.length;
      const kit = ARCHETYPES[kitIdx] || ARCHETYPES[0];
      const copyIdx = usedNames.get(kit.id) || 0;
      usedNames.set(kit.id, copyIdx + 1);
      const roman = copyIdx === 0 ? "" : copyIdx === 1 ? " II" : copyIdx === 2 ? " III" : ` #${copyIdx + 1}`;
      let col = kit.color;
      if (copyIdx > 0 || (i >= 2 && reserved.has(kit.color.toLowerCase()))) {
        const start = (i + copyIdx * 3) % ROYALE_EXTRA_COLORS.length;
        for (let s = 0; s < ROYALE_EXTRA_COLORS.length; s++) {
          const cand = ROYALE_EXTRA_COLORS[(start + s) % ROYALE_EXTRA_COLORS.length];
          if (!usedColors.has(cand.toLowerCase())) {
            col = cand;
            break;
          }
        }
        usedColors.add(col.toLowerCase());
      }
      out.push({
        kit: kitIdx,
        name: `${kit.name}${roman}`,
        color: col,
        phases,
        hpPerPhase,
        trait: "none",
        sizeScale,
      });
    }
    return out;
  }

  function createFighter(slot, opts, totalCount = 2) {
    const kit = ARCHETYPES[opts.kit] || ARCHETYPES[0];
    const trait = opts.trait || "none";
    let x; let y; let startAng;
    if (totalCount <= 2) {
      x = slot === 0 ? ARENA_SIZE * 0.26 : ARENA_SIZE * 0.74;
      y = ARENA_SIZE * 0.5 + (slot === 0 ? -36 : 36);
      startAng = slot === 0 ? -0.45 : Math.PI - 0.45;
    } else {
      const ringR = ARENA_SIZE * (totalCount >= 9 ? 0.34 : 0.30);
      const a = -Math.PI * 0.5 + (slot / totalCount) * TWO_PI;
      x = ARENA_SIZE * 0.5 + Math.cos(a) * ringR;
      y = ARENA_SIZE * 0.5 + Math.sin(a) * ringR;
      startAng = a + Math.PI + (slot % 2 === 0 ? 0.32 : -0.32);
    }
    const baseSpd = kit.speed * opts.speedMul;
    const angles = Array.from({ length: kit.weaponCount }, (_, i) => (i * TWO_PI) / kit.weaponCount);
    const effHp = trait === "glass_cannon" ? Math.max(60, Math.round(opts.hpPerPhase * 0.75)) : opts.hpPerPhase;
    const hpShape = Boolean(opts.hpShape) && opts.phases > 1;
    const startHp = hpShape ? Math.round(effHp * TUNE.earlyPhaseHpMul) : effHp;
    const szScale = opts.sizeScale || 1;
    const effRadius = Math.max(14, Math.round((trait === "juggernaut" ? kit.radius + 4 : kit.radius) * szScale));
    const effKb = trait === "juggernaut" ? Math.round(kit.knockback * 1.30) : kit.knockback;
    return {
      slot,
      uid: `P${slot + 1}`,
      id: kit.id,
      kit,
      trait,
      name: String(opts.name || kit.name).trim() || kit.name,
      color: opts.color || kit.color,
      rgb: hexToRgb(opts.color || kit.color),
      x, y,
      vx: Math.cos(startAng) * baseSpd,
      vy: Math.sin(startAng) * baseSpd,
      renderOffsetX: 0,
      renderOffsetY: 0,
      scaleX: 1,
      scaleY: 1,
      radius: effRadius,
      baseSpeed: baseSpd,
      speedMul: opts.speedMul,
      ultMul: opts.ultMul,
      baseCritRate: opts.critRate,
      damage: kit.damage,
      knockback: effKb,
      reverseOnParry: kit.reverseOnParry,
      speedOnParry: kit.speedOnParry,
      weaponReach: Math.round(kit.weaponReach * szScale),
      weaponSpin: kit.weaponSpin,
      spinDir: slot % 2 === 0 ? 1 : -1,
      weaponAngles: angles,
      auraSpin: Math.random() * TWO_PI,

      totalPhases: opts.phases,
      phasesLeft: opts.phases,
      phaseStage: 1, // 1, 2, 3 (Awakened)
      baseHp: effHp, // HP per phase before the early/final phase shaping
      hpShape,
      maxHp: startHp,
      hp: startHp,
      shield: kit.id === "aether" ? 20 : kit.id === "aegis" ? 24 : 0,
      tension: 0,
      overcharged: false,
      comebackMul: 1.0,
      phaseHealsUsed: 0,
      comboCount: 0,
      relic: null, // { kind, timer }
      sparkLeakTimer: 0,

      // Conditional threshold counters
      condCount: 0,
      pierceBonus: 0,
      tempestSpeedStacks: 0,
      critBuffTimer: 0,
      galeCritTimer: 0,
      galeReadyAt: 0,
      thermalReadyAt: 0,
      warpReady: false,
      bleedTimer: 0,
      bleedTick: 0,
      bleedBySlot: -1, // who applied the bleed / burn (credited for its ticks)
      burnTimer: 0,
      burnTick: 0,
      burnBySlot: -1,
      // ZENITH Ascend: level 1..kit.levelMax; the reach every level scales from.
      zenLevel: 1,
      zenReachBase: kit.weaponReach * szScale,
      zenPeak: 1,
      zenUps: 0,
      zenDowns: 0,
      zenMaxAt: -1,
      zenLances: 0,
      // WILDCARD High Roller: the pending/shown roll, last face, LOADED flag and roll stats.
      wcDie: null,
      wcFace: 6,
      wcLoaded: false,
      wcBounces: 0,
      wcRolls: 0,
      wcFaces: [0, 0, 0, 0, 0, 0],
      wcSnake: 0,
      wcJackpots: 0,
      wcLastJackpotAt: -1,
      wcDiceDmg: 0,
      wcBustDmg: 0,
      wcBigRolls: 0,

      // Secret Triggers
      critChain: 0,
      critWindow: 0,
      overdriveTimer: 0,
      secretCooldown: 0,
      miracleUsed: false,

      // Movement State Machine & Kinetic Combat
      moveState: "stalk",
      moveTimer: 0.75 + rng() * 0.55,
      strafeDir: rng() < 0.5 ? 1 : -1,
      dashAngle: 0,
      spinBoostTimer: 0,
      knockedTimer: 0,
      knockbackResistTimer: 0,
      warpBlinked: false,

      // Cooldowns & FX
      parryCooldown: 0,
      hitCooldown: 0,
      bodyCooldown: 0,
      parryLocalStreak: 0,
      flashTimer: 0,
      ghostTimer: 0,
      trail: [],

      // Reels skill card (visual only)
      skillFiredAt: -99,
      skillCount: 0,

      // Season 3 ultimate (TUNE.ults): ULT meter 0-100, READY since when, casting, stats.
      // The meter starts part-full so the first ultimate lands inside a short video.
      ultCharge: TUNE.ultFill ? TUNE.ultFill.start || 0 : 0,
      ultReady: false,
      ultReadyAt: -1,
      ultCasting: false,
      ultCount: 0,
      ultHits: 0,

      // Telemetry
      damageDealt: 0,
      healedTotal: 0,
      parriesWon: 0,
      clashesWon: 0,
      critsLanded: 0,
      secretsTriggered: 0,
      kills: 0,
      eliminatedOrder: 0,
      alive: true,

      // Season 3 mechanics (ruleset 3 TUNE flags; nothing reads these while those are off).
      wallCharge: 0, // wall bounces since this core's skill last fired (AEGIS, CRIMSON)
      crackedTimer: 0, // s left of "cracked" after losing a phase
      staggerTimer: 0, // s left of a stagger; the first hit taken ends it
      readTimer: 0, // s left of a READ on the rival (earned counter)
      deflectReadyAt: 0, // sim time this core's blade can win a fresh projectile again
      deflects: 0,
      wallSkills: 0,
      staggers: 0,
      counters: 0,
    };
  }

  function initTourneyState() {
    if (state.mode === "gauntlet") {
      const p1Idx = state.duelPair[0] ?? 0;
      const p2First = state.duelPair[1] !== p1Idx ? state.duelPair[1] : (p1Idx + 1) % ARCHETYPES.length;
      const rest = ARCHETYPES.map((_, i) => i).filter((i) => i !== p1Idx && i !== p2First);
      const customP1 = state.custom?.p1;
      const useCustomP1 = customP1 && customP1.trait && customP1.trait !== "none";
      const k1 = ARCHETYPES[p1Idx] || ARCHETYPES[0];
      state.tourney = {
        kind: "gauntlet",
        round: 0,
        queue: [p2First, ...rest],
        p1Carry: null,
        p1Cfg: useCustomP1
          ? { ...customP1, kit: p1Idx, phases: 3, hpPerPhase: 150 }
          : { kit: p1Idx, name: k1.name, color: k1.color, phases: 3, hpPerPhase: 150, trait: "none" },
      };
    } else if (state.mode === "bracket") {
      const a = state.duelPair[0] ?? 0;
      const b = state.duelPair[1] !== a ? state.duelPair[1] : (a + 1) % ARCHETYPES.length;
      const pool = ARCHETYPES.map((_, i) => i).filter((i) => i !== a && i !== b);
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      state.tourney = {
        kind: "bracket",
        round: 0, // 0: SF1, 1: SF2, 2: Grand Final
        seeds: [a, b, pool[0], pool[1]],
        winners: [null, null, null],
      };
    } else {
      state.tourney = null;
    }
  }

  function makeFighterPairColor(k1, k2) {
    if (k1.id !== k2.id) return k2.color;
    return k2.id === "aether" ? "#0ea5e9" : k2.id === "crimson" ? "#be123c" : "#38bdf8";
  }

  function getActiveConfig() {
    if (state.mode === "custom") {
      const c = state.custom;
      const cnt = clamp(c.fighterCount || 2, 2, 16);
      if (cnt <= 2) return c;
      // Slots 0/1 are the custom P1/P2 (their kits lead the order and are dropped below),
      // so the extra cores never come out as exact copies of P1/P2 (same name and colour).
      const baseOrder = state.royaleOrder && state.royaleOrder.length ? state.royaleOrder : [0, 1, 2, 3, 4, 5];
      const order = [c.p1.kit, c.p2.kit, ...baseOrder.filter((k) => k !== c.p1.kit && k !== c.p2.kit)];
      const extra = buildRoyaleFighterConfigs(cnt, {
        order,
        reservedColors: [c.p1.color, c.p2.color],
        phases: clamp(Math.min(c.p1.phases, cnt >= 7 ? 2 : c.p1.phases), 1, 5),
        hpPerPhase: clamp(Math.round(c.p1.hpPerPhase * (cnt >= 7 ? 0.65 : 0.8)), 60, 400),
      });
      const sizeScale = extra[0]?.sizeScale || 1;
      const list = [
        { ...c.p1, sizeScale },
        { ...c.p2, sizeScale },
        ...extra.slice(2),
      ];
      return {
        fighters: list,
        speedMul: c.speedMul,
        ultMul: c.ultMul,
        critRate: c.critRate,
        hpShape: true,
      };
    }
    if (state.mode === "royale") {
      const n = clamp(state.royaleCount || 4, 3, 16);
      return {
        fighters: buildRoyaleFighterConfigs(n),
        speedMul: n >= 7 ? 1.07 : 1.04,
        ultMul: 1.25,
        critRate: 14,
        hpShape: true,
      };
    }
    if (state.tourney && state.tourney.kind === "gauntlet") {
      const oppIdx = state.tourney.queue[state.tourney.round] ?? 1;
      const k1 = ARCHETYPES[state.tourney.p1Cfg.kit] || ARCHETYPES[0];
      const k2 = ARCHETYPES[oppIdx] || ARCHETYPES[1];
      return {
        p1: state.tourney.p1Cfg,
        p2: { kit: oppIdx, name: k1.id === k2.id ? `${k2.name} P2` : k2.name, color: makeFighterPairColor(k1, k2), phases: 3, hpPerPhase: 145, trait: "none" },
        speedMul: 1.04,
        ultMul: 1.15,
        critRate: 13,
        hpShape: true,
      };
    }
    if (state.tourney && state.tourney.kind === "bracket") {
      const t = state.tourney;
      const pair = t.round === 0
        ? [t.seeds[0], t.seeds[1]]
        : t.round === 1
          ? [t.seeds[2], t.seeds[3]]
          : [t.winners[0] ?? t.seeds[0], t.winners[1] ?? t.seeds[2]];
      const k1 = ARCHETYPES[pair[0]] || ARCHETYPES[0];
      const k2 = ARCHETYPES[pair[1]] || ARCHETYPES[1];
      return {
        p1: { kit: pair[0], name: k1.name, color: k1.color, phases: 3, hpPerPhase: 150, trait: "none" },
        p2: { kit: pair[1], name: k1.id === k2.id ? `${k2.name} P2` : k2.name, color: makeFighterPairColor(k1, k2), phases: 3, hpPerPhase: 150, trait: "none" },
        speedMul: 1.04,
        ultMul: 1.15,
        critRate: 13,
        hpShape: true,
      };
    }

    const k1 = ARCHETYPES[state.duelPair[0]] || ARCHETYPES[0];
    const k2 = ARCHETYPES[state.duelPair[1]] || ARCHETYPES[1];
    const isMirror = k1.id === k2.id;
    const mirrorAltColor = makeFighterPairColor(k1, k2);

    if (state.mode === "boss") {
      return {
        p1: { kit: ARCHETYPES.indexOf(k1), name: `${k1.name} BOSS`, color: k1.color, phases: 5, hpPerPhase: 160, trait: "none" },
        p2: { kit: ARCHETYPES.indexOf(k2), name: isMirror ? `${k2.name} P2` : k2.name, color: mirrorAltColor, phases: 3, hpPerPhase: 160, trait: "none" },
        speedMul: 1.08,
        ultMul: 1.15,
        critRate: 13,
      };
    }
    if (state.mode === "hyper") {
      return {
        p1: { kit: ARCHETYPES.indexOf(k1), name: k1.name, color: k1.color, phases: 3, hpPerPhase: 170, trait: "none" },
        p2: { kit: ARCHETYPES.indexOf(k2), name: isMirror ? `${k2.name} P2` : k2.name, color: mirrorAltColor, phases: 3, hpPerPhase: 170, trait: "none" },
        speedMul: 1.22,
        ultMul: 1.6,
        critRate: 16,
        hpShape: true,
      };
    }
    return {
      p1: { kit: ARCHETYPES.indexOf(k1), name: k1.name, color: k1.color, phases: 3, hpPerPhase: 150, trait: "none" },
      p2: { kit: ARCHETYPES.indexOf(k2), name: isMirror ? `${k2.name} P2` : k2.name, color: mirrorAltColor, phases: 3, hpPerPhase: 150, trait: "none" },
      speedMul: 1.0,
      ultMul: 1.0,
      critRate: 12,
      hpShape: true,
    };
  }

  function resetMatch(autoStart = false, keepTourney = false, seedOverride = null) {
    if (state.tourneyTimerId) {
      clearTimeout(state.tourneyTimerId);
      state.tourneyTimerId = null;
    }
    if (ui.tourneyOverlay) ui.tourneyOverlay.classList.add("hidden");
    if (!keepTourney) initTourneyState();
    if (!HEADLESS && sound.resetBgm) sound.resetBgm();

    // A locked seed only belongs to the setup it was found with; any change to the
    // fighters, mode, map or rules makes it a different duel, so drop the lock.
    if (!HEADLESS && state.lockedSeed !== null && state.lockKey !== setupKey()) unlockSeed(false);
    state.seed = seedOverride ?? state.lockedSeed ?? randomSeed();
    // Clip/REC: play this seed once off-screen first (moments, KO time, win odds).
    // It borrows the match state, which the rest of this reset rebuilds from scratch.
    state.forecast = null;
    state.tempo.mul = 1;
    if (!HEADLESS && autoStart && !keepTourney && forecastAllowed()) {
      const seed = state.seed;
      state.forecast = forecastMatch(seed);
      state.seed = seed;
    }
    seedRng(state.seed);
    state.stepAcc = 0;
    applyRules(activeRulesId());

    const cfg = getActiveConfig();
    const specs = cfg.fighters ? cfg.fighters : [cfg.p1, cfg.p2];
    const totalCount = specs.length;
    state.fighters = specs.map((sp, slot) =>
      createFighter(slot, { ...sp, speedMul: cfg.speedMul, ultMul: cfg.ultMul, critRate: cfg.critRate, hpShape: cfg.hpShape }, totalCount)
    );
    state.koCount = 0;
    if (state.pickedSide !== null && state.pickedSide >= state.fighters.length) state.pickedSide = null;

    if (keepTourney && state.tourney?.kind === "gauntlet" && state.tourney.p1Carry) {
      const c = state.tourney.p1Carry;
      const p1 = state.fighters[0];
      p1.phasesLeft = clamp(c.phasesLeft, 1, p1.totalPhases);
      p1.phaseStage = clamp(p1.totalPhases - p1.phasesLeft + 1, 1, 3);
      p1.maxHp = phaseHpFor(p1, p1.phasesLeft);
      p1.hp = clamp(c.hp, 1, p1.maxHp);
      if (p1.phaseStage >= 2) {
        p1.weaponReach = Math.round(p1.weaponReach * 1.08);
        p1.zenReachBase *= 1.08;
      }
      if (p1.id === "tempest" && p1.phaseStage >= 3 && p1.weaponAngles.length < 4) {
        p1.weaponAngles = [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];
      }
    }

    const rivalry = state.fighters.length === 2 && state.fighters[0] && state.fighters[1]
      ? findRivalry(state.fighters[0].id, state.fighters[1].id)
      : null;
    if (rivalry) {
      state.fighters[0].tension = 25;
      state.fighters[1].tension = 25;
    }

    state.running = autoStart;
    state.paused = false;
    state.finished = false;
    state.koPending = false;
    state.koTimer = 0;
    state.wonSplash = null;
    state.elapsed = 0;
    state.wallInset = WALL_PAD;
    state.wallTarget = WALL_PAD; // ruleset 3: where the wall is closing to after a Phase Break
    state.wallStepAt = -1; // sim time of the last wall step (only the drawing reads it)
    state.wallFlash = 0;
    state.wallFlashCol = "#38bdf8";
    state.parries = 0;
    state.parryStreak = 0;
    state.clashes = 0;
    state.blackFlashes = 0;
    state.orbTimer = 4.2;
    state.relicSpawnedCount = 0;
    state.relicTriggerTime = 18 + rng() * 8;
    state.hitStop = 0;
    state.shakeTime = 0;
    state.shakeIntensity = 0;
    state.impactFrameTimer = 0;
    state.blackFlashCooldown = 0;
    state.overdriveZoneShown = false;
    state.finalShowdownTriggered = false;
    state.finalShowdownAt = null;
    state.leadSwing = state.fighters.map(() => 0);
    state.lastPhaseBreak = null;
    state.promptAt = null;
    state.leagueOutro = null;
    thumbState.peakPriority = 0;
    thumbState.peakTag = "";
    thumbState.prePeakPriority = 0;
    thumbState.prePeakTag = "";
    thumbState.pendingPriority = 0;
    thumbState.pendingTag = null;
    resetReelFx();
    impactFx.lastPos = state.fighters.map(() => null);
    state.secretBanner = null;
    state.duelAlertTimer = 0;
    state.lastHitSource = "melee";
    state.hudDirty = false;
    state.cam = { x: ARENA_SIZE * 0.5, y: ARENA_SIZE * 0.5, zoom: 1, tilt: 0, focusX: ARENA_SIZE * 0.5, focusY: ARENA_SIZE * 0.5, focusZoom: 0, focusTimer: 0, focusDur: 0.4, cinemaBars: 0, sengitPulse: 0 };
    state.dramaSlow = { timer: 0, dur: 0.36, minScale: 0.3 };
    state.intro = {
      active: Boolean(autoStart),
      timer: 0,
      duration: 1.1,
      rivalry,
      drawPlayed: false,
    };
    armPreroll(Boolean(autoStart));
    state.domain = {
      active: false,
      timer: 0,
      maxTime: 8.0,
      p1Id: null,
      p2Id: null,
      owner1: -1,
      owner2: -1,
      clash: false,
      cleaveTimer: 0,
      pullTimer: 0,
    };
    state.clash = {
      active: false, p1Idx: 0, p2Idx: 1, timer: 0, duration: 2.2, balance: 0, bias: 0, resolvedWinner: null, tickAudioTimer: 0,
      lockImpactDone: false, preBreakTriggered: false,
      midX: ARENA_SIZE * 0.5, midY: ARENA_SIZE * 0.5, axisAng: 0,
    };
    state.ult = newUltState();
    clearScars();

    state.bumpers = state.map === "pinball"
      ? [
          { x: ARENA_SIZE * 0.5, y: ARENA_SIZE * 0.24, r: 16, flash: 0 },
          { x: ARENA_SIZE * 0.5, y: ARENA_SIZE * 0.76, r: 16, flash: 0 },
          { x: ARENA_SIZE * 0.24, y: ARENA_SIZE * 0.5, r: 16, flash: 0 },
          { x: ARENA_SIZE * 0.76, y: ARENA_SIZE * 0.5, r: 16, flash: 0 },
        ]
      : [];
    state.crystal = state.map === "core"
      ? { active: true, x: ARENA_SIZE * 0.5, y: ARENA_SIZE * 0.5, r: 24, hp: 4, maxHp: 4, respawnTimer: 0, hitCooldown: 0, flash: 0 }
      : null;

    state.orbs = [];
    state.projectiles = [];
    state.wells = [];
    state.beams = [];
    state.slashes = [];
    state.impacts = [];
    state.shockwaves = [];
    state.ripples = [];
    state.afterimages = [];
    state.shatterCracks = [];
    state.shatterShards = [];
    state.particles = [];
    state.texts = [];
    state.killFeedItems = [];

    if (ui.matchTimer) ui.matchTimer.textContent = "00:00";
    if (ui.parryPill) ui.parryPill.textContent = "0 Parries • 0 Clashes";
    if (ui.zoneBanner) ui.zoneBanner.classList.add("hidden");
    if (ui.slowMoBadge) ui.slowMoBadge.classList.add("hidden");
    if (ui.duelAlertBanner) ui.duelAlertBanner.classList.remove("show");
    if (ui.winnerOverlay) ui.winnerOverlay.classList.add("hidden");

    renderKillFeed();
    buildScoreCards();
    updateHud();
    syncTransport();
    syncSeedUi();
  }

  function syncTransport() {
    if (HEADLESS) return;
    const live = state.running && !state.finished;
    // Director buttons (and K/L) change the outcome, so a locked seed (scanner pick
    // or league episode) disables them to keep the replay exact.
    const locked = state.lockedSeed !== null;
    if (ui.btnStart) ui.btnStart.disabled = state.running;
    if (ui.btnPause) {
      ui.btnPause.disabled = !live;
      ui.btnPause.innerHTML = state.paused ? SVG_PLAY : SVG_PAUSE;
      ui.btnPause.setAttribute("aria-label", state.paused ? "Resume battle" : "Pause battle");
    }
    if (ui.btnForceClash) ui.btnForceClash.disabled = !live || locked || state.clash.active || state.koPending;
    if (ui.btnSpawnOrb) ui.btnSpawnOrb.disabled = !live || locked || state.koPending;
    if (ui.liveDot) ui.liveDot.classList.toggle("active", live && !state.paused);
  }

  function getWeaponPoints(f) {
    const pts = [];
    const r = f.radius;
    const relicReachMul = f.relic && f.relic.kind === "giant_blade" ? 1.40 : 1.0;
    const reach = f.weaponReach * relicReachMul;
    for (let i = 0; i < f.weaponAngles.length; i++) {
      const a = f.weaponAngles[i];
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      if (f.id === "aegis") {
        // Bastion Shield Paddle renders as an arc at r + reach*0.52; match tangential chord hitbox
        const arcR = r + reach * 0.52;
        const wid = f.phaseStage >= 3 ? 0.62 : 0.44;
        const halfSpan = arcR * Math.sin(wid);
        const cx = f.x + ca * arcR;
        const cy = f.y + sa * arcR;
        const tx = -sa;
        const ty = ca;
        pts.push({
          x1: cx - tx * halfSpan,
          y1: cy - ty * halfSpan,
          x2: cx + tx * halfSpan,
          y2: cy + ty * halfSpan,
          ang: a,
        });
      } else {
        pts.push({
          x1: f.x + ca * r,
          y1: f.y + sa * r,
          x2: f.x + ca * (r + reach),
          y2: f.y + sa * (r + reach),
          ang: a,
        });
      }
    }
    return pts;
  }

  function spawnImpactBolts(x, y, count = 10) {
    if (HEADLESS) return;
    state.impactBoltSeeds = Array.from({ length: count }, (_, k) => ({
      ang: (k * TWO_PI) / count + (Math.random() - 0.5) * 0.35,
      len: 125 + Math.random() * 145,
      cx: x,
      cy: y,
    }));
  }

  function triggerBlackFlash(x, y, attacker) {
    if (state.blackFlashCooldown > 0) return false;
    state.blackFlashCooldown = 3.5;
    state.blackFlashes += 1;
    state.impactFrameTimer = 0.105;
    state.hitStop = Math.max(state.hitStop, HITSTOP.blackFlash);
    triggerShake(11, 0.22);
    sound.playBlackFlash();
    fxMoment("blackFlash", { x, y });

    spawnImpactBolts(x, y, 12);

    spawnImpact(x, y, "#ef4444", 74, 14);
    stampScar("scorch", x, y, 0, 0, "#ef4444", 54);
    if (!HEADLESS) {
      state.shockwaves.push({ x, y, r: 14, maxR: 165, color: "#dc2626", life: 0.36, maxLife: 0.36 });
      state.shockwaves.push({ x, y, r: 8, maxR: 110, color: "#ffffff", life: 0.24, maxLife: 0.24 });
      state.slashes.push({ x, y, ang: Math.random() * Math.PI, color: "#ef4444", life: 0.24, maxLife: 0.24, heavy: true });
    }
    spawnParticles(x, y, "#f43f5e", 22, 460, true);
    spawnParticles(x, y, "#ffffff", 8, 360, true);
    spawnText(x, y - 24, "BLACK FLASH!", "#fde047", 1.25);
    pushKillFeed(`⚡ ${attacker.name} landed BLACK FLASH!`);

    attacker.tension = Math.min(100, attacker.tension + 10);
    applyHeal(attacker, Math.round(attacker.maxHp * 0.06), true);
    return true;
  }

  function triggerSecretBanner(text, color) {
    if (HEADLESS) return;
    state.secretBanner = { text, color, life: 2.35, maxLife: 2.35 };
    state.duelAlertTimer = 0;
    if (ui.duelAlertBanner) ui.duelAlertBanner.classList.remove("show");
    sound.playSecret();
  }

  function activateCritOverdrive(f, forced = false) {
    if (!f || !f.alive) return;
    if (!state.mods.secrets && !forced) return;
    if (f.secretCooldown > 0 && !forced) return;
    f.critChain = 0;
    f.critWindow = 0;
    f.overdriveTimer = 6.0;
    f.secretCooldown = 10.0;
    f.secretsTriggered += 1;
    state.hitStop = Math.max(state.hitStop, HITSTOP.overdrive);
    triggerShake(9, 0.18);
    spawnImpact(f.x, f.y, "#fde047", 54, 10);
    state.shockwaves.push({ x: f.x, y: f.y, r: f.radius, maxR: 130, color: "#fde047", life: 0.34, maxLife: 0.34 });
    triggerSecretBanner(`SECRET // ${f.name}: 3x CRIT OVERDRIVE!`, f.color);
    pushKillFeed(`🔥 ${f.name} triggered 3x CRIT OVERDRIVE!`);
    fxMoment("overdrive", { f });
    state.hudDirty = true;
  }

  function formatFinishTag(src) {
    const MAP = {
      wall: "DRAMATIC FINISH // WALL SLAM",
      blackflash: "DRAMATIC FINISH // BLACK FLASH",
      clash: "DRAMATIC FINISH // GUARD BREAK",
      overdrive: "DRAMATIC FINISH // CRIT OVERDRIVE",
      singularity: "DRAMATIC FINISH // SINGULARITY",
      warp: "DRAMATIC FINISH // WARP SIPHON",
      beam: "DRAMATIC FINISH // PLASMA NOVA",
      cleave: "DRAMATIC FINISH // CROSS CLEAVE",
      lance: "DRAMATIC FINISH // ZENITH LANCE",
      jackpot: "DRAMATIC FINISH // JACKPOT",
      ult: "DRAMATIC FINISH // ULTIMATE",
      deflect: "DRAMATIC FINISH // DEFLECT",
      counter: "DRAMATIC FINISH // COUNTER",
    };
    return MAP[src] || "DRAMATIC FINISH // FINAL BLOW";
  }

  function triggerComboBreaker(breaker, victim, bx, by) {
    if (!breaker || !victim || victim.comboCount < 4) return false;
    const lost = victim.comboCount;
    victim.comboCount = 0;
    breaker.tension = Math.min(100, breaker.tension + 12);
    sound.playComboBreaker();
    fxMoment("comboBreaker", { x: bx, y: by });
    state.hitStop = Math.max(state.hitStop, HITSTOP.comboBreaker);
    spawnImpact(bx, by, "#38bdf8", 54, 10);
    spawnParticles(bx, by, "#38bdf8", 12, 340, true);
    spawnText(bx, by - 24, "COMBO BREAKER!", "#38bdf8", 1.18);
    pushKillFeed(`⚡ ${breaker.name} broke ${victim.name}'s ${lost}x COMBO!`);
    state.hudDirty = true;
    return true;
  }

  function domainOwnerAt(x, id) {
    if (!state.domain.active) return false;
    if (!state.domain.clash) return state.domain.p1Id === id || state.domain.p2Id === id;
    return x < ARENA_SIZE * 0.5 ? state.domain.p1Id === id : state.domain.p2Id === id;
  }

  function applyHeal(f, amount, bypassCap = false, quiet = false) {
    if (!f || !f.alive || amount <= 0) return 0;
    if (!bypassCap && f.phaseHealsUsed >= 2) return 0;
    if (state.elapsed >= 55) return 0; // Endgame anti-stall heal lock
    const mult = state.elapsed >= TUNE.overdriveStart ? 0.5 : 1.0; // Sudden Overdrive weakens sustain
    const finalHeal = Math.max(1, Math.round(amount * mult));
    const before = f.hp;
    f.hp = Math.min(f.maxHp, f.hp + finalHeal);
    const gained = f.hp - before;
    if (gained > 0) {
      f.healedTotal += gained;
      if (!bypassCap) f.phaseHealsUsed += 1;
      if (!quiet || gained >= 2) {
        sound.playHeal();
        // A green aura and rising sparks instead of a "+N HP" popup (the HP bar shows the number).
        cueHeal(f, gained);
      }
      spawnParticles(f.x, f.y, "#4ade80", 6, 170, true, -Math.PI / 2, 0.7);
      state.hudDirty = true;
    }
    return gained;
  }

  function triggerConditionalSkill(f, opp, triggerType) {
    if (!f || !f.alive || !opp || !opp.alive || state.koPending || state.finished) return;
    const isAwake = f.phaseStage >= 3;

    if (f.id === "aether" && triggerType === "block") {
      f.condCount += 1;
      if (f.condCount >= f.kit.threshold) {
        f.condCount = 0;
        applyHeal(f, Math.round(f.maxHp * 0.10), false);
        const ang = Math.atan2(opp.y - f.y, opp.x - f.x);
        const spd = 420;
        // Blue Convergence & Red Divergence spawn wide (±0.55 rad) aimed inward to cross near enemy
        state.projectiles.push({
          owner: f, kind: "blue_orb", x: f.x + Math.cos(ang - 0.55) * 38, y: f.y + Math.sin(ang - 0.55) * 38,
          vx: Math.cos(ang + 0.14) * spd, vy: Math.sin(ang + 0.14) * spd,
          r: 11, color: "#38bdf8", damage: 9, bounces: 1, life: 2.8,
        });
        state.projectiles.push({
          owner: f, kind: "red_orb", x: f.x + Math.cos(ang + 0.55) * 38, y: f.y + Math.sin(ang + 0.55) * 38,
          vx: Math.cos(ang - 0.14) * spd, vy: Math.sin(ang - 0.14) * spd,
          r: 11, color: "#f43f5e", damage: 13, bounces: 1, life: 2.8,
        });
        noteSkillFired(f);
        spawnText(f.x, f.y - f.radius - 16, `${skillTitle(f.kit)}!`, "#38bdf8", 1.05);
      }
    } else if (f.id === "crimson" && triggerType === "attack") {
      f.condCount += 1;
      if (f.condCount >= f.kit.threshold) {
        f.condCount = 0;
        fireCrossCleave(f, opp);
      }
    } else if (f.id === "tempest" && triggerType === "parry") {
      // Balance (sim-tested): uncapped Gale Tempo on every streak parry gave
      // TEMPEST an ~86% win rate. Cooldown + smaller payload brings it in line.
      if (f.parryLocalStreak >= f.kit.threshold && state.elapsed >= f.galeReadyAt) {
        f.galeReadyAt = state.elapsed + TUNE.galeTempoCooldown;
        f.galeCritTimer = 3.5;
        const ang = Math.atan2(opp.y - f.y, opp.x - f.x);
        [-0.22, 0.22].forEach((off) => {
          state.projectiles.push({
            owner: f, kind: "wind_slash", x: f.x + Math.cos(ang + off) * 32, y: f.y + Math.sin(ang + off) * 32,
            vx: Math.cos(ang + off) * 510, vy: Math.sin(ang + off) * 510,
            r: 10, color: f.color, damage: 3, bounces: 1, life: 1.5,
          });
        });
        noteSkillFired(f);
        spawnText(f.x, f.y - f.radius - 18, `${skillTitle(f.kit)}!`, f.color, 0.98);
      }
    } else if (f.id === "abyss" && triggerType === "taken") {
      f.condCount += 1;
      if (f.condCount >= f.kit.threshold) {
        f.condCount = 0;
        f.warpReady = true;
        f.warpBlinked = false;
        if (state.wells.length >= 2) state.wells.shift();
        state.wells.push({
          owner: f,
          x: (f.x + opp.x) * 0.5,
          y: (f.y + opp.y) * 0.5,
          r: isAwake ? 96 : 78,
          life: 2.4, maxLife: 2.4,
          devour: isAwake,
          tick: 0.35,
          color: "#a855f7",
        });
        noteSkillFired(f);
        spawnText(f.x, f.y - f.radius - 16, `${skillTitle(f.kit)}!`, "#a855f7", 1.02);
      }
    } else if (f.id === "solar" && triggerType === "clash") {
      // Balance (sim-tested): Thermal Release recharges for 4s after firing,
      // otherwise SOLAR chained releases for an ~85% win rate.
      if (state.elapsed < f.thermalReadyAt) return;
      f.condCount += isAwake ? 2 : 1;
      if (f.condCount >= f.kit.threshold) {
        f.condCount = 0;
        f.thermalReadyAt = state.elapsed + TUNE.thermalReleaseCooldown;
        const ang = Math.atan2(opp.y - f.y, opp.x - f.x);
        // Sweeping Plasma Beam
        const bx2 = f.x + Math.cos(ang) * 460;
        const by2 = f.y + Math.sin(ang) * 460;
        if (!HEADLESS) {
          state.beams.push({ kind: "plasma", x1: f.x, y1: f.y, x2: bx2, y2: by2, color: "#facc15", width: 12, life: 0.32, maxLife: 0.32 });
          spawnRipple(f.x, f.y, "#facc15", 48);
          spawnParticles(f.x, f.y, "#fde047", 10, 320, true, ang, 0.45);
        }
        stampScar("line", f.x, f.y, bx2, by2, "#facc15", 32);
        sound.playBeam();
        if (distPointToSeg(opp.x, opp.y, f.x, f.y, bx2, by2) <= opp.radius + 16) {
          applyDamage(f, opp, isAwake ? 15 : 11, opp.x, opp.y, Math.cos(ang), Math.sin(ang), false, 0.4, "beam");
          if (isAwake && opp.alive) {
            opp.burnTimer = 2.8;
            opp.burnBySlot = f.slot;
          }
        }
        [-0.38, 0.38].forEach((off) => {
          state.projectiles.push({
            owner: f, kind: "flare", x: f.x + Math.cos(ang + off) * 30, y: f.y + Math.sin(ang + off) * 30,
            vx: Math.cos(ang + off) * 460, vy: Math.sin(ang + off) * 460,
            r: 8, color: "#fb923c", damage: 4, bounces: 2, life: 2.1,
          });
        });
        noteSkillFired(f);
        spawnText(f.x, f.y - f.radius - 18, `${skillTitle(f.kit)}!`, "#eab308", 1.02);
      }
    } else if (f.id === "aegis" && triggerType === "absorbed") {
      // condCount increments by blocked amount externally
      if (f.condCount >= f.kit.threshold) {
        f.condCount -= f.kit.threshold;
        fireBastionNova(f, opp);
      }
    } else if (f.id === "zenith" && triggerType === "attack") {
      // Ascend: every `threshold` hits the spear levels up; at Lv MAX the same count fires a
      // Zenith Lance instead. Awakened, hits inside its own domain count double.
      f.condCount += isAwake && domainOwnerAt(f.x, "zenith") ? 2 : 1;
      if (f.condCount >= f.kit.threshold) {
        f.condCount = 0;
        const max = f.kit.levelMax || 4;
        if (f.zenLevel < max) {
          setZenithLevel(f, f.zenLevel + 1);
          const isMax = f.zenLevel >= max;
          if (!HEADLESS) {
            state.shockwaves.push({ x: f.x, y: f.y, r: f.radius, maxR: f.radius + 60 + f.zenLevel * 14, color: isMax ? "#fde68a" : "#f8fafc", life: 0.34, maxLife: 0.34 });
            spawnParticles(f.x, f.y, isMax ? "#fde68a" : "#f8fafc", 12, 260, true, -Math.PI / 2, 0.9);
          }
          sound.playSuccess();
          // Ascend burst: the level-up shockwave hits a rival standing within its ring.
          const burst = f.kit.levelBurst || 0;
          if (burst > 0 && Math.hypot(opp.x - f.x, opp.y - f.y) <= f.radius + f.weaponReach + 40) {
            applyDamage(f, opp, burst, opp.x, opp.y, opp.x - f.x, opp.y - f.y, false, 0.35, "skill");
          }
          spawnText(f.x, f.y - f.radius - 18, isMax ? "LV MAX!" : `LEVEL ${f.zenLevel}!`, isMax ? "#fde68a" : "#f8fafc", isMax ? 1.25 : 1.08);
          if (isMax) pushKillFeed(`🗡️ ${f.name} reached LV MAX!`);
        } else {
          // Zenith Lance: a straight thrust through the rival, three spear-lengths long.
          const ang = Math.atan2(opp.y - f.y, opp.x - f.x);
          const len = f.radius + f.weaponReach * 3;
          const x2 = f.x + Math.cos(ang) * len;
          const y2 = f.y + Math.sin(ang) * len;
          if (!HEADLESS) {
            state.beams.push({ kind: "plasma", x1: f.x, y1: f.y, x2, y2, color: "#f8fafc", width: 10, life: 0.28, maxLife: 0.28 });
            spawnParticles(x2, y2, "#fde68a", 8, 280, true, ang, 0.4);
          }
          stampScar("line", f.x, f.y, x2, y2, "#e2e8f0", 26);
          sound.playBeam();
          f.zenLances += 1;
          if (distPointToSeg(opp.x, opp.y, f.x, f.y, x2, y2) <= opp.radius + 12) {
            applyDamage(f, opp, f.kit.lanceDamage || 12, opp.x, opp.y, Math.cos(ang), Math.sin(ang), false, isAwake ? 1.0 : 0.4, "lance");
          }
          spawnText(f.x, f.y - f.radius - 18, "ZENITH LANCE!", "#fde68a", 1.05);
        }
        noteSkillFired(f);
      }
    } else if (f.id === "wildcard" && triggerType === "wall") {
      // High Roller: every `threshold` wall bounces rolls the die. The faces come from the
      // match rng now; the effect lands when the die stops tumbling (resolveWildcardRoll).
      // Bounces while a die is still in the air do not count.
      f.wcBounces += 1;
      if (f.wcDie && f.wcDie.pending > 0) return;
      f.condCount += 1;
      if (f.condCount >= f.kit.threshold) {
        f.condCount = 0;
        const d1 = 1 + Math.floor(rng() * 6);
        const d2 = isAwake ? 1 + Math.floor(rng() * 6) : 0;
        // A big roll (two dice, or someone low in their last phase) gets the full drama.
        const low = (x) => x.phasesLeft === 1 && x.hp <= x.maxHp * 0.35;
        const big = isAwake || low(f) || low(opp);
        const total = f.kit.rollTime || 0.5;
        f.wcDie = { d1, d2, pending: total, total, show: 0, big, tick: 0 };
        f.wcRolls += 1;
        if (big) f.wcBigRolls += 1;
        sound.playClashTick();
        fxMoment("wcRoll", { f, big });
      }
    }
  }

  // CRIMSON Cross Cleave: two beams across the rival wherever it is, plus +8% permanent
  // shield pierce. Awakened it ignores every shield and bleeds.
  // `power` scales the strike and its pierce gain: 1 for the usual trigger, TUNE.wallSkillPower
  // for a wall-fired one.
  function fireCrossCleave(f, opp, power = 1) {
    const isAwake = f.phaseStage >= 3;
    f.pierceBonus = Math.min(0.64, f.pierceBonus + 0.08 * power);
    const a = Math.atan2(opp.y - f.y, opp.x - f.x);
    const cx1 = opp.x - Math.cos(a + 0.65) * 70, cy1 = opp.y - Math.sin(a + 0.65) * 70;
    const cx2 = opp.x + Math.cos(a + 0.65) * 70, cy2 = opp.y + Math.sin(a + 0.65) * 70;
    const dx1 = opp.x - Math.cos(a - 0.65) * 70, dy1 = opp.y - Math.sin(a - 0.65) * 70;
    const dx2 = opp.x + Math.cos(a - 0.65) * 70, dy2 = opp.y + Math.sin(a - 0.65) * 70;
    if (!HEADLESS) {
      state.beams.push({ kind: "cleave", x1: cx1, y1: cy1, x2: cx2, y2: cy2, color: "#f43f5e", width: 8, life: 0.26, maxLife: 0.26 });
      state.beams.push({ kind: "cleave", x1: dx1, y1: dy1, x2: dx2, y2: dy2, color: "#fda4af", width: 8, life: 0.26, maxLife: 0.26 });
      spawnImpact(opp.x, opp.y, "#f43f5e", 46, 8);
    }
    stampScar("line", cx1, cy1, cx2, cy2, "#f43f5e", 22);
    stampScar("line", dx1, dy1, dx2, dy2, "#fda4af", 18);
    sound.playBeam();
    const cleaveDmg = (isAwake ? 22 : 17) * power;
    applyDamage(f, opp, cleaveDmg, opp.x, opp.y, opp.x - f.x, opp.y - f.y, false, isAwake ? 1.0 : f.pierceBonus, "cleave");
    if (isAwake && opp.alive) {
      opp.bleedTimer = 3.0;
      opp.bleedBySlot = f.slot;
    }
    noteSkillFired(f);
    spawnText(opp.x, opp.y - opp.radius - 16, `${skillTitle(f.kit)}!`, "#f43f5e", 1.05);
  }

  // AEGIS Bastion Nova: a ring blast that hits a rival within ~160 px, plus a 12% heal
  // (both scaled by `power`, as for fireCrossCleave).
  function fireBastionNova(f, opp, power = 1) {
    state.shockwaves.push({ x: f.x, y: f.y, r: f.radius, maxR: f.radius + 125, color: "#f97316", life: 0.3, maxLife: 0.3 });
    spawnImpact(f.x, f.y, "#f97316", 46, 10);
    applyHeal(f, Math.round(f.maxHp * 0.12 * power), false);
    if (Math.hypot(opp.x - f.x, opp.y - f.y) <= f.radius + 135) {
      applyDamage(f, opp, 17 * power, opp.x, opp.y, opp.x - f.x, opp.y - f.y, false, 0.35, "skill");
    }
    noteSkillFired(f);
    spawnText(f.x, f.y - f.radius - 18, `${skillTitle(f.kit)}!`, "#f97316", 1.04);
  }

  // ---------------------------------------------------------------------------
  // SEASON 3 MECHANICS (ruleset 3). Each one runs only while its TUNE flag is on, so with
  // the flags off (rulesets 1-2) none of this is reached and every seed replays as before.
  // All of it is geometry and timers: none of it calls rng(). Effects use the usual
  // HEADLESS-gated helpers (Math.random only) and fxMoment.
  // ---------------------------------------------------------------------------

  // Wall-bounce skill: AEGIS and CRIMSON fire their own skill after TUNE.wallSkillAegis /
  // wallSkillCrimson wall bounces with no skill in between (noteSkillFired resets the
  // count). Like WILDCARD's dice, the skill then also lands while the cores are far apart.
  // The whole rim flashes in the core's colour on the bounce that fires it.
  function wallSkillBounce(f, opp, wx, wy) {
    const need = f.id === "aegis" ? TUNE.wallSkillAegis : f.id === "crimson" ? TUNE.wallSkillCrimson : 0;
    if (!(need > 0) || !f.alive || !opp || !opp.alive || state.koPending || state.finished) return;
    f.wallCharge += 1;
    if (f.wallCharge < need) return;
    f.wallSkills += 1;
    state.wallFlash = 0.5; // longer than a plain bounce flash (0.22): this one fires a skill
    state.wallFlashCol = f.color;
    fxMoment("wallSkill", { f, x: wx, y: wy });
    if (f.id === "aegis") fireBastionNova(f, opp, TUNE.wallSkillPower);
    else fireCrossCleave(f, opp, TUNE.wallSkillPower);
  }

  // Deflect: a blade pointing into an incoming enemy projectile (within TUNE.deflectArc of
  // straight back along its path) bats it back at whoever fired it. The projectile changes
  // side and colour, flies TUNE.deflectSpeed faster and counts the returns: hit-stop grows
  // with each one, and the blade it meets after TUNE.deflectRally returns makes it burst.
  // Returns true when the projectile burst (the caller removes it).
  function tryDeflect(pr) {
    const spd = Math.hypot(pr.vx, pr.vy);
    if (spd < 1) return false;
    for (const t of state.fighters) {
      if (!t.alive || t === pr.owner || t.staggerTimer > 0) continue;
      const dx = pr.x - t.x;
      const dy = pr.y - t.y;
      if (pr.vx * dx + pr.vy * dy >= 0) continue; // not flying at this core
      if (Math.hypot(dx, dy) > t.radius + t.weaponReach * 1.45 + pr.r + 4) continue;
      for (const s of getWeaponPoints(t)) {
        if (distPointToSeg(pr.x, pr.y, s.x1, s.y1, s.x2, s.y2) > pr.r + 3) continue;
        const facing = -(Math.cos(s.ang) * pr.vx + Math.sin(s.ang) * pr.vy) / spd;
        if (facing < TUNE.deflectArc) continue;
        // A blade wins a fresh projectile at most once per TUNE.deflectCooldown (a spinning
        // blade faces every way within a few ticks, so without it a ranged core would lose
        // most of its shots); returns in a rally are always in play.
        if (!pr.rally && state.elapsed < t.deflectReadyAt) break;
        const rally = (pr.rally || 0) + 1;
        if (rally > TUNE.deflectRally) {
          state.hitStop = Math.max(state.hitStop, 0.06);
          spawnImpact(pr.x, pr.y, "#ffffff", 52, 12);
          spawnParticles(pr.x, pr.y, pr.color, 14, 360, true);
          showS3Label("rally", t, "BURST!", "#ffffff", 0.75, 27);
          sound.playBlackFlash();
          fxMoment("deflectBurst", { f: t, x: pr.x, y: pr.y });
          return true;
        }
        const shooter = pr.owner;
        if (rally === 1) {
          t.deflectReadyAt = state.elapsed + TUNE.deflectCooldown;
          pr.damage *= TUNE.deflectDamage;
        }
        pr.owner = t;
        pr.rally = rally;
        pr.color = t.color;
        pr.bounces = 0;
        const back = Math.atan2(shooter.y - pr.y, shooter.x - pr.x);
        const ns = Math.min(700, spd * TUNE.deflectSpeed);
        pr.vx = Math.cos(back) * ns;
        pr.vy = Math.sin(back) * ns;
        pr.life = Math.max(pr.life, 1.5);
        t.deflects += 1;
        state.hitStop = Math.max(state.hitStop, 0.02 + 0.02 * rally);
        spawnImpact(pr.x, pr.y, t.color, 30 + rally * 8, 8);
        spawnParticles(pr.x, pr.y, "#ffffff", 6 + rally * 3, 300, true, back, 0.8);
        // One label per projectile: each return replaces the last (DEFLECT!, RALLY x2!...).
        if (rally > 1) showS3Label("rally", t, `RALLY x${rally}!`, "#fde047", 0.75, 25 + rally);
        else showS3Label("deflect", t, "DEFLECT!", t.color, 0.7, 24);
        sound.playParry(1 + rally);
        fxMoment("deflect", { f: t, x: pr.x, y: pr.y, rally });
        return false;
      }
    }
    return false;
  }

  // Cracked + stagger: after losing a phase a core is "cracked" for TUNE.crackedTime (its
  // cracks spread for the first CRACK_ARM s, then glow). A wall slam while it is cracked
  // staggers it: grey and dizzy, it drifts and cannot dash, parry, strike or deflect until
  // the first hit it takes, or TUNE.staggerTime at most. One stagger per crack.
  const CRACK_ARM = 0.6;
  // The wall step (TUNE.wallStep per Phase Break) closes at this speed, up to the same inset
  // the Sudden Overdrive shrink stops at.
  const WALL_STEP_SPEED = 48;
  const WALL_STEP_MAX = 95;
  function crackedArmed(f) {
    return f.crackedTimer > 0 && f.crackedTimer <= TUNE.crackedTime - CRACK_ARM;
  }

  function startStagger(f) {
    f.crackedTimer = 0;
    f.staggerTimer = TUNE.staggerTime;
    f.readTimer = 0;
    f.moveState = "recover";
    f.moveTimer = TUNE.staggerTime;
    f.staggers += 1;
    showS3Label("stagger", f, "STAGGER!", "#e2e8f0", 1.0, 27);
    fxMoment("stagger", { f });
  }

  function endStagger(f) {
    f.staggerTimer = 0;
    f.moveTimer = Math.min(f.moveTimer, 0.22);
  }

  // Earned counter: the finisher parry of a streak (the 3rd in a row) gives a READ to the
  // core that is behind on HP (on a tie, the longer personal parry streak: parries since
  // its own last hit). For TUNE.readTime it glows, and the rival's next dash into its blade
  // range is countered: a heavy strike that stops the dash and knocks the rival back.
  // Going to the trailing core makes it a comeback tool (measured: more lead changes than
  // giving it to the longer streak).
  function grantRead(p1, p2) {
    const s1 = remainingHp(p1) / Math.max(1, totalHpFor(p1));
    const s2 = remainingHp(p2) / Math.max(1, totalHpFor(p2));
    let r;
    if (s1 !== s2) r = s1 < s2 ? p1 : p2;
    else r = p1.parryLocalStreak >= p2.parryLocalStreak ? p1 : p2;
    if (r.staggerTimer > 0) return;
    r.readTimer = TUNE.readTime;
    showS3Label("read", r, "READ!", r.color, 0.85, 25);
    fxMoment("read", { f: r });
  }

  // Called for every pair before the parry check; true when a counter landed this tick.
  function tryCounter(a, b) {
    const reader = a.readTimer > 0 && b.moveState === "dash" ? a : b.readTimer > 0 && a.moveState === "dash" ? b : null;
    if (!reader || reader.staggerTimer > 0) return false;
    const att = reader === a ? b : a;
    const dx = att.x - reader.x;
    const dy = att.y - reader.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > reader.radius + reader.weaponReach + att.radius) return false;
    if (att.vx * dx + att.vy * dy >= 0) return false; // the dash is not coming at the reader
    reader.readTimer = 0;
    reader.counters += 1;
    reader.hitCooldown = Math.max(reader.hitCooldown, 0.2);
    reader.parryCooldown = Math.max(reader.parryCooldown, 0.2);
    att.parryCooldown = Math.max(att.parryCooldown, 0.2);
    att.moveState = "recover";
    att.moveTimer = 0.3;
    state.parryStreak = 0;
    const hx = att.x - (dx / d) * att.radius;
    const hy = att.y - (dy / d) * att.radius;
    state.hitStop = Math.max(state.hitStop, 0.07);
    showS3Label("counter", reader, "COUNTER!", reader.color, 0.9, 29);
    fxMoment("counter", { f: reader, target: att, x: hx, y: hy });
    applyDamage(reader, att, TUNE.counterDamage, hx, hy, dx, dy, true, 0.5, "counter");
    return true;
  }

  const WC_DRUM = [0.84, 0.7, 0.58, 0.47, 0.38, 0.3, 0.23, 0.17, 0.12, 0.08, 0.05];

  // WILDCARD's roll lands: 1 BUST (self-damage that never breaks a phase or KOs), 2-3 a
  // card fan, 4-5 LOADED (next melee hit x kit.loadedMul, piercing kit.loadedPierce of a
  // shield), 6 JACKPOT (a coin strike that always lands, plus LOADED). Phase 3 rolls two
  // dice and keeps the higher; double 1 is SNAKE EYES (BUST x2).
  function resolveWildcardRoll(f) {
    const d = f.wcDie;
    const k = f.kit;
    d.pending = 0;
    d.show = d.big ? 1.3 : 0.9;
    d.showMax = d.show;
    const opp = nearestEnemy(f);
    if (!opp || !opp.alive || !f.alive || state.koPending || state.finished) return;
    const snake = d.d2 > 0 && d.d1 === 1 && d.d2 === 1;
    const face = Math.max(d.d1, d.d2);
    f.wcFace = face;
    f.wcFaces[face - 1] += 1;
    state.hudDirty = true;
    fxMoment("wcLand", { f, face, big: d.big, snake, double6: d.d2 > 0 && d.d1 === 6 && d.d2 === 6 });
    const tx = f.x;
    const ty = f.y - f.radius - 18;
    if (face === 1) {
      const loss = Math.min((k.bustDamage || 8) * (snake ? 2 : 1), Math.max(0, f.hp - 1));
      f.hp -= loss;
      f.wcBustDmg += loss;
      f.flashTimer = 0.11;
      if (snake) f.wcSnake += 1;
      spawnText(tx, ty, snake ? "SNAKE EYES!" : "BUST!", "#94a3b8", snake ? 1.25 : 1.1);
      if (loss >= 1) spawnText(f.x, f.y - 4, `-${Math.round(loss)}`, "#94a3b8", 0.96);
      if (snake) pushKillFeed(`🐍 ${f.name} rolled SNAKE EYES`);
      sound.playBodyBump(0.35);
    } else if (face <= 3) {
      const ang = Math.atan2(opp.y - f.y, opp.x - f.x);
      const n = k.fanCount || 3;
      for (let i = 0; i < n; i++) {
        const off = (i - (n - 1) / 2) * 0.2;
        state.projectiles.push({
          owner: f, kind: "card", x: f.x + Math.cos(ang + off) * 30, y: f.y + Math.sin(ang + off) * 30,
          vx: Math.cos(ang + off) * 520, vy: Math.sin(ang + off) * 520,
          r: 9, color: "#f8fafc", damage: k.fanDamage || 5, bounces: 0, life: 1.4,
        });
      }
      sound.playSkillFire(0);
      spawnText(tx, ty, "CARD FAN!", f.color, 1.0);
    } else if (face <= 5) {
      f.wcLoaded = true;
      sound.playSkillFire(0);
      spawnText(tx, ty, `LOADED x${k.loadedMul || 2}`, "#fde68a", 1.0);
    } else {
      f.wcLoaded = true;
      f.wcJackpots += 1;
      f.wcLastJackpotAt = state.elapsed;
      if (!HEADLESS) {
        state.shockwaves.push({ x: opp.x, y: opp.y, r: 10, maxR: opp.radius + 90, color: "#fbbf24", life: 0.34, maxLife: 0.34 });
        spawnParticles(opp.x, opp.y - 50, "#fbbf24", 18, 320, true, Math.PI / 2, 1.1);
      }
      sound.playSuccess();
      spawnText(tx, ty, "JACKPOT!", "#fbbf24", 1.35);
      pushKillFeed(`🎰 ${f.name} hit the JACKPOT!`);
      if (k.jackpotHeal) applyHeal(f, Math.round(f.maxHp * k.jackpotHeal), false);
      applyDamage(f, opp, k.jackpotDamage || 18, opp.x, opp.y, opp.x - f.x, opp.y - f.y, false, 0.5, "jackpot");
    }
    noteSkillFired(f);
  }

  // ZENITH's spear level: reach scales from zenReachBase (+kit.levelReach per level) and
  // each level adds kit.levelDamage to every melee hit. Returns the change in levels.
  function setZenithLevel(f, lv) {
    const k = f.kit;
    const next = clamp(lv, 1, k.levelMax || 4);
    const delta = next - f.zenLevel;
    if (!delta) return 0;
    f.zenLevel = next;
    f.damage += delta * (k.levelDamage || 0);
    f.weaponReach = Math.round(f.zenReachBase * (1 + (next - 1) * (k.levelReach || 0)));
    if (delta > 0) {
      f.zenUps += delta;
      f.zenPeak = Math.max(f.zenPeak, next);
      if (next >= (k.levelMax || 4) && f.zenMaxAt < 0) f.zenMaxAt = state.elapsed;
    } else {
      f.zenDowns -= delta;
    }
    state.hudDirty = true;
    return delta;
  }

  function handlePhaseBreak(target, attacker) {
    // Once one fighter is down the match is decided; nothing else may shatter.
    if (!target.alive || state.koPending || state.finished) return;
    if (target.phasesLeft > 1) {
      // Phase Shatter Transition (Overkill excess capped cleanly!)
      target.phasesLeft -= 1;
      const elapsedPhases = target.totalPhases - target.phasesLeft + 1;
      target.phaseStage = clamp(elapsedPhases >= target.totalPhases ? 3 : elapsedPhases, 1, 3);
      target.maxHp = phaseHpFor(target, target.phasesLeft);
      target.hp = target.maxHp;
      target.phaseHealsUsed = 0;
      target.shield = Math.max(target.shield, target.id === "aegis" ? 24 : 18);
      target.comebackMul = Math.min(1.30, target.comebackMul + 0.12);
      target.tension = Math.min(100, target.tension + 20);
      state.lastPhaseBreak = { victim: target.slot, breaker: attacker && attacker !== target ? attacker.slot : 1 - target.slot, at: state.elapsed };
      stampScar("crack", target.x, target.y, Math.random() * TWO_PI, 0, target.color, 34);
      if (target.phaseStage === 2) {
        target.weaponReach = Math.round(target.weaponReach * 1.08);
        target.knockbackResistTimer = 2.2;
        if (target.id === "zenith") target.zenReachBase *= 1.08;
      }
      if (target.id === "tempest" && target.phaseStage >= 3 && target.weaponAngles.length < 4) {
        target.weaponAngles = [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];
      }
      // ZENITH: losing a phase costs a spear level (the progress toward the next one stays).
      if (target.id === "zenith" && setZenithLevel(target, target.zenLevel - (target.kit.levelLoss ?? 1)) < 0) {
        spawnText(target.x, target.y - target.radius - 30, "LEVEL DOWN", "#94a3b8", 1.0);
        pushKillFeed(`🔻 ${target.name} dropped to LV ${target.zenLevel}`);
      }

      // Phase 3 Awakened Domain / Field Shift & DOMAIN CLASH!
      if (target.phaseStage >= 3) {
        // Clash partner: the other owner when this core re-awakens inside a clash (boss
        // mode breaks several phases at stage 3, which used to collapse the clash into a
        // solo domain), else the current domain owner, else in a duel the other core if
        // it is awakened too (as before Royale, even after its own domain ran out).
        const dom = state.domain;
        const o1 = dom.active && dom.owner1 >= 0 ? state.fighters[dom.owner1] : null;
        const o2 = dom.active && dom.owner2 >= 0 ? state.fighters[dom.owner2] : null;
        let partner = dom.active && dom.clash && (o1 === target || o2 === target) ? (o1 === target ? o2 : o1) : o1 !== target ? o1 : null;
        if (partner && !partner.alive) partner = null;
        if (!partner) {
          const others = state.fighters.filter((f) => f.alive && f !== target);
          if (others.length === 1 && others[0].phaseStage >= 3) partner = others[0];
        }
        if (partner) {
          // Halves follow the slots: the lower slot owns the left half.
          const [left, right] = partner.slot < target.slot ? [partner, target] : [target, partner];
          state.domain = {
            active: true,
            timer: 8.0,
            maxTime: 8.0,
            p1Id: left.id,
            p2Id: right.id,
            owner1: left.slot,
            owner2: right.slot,
            clash: true,
            cleaveTimer: 1.2,
            pullTimer: 1.4,
          };
          triggerSecretBanner("DOMAIN CLASH // DUAL AWAKENING!", "#fde047");
          pushKillFeed("🌀 DOMAIN CLASH ACTIVATED!");
          fxMoment("domain", { color: "#fde047" });
        } else {
          state.domain = {
            active: true,
            timer: 8.0,
            maxTime: 8.0,
            p1Id: target.id,
            p2Id: null,
            owner1: target.slot,
            owner2: -1,
            clash: false,
            cleaveTimer: 1.2,
            pullTimer: 1.4,
          };
          triggerSecretBanner(`DOMAIN SHIFT // ${target.name}`, target.color);
          pushKillFeed(`🌀 ${target.name} expanded AWAKENED DOMAIN!`);
          fxMoment("domain", { color: target.color });
        }
      }

      const aliveAfterBreak = state.fighters.filter((f) => f.alive);
      if (aliveAfterBreak.length === 2 && aliveAfterBreak[0].phasesLeft === 1 && aliveAfterBreak[1].phasesLeft === 1 && !state.finalShowdownTriggered) {
        state.finalShowdownTriggered = true;
        state.finalShowdownAt = state.elapsed;
        state.hitStop = Math.max(state.hitStop, 0.05);
        for (const pf of state.fighters) {
          if (!pf.alive) continue;
          pf.baseSpeed *= 1.10;
          pf.ultMul *= 1.25;
        }
        triggerSecretBanner("FINAL SHOWDOWN // LAST PHASE!", "#fde047");
        pushKillFeed("⚡ FINAL SHOWDOWN — BOTH FIGHTERS IN FINAL PHASE!");
        fxMoment("finalShowdown");
      }

      // Clean hostile projectiles on phase shatter, and any rally in flight (ruleset 3): a
      // returned shot belongs to the deflector, but the Phase Break ends the exchange.
      state.projectiles = state.projectiles.filter((p) => p.owner === target && !p.rally);
      if (TUNE.ults) ultOnPhaseBreak(target);
      sound.playPhaseBreak();
      fxMoment("phaseBreak", { target });
      spawnShatter(target, 10, 260, 0.8);
      spawnImpact(target.x, target.y, target.color, 64, 12);
      state.shockwaves.push({ x: target.x, y: target.y, r: target.radius, maxR: 165, color: target.color, life: 0.38, maxLife: 0.38 });
      state.hitStop = Math.max(state.hitStop, HITSTOP.phaseBreak);
      triggerShake(11, 0.22);
      flashVignette(target.rgb.join(","));

      const label = target.phaseStage >= 3 ? `${target.name} • AWAKENED PHASE!` : `${target.name} • PHASE ${target.phaseStage}!`;
      spawnText(target.x, target.y - target.radius - 20, target.phaseStage >= 3 ? "AWAKENED PHASE!" : "PHASE BREAK!", "#fde047", 1.24);
      pushKillFeed(`💥 ${label}`);
      triggerAlertBanner(label);

      // Push rivals back on Phase Break explosion
      for (const foe of state.fighters) {
        if (!foe.alive || foe === target) continue;
        const dx = foe.x - target.x;
        const dy = foe.y - target.y;
        const d = Math.hypot(dx, dy) || 1;
        if (state.fighters.length > 2 && d > 210) continue;
        foe.vx = (dx / d) * 420;
        foe.vy = (dy / d) * 420;
      }

      // Ruleset 3: the core that lost the phase is cracked (a wall slam now staggers it),
      // and in a duel the arena wall closes one step (stepPhysics moves it in).
      if (TUNE.crackStagger) {
        if (target.staggerTimer > 0) endStagger(target); // a DoT tick can break a phase mid-stagger
        target.crackedTimer = TUNE.crackedTime;
      }
      if (TUNE.wallStep > 0 && state.mods.shrink && state.fighters.length === 2) {
        const from = Math.max(state.wallTarget, state.wallInset);
        const to = Math.min(WALL_STEP_MAX, from + TUNE.wallStep);
        if (to > from) state.wallTarget = to;
      }
      state.hudDirty = true;
      return;
    }

    // Final Phase Elimination / KO!
    target.alive = false;
    target.hp = 0;
    state.koCount += 1;
    target.eliminatedOrder = state.koCount;
    if (attacker && attacker !== target) attacker.kills = (attacker.kills || 0) + 1;
    const survivors = state.fighters.filter((f) => f.alive);

    if (survivors.length > 1) {
      // Mid-match elimination in multi-fighter Royale: keep remaining survivors fighting!
      state.projectiles = state.projectiles.filter((p) => p.owner !== target);
      // Mark the core's wells spent instead of replacing the array: a well tick can be the
      // blow that eliminates, and the wells loop is still walking that array.
      for (const w of state.wells) if (w.owner === target) w.life = 0;
      // A domain dies with its owner: a clash falls back to the survivor's solo domain,
      // a solo domain ends. The eliminated core used to keep cleaving/pulling for seconds.
      if (state.domain.active && (state.domain.owner1 === target.slot || state.domain.owner2 === target.slot)) {
        const keeperSlot = state.domain.owner1 === target.slot ? state.domain.owner2 : state.domain.owner1;
        const keeper = keeperSlot >= 0 ? state.fighters[keeperSlot] : null;
        if (state.domain.clash && keeper && keeper.alive) {
          state.domain.clash = false;
          state.domain.owner1 = keeper.slot;
          state.domain.owner2 = -1;
          state.domain.p1Id = keeper.id;
          state.domain.p2Id = null;
        } else {
          state.domain.active = false;
          state.domain.clash = false;
        }
      }
      sound.playCrystalBreak();
      spawnShatter(target, 14, 340, 1.3);
      spawnImpact(target.x, target.y, target.color, 72, 12);
      state.shockwaves.push({ x: target.x, y: target.y, r: target.radius, maxR: 165, color: target.color, life: 0.38, maxLife: 0.38 });
      triggerShake(11, 0.22);
      flashVignette(target.rgb.join(","));
      spawnText(target.x, target.y, `${target.name} OUT!`, "#f43f5e", 1.24);
      pushKillFeed(`💀 ${attacker && attacker !== target ? attacker.name : "ARENA"} eliminated ${target.name}! (${survivors.length} left)`);
      if (survivors.length === 2 && state.fighters.length > 2) {
        triggerAlertBanner(`FINAL 2 // ${survivors[0].name} vs ${survivors[1].name}!`);
      }
      state.hudDirty = true;
      syncTransport();
      return;
    }

    state.projectiles = []; // strict cleanup of all projectiles on KO
    state.wells = [];
    if (TUNE.ults) endUlt();
    state.koFocus = { x: target.x, y: target.y };
    sound.playKO();
    spawnShatter(target, 16, 360, 1.9);
    spawnImpact(target.x, target.y, target.color, 84, 14);
    state.shockwaves.push({ x: target.x, y: target.y, r: target.radius, maxR: 185, color: target.color, life: 0.42, maxLife: 0.42 });
    triggerShake(16, 0.32);
    flashVignette(target.rgb.join(","));
    spawnText(target.x, target.y, `${target.name} SHATTERED!`, "#f43f5e", 1.38);
    pushKillFeed(`💀 ${attacker ? attacker.name : "ARENA"} shattered ${target.name}!`);

    // Enter dramatic slow-mo celebration
    state.koPending = true;
    state.koDuration = 2.0;
    state.koTimer = 2.0;
    const champ = survivors[0] || attacker || target;
    state.wonSplash = {
      winnerName: champ.name,
      color: champ.color,
      elapsed: 0,
      delay: 0.72,
      burstDone: false,
    };
    if (ui.slowMoBadge) ui.slowMoBadge.classList.remove("hidden");
    fxMoment("ko", { target });
    state.hudDirty = true;
    syncTransport();
  }

  function applyDamage(attacker, target, rawAmt, hitX, hitY, kbDirX, kbDirY, isMelee = true, pierceRatio = 0, sourceKind = "melee") {
    if (!target || !target.alive || state.koPending || state.finished) return;
    if (attacker && attacker !== target) target.lastAttackerSlot = attacker.slot;
    const opp = attacker && attacker !== target ? attacker : nearestEnemy(target);

    // Phase 3 overdrive / 45s Sudden Overdrive damage escalation
    // The escalation restarts from 1x when the Final Showdown begins, so the last
    // phase is a real back-and-forth instead of a ~4s burst at 2x damage.
    let rampClock = state.elapsed;
    if (state.finalShowdownAt !== null) rampClock = Math.min(rampClock, TUNE.overdriveStart + (state.elapsed - state.finalShowdownAt));
    const timeRamp = rampClock >= TUNE.overdriveStart ? 1 + (rampClock - TUNE.overdriveStart) * TUNE.overdriveRamp : 1.0;
    let dmg = rawAmt * timeRamp;
    let isCrit = false;
    let consumedWarp = false;
    let consumedLoaded = false;

    const isOffensiveSkill = isMelee || sourceKind === "proj" || sourceKind === "skill" || sourceKind === "cleave" || sourceKind === "beam" || sourceKind === "lance" || sourceKind === "jackpot" || sourceKind === "singularity" || sourceKind === "deflect";
    if (attacker && attacker !== target && isOffensiveSkill) {
      const overdriveMul = attacker.overdriveTimer > 0 ? 1.35 : 1.0;
      const stageMul = attacker.phaseStage === 3 ? 1.16 : attacker.phaseStage === 2 ? 1.08 : 1.0;
      const traitMul = attacker.trait === "glass_cannon" ? 1.35 : 1.0;
      const echoMul = isMelee && attacker.relic && attacker.relic.kind === "phantom_echo" ? 1.35 : 1.0;
      dmg *= overdriveMul * stageMul * traitMul * echoMul;

      if (attacker.id === "abyss" && attacker.warpReady && isMelee) {
        attacker.warpReady = false;
        attacker.warpBlinked = false;
        consumedWarp = true;
        dmg *= 1.75;
      }

      if (attacker.id === "wildcard" && attacker.wcLoaded && isMelee) {
        attacker.wcLoaded = false;
        consumedLoaded = true;
        dmg *= attacker.kit.loadedMul || 2;
      }

      if (sourceKind !== "dot") {
        let critChance = (attacker.baseCritRate || 12) / 100;
        if (attacker.critBuffTimer > 0) critChance += 0.30;
        if (attacker.galeCritTimer > 0) critChance += 0.05;
        if (attacker.critWindow > 0) critChance += 0.25;
        if (rng() < Math.min(0.75, critChance)) {
          isCrit = true;
          dmg *= 1.65;
          attacker.critsLanded += 1;
          attacker.critWindow = 3.5;
          attacker.critChain += 1;
          if (state.mods.secrets && attacker.critChain >= 3) {
            activateCritOverdrive(attacker, false);
          } else if (attacker.critChain === 2 && state.mods.secrets) {
            spawnText(attacker.x, attacker.y - attacker.radius - 16, "CRIT x2!", "#fde047", 1.05);
          }
        }
      }
    }

    // Apply Shield with barrier pierce
    let effPierce = clamp(pierceRatio + (attacker ? attacker.pierceBonus : 0), 0, 1);
    if (consumedLoaded) effPierce = Math.max(effPierce, attacker.kit.loadedPierce || 0);
    let absorbed = 0;
    let hpDmg = dmg;
    if (target.shield > 0 && effPierce < 1) {
      const blockable = dmg * (1 - effPierce);
      absorbed = Math.min(target.shield, blockable);
      target.shield -= absorbed;
      hpDmg = dmg - absorbed;
      if (absorbed > 0) {
        sound.playShieldBlock();
        // The shield ring flashes on the side that was hit instead of a "BLOCK N" popup.
        cueShieldBlock(target, hitX, hitY, absorbed);
        spawnParticles(hitX, hitY, target.id === "aegis" ? "#fb923c" : "#38bdf8", 6, 200, true);
        if (target.id === "aether") triggerConditionalSkill(target, opp, "block");
        if (target.id === "aegis") {
          target.condCount += absorbed;
          triggerConditionalSkill(target, opp, "absorbed");
        }
      }
    }
    // A block can fire a counter (AEGIS Bastion Nova) that knocks out the attacker
    // mid-hit; the rest of this hit must not land, or both cores would shatter.
    if (state.koPending || state.finished) return;
    // Ruleset 3: the first hit a staggered core takes (even a blocked one) snaps it out.
    if (target.staggerTimer > 0 && sourceKind !== "dot" && sourceKind !== "domain") endStagger(target);

    // ABYSS Warp Strike 40% Lifesteal (bonus +60% damage applied above)
    if (consumedWarp) {
      applyHeal(attacker, Math.round(hpDmg * 0.40), true);
      spawnText(hitX, hitY - 26, "WARP STRIKE!", "#c084fc", 1.10);
    }
    if (consumedLoaded) spawnText(hitX, hitY - 26, `LUCKY x${attacker.kit.loadedMul || 2}!`, "#fde68a", 1.10);
    if (attacker && attacker !== target && attacker.id === "wildcard") {
      if (sourceKind === "jackpot" || sourceKind === "proj") attacker.wcDiceDmg += Math.min(hpDmg, target.hp);
      else if (consumedLoaded) attacker.wcDiceDmg += Math.min(hpDmg, target.hp) * (1 - 1 / (attacker.kit.loadedMul || 2));
    }

    // Check Last Stand Miracle before lethal phase break (never cancels Center Force Clash finisher!)
    if (
      state.mods.secrets &&
      !target.miracleUsed &&
      target.phasesLeft === 1 &&
      !state.clash.active &&
      sourceKind !== "dot" &&
      sourceKind !== "clash" &&
      target.hp - hpDmg <= 0
    ) {
      if (rng() < 0.20) {
        target.miracleUsed = true;
        target.secretsTriggered += 1;
        target.hp = Math.max(1, Math.round(target.maxHp * 0.15));
        target.flashTimer = 0.2;
        state.hitStop = Math.max(state.hitStop, HITSTOP.miracle);
        triggerShake(13, 0.26);
        spawnImpact(target.x, target.y, "#fde047", 68, 12);
        state.shockwaves.push({ x: target.x, y: target.y, r: target.radius, maxR: 165, color: "#fde047", life: 0.36, maxLife: 0.36 });
        triggerSecretBanner(`SECRET // LAST STAND MIRACLE!`, target.color);
        pushKillFeed(`✨ ${target.name} survived at 1 HP (MIRACLE!)`);
        fxMoment("miracle", { f: target });
        if (opp) {
          const dx = opp.x - target.x;
          const dy = opp.y - target.y;
          const d = Math.hypot(dx, dy) || 1;
          opp.vx = (dx / d) * 440;
          opp.vy = (dy / d) * 440;
        }
        state.hudDirty = true;
        return;
      }
    }

    // Apply HP Damage (Phase-Gate Overkill Cap prevents bleeding into next phase)
    target.hp = Math.max(0, target.hp - hpDmg);
    target.flashTimer = 0.11;
    target.scaleX = 0.80;
    target.scaleY = 1.22;
    target.tension = Math.min(100, target.tension + 4.5 * target.ultMul * target.comebackMul * TUNE.tensionContactMul);
    // Divided by the overdrive ramp so the meter keeps the same pace late in the match.
    if (TUNE.ults) gainUltDamage(attacker, target, (hpDmg + absorbed) / timeRamp, sourceKind);

    if (sourceKind !== "dot" && sourceKind !== "domain" && sourceKind !== "thorns") {
      if ((consumedWarp || sourceKind === "wall") && attacker && attacker !== target && target.comboCount >= 4) {
        triggerComboBreaker(attacker, target, hitX, hitY);
      } else {
        target.comboCount = 0;
      }
      if (attacker && attacker !== target) {
        attacker.comboCount += 1;
      }
    }

    if (attacker && attacker !== target) {
      attacker.damageDealt += hpDmg;
      attacker.scaleX = 1.24;
      attacker.scaleY = 0.80;
      attacker.tension = Math.min(100, attacker.tension + (isMelee ? 6.5 : 4) * attacker.ultMul * attacker.comebackMul * TUNE.tensionContactMul);
      if (isMelee) {
        spawnAfterimage(attacker, 0.26);
        if (attacker.trait === "vampiric" && hpDmg > 0) {
          applyHeal(attacker, Math.max(1, Math.round(hpDmg * 0.12)), true, true);
        }
        triggerConditionalSkill(attacker, target, "attack");
        if (attacker.id === "solar") triggerConditionalSkill(attacker, target, "clash");
        if (attacker.id === "aegis" && state.elapsed < 50) attacker.shield = Math.min(26, attacker.shield + 2.5);
      }
    }

    if (isMelee && target.trait === "thorns" && attacker && attacker !== target && hpDmg > 0 && attacker.alive && target.hp > 0 && sourceKind !== "thorns") {
      applyDamage(target, attacker, Math.max(1, Math.round(hpDmg * 0.18)), attacker.x, attacker.y, attacker.x - target.x, attacker.y - target.y, false, 0.5, "thorns");
    }

    if (target.id === "abyss" && sourceKind !== "dot" && sourceKind !== "domain") {
      triggerConditionalSkill(target, opp, "taken");
    }

    // Knockback
    const len = Math.hypot(kbDirX, kbDirY) || 1;
    const kbAng = Math.atan2(kbDirY, kbDirX);
    const heavyHit = isCrit || hpDmg >= 14 || sourceKind === "clash" || sourceKind === "skill" || sourceKind === "cleave" || sourceKind === "beam" || sourceKind === "lance" || sourceKind === "jackpot" || sourceKind === "singularity" || sourceKind === "ult" || sourceKind === "counter";
    const baseKb = attacker ? attacker.knockback : 140;
    let kbAmt = baseKb * (heavyHit ? 1.45 : 1.0) * (target.id === "aegis" && target.phaseStage >= 3 ? 0.45 : 1.0);
    if (target.knockbackResistTimer > 0 && !heavyHit) kbAmt *= 0.45;
    if (sourceKind !== "dot" && sourceKind !== "domain" && sourceKind !== "thorns") {
      target.vx += (kbDirX / len) * kbAmt;
      target.vy += (kbDirY / len) * kbAmt;
      if (heavyHit) target.knockedTimer = Math.max(target.knockedTimer, 0.40);
    }

    // VFX + Sakurai Hitstop (Domain cleave & Thorns avoid heavy hitstop spam)
    const hitFinishTag = consumedWarp
      ? "warp"
      : sourceKind === "clash" || sourceKind === "wall" || sourceKind === "singularity" || sourceKind === "beam" || sourceKind === "cleave" || sourceKind === "lance" || sourceKind === "jackpot" || sourceKind === "ult" || sourceKind === "deflect" || sourceKind === "counter"
        ? sourceKind
        : attacker && attacker.overdriveTimer > 0
          ? "overdrive"
          : "melee";

    if (sourceKind !== "dot") {
      const cCol = isCrit ? "#fde047" : (attacker ? attacker.color : "#f43f5e");
      if (sourceKind !== "domain" && sourceKind !== "thorns") sound.playSlash(hpDmg >= 14 || isCrit);
      if (isCrit) fxMoment("crit", { x: hitX, y: hitY });
      spawnRipple(hitX, hitY, cCol, isCrit ? 48 : 32);
      spawnImpact(hitX, hitY, cCol, isCrit ? 42 : 28, isCrit ? 9 : 6, kbAng);
      if (!HEADLESS && (isCrit || heavyHit)) {
        state.slashes.push({ x: hitX, y: hitY, ang: kbAng + (Math.random() - 0.5) * 0.6, color: cCol, life: 0.18, maxLife: 0.18, heavy: isCrit });
      }
      spawnParticles(hitX, hitY, cCol, isCrit ? 12 : 7, isCrit ? 340 : 250, true, kbAng, 0.9);
      // Damage numbers by weight: chip damage stays small and short (T1), a crit is big (T2).
      // A hit the shield ate whole shows no number; the shield flash says it.
      const shownDmg = Math.round(hpDmg);
      if (shownDmg >= 1) {
        const dmgLabel = `${isCrit ? "CRIT " : ""}-${shownDmg}`;
        if (isCrit) spawnText(hitX, hitY - 10, dmgLabel, "#fde047", 1.18);
        else if (shownDmg < 10) spawnText(hitX, hitY - 10, dmgLabel, "#ffffff", 0.74, 0.55, 0.8);
        else spawnText(hitX, hitY - 10, dmgLabel, "#ffffff", shownDmg >= 20 ? 1.06 : 0.9, 0.7);
      }

      if (isCrit && state.parryStreak >= 2 && attacker && sourceKind !== "domain") {
        const bfOk = triggerBlackFlash(hitX, hitY, attacker);
        state.lastHitSource = bfOk ? "blackflash" : hitFinishTag;
      } else {
        if (sourceKind !== "domain" && sourceKind !== "thorns") state.lastHitSource = hitFinishTag;
        if (sourceKind !== "domain" && sourceKind !== "thorns") {
          if (isCrit) {
            state.hitStop = Math.max(state.hitStop, HITSTOP.crit);
            triggerShake(7, 0.14);
          } else if (isMelee && hpDmg >= 14) {
            state.hitStop = Math.max(state.hitStop, HITSTOP.hit);
            triggerShake(4.5, 0.11);
          } else if (sourceKind === "proj" || sourceKind === "deflect") {
            state.hitStop = Math.max(state.hitStop, HITSTOP.proj);
          }
        }
      }
    }

    if (target.hp <= 0) {
      handlePhaseBreak(target, attacker);
    }
    state.hudDirty = true;
  }

  // Clash banner (text only, read from the match). The classic name opens the match;
  // later clashes call the stakes (last phase, a lone overdrive) or count up, so six
  // clashes in one video never read the same. A rivalry keeps its tag on the first
  // clash and on every last-phase clash.
  const CLASH_LINES = ["⚡ BLADES LOCK AGAIN!", "⚡ CLASH #{n}!", "⚡ STORM RISING!", "⚡ CLASH #{n}!", "⚡ NO GROUND GIVEN!"];
  function clashBannerText(p1, p2, forced) {
    const n = state.clashes;
    const lastPhase = [p1, p2].some((f) => f.totalPhases > 1 && f.phasesLeft === 1);
    const riv = state.intro.rivalry;
    if (riv && (n <= 1 || lastPhase)) return riv.tag;
    if (forced) return "⚡ DIRECTOR CLASH ENGAGED!";
    if (n <= 1) return "⚡ BLADE STORM CLASH!";
    if (lastPhase) return n % 2 ? "⚡ LAST-PHASE CLASH!" : "⚡ ALL-IN CLASH!";
    if ((p1.overdriveTimer > 0) !== (p2.overdriveTimer > 0)) return "⚡ OVERDRIVE CLASH!";
    return CLASH_LINES[(n - 2) % CLASH_LINES.length].replace("{n}", String(n));
  }

  function startForceClash(forced = false, p1Idx = null, p2Idx = null) {
    if (state.clash.active || state.koPending || state.finished) return;
    const alive = state.fighters.filter((f) => f.alive);
    if (alive.length < 2) return;
    let p1; let p2;
    if (p1Idx !== null && p2Idx !== null && p1Idx !== p2Idx) {
      p1 = state.fighters[p1Idx];
      p2 = state.fighters[p2Idx];
    } else if (alive.length === 2) {
      p1 = alive[0];
      p2 = alive[1];
    } else {
      const sorted = [...alive].sort((a, b) => (b.tension - a.tension) || (a.slot - b.slot));
      p1 = sorted[0];
      p2 = sorted[1];
    }
    if (!p1 || !p2 || !p1.alive || !p2.alive || p1 === p2) return;
    state.intro.active = false;

    // Clear stale arena projectiles & wells during In-Place Blade Storm Clash
    state.projectiles = [];
    state.wells = [];
    if (TUNE.ults) endUlt();
    state.clashes += 1;

    const cl = state.clash;
    const pad = state.wallInset + Math.max(p1.radius, p2.radius) + 42;
    cl.active = true;
    cl.p1Idx = p1.slot;
    cl.p2Idx = p2.slot;
    cl.timer = 0;
    cl.duration = 2.2;
    cl.balance = 0;
    const phaseEdge = (p1.phaseStage - p2.phaseStage) * 0.24;
    const odEdge = (p1.overdriveTimer > 0 ? 0.36 : 0) - (p2.overdriveTimer > 0 ? 0.36 : 0);
    const comebackEdge = (p1.comebackMul - p2.comebackMul) * 0.42;
    const hpEdge = (p1.hp / Math.max(1, p1.maxHp) - p2.hp / Math.max(1, p2.maxHp)) * 0.14;
    if (TUNE.clashV3) {
      // Ruleset 3: the push comes from what the HUD shows. The core behind in the HP race
      // (all phases) pushes harder, a Crit Overdrive aura adds its edge, and a small luck
      // term settles an even race. cl.edges keeps the parts for the clash presentation.
      const lead = remainingHp(p1) / totalHpFor(p1) - remainingHp(p2) / totalHpFor(p2);
      const behind = -lead * TUNE.clashBehindW;
      const luck = (rng() - 0.5) * 2 * TUNE.clashLuck;
      const raw = behind + odEdge + luck;
      cl.edges = { behind, overdrive: odEdge, luck };
      cl.bias = clamp((raw >= 0 ? 1 : -1) * Math.max(0.3, Math.abs(raw)), -0.84, 0.84);
    } else {
      let rawBias = phaseEdge + odEdge + comebackEdge + hpEdge + (rng() - 0.5) * 0.85;
      if (Math.abs(rawBias) < 0.52) rawBias = (rawBias >= 0 ? 1 : -1) * (0.54 + rng() * 0.28);
      cl.bias = clamp(rawBias, -0.84, 0.84);
      cl.edges = null;
    }
    cl.resolvedWinner = null;
    cl.tickAudioTimer = 0;
    cl.lockImpactDone = false;
    cl.preBreakTriggered = false;
    cl.midX = clamp((p1.x + p2.x) * 0.5, pad, ARENA_SIZE - pad);
    cl.midY = clamp((p1.y + p2.y) * 0.5, pad, ARENA_SIZE - pad);
    const cdx = p2.x - p1.x;
    const cdy = p2.y - p1.y;
    cl.axisAng = Math.hypot(cdx, cdy) > 1 ? Math.atan2(cdy, cdx) : 0;

    p1.tension = 0; p2.tension = 0;
    p1.overcharged = false; p2.overcharged = false;
    p1.staggerTimer = 0; p2.staggerTimer = 0; // ruleset 3: the clash resets stagger and READ
    p1.readTimer = 0; p2.readTimer = 0;
    p1.vx = 0; p1.vy = 0;
    p2.vx = 0; p2.vy = 0;
    p1.moveState = "recover"; p1.moveTimer = 0.22;
    p2.moveState = "recover"; p2.moveTimer = 0.22;

    state.hitStop = Math.max(state.hitStop, 0.05);
    triggerShake(10, 0.22);
    sound.playClashBurst();
    fxMoment("clashStart");
    spawnRipple(cl.midX, cl.midY, "#fde047", 72);
    triggerAlertBanner(clashBannerText(p1, p2, forced));
    pushKillFeed(`⚡ ${p1.name} vs ${p2.name} BLADE STORM CLASH!`);
    if (ui.parryPill) ui.parryPill.textContent = formatParryPill();
    syncTransport();
  }

  function stepClash(dt) {
    const cl = state.clash;
    const p1 = state.fighters[cl.p1Idx] || state.fighters[0];
    const p2 = state.fighters[cl.p2Idx] || state.fighters[1];
    if (!p1 || !p2 || !p1.alive || !p2.alive) {
      cl.active = false;
      return;
    }
    const pad = state.wallInset + Math.max(p1.radius, p2.radius) + 26;
    const ux = Math.cos(cl.axisAng);
    const uy = Math.sin(cl.axisAng);
    const halfSep = (p1.radius + p2.radius + 12) * 0.5;
    cl.timer += dt;

    if (cl.timer < 0.35) {
      // Act 1 (0.00-0.35s): Magnetic Convergence toward clamped midpoint
      const convBlend = Math.min(1, dt * 16);
      const tx1 = cl.midX - ux * halfSep;
      const ty1 = cl.midY - uy * halfSep;
      const tx2 = cl.midX + ux * halfSep;
      const ty2 = cl.midY + uy * halfSep;
      p1.x += (tx1 - p1.x) * convBlend;
      p1.y += (ty1 - p1.y) * convBlend;
      p2.x += (tx2 - p2.x) * convBlend;
      p2.y += (ty2 - p2.y) * convBlend;
      const spin1 = 10.5;
      p1.weaponAngles = p1.weaponAngles.map((a) => a + spin1 * dt);
      p2.weaponAngles = p2.weaponAngles.map((a) => a - spin1 * dt);
    } else if (cl.timer < 1.85) {
      // Act 2 (0.35-1.85s): Brief initial tug-of-war wiggle then unidirectional surge into Guard Break
      const u = (cl.timer - 0.35) / 1.50;
      if (TUNE.clashV3) {
        // Ruleset 3: no per-tick luck, the bar follows the state. A close race (small
        // |bias|) see-saws longer and surges late; a clear one pushes from the lock.
        const close = 1 - clamp((Math.abs(cl.bias) - 0.3) / 0.54, 0, 1);
        const waveEnd = 0.48 + 0.24 * close;
        const wave = u < waveEnd ? Math.sin(u * Math.PI * 4.0) * Math.pow(1 - u / waveEnd, 1.5) * (0.22 + 0.2 * close) : 0;
        const ramp = u * u * (3 - 2 * u);
        const surgeTarget = clamp(cl.bias * (0.16 + 0.86 * ramp) + wave, -0.88, 0.88);
        cl.balance = clamp(cl.balance + (surgeTarget - cl.balance) * Math.min(1, dt * (7.0 + 7.5 * u)), -0.88, 0.88);
      } else {
        const liveAdv = (p1.phaseStage - p2.phaseStage) * 0.10 + (p1.overdriveTimer > 0 ? 0.18 : 0) - (p2.overdriveTimer > 0 ? 0.18 : 0);
        const peak = clamp(cl.bias + liveAdv * 0.30, -0.88, 0.88);
        const wave = u < 0.48 ? Math.sin(u * Math.PI * 4.0) * Math.pow(1 - u / 0.48, 1.5) * 0.26 : 0;
        const ramp = u * u * (3 - 2 * u);
        const surgeTarget = clamp(peak * (0.16 + 0.86 * ramp) + wave, -0.88, 0.88);
        const jitter = (rng() - 0.5) * 0.24 * Math.max(0, 1 - u * 1.45);
        cl.balance = clamp(cl.balance + (surgeTarget - cl.balance) * Math.min(1, dt * (7.0 + 7.5 * u)) + jitter * dt, -0.88, 0.88);
      }
      const pushShift = cl.balance * (20 + u * 18);
      const lockX = clamp(cl.midX + ux * pushShift, pad, ARENA_SIZE - pad);
      const lockY = clamp(cl.midY + uy * pushShift, pad, ARENA_SIZE - pad);
      p1.x = lockX - ux * halfSep;
      p1.y = lockY - uy * halfSep;
      p2.x = lockX + ux * halfSep;
      p2.y = lockY + uy * halfSep;

      if (!cl.lockImpactDone) {
        cl.lockImpactDone = true;
        if (!HEADLESS) {
          const perp = cl.axisAng + Math.PI * 0.5;
          sound.playParry(5);
          sound.playClashTick();
          setSquash(p1, cl.axisAng, 0.14);
          setSquash(p2, cl.axisAng + Math.PI, 0.14);
          impactFx.rings.push({ x: lockX, y: lockY, ang: 0, r0: 12, r1: 145, width: 5.5, color: "#fde047", life: 0.34, maxLife: 0.34, full: true });
          spawnImpact(lockX, lockY, "#fde047", 62, 12);
          spawnParticles(lockX, lockY, p1.color, 9, 410, true, perp, 0.48);
          spawnParticles(lockX, lockY, p2.color, 9, 410, true, perp + Math.PI, 0.48);
          spawnParticles(lockX, lockY, "#ffffff", 6, 360, true);
          triggerShake(10, 0.20);
          triggerCamFocus(lockX, lockY, 0.18, 0.45, 0);
          fxMoment("clashLock", { x: lockX, y: lockY });
        }
      }

      if (cl.timer >= 1.50 && !cl.preBreakTriggered) {
        cl.preBreakTriggered = true;
        if (!HEADLESS) {
          sound.playParry(7);
          const leadCol = cl.balance >= 0 ? p1.color : p2.color;
          impactFx.rings.push({ x: lockX, y: lockY, ang: 0, r0: 18, r1: 160, width: 4.5, color: leadCol, life: 0.30, maxLife: 0.30, full: true });
          triggerCamFocus(lockX, lockY, 0.24, 0.45, (cl.balance >= 0 ? 1 : -1) * 0.026);
        }
      }

      const lockSpin = 15.5 + u * 7.5;
      p1.weaponAngles = p1.weaponAngles.map((a) => a + lockSpin * dt);
      p2.weaponAngles = p2.weaponAngles.map((a) => a - lockSpin * dt);

      cl.tickAudioTimer -= dt;
      if (cl.tickAudioTimer <= 0) {
        cl.tickAudioTimer = lerp(0.095, 0.055, u);
        sound.playClashTick();
        if (!HEADLESS) {
          const perp = cl.axisAng + Math.PI * 0.5;
          const jetSide = Math.random() < 0.5 ? 0 : Math.PI;
          spawnParticles(lockX, lockY, Math.random() < 0.5 ? p1.color : p2.color, 5, 360 + 160 * u, true, perp + jetSide, 0.42);
          spawnParticles(lockX, lockY, "#ffffff", 3, 400 + 120 * u, true, perp + jetSide + Math.PI, 0.35);
          setSquash(p1, cl.axisAng, 0.035 + 0.04 * u);
          setSquash(p2, cl.axisAng + Math.PI, 0.035 + 0.04 * u);
          state.slashes.push({
            x: lockX + (Math.random() - 0.5) * 26,
            y: lockY + (Math.random() - 0.5) * 26,
            ang: cl.axisAng + (Math.random() - 0.5) * 2.4,
            color: Math.random() < 0.5 ? p1.color : p2.color,
            life: 0.16,
            maxLife: 0.16,
            parry: true,
            heavy: u > 0.65,
          });
          if (Math.random() < 0.55) {
            const shoved = cl.balance >= 0 ? p2 : p1;
            impactFx.dust.push({
              x: shoved.x + (Math.random() - 0.5) * 18, y: shoved.y + (Math.random() - 0.5) * 18,
              vx: (cl.balance >= 0 ? ux : -ux) * rndIn(40, 110), vy: (cl.balance >= 0 ? uy : -uy) * rndIn(40, 110),
              r0: 4, r1: rndIn(13, 22), alpha: 0.18, life: 0.42, maxLife: 0.42,
            });
            if (impactFx.dust.length > 60) impactFx.dust.shift();
          }
        }
      }
      triggerShake(3.8 + u * 3.5, 0.08);
    } else if (cl.resolvedWinner === null) {
      // Act 3 (1.85-2.20s): Guard Break — whoever holds the Clash bar ALWAYS wins it.
      cl.resolvedWinner = cl.balance >= 0 ? 0 : 1;
      const winner = cl.resolvedWinner === 0 ? p1 : p2;
      const loser = cl.resolvedWinner === 0 ? p2 : p1;
      const lockX = (p1.x + p2.x) * 0.5;
      const lockY = (p1.y + p2.y) * 0.5;
      const launchDir = cl.resolvedWinner === 0 ? 1 : -1;
      const launchAng = Math.atan2(launchDir * uy, launchDir * ux);

      cl.active = false;
      spawnImpactBolts(lockX, lockY, 12);
      state.impactFrameTimer = Math.max(state.impactFrameTimer, 0.095);
      state.hitStop = Math.max(state.hitStop, 0.055);
      sound.playClashBurst();
      fxMoment("guardBreak", { x: lockX, y: lockY });
      triggerShake(15, 0.30);
      spawnImpact(lockX, lockY, "#fde047", 82, 14);
      stampScar("scorch", lockX, lockY, 0, 0, winner.color, 50);
      if (!HEADLESS) {
        setSquash(loser, launchAng, 0.20);
        setSquash(winner, launchAng + Math.PI, 0.09);
        spawnShatter(loser, 10, 320, 0.65);
        state.shockwaves.push({ x: lockX, y: lockY, r: 20, maxR: 235, color: "#fde047", life: 0.44, maxLife: 0.44 });
        state.beams.push({
          kind: "plasma",
          x1: lockX, y1: lockY,
          x2: lockX + Math.cos(launchAng) * 230, y2: lockY + Math.sin(launchAng) * 230,
          color: winner.color, width: 12, life: 0.32, maxLife: 0.32,
        });
        impactFx.rings.push({ x: lockX, y: lockY, ang: launchAng, r0: 14, r1: 185, width: 6.2, color: winner.color, life: 0.38, maxLife: 0.38 });
        impactFx.rings.push({ x: lockX, y: lockY, ang: launchAng, r0: 8, r1: 120, width: 3.2, color: "#ffffff", life: 0.26, maxLife: 0.26 });
        impactFx.cracks.push({ x: lockX, y: lockY, color: winner.color, branches: crackBranches(Math.cos(launchAng), Math.sin(launchAng), 6, 26, 68), life: 3.0, maxLife: 3.0 });
        if (impactFx.cracks.length > 8) impactFx.cracks.shift();
        pushPlaque({
          x: clamp(winner.x, 86, ARENA_SIZE - 86), y: clamp(winner.y - winner.radius - 28, 54, ARENA_SIZE - 54),
          text: "GUARD BREAK", color: winner.color, rot: rndIn(-0.035, 0.035), life: 0.80, maxLife: 0.80,
        });
        spawnParticles(lockX, lockY, winner.color, 16, 480, true, launchAng, 0.55);
        spawnParticles(lockX, lockY, "#ffffff", 10, 420, true, launchAng, 0.45);
      }

      winner.clashesWon += 1;
      const clashDmg = Math.max(32, Math.round(loser.maxHp * 0.28));
      applyDamage(winner, loser, clashDmg, loser.x, loser.y, launchDir * ux, launchDir * uy, false, 0.75, "clash");

      // Launch loser at 680 px/s with knockedTimer=0.45 to guarantee Wall Slam on wall contact
      loser.vx = launchDir * ux * 680;
      loser.vy = launchDir * uy * 680;
      loser.knockedTimer = 0.45;
      winner.vx = -launchDir * ux * 190;
      winner.vy = -launchDir * uy * 190;
      for (const b of state.fighters) {
        if (!b.alive || b === p1 || b === p2) continue;
        const bx = b.x - lockX;
        const by = b.y - lockY;
        const bd = Math.hypot(bx, by) || 1;
        if (bd < 165) {
          b.vx = (bx / bd) * 340;
          b.vy = (by / bd) * 340;
        }
      }
      applyHeal(winner, Math.round(winner.maxHp * 0.08), true);
      // Ruleset 3: a beat of open play before the next ultimate can start.
      if (TUNE.ults) state.ult.quietUntil = state.elapsed + ULT_QUIET;
      syncTransport();
    }
  }

  // ---------------------------------------------------------------------------
  // SEASON 3 ULTIMATES (ruleset 3, TUNE.ults)
  // Every core has a signature ultimate on its own ULT meter, filled by its own hits,
  // the damage it takes (blocked damage too) and its parries. One grammar for all: the
  // meter fills and shows READY, the core waits for a fair moment, winds up for
  // ULT_WINDUP s with the ultimate's name on screen, then the ultimate resolves. Only the
  // shape differs per core (ULT_DEFS). The aim follows the target for ULT_LOCK s, then
  // the zone locks on the floor and a free target steers out of it; a knocked target or
  // one committed to a dash cannot. Only one ultimate plays at a time: a second READY
  // core waits for it (and for a short beat) to end, and a clash waits the same way.
  // ---------------------------------------------------------------------------
  const ULT_WINDUP = 0.5; // s from the name to the resolution
  const ULT_LOCK = 0.36; // s into the wind-up when the zone stops following the target
  const ULT_HOLD = 0.9; // s a full meter shows READY before the ultimate may start
  const ULT_HOLD_MAX = 3.5; // s after which it starts even with the target out of range
  const ULT_QUIET = 0.7; // s of open play after a clash or an ultimate before the next one
  const ULT_CROSS = [0.8, -0.8, Math.PI / 2]; // SEVER CROSS cut angles around the aim line

  // shape: line (beam from the caster), cross (cuts through the aim point), cyclone (a
  // vortex travelling from the caster), well (pull, then collapse at the aim), chain
  // (bursts stepping out from the caster), charge (the caster rams along the aim line,
  // turning a little toward the target), rain (cards over the aim point), dive (the
  // caster lands on the aim point).
  // dmg is per hit (before TUNE.ultPower); hold = s the caster stays rooted after the
  // wind-up; range = distance it waits for before starting; dur = s the resolution lasts;
  // pull (well, cyclone) = px/s the target is dragged toward the centre; launch (charge) =
  // px/s the rammed target flies off at.
  // The numbers give every core about the same expected damage per ultimate once misses
  // are counted (measured over random seeds): a big single hit that is easier to dodge
  // and a spread of small hits that rarely all land come out even.
  const ULT_DEFS = {
    aether: { name: "PRISM LANCE", shape: "line", dmg: 24, pierce: 0.5, range: 420, dur: 0.45, hold: 0.2, halfW: 30, len: 640 },
    crimson: { name: "SEVER CROSS", shape: "cross", dmg: 17, pierce: 0.6, range: 9999, dur: 0.5, hold: 0.3, halfLen: 150, halfW: 16, gap: 0.11 },
    tempest: { name: "GALE CYCLONE", shape: "cyclone", dmg: 7, pierce: 0.4, range: 460, dur: 0.85, hold: 0.1, r: 64, speed: 560, tick: 0.1, pull: 240, pullR: 90 },
    abyss: { name: "VOID COLLAPSE", shape: "well", dmg: 25, pierce: 0.5, range: 9999, dur: 0.45, hold: 0.1, r: 150, core: 116, pull: 300, drag: 6 },
    solar: { name: "SUNCHAIN", shape: "chain", dmg: 20, pierce: 0.4, range: 420, dur: 0.5, hold: 0.36, r: 56, step: 82, count: 5, gap: 0.08, start: 72 },
    aegis: { name: "BULWARK RUSH", shape: "charge", dmg: 28, pierce: 0.35, range: 380, dur: 0.45, hold: 0.42, speed: 950, reach: 22, shield: 20, turn: 1.8, launch: 480 },
    wildcard: { name: "ALL IN", shape: "rain", dmg: 20, pierce: 0.5, range: 9999, dur: 0.62, hold: 0.1, r: 95, cardR: 42, spread: 0.7 },
    zenith: { name: "APEX DIVE", shape: "dive", dmg: 25, pierce: 0.5, range: 420, dur: 0.32, hold: 0.32, r: 72 },
  };

  function ultDef(f) {
    return ULT_DEFS[f.id] || ULT_DEFS.aether;
  }

  function newUltState() {
    return {
      active: false, stage: "", owner: null, target: null, def: null, t: 0, locked: false, spent: false,
      ox: 0, oy: 0, ax: 0, ay: 0, ang: 0, cx: 0, cy: 0, step: 0, tickT: 0, die: 0, hits: 0, charging: false,
      startedAt: -1, quietUntil: 0, count: 0,
    };
  }

  function gainUlt(f, amt) {
    if (!f || !f.alive || f.ultReady || f.ultCasting || !(amt > 0)) return;
    const rate = (TUNE.ultRate && TUNE.ultRate[f.id]) || 1;
    f.ultCharge = Math.min(100, f.ultCharge + amt * rate);
    if (f.ultCharge >= 100) {
      f.ultReady = true;
      f.ultReadyAt = state.elapsed;
      ultMoment("ultReady", { f });
    }
  }

  function gainUltParry(a, b) {
    const k = TUNE.ultFill ? TUNE.ultFill.parry : 0;
    gainUlt(a, k);
    gainUlt(b, k);
  }

  // Damage dealt (not by an ultimate: no chaining) and damage taken, blocked included.
  function gainUltDamage(attacker, target, amt, sourceKind) {
    const fill = TUNE.ultFill;
    if (!fill) return;
    if (attacker && attacker !== target && sourceKind !== "ult") gainUlt(attacker, amt * fill.dealt);
    gainUlt(target, amt * fill.taken);
  }

  // A clash waits while an ultimate plays and for a beat after it.
  function ultHoldsClash() {
    return state.ult.active || state.elapsed < state.ult.quietUntil;
  }

  function stepUlt(dt) {
    const u = state.ult;
    if (u.active) {
      if (!u.owner.alive || !u.target.alive || state.koPending || state.finished) {
        endUlt();
        return;
      }
      u.t += dt;
      if (u.stage === "windup") {
        if (!u.locked) aimUlt(u);
        if (!u.locked && u.t >= ULT_LOCK) {
          u.locked = true;
          ultMoment("ultLock", { u });
        }
        if (u.t >= ULT_WINDUP) {
          u.stage = "fire";
          u.t = 0;
          fireUlt(u);
        }
      } else {
        resolveUlt(u, dt);
      }
      if (u.active && u.stage === "fire") {
        if (u.t >= u.def.hold) releaseUltCaster(u.owner);
        if (u.t >= u.def.dur) endUlt();
      }
      return;
    }
    if (state.elapsed < u.quietUntil) return;
    // The core READY the longest goes first (lower slot on a tie); others keep waiting.
    let pick = null;
    for (const f of state.fighters) {
      if (!f.alive || !f.ultReady || f.knockedTimer > 0) continue;
      const waited = state.elapsed - f.ultReadyAt;
      if (waited < ULT_HOLD) continue;
      const opp = nearestEnemy(f);
      if (!opp) continue;
      if (Math.hypot(opp.x - f.x, opp.y - f.y) > ultDef(f).range && waited < ULT_HOLD_MAX) continue;
      if (!pick || f.ultReadyAt < pick.ultReadyAt) pick = f;
    }
    if (pick) startUlt(pick, nearestEnemy(pick));
  }

  function aimUlt(u) {
    const f = u.owner;
    const t = u.target;
    u.ox = f.x;
    u.oy = f.y;
    u.ax = t.x;
    u.ay = t.y;
    u.ang = Math.atan2(t.y - f.y, t.x - f.x);
  }

  function startUlt(f, opp) {
    const u = state.ult;
    const def = ultDef(f);
    u.active = true;
    u.stage = "windup";
    u.owner = f;
    u.target = opp;
    u.def = def;
    u.t = 0;
    u.locked = false;
    u.spent = false;
    u.step = 0;
    u.tickT = 0;
    u.hits = 0;
    u.charging = false;
    // WILDCARD's die is rolled now and shown through the wind-up: 3 + face cards.
    u.die = def.shape === "rain" ? 1 + Math.floor(rng() * 6) : 0;
    u.startedAt = state.elapsed;
    u.count += 1;
    f.ultReady = false;
    f.ultCharge = 0;
    f.ultCasting = true;
    f.ultCount += 1;
    f.moveState = "ult";
    aimUlt(u);
    u.cx = u.ox;
    u.cy = u.oy;
    ultMoment("ultWindup", { u });
    pushKillFeed(`★ ${f.name} ULTIMATE: ${def.name}`);
  }

  function fireUlt(u) {
    const f = u.owner;
    const t = u.target;
    const d = u.def;
    ultMoment("ultFire", { u });
    if (d.shape === "line") {
      const x2 = u.ox + Math.cos(u.ang) * d.len;
      const y2 = u.oy + Math.sin(u.ang) * d.len;
      stampScar("line", u.ox, u.oy, x2, y2, f.color, 30);
      if (distPointToSeg(t.x, t.y, u.ox, u.oy, x2, y2) <= d.halfW + t.radius) {
        applyUltHit(u, d.dmg, t.x, t.y, Math.cos(u.ang), Math.sin(u.ang));
      }
    } else if (d.shape === "cyclone") {
      u.cx = u.ox;
      u.cy = u.oy;
    } else if (d.shape === "charge") {
      u.charging = true;
      f.shield = Math.max(f.shield, Math.min(36, f.shield + d.shield));
    } else if (d.shape === "dive") {
      const lo = state.wallInset + f.radius;
      const hi = ARENA_SIZE - state.wallInset - f.radius;
      f.x = clamp(u.ax, lo, hi);
      f.y = clamp(u.ay, lo, hi);
      f.vx = 0;
      f.vy = 0;
      f.trail.length = 0;
      u.ax = f.x;
      u.ay = f.y;
      stampScar("crack", f.x, f.y, Math.random() * TWO_PI, 0, f.color, 46);
      if (!HEADLESS) state.shockwaves.push({ x: f.x, y: f.y, r: 16, maxR: d.r + 24, color: f.color, life: 0.34, maxLife: 0.34 });
      const dx = t.x - f.x;
      const dy = t.y - f.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= d.r + t.radius) {
        const k = dist > 1 ? 1 / dist : 0;
        applyUltHit(u, d.dmg, t.x, t.y, k ? dx * k : Math.cos(u.ang), k ? dy * k : Math.sin(u.ang));
      }
    }
    if (u.active) resolveUlt(u, 0);
  }

  // Timed parts of a resolution (cuts, ticks, bursts, cards, the collapse, the charge).
  function resolveUlt(u, dt) {
    const f = u.owner;
    const t = u.target;
    const d = u.def;
    if (d.shape === "cross") {
      while (u.active && u.step < ULT_CROSS.length && u.t >= u.step * d.gap) {
        const a = u.ang + ULT_CROSS[u.step];
        const ca = Math.cos(a) * d.halfLen;
        const sa = Math.sin(a) * d.halfLen;
        u.step += 1;
        stampScar("line", u.ax - ca, u.ay - sa, u.ax + ca, u.ay + sa, f.color, 20);
        if (!u.spent && distPointToSeg(t.x, t.y, u.ax - ca, u.ay - sa, u.ax + ca, u.ay + sa) <= d.halfW + t.radius) {
          applyUltHit(u, d.dmg, t.x, t.y, -Math.sin(a), Math.cos(a));
        }
      }
    } else if (d.shape === "cyclone") {
      const lo = state.wallInset + d.r * 0.5;
      const hi = ARENA_SIZE - state.wallInset - d.r * 0.5;
      u.cx = clamp(u.cx + Math.cos(u.ang) * d.speed * dt, lo, hi);
      u.cy = clamp(u.cy + Math.sin(u.ang) * d.speed * dt, lo, hi);
      if (u.spent) return;
      const dx = u.cx - t.x;
      const dy = u.cy - t.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1 && dist < d.r + t.radius + d.pullR) {
        // Sucked toward the eye (moves the core itself, px/s) as the vortex passes.
        const step = Math.min(dist, d.pull * dt);
        t.x += (dx / dist) * step;
        t.y += (dy / dist) * step;
      }
      u.tickT -= dt;
      if (u.tickT <= 0) {
        u.tickT = d.tick;
        if (dist <= d.r + t.radius) applyUltHit(u, d.dmg, t.x, t.y, Math.cos(u.ang), Math.sin(u.ang));
      }
    } else if (d.shape === "well") {
      if (u.spent) return;
      const dx = u.ax - t.x;
      const dy = u.ay - t.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1 && dist < d.r + t.radius) {
        // Dragged in: the pull moves the core itself (px/s, growing toward the collapse)
        // and the drag slows its own run, so a caught core visibly struggles to get out.
        // The movement code eases its speed back up between ticks.
        const grow = 0.6 + 0.8 * clamp(u.t / d.dur, 0, 1);
        const step = Math.min(dist, d.pull * grow * dt);
        const drag = Math.max(0, 1 - d.drag * dt);
        t.x += (dx / dist) * step;
        t.y += (dy / dist) * step;
        t.vx *= drag;
        t.vy *= drag;
      }
      if (u.step === 0 && u.t >= d.dur) {
        u.step = 1;
        stampScar("scorch", u.ax, u.ay, 0, 0, f.color, d.core);
        if (!HEADLESS) state.shockwaves.push({ x: u.ax, y: u.ay, r: d.r, maxR: 18, color: f.color, life: 0.22, maxLife: 0.22 });
        if (dist <= d.core + t.radius) {
          const k = dist > 1 ? 1 / dist : 0;
          applyUltHit(u, d.dmg, t.x, t.y, k ? -dx * k : Math.cos(u.ang), k ? -dy * k : Math.sin(u.ang));
        }
      }
    } else if (d.shape === "chain") {
      while (u.active && u.step < d.count && u.t >= u.step * d.gap) {
        const reach = d.start + u.step * d.step;
        const lo = state.wallInset + 12;
        const hi = ARENA_SIZE - state.wallInset - 12;
        const bx = clamp(u.ox + Math.cos(u.ang) * reach, lo, hi);
        const by = clamp(u.oy + Math.sin(u.ang) * reach, lo, hi);
        u.step += 1;
        stampScar("scorch", bx, by, 0, 0, f.color, d.r * 0.7);
        if (!u.spent && Math.hypot(t.x - bx, t.y - by) <= d.r + t.radius) {
          applyUltHit(u, d.dmg, t.x, t.y, Math.cos(u.ang), Math.sin(u.ang));
        }
      }
    } else if (d.shape === "charge") {
      if (!u.charging || u.spent) return;
      if (u.t >= d.hold) {
        u.charging = false;
        return;
      }
      // The rush bends toward the target at a limited rate: a side-step still beats it.
      const want = Math.atan2(t.y - f.y, t.x - f.x);
      let turn = want - u.ang;
      while (turn > Math.PI) turn -= TWO_PI;
      while (turn < -Math.PI) turn += TWO_PI;
      u.ang += clamp(turn, -d.turn * dt, d.turn * dt);
      if (Math.hypot(t.x - f.x, t.y - f.y) <= f.radius + t.radius + d.reach) {
        u.charging = false;
        f.vx *= 0.2;
        f.vy *= 0.2;
        applyUltHit(u, d.dmg, t.x, t.y, Math.cos(u.ang), Math.sin(u.ang));
        if (t.alive && !state.koPending) {
          // Rammed: launched along the charge at d.launch px/s (a wall slam when a wall is near).
          t.vx = Math.cos(u.ang) * d.launch;
          t.vy = Math.sin(u.ang) * d.launch;
          t.knockedTimer = Math.max(t.knockedTimer, 0.45);
        }
      }
    } else if (d.shape === "rain") {
      const n = 3 + u.die;
      const every = (d.dur * d.spread) / n;
      while (u.active && u.step < n && u.t >= u.step * every) {
        const [cx, cy] = ultCardSpot(u, u.step, n);
        u.step += 1;
        if (!u.spent && Math.hypot(t.x - cx, t.y - cy) <= d.cardR + t.radius) {
          applyUltHit(u, d.dmg, t.x, t.y, t.x - cx || Math.cos(u.ang), t.y - cy || Math.sin(u.ang));
        }
      }
    }
  }

  // Card k of n lands on a sunflower spiral over the aim disc (deterministic, no rng).
  function ultCardSpot(u, k, n) {
    const a = u.ang + k * 2.39996;
    const r = u.def.r * Math.sqrt((k + 0.5) / n);
    return [u.ax + Math.cos(a) * r, u.ay + Math.sin(a) * r];
  }

  function applyUltHit(u, dmg, x, y, kbx, kby) {
    const f = u.owner;
    const t = u.target;
    const power = (TUNE.ultPower && TUNE.ultPower[f.id]) || 1;
    const miracle = t.miracleUsed;
    u.hits += 1;
    f.ultHits += 1;
    applyDamage(f, t, dmg * power, x, y, kbx, kby, false, u.def.pierce, "ult");
    ultMoment("ultHit", { u, x, y });
    // Last Stand: a Miracle stops the rest of the ultimate, like a Phase Break does.
    if (u.active && t.miracleUsed !== miracle) u.spent = true;
  }

  // Phase Break clears hostile projectiles; it also spends an ultimate aimed at that core
  // (its picture plays out, it deals nothing more). The broken core gets a chunk of meter:
  // a visible comeback lever that also lands the first ultimates near the first breaks.
  function ultOnPhaseBreak(target) {
    const u = state.ult;
    if (u.active && u.target === target) u.spent = true;
    gainUlt(target, TUNE.ultFill ? TUNE.ultFill.phaseBreak || 0 : 0);
  }

  function releaseUltCaster(f) {
    if (!f || !f.ultCasting) return;
    f.ultCasting = false;
    f.moveState = "recover";
    f.moveTimer = 0.22;
  }

  function endUlt() {
    const u = state.ult;
    if (!u.active) return;
    releaseUltCaster(u.owner);
    u.active = false;
    u.stage = "";
    u.owner = null;
    u.target = null;
    u.charging = false;
    u.quietUntil = state.elapsed + ULT_QUIET;
  }

  // The caster while it casts: held in place (or ramming, AEGIS), blades spinning up.
  function moveUltCaster(f, dt, minB, maxB) {
    const u = state.ult;
    const charging = u.active && u.owner === f && u.charging;
    if (charging) {
      f.vx = Math.cos(u.ang) * u.def.speed;
      f.vy = Math.sin(u.ang) * u.def.speed;
    } else {
      const hold = Math.max(0, 1 - 14 * dt);
      f.vx *= hold;
      f.vy *= hold;
    }
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    let hitWall = false;
    if (f.x - f.radius < minB) { f.x = minB + f.radius; f.vx = 0; hitWall = true; }
    else if (f.x + f.radius > maxB) { f.x = maxB - f.radius; f.vx = 0; hitWall = true; }
    if (f.y - f.radius < minB) { f.y = minB + f.radius; f.vy = 0; hitWall = true; }
    else if (f.y + f.radius > maxB) { f.y = maxB - f.radius; f.vy = 0; hitWall = true; }
    if (hitWall && charging) u.charging = false;
    const windup = u.active && u.owner === f && u.stage === "windup";
    const spinRate = f.weaponSpin * f.spinDir * (windup ? 1.6 : 1.0) * (f.overdriveTimer > 0 ? 1.25 : 1.0) * f.comebackMul;
    for (let w = 0; w < f.weaponAngles.length; w++) f.weaponAngles[w] += spinRate * dt;
    f.auraSpin += 2.2 * dt;
    if (charging && f.ghostTimer <= 0) {
      f.ghostTimer = 0.028;
      spawnAfterimage(f, 0.36);
    }
    f.trail.push({ x: f.x, y: f.y });
    if (f.trail.length > 14) f.trail.shift();
  }

  // A free target steers out of the locked zone (shapes still live keep it steering).
  function ultEvade(f, dt) {
    const u = state.ult;
    if (!u.locked || u.spent || f.knockedTimer > 0 || f.moveState === "dash" || f.moveState === "telegraph") return;
    const shape = u.def.shape;
    if (u.stage === "fire" && (shape === "line" || shape === "dive")) return;
    let ex = 0;
    let ey = 0;
    const side = f.slot % 2 === 0 ? 1 : -1;
    if (shape === "line" || shape === "chain" || shape === "charge" || shape === "cyclone") {
      const nx = -Math.sin(u.ang);
      const ny = Math.cos(u.ang);
      const bx = shape === "cyclone" ? u.cx : u.ox;
      const by = shape === "cyclone" ? u.cy : u.oy;
      const along = (f.x - bx) * Math.cos(u.ang) + (f.y - by) * Math.sin(u.ang);
      const across = (f.x - bx) * nx + (f.y - by) * ny;
      const d = u.def;
      const half = shape === "line" ? d.halfW : shape === "charge" ? u.owner.radius + d.reach : d.r;
      if (along < -f.radius || Math.abs(across) > half + f.radius + 24) return;
      const s = across === 0 ? side : Math.sign(across);
      ex = nx * s;
      ey = ny * s;
    } else {
      const d = u.def;
      const clear = shape === "well" ? d.core : shape === "cross" ? d.halfW + 60 : d.r;
      const dx = f.x - u.ax;
      const dy = f.y - u.ay;
      const dist = Math.hypot(dx, dy);
      if (dist > clear + f.radius + 24) return;
      if (dist > 1) {
        ex = dx / dist;
        ey = dy / dist;
      } else {
        ex = -Math.sin(u.ang) * side;
        ey = Math.cos(u.ang) * side;
      }
    }
    f.vx += ex * TUNE.ultEvade * dt;
    f.vy += ey * TUNE.ultEvade * dt;
  }

  // --- Season 3 ultimates: presentation. Like reelFx it never runs in HEADLESS, uses
  // Math.random only, and only reads the ultimate's state. ---
  function ultMoment(kind, d) {
    fxMoment(kind, d); // fxMoment has no case for these; it lets measurement hooks see the beats
    if (HEADLESS) return;
    const reel = reelFxOn();
    if (kind === "ultReady") {
      const f = d.f;
      sound.playUltReady(f.slot === 0 ? -0.5 : 0.5);
      spawnParticles(f.x, f.y, f.color, 10, 260, true);
      if (reel) {
        const [rx, ry] = arenaToReel(f.x, f.y);
        fxRing(reelFx, rx, ry, f.color, f.radius * 1.6, f.radius * 4.4, 0.42, 7);
      } else {
        fxRing(arenaFx, f.x, f.y, f.color, f.radius, f.radius * 2.6, 0.36, 4);
      }
      return;
    }
    const u = d.u || state.ult;
    const f = u && u.owner;
    if (!f) return;
    if (kind === "ultWindup") {
      sound.playUltWindup(f.slot === 0 ? -0.4 : 0.4);
      triggerCamFocus(f.x, f.y, 0.1, 0.55, (f.slot === 0 ? -1 : 1) * 0.02);
      if (reel) fxFlash(f.color, 0.3, 0.5, "edge");
      else fxFlash(f.color, 0.26, 0.45, "edge", arenaFx);
    } else if (kind === "ultLock") {
      sound.playIntroCue("lock", f.slot === 0 ? -0.3 : 0.3);
    } else if (kind === "ultFire") {
      sound.playUltImpact(u.def.shape);
      queueThumbPeak("ULTIMATE", 3);
      const fx = u.def.shape === "line" || u.def.shape === "chain" ? (u.ox + u.target.x) * 0.5 : u.ax;
      const fy = u.def.shape === "line" || u.def.shape === "chain" ? (u.oy + u.target.y) * 0.5 : u.ay;
      triggerCamFocus(fx, fy, 0.16, 0.42, (Math.random() < 0.5 ? 1 : -1) * 0.03);
      triggerDramaSlow(0.4, 0.3);
      if (reel) {
        const [rx, ry] = arenaToReel(fx, fy);
        // A short impact frame, kept soft: the HUD numbers and the name band must stay
        // readable through the peak.
        fxFlash("#ffffff", 0.2, 0.14);
        fxFlash(f.color, 0.3, 0.36, "edge");
        fxRing(reelFx, rx, ry, f.color, 30, 520, 0.36, 10);
        fxShake(12, 0.26);
        fxPunch(0.045, 0.22, fx, fy);
      } else {
        fxFlash(f.color, 0.4, 0.32, "edge", arenaFx);
        fxRing(arenaFx, fx, fy, f.color, 20, 300, 0.34, 7);
        pushPunch(arenaFx, 0.045, 0.22, fx, fy);
      }
    } else if (kind === "ultHit") {
      spawnImpact(d.x, d.y, f.color, 52, 10);
      spawnParticles(d.x, d.y, f.color, 12, 380, true);
      if (reel) {
        fxShake(8, 0.14);
        fxPunch(0.025, 0.14, d.x, d.y);
      } else {
        pushPunch(arenaFx, 0.025, 0.14, d.x, d.y);
      }
    }
  }

  // Adds the zone of the ultimate to the current path, filled to `p` (0-1) from its
  // source: the floor telegraph is the outline at p = 1 plus a countdown fill.
  function ultZonePath(g, u, p) {
    const d = u.def;
    const rect = (x, y, ang, x0, len, hw) => {
      g.save();
      g.translate(x, y);
      g.rotate(ang);
      g.rect(x0, -hw, len, hw * 2);
      g.restore();
    };
    const disc = (x, y, r) => {
      g.moveTo(x + r, y);
      g.arc(x, y, Math.max(0.5, r), 0, TWO_PI);
    };
    g.beginPath();
    if (d.shape === "line") rect(u.ox, u.oy, u.ang, 0, d.len * p, d.halfW + 8);
    else if (d.shape === "cross") for (const a of ULT_CROSS) rect(u.ax, u.ay, u.ang + a, -d.halfLen * p, d.halfLen * 2 * p, d.halfW + 4);
    else if (d.shape === "cyclone") rect(u.ox, u.oy, u.ang, 0, d.speed * d.dur * p, d.r);
    else if (d.shape === "charge") rect(u.ox, u.oy, u.ang, 0, d.speed * d.hold * p, u.owner.radius + d.reach);
    else if (d.shape === "chain") {
      const n = Math.ceil(d.count * p - 1e-6);
      for (let k = 0; k < n; k++) {
        const reach = d.start + k * d.step;
        disc(u.ox + Math.cos(u.ang) * reach, u.oy + Math.sin(u.ang) * reach, d.r);
      }
    } else disc(u.ax, u.ay, d.r * p);
  }

  // Floor layer (under the cores): the telegraph during the wind-up, the well and the
  // card shadows during the resolution.
  function drawUltFloor(g, now) {
    const u = state.ult;
    if (!u.active || !u.owner) return;
    const f = u.owner;
    const d = u.def;
    const rgb = f.rgb.join(", ");
    g.save();
    if (u.stage === "windup") {
      const p = clamp(u.t / ULT_WINDUP, 0, 1);
      const beat = u.locked ? 0.5 + 0.5 * Math.sin(now * 0.045) : 0;
      // Dashed while it follows the target, solid and pulsing once it locks.
      g.setLineDash(u.locked ? [] : [10, 8]);
      g.lineDashOffset = -now * 0.05;
      g.lineWidth = u.locked ? 3.4 : 2.2;
      g.strokeStyle = `rgba(${rgb}, ${u.locked ? 0.95 : 0.6})`;
      g.fillStyle = `rgba(${rgb}, ${(0.07 + 0.08 * beat).toFixed(3)})`;
      ultZonePath(g, u, 1);
      g.fill();
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = `rgba(${rgb}, ${(0.14 + 0.16 * p).toFixed(3)})`;
      ultZonePath(g, u, p);
      g.fill();
      if (d.shape === "well" || d.shape === "dive" || d.shape === "rain") {
        // Where it really hits: the collapse core / the landing crosshair / the cards.
        g.strokeStyle = `rgba(255, 255, 255, ${u.locked ? 0.85 : 0.4})`;
        g.lineWidth = 2;
        g.beginPath();
        if (d.shape === "well") {
          g.arc(u.ax, u.ay, d.core, 0, TWO_PI);
        } else if (d.shape === "dive") {
          g.moveTo(u.ax - 18, u.ay);
          g.lineTo(u.ax + 18, u.ay);
          g.moveTo(u.ax, u.ay - 18);
          g.lineTo(u.ax, u.ay + 18);
        } else {
          // The die is rolled at the start, so the card count is known through the wind-up.
          const n = 3 + u.die;
          for (let k = 0; k < n; k++) {
            const [cx, cy] = ultCardSpot(u, k, n);
            g.rect(cx - 7, cy - 10, 14, 20);
          }
        }
        g.stroke();
      }
    } else if (d.shape === "well") {
      const q = clamp(u.t / d.dur, 0, 1);
      g.fillStyle = `rgba(8, 2, 20, ${(0.55 + 0.25 * q).toFixed(3)})`;
      g.beginPath();
      g.arc(u.ax, u.ay, d.r + (d.core - d.r) * q * q, 0, TWO_PI);
      g.fill();
      g.lineWidth = 3;
      for (let k = 0; k < 3; k++) {
        const ph = (q * 1.6 + k / 3) % 1;
        g.strokeStyle = `rgba(${rgb}, ${(0.85 * ph).toFixed(3)})`;
        g.beginPath();
        g.arc(u.ax, u.ay, Math.max(4, (d.r + (d.core - d.r) * q * q) * (1 - ph)), 0, TWO_PI);
        g.stroke();
      }
    } else if (d.shape === "rain") {
      const n = 3 + u.die;
      const every = (d.dur * d.spread) / n;
      g.fillStyle = "rgba(0, 0, 0, 0.35)";
      for (let k = 0; k < n; k++) {
        const ag = u.t - k * every;
        if (ag < -0.22 || ag > 0) continue;
        const [cx, cy] = ultCardSpot(u, k, n);
        g.beginPath();
        g.ellipse(cx, cy + 4, 12 * (1 + ag / 0.44), 5 * (1 + ag / 0.44), 0, 0, TWO_PI);
        g.fill();
      }
    }
    g.restore();
  }

  // Top layer (over the cores): READY sparks, the caster's charge, the resolution.
  function drawUltTop(g, now, useGlow) {
    if (!TUNE.ults) return;
    for (const f of state.fighters) {
      // READY: three bright arcs and sparks orbit a core whose ULT meter is full, unless a
      // more urgent indicator owns the core (coreIndicator).
      if (coreIndicator(f) !== "ult") continue;
      const rr = f.radius + 15;
      const spin = now * 0.006 * (f.slot % 2 === 0 ? 1 : -1);
      g.save();
      if (useGlow) g.globalCompositeOperation = "lighter";
      g.lineCap = "round";
      g.strokeStyle = f.color;
      g.lineWidth = 3;
      g.globalAlpha = 0.8;
      for (let k = 0; k < 3; k++) {
        const a0 = spin + (k * TWO_PI) / 3;
        g.beginPath();
        g.arc(f.x, f.y, rr, a0, a0 + 0.75);
        g.stroke();
      }
      g.globalAlpha = 1;
      g.fillStyle = "#ffffff";
      for (let k = 0; k < 3; k++) {
        const a = spin + (k * TWO_PI) / 3 + 0.75;
        g.beginPath();
        g.arc(f.x + Math.cos(a) * rr, f.y + Math.sin(a) * rr, 3.4, 0, TWO_PI);
        g.fill();
      }
      g.restore();
    }
    const u = state.ult;
    if (!u.active || !u.owner) return;
    const f = u.owner;
    const d = u.def;
    g.save();
    g.lineCap = "round";
    if (u.stage === "windup") {
      const p = clamp(u.t / ULT_WINDUP, 0, 1);
      if (useGlow) g.globalCompositeOperation = "lighter";
      // A ring closes in on the caster as the wind-up runs out.
      g.strokeStyle = f.color;
      g.lineWidth = 3 + 4 * p;
      g.globalAlpha = 0.35 + 0.6 * p;
      g.beginPath();
      g.arc(f.x, f.y, lerp(f.radius + 84, f.radius + 8, easeOutCubic(p)), 0, TWO_PI);
      g.stroke();
      g.globalAlpha = 0.16 + 0.3 * p;
      g.fillStyle = f.color;
      g.beginPath();
      g.arc(f.x, f.y, f.radius + 10, 0, TWO_PI);
      g.fill();
      g.globalAlpha = 1;
      drawUltWindupProp(g, u, p, now);
    } else {
      drawUltResolution(g, u, now, useGlow);
    }
    g.restore();
  }

  // Each core's own sign during the wind-up.
  function drawUltWindupProp(g, u, p, now) {
    const f = u.owner;
    const d = u.def;
    if (d.shape === "line") {
      // AETHER: the blue and the red orb spin in toward the core.
      const a = now * 0.012 * (1 + 2 * p);
      const r = lerp(f.radius + 42, f.radius + 10, p);
      [["#38bdf8", 0], ["#f43f5e", Math.PI]].forEach(([c, off]) => {
        g.fillStyle = c;
        g.beginPath();
        g.arc(f.x + Math.cos(a + off) * r, f.y + Math.sin(a + off) * r, 7, 0, TWO_PI);
        g.fill();
      });
    } else if (d.shape === "cross") {
      // CRIMSON: the cuts glint on the target before they land.
      g.strokeStyle = "#ffffff";
      g.lineWidth = 2;
      g.globalAlpha = 0.5 + 0.5 * p;
      for (const off of ULT_CROSS) {
        const a = u.ang + off;
        const l = 18 + 14 * p;
        g.beginPath();
        g.moveTo(u.ax - Math.cos(a) * l, u.ay - Math.sin(a) * l);
        g.lineTo(u.ax + Math.cos(a) * l, u.ay + Math.sin(a) * l);
        g.stroke();
      }
    } else if (d.shape === "cyclone") {
      // TEMPEST: wind spirals around the core.
      g.strokeStyle = f.color;
      g.lineWidth = 3;
      for (let k = 0; k < 3; k++) {
        const a = now * 0.02 + (k * TWO_PI) / 3;
        g.beginPath();
        g.arc(f.x, f.y, f.radius + 14 + k * 6, a, a + 1.6 + p);
        g.stroke();
      }
    } else if (d.shape === "well") {
      // ABYSS: motes spiral into the collapse point.
      g.fillStyle = f.color;
      for (let k = 0; k < 8; k++) {
        const ph = (now * 0.0012 + k / 8) % 1;
        const a = k * 0.785 + ph * 3;
        const r = d.r * (1 - ph);
        g.beginPath();
        g.arc(u.ax + Math.cos(a) * r, u.ay + Math.sin(a) * r, 3 + 2 * ph, 0, TWO_PI);
        g.fill();
      }
    } else if (d.shape === "chain") {
      // SOLAR: the core heats up white.
      g.strokeStyle = "#fde047";
      g.lineWidth = 4;
      g.globalAlpha = 0.4 + 0.6 * p;
      g.beginPath();
      g.arc(f.x, f.y, f.radius + 4 + 6 * Math.sin(now * 0.03), 0, TWO_PI);
      g.stroke();
    } else if (d.shape === "charge") {
      // AEGIS: the big shield comes up facing the lane.
      g.strokeStyle = f.color;
      g.lineWidth = 8;
      g.beginPath();
      g.arc(f.x, f.y, f.radius + 13, u.ang - 1.05 * p, u.ang + 1.05 * p);
      g.stroke();
      g.strokeStyle = "#ffffff";
      g.lineWidth = 2.5;
      g.stroke();
    } else if (d.shape === "rain") {
      // WILDCARD: the die tumbles over the core and stops on the roll when it locks.
      const face = u.locked ? u.die : 1 + Math.floor(Math.random() * 6);
      drawDie(g, f.x, f.y - f.radius - 26, 22, face, { rot: u.locked ? 0 : now * 0.02, fill: "#fde68a", lw: 2.4 });
    } else if (d.shape === "dive") {
      // ZENITH: a column of light at the core, its shadow growing on the landing spot.
      g.fillStyle = "rgba(0, 0, 0, 0.4)";
      g.beginPath();
      g.ellipse(u.ax, u.ay + 6, f.radius * (0.5 + 0.7 * p), f.radius * (0.25 + 0.3 * p), 0, 0, TWO_PI);
      g.fill();
      g.fillStyle = `rgba(${f.rgb.join(", ")}, ${(0.18 + 0.3 * p).toFixed(3)})`;
      g.fillRect(f.x - 10, f.y - 260, 20, 260);
    }
  }

  function drawUltResolution(g, u, now, useGlow) {
    const f = u.owner;
    const d = u.def;
    const age = u.t;
    const k = 1 - clamp(age / d.dur, 0, 1);
    if (useGlow) g.globalCompositeOperation = "lighter";
    if (d.shape === "line") {
      // PRISM LANCE: one beam, the blue and red strands twisting through it.
      const x2 = u.ox + Math.cos(u.ang) * d.len;
      const y2 = u.oy + Math.sin(u.ang) * d.len;
      const w = d.halfW * 2;
      const strokeLine = (lw, color, alpha) => {
        g.globalAlpha = alpha;
        g.strokeStyle = color;
        g.lineWidth = Math.max(1, lw);
        g.beginPath();
        g.moveTo(u.ox, u.oy);
        g.lineTo(x2, y2);
        g.stroke();
      };
      strokeLine((w + 22) * (0.7 + 0.3 * k), f.color, 0.3 * k);
      strokeLine(w * k, "#a855f7", 0.85 * k);
      strokeLine(w * 0.4 * k, "#ffffff", k);
      const nx = -Math.sin(u.ang);
      const ny = Math.cos(u.ang);
      [["#38bdf8", 0], ["#f43f5e", Math.PI]].forEach(([c, off]) => {
        g.globalAlpha = k;
        g.strokeStyle = c;
        g.lineWidth = 3;
        g.beginPath();
        for (let s = 0; s <= 24; s++) {
          const along = (d.len * s) / 24;
          const side = Math.sin(s * 0.9 + now * 0.03 + off) * d.halfW * 0.6;
          const px = u.ox + Math.cos(u.ang) * along + nx * side;
          const py = u.oy + Math.sin(u.ang) * along + ny * side;
          if (s === 0) g.moveTo(px, py); else g.lineTo(px, py);
        }
        g.stroke();
      });
    } else if (d.shape === "cross") {
      // SEVER CROSS: each cut snaps open across the aim point, then fades.
      for (let i = 0; i < u.step; i++) {
        const ag = age - i * d.gap;
        if (ag < 0 || ag > 0.32) continue;
        const grow = clamp(ag / 0.05, 0, 1);
        const fade = 1 - clamp((ag - 0.05) / 0.27, 0, 1);
        const a = u.ang + ULT_CROSS[i];
        const lx = Math.cos(a) * d.halfLen * grow;
        const ly = Math.sin(a) * d.halfLen * grow;
        [[16 * fade + 4, f.color, 0.8 * fade], [5 * fade + 1.5, "#ffffff", fade]].forEach(([lw, c, al]) => {
          g.globalAlpha = al;
          g.strokeStyle = c;
          g.lineWidth = lw;
          g.beginPath();
          g.moveTo(u.ax - lx, u.ay - ly);
          g.lineTo(u.ax + lx, u.ay + ly);
          g.stroke();
        });
      }
    } else if (d.shape === "cyclone") {
      // GALE CYCLONE: spiral arms around a travelling eye.
      const rot = now * 0.025;
      g.globalAlpha = Math.min(1, k * 3);
      g.strokeStyle = f.color;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(u.cx, u.cy, d.r, 0, TWO_PI);
      g.stroke();
      for (let s = 0; s < 3; s++) {
        g.lineWidth = 5 - s;
        g.strokeStyle = s === 1 ? "#ffffff" : f.color;
        g.beginPath();
        g.arc(u.cx, u.cy, d.r * (0.3 + 0.25 * s), rot + s * 2.1, rot + s * 2.1 + 3.6);
        g.stroke();
      }
    } else if (d.shape === "well") {
      // VOID COLLAPSE: the core ring tightens and flashes as it implodes.
      const q = clamp(age / d.dur, 0, 1);
      g.globalAlpha = 0.4 + 0.6 * q;
      g.strokeStyle = q > 0.85 ? "#ffffff" : f.color;
      g.lineWidth = 3 + 5 * q;
      g.beginPath();
      g.arc(u.ax, u.ay, d.core * (1 - 0.08 * q), 0, TWO_PI);
      g.stroke();
    } else if (d.shape === "chain") {
      // SUNCHAIN: bursts popping one after another down the line.
      for (let i = 0; i < u.step; i++) {
        const ag = age - i * d.gap;
        if (ag < 0 || ag > 0.38) continue;
        const reach = d.start + i * d.step;
        const lo = state.wallInset + 12;
        const hi = ARENA_SIZE - state.wallInset - 12;
        const bx = clamp(u.ox + Math.cos(u.ang) * reach, lo, hi);
        const by = clamp(u.oy + Math.sin(u.ang) * reach, lo, hi);
        const rr = d.r * (0.45 + 0.55 * easeOutCubic(clamp(ag / 0.1, 0, 1)));
        const fade = 1 - ag / 0.38;
        g.globalAlpha = 0.55 * fade;
        g.fillStyle = "#fde047";
        g.beginPath();
        g.arc(bx, by, rr, 0, TWO_PI);
        g.fill();
        g.globalAlpha = fade;
        g.strokeStyle = "#ffffff";
        g.lineWidth = 3;
        g.stroke();
      }
    } else if (d.shape === "charge") {
      // BULWARK RUSH: the shield leads, speed streaks trail.
      g.strokeStyle = f.color;
      g.lineWidth = 9;
      g.beginPath();
      g.arc(f.x, f.y, f.radius + 13, u.ang - 1.1, u.ang + 1.1);
      g.stroke();
      g.strokeStyle = "#ffffff";
      g.lineWidth = 3;
      g.stroke();
      if (u.charging) {
        g.strokeStyle = f.color;
        g.lineWidth = 3;
        g.globalAlpha = 0.7;
        const nx = -Math.sin(u.ang);
        const ny = Math.cos(u.ang);
        for (let s = -2; s <= 2; s++) {
          const sx = f.x + nx * s * 11 - Math.cos(u.ang) * (f.radius + 6);
          const sy = f.y + ny * s * 11 - Math.sin(u.ang) * (f.radius + 6);
          const l = 40 + 20 * Math.random();
          g.beginPath();
          g.moveTo(sx, sy);
          g.lineTo(sx - Math.cos(u.ang) * l, sy - Math.sin(u.ang) * l);
          g.stroke();
        }
      }
    } else if (d.shape === "rain") {
      // ALL IN: cards drop onto the spiral spots and flash where they land.
      const n = 3 + u.die;
      const every = (d.dur * d.spread) / n;
      for (let i = 0; i < n; i++) {
        const ag = age - i * every;
        if (ag < -0.22 || ag > 0.3) continue;
        const [cx, cy] = ultCardSpot(u, i, n);
        const drop = ag < 0 ? (-ag / 0.22) * 110 : 0;
        g.save();
        g.globalAlpha = ag < 0 ? 1 : 1 - ag / 0.3;
        g.translate(cx, cy - drop);
        g.rotate(i * 0.9 + (ag < 0 ? now * 0.02 : 0));
        g.fillStyle = "#f8fafc";
        g.strokeStyle = f.color;
        g.lineWidth = 2.5;
        g.fillRect(-9, -13, 18, 26);
        g.strokeRect(-9, -13, 18, 26);
        g.restore();
        if (ag >= 0) {
          g.globalAlpha = 1 - ag / 0.3;
          g.strokeStyle = f.color;
          g.lineWidth = 3;
          g.beginPath();
          g.arc(cx, cy, d.cardR * (0.6 + ag * 3), 0, TWO_PI);
          g.stroke();
        }
      }
    } else if (d.shape === "dive") {
      // APEX DIVE: a white streak falls onto the landing spot.
      const q = clamp(age / 0.14, 0, 1);
      if (q < 1) {
        g.globalAlpha = 1 - q;
        g.strokeStyle = "#ffffff";
        g.lineWidth = 14 * (1 - q) + 2;
        g.beginPath();
        g.moveTo(u.ax, u.ay - 220);
        g.lineTo(u.ax, u.ay);
        g.stroke();
      }
      g.globalAlpha = k;
      g.strokeStyle = f.color;
      g.lineWidth = 4;
      g.beginPath();
      g.arc(u.ax, u.ay, d.r * (0.7 + 0.3 * (1 - k)), 0, TWO_PI);
      g.stroke();
    }
  }

  // Reels frame: the ULT gauge on each skill card, and the name band over the ribbon
  // while an ultimate plays (it replaces the cards for that second, it adds no new row).
  const ultBand = { startedAt: -1, at: 0, fireAt: 0, live: false, until: 0, name: "", sub: "", color: "#ffffff", p: 0 };

  // True while the name band is up: the "call it" prompt line right above it waits, so
  // the band is the only transient label down there.
  function ultBandShowing() {
    return TUNE.ults && (ultBand.live || animNow() < ultBand.until);
  }

  function drawUltReel(g) {
    if (!TUNE.ults) return;
    drawUltGauges(g);
    drawUltBand(g);
  }

  function drawUltGauges(g) {
    const fs = state.fighters;
    if (fs.length !== 2 || state.preroll.active || introClock() !== null || state.finished) return;
    const now = animNow();
    const w = 236;
    const h = 40;
    fs.forEach((f, slot) => {
      const cx = REEL_SLOT.cx[slot];
      const cy = REEL_SLOT.top + REEL_SLOT.h;
      const lit = f.alive && (f.ultReady || f.ultCasting);
      const pulse = f.alive && f.ultReady ? 0.5 + 0.5 * Math.sin(now * 0.012) : 0;
      g.save();
      g.globalAlpha = f.alive ? 1 : 0.45;
      if (pulse > 0) {
        const s = 1 + 0.07 * pulse;
        g.translate(cx, cy);
        g.scale(s, s);
        g.translate(-cx, -cy);
      }
      reelRoundRect(g, cx - w / 2, cy - h / 2, w, h, h / 2);
      if (lit) {
        // Soft halo from wide translucent strokes (no shadowBlur).
        g.strokeStyle = f.color;
        g.globalAlpha = 0.14 + 0.16 * pulse;
        g.lineWidth = 26;
        g.stroke();
        g.globalAlpha = 1;
      }
      g.fillStyle = lit ? f.color : "rgba(2, 6, 23, 0.95)";
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = lit ? "#ffffff" : f.color;
      g.stroke();
      if (lit) {
        g.font = `900 25px ${REEL_FONT}`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillStyle = "#0f172a";
        g.fillText(f.ultCasting ? "ULTIMATE!" : "ULT READY", cx, cy + 1);
      } else {
        reelText(g, "ULT", cx - w / 2 + 34, cy + 1, 22, f.color, "center", 900);
        const bx = cx - w / 2 + 62;
        const bw = w - 82;
        const bh = 14;
        reelRoundRect(g, bx, cy - bh / 2, bw, bh, bh / 2);
        g.fillStyle = "rgba(51, 65, 85, 0.9)";
        g.fill();
        const frac = clamp(f.ultCharge / 100, 0, 1);
        if (frac > 0) {
          reelRoundRect(g, bx, cy - bh / 2, Math.max(bh, bw * frac), bh, bh / 2);
          g.fillStyle = frac > 0.8 ? "#ffffff" : f.color;
          g.fill();
        }
      }
      g.restore();
    });
  }

  function drawUltBand(g) {
    const u = state.ult;
    const now = animNow();
    const B = ultBand;
    if (u.active && u.owner && !state.koPending && !state.finished) {
      if (!B.live || B.startedAt !== u.startedAt) {
        B.startedAt = u.startedAt;
        B.at = now;
        B.fireAt = 0;
        B.name = u.def.name;
        B.color = u.owner.color;
        B.sub = u.def.shape === "rain" ? `${u.owner.name} ULTIMATE • ROLLED ${u.die}` : `${u.owner.name} ULTIMATE`;
        B.live = true;
      }
      if (u.stage === "fire" && !B.fireAt) B.fireAt = now;
      B.p = u.stage === "windup" ? clamp(u.t / ULT_WINDUP, 0, 1) : 1;
    } else if (B.live) {
      B.live = false;
      B.until = now + 380;
    }
    if (!B.live && now >= B.until) return;
    const inA = clamp((now - B.at) / 120, 0, 1);
    const alpha = inA * (B.live ? 1 : clamp((B.until - now) / 380, 0, 1));
    if (alpha <= 0) return;
    const x = 60;
    const w = REEL_W - 120;
    const y = REEL_SLOT.top - 14;
    const h = REEL_SLOT.h + 28;
    g.save();
    g.globalAlpha = alpha;
    const sc = 1 + 0.16 * (1 - easeOutCubic(inA));
    g.translate(REEL_W / 2, y + h / 2);
    g.scale(sc, sc);
    g.translate(-REEL_W / 2, -(y + h / 2));
    reelRoundRect(g, x, y, w, h, 28);
    g.fillStyle = "#020617"; // opaque: the skill cards under it must not show through the name
    g.fill();
    // A slab of the caster's colour slides in behind the name.
    g.save();
    reelRoundRect(g, x, y, w, h, 28);
    g.clip();
    const slide = easeOutCubic(inA);
    g.globalAlpha = alpha * 0.32;
    g.fillStyle = B.color;
    g.beginPath();
    g.moveTo(x - 200 + slide * 260, y + h);
    g.lineTo(x - 80 + slide * 260, y);
    g.lineTo(x + w * 0.7 + slide * 60, y);
    g.lineTo(x + w * 0.7 - 120 + slide * 60, y + h);
    g.closePath();
    g.fill();
    g.restore();
    // The impact flashes the band behind the name (the outlined text stays readable).
    if (B.fireAt) {
      const fa = clamp(1 - (now - B.fireAt) / 170, 0, 1);
      if (fa > 0) {
        g.save();
        g.globalAlpha = alpha * fa * 0.45;
        reelRoundRect(g, x, y, w, h, 28);
        g.fillStyle = "#ffffff";
        g.fill();
        g.restore();
      }
    }
    reelRoundRect(g, x, y, w, h, 28);
    g.lineWidth = 6;
    g.strokeStyle = B.color;
    g.stroke();
    reelText(g, B.sub, REEL_W / 2, y + 36, reelFitSize(g, B.sub, w - 80, 30), B.color);
    reelText(g, B.name, REEL_W / 2, y + 108, reelFitSize(g, B.name, w - 90, 104), "#ffffff");
    // Wind-up countdown under the name; full when the ultimate lands.
    const bw = w - 200;
    const bx = REEL_W / 2 - bw / 2;
    const by = y + h - 22;
    reelRoundRect(g, bx, by, bw, 10, 5);
    g.fillStyle = "rgba(51, 65, 85, 0.9)";
    g.fill();
    reelRoundRect(g, bx, by, Math.max(10, bw * B.p), 10, 5);
    g.fillStyle = B.fireAt ? "#ffffff" : B.color;
    g.fill();
    g.restore();
  }

  function spawnArenaOrb(fromDirector = false) {
    if (state.orbs.length >= 2) return;
    const wantRelic = state.relicSpawnedCount === 0 && (fromDirector ? rng() < 0.35 : state.elapsed >= state.relicTriggerTime);
    const minB = state.wallInset + 48;
    const maxB = ARENA_SIZE - state.wallInset - 48;
    if (wantRelic) {
      state.relicSpawnedCount += 1;
      state.orbs.push({
        kind: "relic",
        label: "OVERCLOCK RELIC",
        color: "#e879f9",
        x: minB + rng() * (maxB - minB),
        y: minB + rng() * (maxB - minB),
        r: 16,
        pulse: 0,
      });
      pushKillFeed("✦ OVERCLOCK RELIC spawned in arena!");
      return;
    }
    const types = [
      { kind: "heal", label: "+22 HP", color: "#4ade80" },
      { kind: "tension", label: "+35% TENSION", color: "#facc15" },
      { kind: "fury", label: "CRIT SURGE", color: "#f43f5e" },
    ];
    const t = types[Math.floor(rng() * types.length)];
    state.orbs.push({
      ...t,
      x: minB + rng() * (maxB - minB),
      y: minB + rng() * (maxB - minB),
      r: 14,
      pulse: 0,
    });
  }

  function stepPhysics(dt) {
    const W = ARENA_SIZE;
    const H = ARENA_SIZE;
    const cx = W / 2;
    const cy = H / 2;

    if (state.intro.active) {
      if (!state.intro.drawPlayed) {
        state.intro.drawPlayed = true;
        sound.sfx("draw", { vol: 0.42 });
        fxMoment("ready");
      }
      const introPrev = state.intro.timer;
      state.intro.timer += dt;
      playIntroCues(introPrev, state.intro.timer);
      if (state.intro.timer >= state.intro.duration) {
        state.intro.active = false;
        fxMoment("fight");
        const [ip1, ip2] = state.fighters;
        if (ip1 && ip2) {
          const ang12 = Math.atan2(ip2.y - ip1.y, ip2.x - ip1.x);
          ip1.moveState = "dash"; ip1.moveTimer = 0.28; ip1.dashAngle = ang12;
          ip1.vx = Math.cos(ang12) * ip1.baseSpeed * 2.15;
          ip1.vy = Math.sin(ang12) * ip1.baseSpeed * 2.15;
          ip2.moveState = "dash"; ip2.moveTimer = 0.28; ip2.dashAngle = ang12 + Math.PI;
          ip2.vx = Math.cos(ang12 + Math.PI) * ip2.baseSpeed * 2.15;
          ip2.vy = Math.sin(ang12 + Math.PI) * ip2.baseSpeed * 2.15;
          sound.playDash();
        }
      }
      return;
    }

    if (state.clash.active) {
      stepClash(dt);
      return;
    }

    // Active Phase 3 Awakened Domain / DOMAIN CLASH mechanics
    if (state.domain.active) {
      state.domain.timer -= dt;
      if (state.domain.timer <= 0) {
        state.domain.active = false;
        state.domain.clash = false;
      } else {
        const hasCrimson = state.domain.p1Id === "crimson" || state.domain.p2Id === "crimson";
        if (hasCrimson) {
          state.domain.cleaveTimer -= dt;
          if (state.domain.cleaveTimer <= 0) {
            state.domain.cleaveTimer = 1.8;
            // The domain's own (living) owner, not just any CRIMSON: in Royale a dead CRIMSON
            // or a second CRIMSON used to be credited with the cleave.
            const cOwner = [state.domain.owner1, state.domain.owner2]
              .map((s) => (s >= 0 ? state.fighters[s] : null))
              .find((f) => f && f.alive && f.id === "crimson" && domainOwnerAt(f.x, "crimson"));
            const cVic = state.fighters.find((f) => f.alive && f.id !== "crimson" && domainOwnerAt(f.x, "crimson")) || state.fighters.find((f) => f.alive && f !== cOwner);
            const sx = cx + (Math.random() - 0.5) * 200;
            const sy = cy + (Math.random() - 0.5) * 200;
            const sa = Math.random() * Math.PI;
            if (!HEADLESS) {
              state.beams.push({ kind: "domain_cleave", x1: sx - Math.cos(sa) * 64, y1: sy - Math.sin(sa) * 64, x2: sx + Math.cos(sa) * 64, y2: sy + Math.sin(sa) * 64, color: "#f43f5e", width: 5.5, life: 0.24, maxLife: 0.24 });
            }
            if (cOwner && cVic && domainOwnerAt(cVic.x, "crimson")) {
              applyDamage(cOwner, cVic, 6, cVic.x, cVic.y, cVic.x - cOwner.x, cVic.y - cOwner.y, false, 0.5, "domain");
            }
          }
        }
        const hasAbyss = state.domain.p1Id === "abyss" || state.domain.p2Id === "abyss";
        if (hasAbyss) {
          state.domain.pullTimer -= dt;
          if (state.domain.pullTimer <= 0) state.domain.pullTimer = 2.0;
          if (state.domain.pullTimer > 1.4) {
            for (const f of state.fighters) {
              if (!f.alive || f.id === "abyss" || !domainOwnerAt(f.x, "abyss")) continue;
              const gx = cx - f.x; const gy = cy - f.y;
              const gd = Math.hypot(gx, gy) || 1;
              f.vx += (gx / gd) * 230 * dt;
              f.vy += (gy / gd) * 230 * dt;
            }
          }
        }
      }
    }

    // Sudden Overdrive Escalation (prevents infinite stalls). TUNE.overdriveStart is the one
    // source for its start: the damage ramp in applyDamage and the HUD countdown read it too.
    if (state.elapsed >= TUNE.overdriveStart) {
      if (!state.overdriveZoneShown) {
        state.overdriveZoneShown = true;
        if (ui.zoneBanner) ui.zoneBanner.classList.remove("hidden");
        triggerAlertBanner("SUDDEN OVERDRIVE — HEAL -50%!");
        pushKillFeed(`🔥 ${TUNE.overdriveStart}s SUDDEN OVERDRIVE ACTIVE!`);
        fxMoment("suddenDeath");
      }
      if (state.mods.shrink) {
        state.wallInset = Math.min(95, state.wallInset + 7.5 * dt);
      }
    }
    // Ruleset 3 wall step: after a Phase Break the wall slides in to wallTarget (a clash that
    // the break sets off runs first: this point is not reached while it lasts). The flash and
    // thud play on the first tick it moves; wallStepAt keeps the red band lit while it closes.
    if (state.wallTarget > state.wallInset) {
      if (!(state.wallStepAt >= 0) || state.elapsed - state.wallStepAt > 0.1) fxMoment("wallStep", { inset: state.wallTarget });
      state.wallStepAt = state.elapsed;
      state.wallInset = Math.min(state.wallTarget, state.wallInset + WALL_STEP_SPEED * dt);
      // Orbs and the relic the wall passes over are pushed inside with it.
      const lo = state.wallInset + 30;
      for (const o of state.orbs) {
        o.x = clamp(o.x, lo, ARENA_SIZE - lo);
        o.y = clamp(o.y, lo, ARENA_SIZE - lo);
      }
    }

    const minB = state.wallInset;
    const maxB = W - state.wallInset;

    if (state.mods.orbs) {
      state.orbTimer -= dt;
      if (state.orbTimer <= 0) {
        state.orbTimer = 5.5;
        spawnArenaOrb(false);
      }
    }

    // Update Orbs & Overclock Relic
    for (let i = state.orbs.length - 1; i >= 0; i--) {
      const o = state.orbs[i];
      o.pulse += 5 * dt;
      for (const f of state.fighters) {
        if (!f.alive) continue;
        if (Math.hypot(f.x - o.x, f.y - o.y) <= f.radius + o.r) {
          spawnImpact(o.x, o.y, o.color, 30, 7);
          if (o.kind === "heal") applyHeal(f, 22, true);
          else if (o.kind === "tension") {
            f.tension = Math.min(100, f.tension + 35);
            spawnText(f.x, f.y - f.radius - 16, o.label, o.color, 0.96);
          } else if (o.kind === "relic") {
            const kinds = ["giant_blade", "phantom_echo", "berserk_magnet"];
            const picked = kinds[Math.floor(rng() * kinds.length)];
            f.relic = { kind: picked, timer: 5.0 };
            sound.playSecret();
            const rLabel = picked === "giant_blade" ? "RELIC: GIANT BLADE!" : picked === "phantom_echo" ? "RELIC: PHANTOM ECHO!" : "RELIC: BERSERK MAGNET!";
            spawnText(f.x, f.y - f.radius - 20, rLabel, "#e879f9", 1.12);
            pushKillFeed(`✦ ${f.name} claimed ${rLabel}`);
          } else {
            f.critBuffTimer = 4.0;
            spawnText(f.x, f.y - f.radius - 16, o.label, o.color, 0.96);
          }
          state.orbs.splice(i, 1);
          break;
        }
      }
    }

    // Update Void Wells
    for (let i = state.wells.length - 1; i >= 0; i--) {
      const w = state.wells[i];
      // A KO inside this loop empties state.wells, so a stale index can point past the end.
      if (!w) continue;
      w.life -= dt;
      if (!w.owner || !w.owner.alive) { state.wells.splice(i, 1); continue; }
      w.tick -= dt;
      const fireWellTick = w.tick <= 0;
      if (fireWellTick) w.tick = 0.35;
      for (const opp of state.fighters) {
        if (!opp.alive || opp === w.owner) continue;
        const dx = w.x - opp.x;
        const dy = w.y - opp.y;
        const d = Math.hypot(dx, dy);
        if (d < w.r + opp.radius && d > 1) {
          opp.vx += (dx / d) * 380 * dt;
          opp.vy += (dy / d) * 380 * dt;
          if (fireWellTick) {
            applyDamage(w.owner, opp, 4.5, opp.x, opp.y, dx, dy, false, 0.4, "dot");
          }
        }
      }
      if (w.devour) {
        for (let k = state.projectiles.length - 1; k >= 0; k--) {
          const pr = state.projectiles[k];
          if (pr.owner === w.owner) continue;
          if (Math.hypot(pr.x - w.x, pr.y - w.y) <= w.r) {
            spawnParticles(pr.x, pr.y, w.color, 4, 150, true);
            state.projectiles.splice(k, 1);
          }
        }
      }
      if (w.life <= 0) {
        spawnImpact(w.x, w.y, w.color, 36, 8);
        state.wells.splice(i, 1);
      }
    }

    // Anti-Deadlock Tension check across all alive contenders
    const aliveList = state.fighters.filter((f) => f.alive);
    if (aliveList.length >= 2) {
      const anyOver = aliveList.filter((f) => f.overcharged);
      const ready = [];
      for (const tf of aliveList) {
        const otherOver = anyOver.length > (tf.overcharged ? 1 : 0);
        tf.tension = Math.min(100, tf.tension + 1.2 * tf.ultMul * tf.comebackMul * (otherOver ? 1.5 : 1) * TUNE.tensionPassiveMul * dt);
        tf.overcharged = tf.tension >= 100;
        if (tf.overcharged) ready.push(tf);
      }
      // Ruleset 3: a clash waits for the ultimate on screen to finish (and a short beat
      // after it), so two set pieces never overlap; the full meters keep it queued.
      if (ready.length >= 2 && !(TUNE.ults && ultHoldsClash())) {
        startForceClash(false, ready[0].slot, ready[1].slot);
        return;
      }
    }

    if (TUNE.ults) stepUlt(dt);

    // Move Fighters + Weapons + Anti-Stall Velocity Locks
    for (const f of state.fighters) {
      if (!f.alive) continue;
      if (f.parryCooldown > 0) f.parryCooldown -= dt;
      if (f.hitCooldown > 0) f.hitCooldown -= dt;
      if (f.bodyCooldown > 0) f.bodyCooldown -= dt;
      if (f.flashTimer > 0) f.flashTimer -= dt;
      if (f.critWindow > 0) {
        f.critWindow -= dt;
        if (f.critWindow <= 0) f.critChain = 0;
      }
      if (f.critBuffTimer > 0) f.critBuffTimer -= dt;
      if (f.galeCritTimer > 0) f.galeCritTimer -= dt;
      if (f.overdriveTimer > 0) f.overdriveTimer -= dt;
      if (f.secretCooldown > 0) f.secretCooldown -= dt;
      if (f.ghostTimer > 0) f.ghostTimer -= dt;
      if (f.spinBoostTimer > 0) f.spinBoostTimer -= dt;
      if (f.knockedTimer > 0) f.knockedTimer -= dt;
      if (f.knockbackResistTimer > 0) f.knockbackResistTimer -= dt;
      if (f.crackedTimer > 0) f.crackedTimer -= dt;
      if (f.readTimer > 0) f.readTimer -= dt;
      if (f.staggerTimer > 0 && (f.staggerTimer -= dt) <= 0) endStagger(f);
      if (f.wcDie) {
        if (f.wcDie.pending > 0) {
          f.wcDie.pending -= dt;
          // Drum roll: ticks closer together as the die slows (fractions of the roll left).
          const wd = f.wcDie;
          if (wd.big && wd.tick < WC_DRUM.length && wd.pending <= wd.total * WC_DRUM[wd.tick]) {
            wd.tick += 1;
            sound.playClashTick();
          }
          if (f.wcDie.pending <= 0) resolveWildcardRoll(f);
          if (!f.alive) continue;
        } else if ((f.wcDie.show -= dt) <= 0) {
          f.wcDie = null;
        }
      }
      if (f.relic) {
        f.relic.timer -= dt;
        if (f.relic.timer <= 0) f.relic = null;
      }
      if (f.phasesLeft === 1 || f.hp < f.maxHp * 0.35) {
        f.sparkLeakTimer -= dt;
        if (f.sparkLeakTimer <= 0) {
          f.sparkLeakTimer = 0.18;
          spawnParticles(f.x + (Math.random() - 0.5) * f.radius, f.y - f.radius * 0.4, "#fde047", 2, 110, true, -Math.PI * 0.5, 0.55);
        }
      }

      if (f.bleedTimer > 0) {
        f.bleedTimer -= dt;
        f.bleedTick -= dt;
        if (f.bleedTick <= 0) {
          f.bleedTick = 0.55;
          const opp = dotSource(f, f.bleedBySlot);
          applyDamage(opp, f, 3.5, f.x, f.y, 0, -1, false, 1.0, "dot");
          if (!f.alive) continue;
        }
      }
      if (f.burnTimer > 0) {
        f.burnTimer -= dt;
        f.burnTick -= dt;
        if (f.burnTick <= 0) {
          f.burnTick = 0.55;
          const opp = dotSource(f, f.burnBySlot);
          applyDamage(opp, f, 3.8, f.x, f.y, 0, -1, false, 0.5, "dot");
          if (!f.alive) continue;
        }
      }

      const sqB = Math.min(1, dt * 15);
      if (f.moveState === "telegraph") {
        f.scaleX += (0.86 - f.scaleX) * Math.min(1, dt * 18);
        f.scaleY += (1.14 - f.scaleY) * Math.min(1, dt * 18);
      } else {
        f.scaleX += (1 - f.scaleX) * sqB;
        f.scaleY += (1 - f.scaleY) * sqB;
      }

      // AETHER passive Repel Barrier regen before Endgame Overdrive (50s+) so 5-Block Reverse Pulse triggers reliably
      if (f.id === "aether" && state.elapsed < 50) {
        f.shield = Math.min(18, f.shield + 2.0 * dt);
      }

      // Ruleset 3: a core casting its ultimate leaves the AI: it is held in place (or
      // driven by the ultimate itself, AEGIS's charge) until the ultimate lets it go.
      if (TUNE.ults && f.ultCasting) {
        moveUltCaster(f, dt, minB, maxB);
        continue;
      }

      const opp = nearestEnemy(f);
      f.moveTimer -= dt;
      const tempoPace = (f.overdriveTimer > 0 || state.elapsed >= TUNE.overdriveStart) ? 0.74 : 1.0;

      // A staggered core (ruleset 3) does not steer, telegraph or dash: it only drifts.
      if (opp && !(f.staggerTimer > 0)) {
        const dx = opp.x - f.x;
        const dy = opp.y - f.y;
        const d = Math.hypot(dx, dy) || 1;
        const ux = dx / d;
        const uy = dy / d;
        const tx = -uy * f.strafeDir;
        const ty = ux * f.strafeDir;
        const angToOpp = Math.atan2(dy, dx);

        if (f.moveState === "stalk") {
          if (f.knockedTimer <= 0) {
            if (d > 168) {
              f.vx += (ux * 225 + tx * 115) * dt;
              f.vy += (uy * 225 + ty * 115) * dt;
            } else if (d < 86) {
              f.vx += (-ux * 95 + tx * 190) * dt;
              f.vy += (-uy * 95 + ty * 190) * dt;
            } else {
              f.vx += (ux * 85 + tx * 165) * dt;
              f.vy += (uy * 85 + ty * 165) * dt;
            }
          }
          if (f.moveTimer <= 0) {
            if (rng() < 0.45) f.strafeDir *= -1;
            f.moveState = "telegraph";
            f.moveTimer = (0.16 + rng() * 0.04) * tempoPace;
            f.dashAngle = angToOpp;
            f.scaleX = 0.86;
            f.scaleY = 1.14;
            sound.playTelegraph();
          }
        } else if (f.moveState === "telegraph") {
          f.dashAngle = angToOpp;
          if (f.moveTimer <= 0) {
            let launchAng = f.dashAngle;
            // ABYSS Warp Blink Teleport when within 190px & warpReady
            if (f.id === "abyss" && f.warpReady && !f.warpBlinked && d < 190) {
              spawnParticles(f.x, f.y, "#a855f7", 10, 260, true);
              spawnRipple(f.x, f.y, "#a855f7", 36);
              const blinkAng = angToOpp + (rng() < 0.5 ? 0.35 : -0.35);
              const blinkDist = f.radius + opp.radius + 16;
              f.x = clamp(opp.x + Math.cos(blinkAng) * blinkDist, minB + f.radius, maxB - f.radius);
              f.y = clamp(opp.y + Math.sin(blinkAng) * blinkDist, minB + f.radius, maxB - f.radius);
              f.warpBlinked = true;
              sound.playWarp();
              spawnAfterimage(f, 0.42);
              spawnParticles(f.x, f.y, "#c084fc", 12, 280, true);
              launchAng = Math.atan2(opp.y - f.y, opp.x - f.x);
              f.dashAngle = launchAng;
            }
            f.moveState = "dash";
            f.moveTimer = 0.24 + rng() * 0.06;
            sound.playDash();
            spawnRipple(f.x, f.y, f.color, 34);
            spawnParticles(f.x, f.y, f.color, 5, 220, true, launchAng + Math.PI, 0.55);
            if (f.knockedTimer <= 0) {
              const burstSpd = f.baseSpeed * 2.15 * f.comebackMul * (f.overdriveTimer > 0 ? 1.12 : 1.0);
              f.vx = Math.cos(launchAng) * burstSpd;
              f.vy = Math.sin(launchAng) * burstSpd;
            }
          }
        } else if (f.moveState === "dash") {
          if (f.knockedTimer <= 0) {
            f.vx += Math.cos(f.dashAngle) * 320 * dt;
            f.vy += Math.sin(f.dashAngle) * 320 * dt;
          }
          if (f.moveTimer <= 0) {
            f.moveState = "recover";
            f.moveTimer = 0.22 * tempoPace;
            if (f.knockedTimer <= 0) {
              f.vx *= 0.72;
              f.vy *= 0.72;
            }
          }
        } else {
          if (f.moveTimer <= 0) {
            f.moveState = "stalk";
            f.moveTimer = (1.1 + rng() * 0.8) * tempoPace;
          }
        }
      }

      // Ruleset 3: the target of a locked ultimate steers out of its zone, unless it is
      // knocked, winding up or mid-dash (committed). That is the visible way to dodge.
      if (TUNE.ults && state.ult.active && state.ult.target === f) ultEvade(f, dt);

      if (f.relic && f.relic.kind === "berserk_magnet" && opp) {
        const mdx = f.x - opp.x; const mdy = f.y - opp.y;
        const md = Math.hypot(mdx, mdy) || 1;
        if (md < 250 && md > f.radius + opp.radius + 8) {
          opp.vx += (mdx / md) * 165 * dt;
          opp.vy += (mdy / md) * 165 * dt;
        }
      }

      const tempestMul = f.id === "tempest" ? Math.min(1.60, 1 + f.tempestSpeedStacks * 0.14) : 1.0;
      const warpMul = f.warpReady ? 1.22 : 1.0;
      const berserkTraitMul = f.trait === "berserker" ? 1 + 0.40 * clamp(1 - f.hp / f.maxHp, 0, 1) : 1.0;
      const domainTempestMul = state.domain.active && domainOwnerAt(f.x, "tempest") ? 1.15 : 1.0;
      const moveMul = f.moveState === "dash" ? 2.15 : f.moveState === "telegraph" ? 0.35 : f.moveState === "recover" ? 0.76 : 1.0;
      const targetSpd = f.baseSpeed * moveMul * f.comebackMul * tempestMul * warpMul * berserkTraitMul * domainTempestMul * (f.overcharged ? 1.10 : 1.0) * (f.overdriveTimer > 0 ? 1.18 : 1.0) * (f.staggerTimer > 0 ? 0.45 : 1.0);
      const curSpd = Math.hypot(f.vx, f.vy) || 1;
      const blendRate = f.moveState === "dash" ? 9.0 : f.moveState === "telegraph" ? 12.0 : 5.0;
      const blended = f.knockedTimer > 0 ? Math.min(720, curSpd) : curSpd + (targetSpd - curSpd) * Math.min(1, dt * blendRate);
      f.vx = (f.vx / curSpd) * blended;
      f.vy = (f.vy / curSpd) * blended;

      // Minimum X velocity lock only during stalk prevents pure vertical infinite wall-bouncing
      if (f.knockedTimer <= 0 && f.moveState === "stalk" && Math.abs(f.vx) < targetSpd * 0.22) {
        f.vx = (f.vx >= 0 ? 1 : -1) * targetSpd * 0.22;
      }

      f.x += f.vx * dt;
      f.y += f.vy * dt;

      // Perfect elastic walls + ±4 deg anti-loop angle jitter + Wall Slam trigger
      let hitWall = false;
      let inX = 0; let inY = 0; let wx = f.x; let wy = f.y;
      if (f.x - f.radius < minB) { f.x = minB + f.radius; f.vx = Math.abs(f.vx); hitWall = true; inX = 1; wx = minB; }
      else if (f.x + f.radius > maxB) { f.x = maxB - f.radius; f.vx = -Math.abs(f.vx); hitWall = true; inX = -1; wx = maxB; }
      if (f.y - f.radius < minB) { f.y = minB + f.radius; f.vy = Math.abs(f.vy); hitWall = true; inY = 1; wy = minB; }
      else if (f.y + f.radius > maxB) { f.y = maxB - f.radius; f.vy = -Math.abs(f.vy); hitWall = true; inY = -1; wy = maxB; }

      if (hitWall) {
        const isAegisDomain = f.id === "aegis" && domainOwnerAt(f.x, "aegis");
        const slamImmune = f.trait === "juggernaut" || isAegisDomain;
        const wasWallSlam = f.knockedTimer > 0 && curSpd > f.baseSpeed * 1.32 && !slamImmune;
        const phasesBeforeSlam = f.phasesLeft;
        // Ruleset 3: a slam into the wall while cracked staggers the core.
        const crackSlam = wasWallSlam && TUNE.crackStagger && crackedArmed(f);
        if (wasWallSlam) {
          f.knockedTimer = 0;
          // The floor scar cracks open into the arena (it pointed into the wall and got clipped).
          stampScar("crack", wx, wy, Math.atan2(inY, inX), 0, f.color, 26);
          state.hitStop = Math.max(state.hitStop, 0.035);
          triggerShake(7.5, 0.16);
          state.shockwaves.push({ x: wx, y: wy, r: 10, maxR: 76, color: f.color, life: 0.26, maxLife: 0.26 });
          // Rubble, hot cracks, half-ring shockwaves and the "WALL SLAM!" burst (visual only).
          spawnWallImpact(f, wx, wy, inX, inY, true, curSpd);
          if (opp) applyDamage(opp, f, 8, wx, wy, inX, inY, false, 0.5, "wall");
          if (!f.alive || state.koPending) continue;
          if (crackSlam && f.phasesLeft === phasesBeforeSlam) startStagger(f);
        }
        if (isAegisDomain && state.elapsed < 50) {
          f.shield = Math.min(26, f.shield + 6);
        }
        if (domainOwnerAt(wx, "solar") && f.id !== "solar" && f.alive) {
          f.burnTimer = Math.max(f.burnTimer, 1.5);
          const solarOwner = [state.domain.owner1, state.domain.owner2].map((s) => (s >= 0 ? state.fighters[s] : null)).find((o) => o && o.id === "solar");
          if (solarOwner) f.burnBySlot = solarOwner.slot;
        }
        const phaseBrokeOnWall = f.phasesLeft < phasesBeforeSlam;
        const jAng = (rng() - 0.5) * 0.14;
        const cA = Math.cos(jAng);
        const sA = Math.sin(jAng);
        const nvx = f.vx * cA - f.vy * sA;
        const nvy = f.vx * sA + f.vy * cA;
        f.vx = nvx; f.vy = nvy;
        if (wasWallSlam) {
          f.vx = (f.vx + (ARENA_SIZE * 0.5 - f.x) * 0.45) * 0.72;
          f.vy = (f.vy + (ARENA_SIZE * 0.5 - f.y) * 0.45) * 0.72;
        }
        // Squash along the wall normal (visual only); the whole rim only flashes on a
        // slam, an ordinary bounce lights up the struck strip of wall instead.
        if (wasWallSlam) {
          state.wallFlash = 0.22;
          state.wallFlashCol = f.color;
        } else {
          spawnWallImpact(f, wx, wy, inX, inY, false, curSpd);
        }
        if (wasWallSlam && !phaseBrokeOnWall) sound.playWallSlam();
        else if (!phaseBrokeOnWall) sound.playBounce();
        spawnParticles(wx, wy, f.color, wasWallSlam ? 11 : 5, wasWallSlam ? 290 : 190, true, Math.atan2(inY, inX), 0.85);
        if (!phaseBrokeOnWall) {
          // Balance (sim-tested): wall bounces no longer charge SOLAR's Thermal
          // Release; only hits, parries and body clashes do.
          if (f.id === "aether" && state.elapsed < 50) f.shield = Math.min(20, f.shield + 2.5);
          if (f.id === "wildcard") triggerConditionalSkill(f, opp, "wall");
          if (f.id === "aegis" || f.id === "crimson") wallSkillBounce(f, opp, wx, wy);
        }
      }

      // Spin Energy Weapons & Aura (+70% Dash, +25% Parry Boost, 1.6x Berserk Magnet, Berserker scaling)
      const dashSpinMul = f.moveState === "dash" ? 1.7 : f.spinBoostTimer > 0 ? 1.25 : 1.0;
      const magSpinMul = f.relic && f.relic.kind === "berserk_magnet" ? 1.6 : 1.0;
      const spinRate = f.weaponSpin * f.spinDir * dashSpinMul * magSpinMul * berserkTraitMul * (f.overdriveTimer > 0 ? 1.25 : 1.0) * f.comebackMul * (f.staggerTimer > 0 ? 0.35 : 1.0);
      for (let w = 0; w < f.weaponAngles.length; w++) {
        f.weaponAngles[w] += spinRate * dt;
      }
      f.auraSpin += 2.2 * dt;

      if ((f.moveState === "dash" || blended > f.baseSpeed * 1.18 || f.overdriveTimer > 0) && f.ghostTimer <= 0) {
        f.ghostTimer = f.moveState === "dash" ? 0.028 : 0.055;
        spawnAfterimage(f, f.moveState === "dash" ? 0.34 : 0.22);
      }

      f.trail.push({ x: f.x, y: f.y });
      if (f.trail.length > 14) f.trail.shift();

      // Map 2: Pinball Reactor Pillars (+8% Tension & 1.35x Ricochet Surge)
      for (const bmp of state.bumpers) {
        const dx = f.x - bmp.x;
        const dy = f.y - bmp.y;
        const d = Math.hypot(dx, dy);
        const minD = f.radius + bmp.r;
        if (d < minD && d > 0.001) {
          const nx = dx / d; const ny = dy / d;
          f.x = bmp.x + nx * minD; f.y = bmp.y + ny * minD;
          const dot = f.vx * nx + f.vy * ny;
          if (dot < 0) {
            f.vx = (f.vx - 2 * dot * nx) * 1.35;
            f.vy = (f.vy - 2 * dot * ny) * 1.35;
            const bSpd = Math.hypot(f.vx, f.vy);
            if (bSpd > 620) { f.vx = (f.vx / bSpd) * 620; f.vy = (f.vy / bSpd) * 620; }
            f.tension = Math.min(100, f.tension + 8 * f.ultMul);
            f.knockedTimer = Math.max(f.knockedTimer, 0.25);
          }
          bmp.flash = 1.0;
          sound.playBounce();
        }
      }
    }

    // Map 3: Overcharge Core Crystal (4 hits -> Radial Shockwave Blast & +40% Tension)
    if (state.crystal) {
      const cr = state.crystal;
      if (cr.flash > 0) cr.flash = Math.max(0, cr.flash - dt * 4);
      if (cr.hitCooldown > 0) cr.hitCooldown -= dt;
      if (!cr.active) {
        cr.respawnTimer -= dt;
        if (cr.respawnTimer <= 0) {
          cr.active = true;
          cr.hp = cr.maxHp;
          cr.flash = 1.0;
          spawnRipple(cr.x, cr.y, "#38bdf8", 48);
        }
      } else {
        for (const f of state.fighters) {
          if (!f.alive) continue;
          const cdx = f.x - cr.x; const cdy = f.y - cr.y;
          const cd = Math.hypot(cdx, cdy);
          let hitCrystal = cd < f.radius + cr.r && cd > 0.001;
          if (hitCrystal) {
            const nx = cdx / cd; const ny = cdy / cd;
            f.x = cr.x + nx * (f.radius + cr.r); f.y = cr.y + ny * (f.radius + cr.r);
            const dot = f.vx * nx + f.vy * ny;
            if (dot < 0) { f.vx -= 2 * dot * nx; f.vy -= 2 * dot * ny; }
          } else if (cr.hitCooldown <= 0) {
            const wpts = getWeaponPoints(f);
            for (const wp of wpts) {
              if (distPointToSeg(cr.x, cr.y, wp.x1, wp.y1, wp.x2, wp.y2) <= cr.r + 4) {
                hitCrystal = true;
                break;
              }
            }
          }
          if (hitCrystal && cr.hitCooldown <= 0) {
            cr.hitCooldown = 0.22;
            cr.hp -= 1;
            cr.flash = 1.0;
            sound.playParry(2);
            spawnParticles(cr.x, cr.y, "#38bdf8", 6, 220, true);
            if (cr.hp <= 0) {
              cr.active = false;
              cr.respawnTimer = 16.0;
              sound.playCrystalBreak();
              stampScar("scorch", cr.x, cr.y, 0, 0, "#38bdf8", 52);
              spawnImpact(cr.x, cr.y, "#38bdf8", 74, 12);
              state.shockwaves.push({ x: cr.x, y: cr.y, r: cr.r, maxR: 230, color: "#38bdf8", life: 0.40, maxLife: 0.40 });
              spawnText(cr.x, cr.y - 26, "CORE OVERCHARGE!", "#38bdf8", 1.16);
              f.tension = Math.min(100, f.tension + 40);
              for (const rival of state.fighters) {
                if (!rival.alive || rival === f) continue;
                const kx = rival.x - cr.x; const ky = rival.y - cr.y;
                const kd = Math.hypot(kx, ky) || 1;
                rival.vx = (kx / kd) * 580;
                rival.vy = (ky / kd) * 580;
                rival.knockedTimer = Math.max(rival.knockedTimer, 0.45);
              }
              break;
            }
          }
        }
      }
    }

    // Core vs Core Body Bounce & Heavy Weapon/Weapon Parry + Weapon/Body Strikes (all pairs)
    const allPts = state.fighters.map((f) => (f && f.alive ? getWeaponPoints(f) : []));
    const nF = state.fighters.length;
    for (let iF = 0; iF < nF; iF++) {
      const p1 = state.fighters[iF];
      if (!p1 || !p1.alive) continue;
      for (let jF = iF + 1; jF < nF; jF++) {
        // p1 can be eliminated by an earlier pair in this same loop (Royale): stop using
        // it, or it kept bouncing, parrying and Black-Flashing as a ghost.
        if (!p1.alive) break;
        const p2 = state.fighters[jF];
        if (!p2 || !p2.alive) continue;

        // 1. Body Collision (Elastic separation)
        const bdx = p2.x - p1.x;
        const bdy = p2.y - p1.y;
        const bd = Math.hypot(bdx, bdy);
        const minBody = p1.radius + p2.radius;
        if (bd < minBody && bd > 0.001) {
          const nx = bdx / bd; const ny = bdy / bd;
          const ov = minBody - bd;
          p1.x -= nx * ov * 0.5; p1.y -= ny * ov * 0.5;
          p2.x += nx * ov * 0.5; p2.y += ny * ov * 0.5;
          const vn = (p2.vx - p1.vx) * nx + (p2.vy - p1.vy) * ny;
          if (vn < 0) {
            p1.vx += vn * nx; p1.vy += vn * ny;
            p2.vx -= vn * nx; p2.vy -= vn * ny;
          }
          if (p1.moveState === "dash" && p2.moveState === "dash" && p1.parryCooldown <= 0 && p2.parryCooldown <= 0) {
            const hx = (p1.x + p2.x) * 0.5;
            const hy = (p1.y + p2.y) * 0.5;
            p1.parryCooldown = 0.20; p2.parryCooldown = 0.20;
            state.parries += 1;
            state.parryStreak += 1;
            p1.parriesWon += 1; p2.parriesWon += 1;
            if (TUNE.ults) gainUltParry(p1, p2);
            p1.moveState = "recover"; p1.moveTimer = 0.20;
            p2.moveState = "recover"; p2.moveTimer = 0.20;
            p1.vx = -nx * 240; p1.vy = -ny * 240;
            p2.vx = nx * 240; p2.vy = ny * 240;
            p1.spinBoostTimer = 0.5; p2.spinBoostTimer = 0.5;
            sound.playParry(Math.max(2, state.parryStreak));
            spawnImpact(hx, hy, "#fde047", 48, 10);
            spawnParticles(hx, hy, "#fde047", 14, 380, true);
            spawnText(hx, hy - 18, "HEAD-ON PARRY!", "#fde047", 1.12);
            setSquash(p1, Math.atan2(ny, nx), 0.14);
            setSquash(p2, Math.atan2(ny, nx), 0.14);
            state.hitStop = Math.max(state.hitStop, HITSTOP.headOn);
            triggerShake(6.5, 0.14);
            if (ui.parryPill) ui.parryPill.textContent = formatParryPill();
            if (p1.comboCount >= 4) triggerComboBreaker(p2, p1, hx, hy);
            else if (p2.comboCount >= 4) triggerComboBreaker(p1, p2, hx, hy);
            state.hudDirty = true;
          } else if (p1.bodyCooldown <= 0 && p2.bodyCooldown <= 0) {
            p1.bodyCooldown = 0.25; p2.bodyCooldown = 0.25;
            spawnRipple((p1.x + p2.x) * 0.5, (p1.y + p2.y) * 0.5, "#ffffff", 28);
            // Contact flash, sideways sparks and squash scaled by the closing speed (visual only).
            spawnBodyImpact(p1, p2, nx, ny, -vn);
            if (p1.id === "solar") triggerConditionalSkill(p1, p2, "clash");
            if (p2.id === "solar") triggerConditionalSkill(p2, p1, "clash");
          }
        }

        // 2. Weapon vs Weapon PARRY Check (a SOLAR body-clash skill above can eliminate either)
        if (!p1.alive) break;
        if (!p2.alive) continue;
        // Ruleset 3 earned counter: a READ core meets the rival's dash before any parry.
        if (TUNE.earnedCounter && (p1.readTimer > 0 || p2.readTimer > 0) && tryCounter(p1, p2)) {
          if (!p1.alive) break;
          continue;
        }
        const pts1 = allPts[iF];
        const pts2 = allPts[jF];
        // A staggered core (ruleset 3) can neither parry nor strike.
        const dizzy1 = p1.staggerTimer > 0;
        const dizzy2 = p2.staggerTimer > 0;
        if (p1.parryCooldown <= 0 && p2.parryCooldown <= 0 && !dizzy1 && !dizzy2) {
          let parried = false;
          for (const s1 of pts1) {
            for (const s2 of pts2) {
              const mx1 = (s1.x1 + s1.x2) * 0.5; const my1 = (s1.y1 + s1.y2) * 0.5;
              const dA = distPointToSeg(s2.x2, s2.y2, s1.x1, s1.y1, s1.x2, s1.y2);
              const dB = distPointToSeg(s1.x2, s1.y2, s2.x1, s2.y1, s2.x2, s2.y2);
              const dM = distPointToSeg(mx1, my1, s2.x1, s2.y1, s2.x2, s2.y2);
              if (Math.min(dA, dB, dM) <= 13) {
                parried = true;
                const px = (s1.x2 + s2.x2) * 0.5;
                const py = (s1.y2 + s2.y2) * 0.5;
                p1.parryCooldown = 0.16; p2.parryCooldown = 0.16;
                state.parries += 1;
                state.parryStreak += 1;
                p1.parryLocalStreak += 1;
                p2.parryLocalStreak += 1;
                p1.parriesWon += 1; p2.parriesWon += 1;

                if (p1.reverseOnParry) p1.spinDir *= -1;
                if (p2.reverseOnParry) p2.spinDir *= -1;
                if (p1.speedOnParry) p1.tempestSpeedStacks = Math.min(4, p1.tempestSpeedStacks + 1);
                if (p2.speedOnParry) p2.tempestSpeedStacks = Math.min(4, p2.tempestSpeedStacks + 1);

                // Tight Blade Exchange: Parry 1-2 stays close for multi-clash rally; Parry 3+ blasts apart!
                const isFinisherParry = state.parryStreak >= 3;
                const pushSep = isFinisherParry ? 270 : 105;
                const dx = p2.x - p1.x; const dy = p2.y - p1.y;
                const dl = Math.hypot(dx, dy) || 1;
                const nx = dx / dl; const ny = dy / dl;
                const tx = -ny; const ty = nx;
                const t1 = (p1.vx * tx + p1.vy * ty) * 0.35;
                const t2 = (p2.vx * tx + p2.vy * ty) * 0.35;
                p1.vx = -nx * pushSep + tx * t1; p1.vy = -ny * pushSep + ty * t1;
                p2.vx = nx * pushSep + tx * t2; p2.vy = ny * pushSep + ty * t2;
                if (!isFinisherParry) {
                  p1.spinBoostTimer = 0.50;
                  p2.spinBoostTimer = 0.50;
                }

                p1.tension = Math.min(100, p1.tension + 7 * p1.ultMul * TUNE.tensionContactMul);
                p2.tension = Math.min(100, p2.tension + 7 * p2.ultMul * TUNE.tensionContactMul);
                if (TUNE.ults) gainUltParry(p1, p2);

                // Streak escalation (presentation only): spark, note and freeze grow per parry.
                const streakTier = Math.min(3, state.parryStreak);
                sound.playParry(state.parryStreak, 0.1);
                spawnImpact(px, py, "#fde047", 28 + streakTier * 10, 6 + streakTier * 3);
                if (!HEADLESS) state.slashes.push({ x: px, y: py, ang: Math.atan2(p2.y - p1.y, p2.x - p1.x) + (Math.random() - 0.5) * 0.7, color: "#fde047", life: 0.16 + streakTier * 0.04, maxLife: 0.16 + streakTier * 0.04, parry: true, heavy: streakTier >= 2 });
                spawnParticles(px, py, "#fde047", 4 + streakTier * 4, 280 + streakTier * 60, true);
                if (!HEADLESS && streakTier >= 2) spawnRipple(px, py, streakTier >= 3 ? "#ffffff" : "#fde047", 26 + streakTier * 12);
                cueParryStreak(px, py, state.parryStreak, state.parryStreak >= 3 && state.blackFlashCooldown <= 0);
                state.hitStop = Math.max(state.hitStop, HITSTOP.parry[Math.max(0, streakTier - 1)]);
                triggerShake(2.5 + streakTier * 1.6, 0.09);

                if (p1.id === "tempest") triggerConditionalSkill(p1, p2, "parry");
                if (p2.id === "tempest") triggerConditionalSkill(p2, p1, "parry");
                if (p1.id === "solar") triggerConditionalSkill(p1, p2, "clash");
                if (p2.id === "solar") triggerConditionalSkill(p2, p1, "clash");
                if (p1.id === "aether" && state.elapsed < 50) p1.shield = Math.min(20, p1.shield + 3);
                if (p2.id === "aether" && state.elapsed < 50) p2.shield = Math.min(20, p2.shield + 3);
                if (p1.id === "aegis" && p1.phaseStage >= 3 && state.elapsed < 50) p1.shield = Math.min(36, p1.shield + 5);
                if (p2.id === "aegis" && p2.phaseStage >= 3 && state.elapsed < 50) p2.shield = Math.min(36, p2.shield + 5);

                if (p1.comboCount >= 4) triggerComboBreaker(p2, p1, px, py);
                else if (p2.comboCount >= 4) triggerComboBreaker(p1, p2, px, py);

                if (state.parryStreak >= 3) {
                  const score1 = Math.hypot(p1.vx, p1.vy) + (p1.phasesLeft < p2.phasesLeft ? 85 : 0) + (p1.hp < p2.hp ? 45 : 0);
                  const score2 = Math.hypot(p2.vx, p2.vy) + (p2.phasesLeft < p1.phasesLeft ? 85 : 0) + (p2.hp < p1.hp ? 45 : 0);
                  triggerBlackFlash(px, py, score1 >= score2 ? p1 : p2);
                  if (TUNE.earnedCounter && p1.alive && p2.alive) grantRead(p1, p2);
                }
                if (ui.parryPill) ui.parryPill.textContent = formatParryPill();
                state.hudDirty = true;
                break;
              }
            }
            if (parried) break;
          }
        }

        // 3. Weapon vs Enemy Body Strike
        if (p1.alive && p2.alive && p1.hitCooldown <= 0 && !dizzy1) {
          for (const s1 of pts1) {
            if (distPointToSeg(p2.x, p2.y, s1.x1, s1.y1, s1.x2, s1.y2) <= p2.radius + 7) {
              p1.hitCooldown = 0.20;
              applyDamage(p1, p2, p1.damage, (s1.x2 + p2.x) * 0.5, (s1.y2 + p2.y) * 0.5, p2.x - p1.x, p2.y - p1.y, true, 0, "melee");
              state.parryStreak = 0;
              p1.parryLocalStreak = 0;
              break;
            }
          }
        }
        if (p2.alive && p1.alive && p2.hitCooldown <= 0 && !dizzy2) {
          for (const s2 of pts2) {
            if (distPointToSeg(p1.x, p1.y, s2.x1, s2.y1, s2.x2, s2.y2) <= p1.radius + 7) {
              p2.hitCooldown = 0.20;
              applyDamage(p2, p1, p2.damage, (s2.x2 + p1.x) * 0.5, (s2.y2 + p1.y) * 0.5, p1.x - p2.x, p1.y - p2.y, true, 0, "melee");
              state.parryStreak = 0;
              p2.parryLocalStreak = 0;
              break;
            }
          }
        }
      }
    }
    if (!HEADLESS) {
      // Presentation only: these read the match and write coreFx, never anything the sim reads.
      noteGuardBreak();
      trackCloseCalls(allPts);
    }

    // Update Energy Projectiles & AETHER Blue/Red Singularity Collision
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      if (i >= state.projectiles.length) continue;
      const pr = state.projectiles[i];
      if (!pr || !pr.owner || !pr.owner.alive) {
        if (pr) state.projectiles.splice(i, 1);
        continue;
      }
      const prSpdMul = state.domain.active && pr.owner.id !== "aether" && domainOwnerAt(pr.x, "aether") ? 0.65 : 1.0;
      pr.x += pr.vx * prSpdMul * dt;
      pr.y += pr.vy * prSpdMul * dt;
      pr.life -= dt;
      let remove = pr.life <= 0;

      if (!remove && (pr.x < minB + pr.r || pr.x > maxB - pr.r)) {
        if (pr.bounces > 0) { pr.bounces--; pr.vx *= -1; pr.x = clamp(pr.x, minB + pr.r, maxB - pr.r); }
        else remove = true;
      }
      if (!remove && (pr.y < minB + pr.r || pr.y > maxB - pr.r)) {
        if (pr.bounces > 0) { pr.bounces--; pr.vy *= -1; pr.y = clamp(pr.y, minB + pr.r, maxB - pr.r); }
        else remove = true;
      }

      // Check AETHER Phase 3 Blue + Red Singularity mutual attraction & fusion!
      // (A deflected orb has changed sides: it never fuses.)
      if (!remove && pr.kind === "blue_orb" && pr.owner.phaseStage >= 3 && !pr.rally) {
        const curI = state.projectiles.indexOf(pr);
        const red = state.projectiles.find(
          (o) => o !== pr && o.owner === pr.owner && o.kind === "red_orb" && !o.rally
        );
        if (red && curI !== -1) {
          const ddx = red.x - pr.x;
          const ddy = red.y - pr.y;
          const distOrbs = Math.hypot(ddx, ddy) || 1;
          if (distOrbs > pr.r + red.r + 14) {
            const pull = 380 * dt;
            pr.vx += (ddx / distOrbs) * pull;
            pr.vy += (ddy / distOrbs) * pull;
            red.vx -= (ddx / distOrbs) * pull;
            red.vy -= (ddy / distOrbs) * pull;
          } else {
            const sx = (pr.x + red.x) * 0.5;
            const sy = (pr.y + red.y) * 0.5;
            state.projectiles = state.projectiles.filter((o) => o !== pr && o !== red);
            spawnImpact(sx, sy, "#a855f7", 68, 12);
            stampScar("scorch", sx, sy, 0, 0, "#a855f7", 62);
            sound.playBeam();
            state.shockwaves.push({ x: sx, y: sy, r: 16, maxR: 155, color: "#a855f7", life: 0.36, maxLife: 0.36 });
            spawnText(sx, sy - 16, "SINGULARITY!", "#e879f9", 1.2);
            for (const opp of state.fighters) {
              if (opp.alive && opp !== pr.owner && Math.hypot(opp.x - sx, opp.y - sy) <= 155 + opp.radius) {
                applyDamage(pr.owner, opp, 24, sx, sy, opp.x - sx, opp.y - sy, false, 0.55, "singularity");
              }
            }
            i = Math.min(i, state.projectiles.length);
            continue;
          }
        }
      }

      // Ruleset 3: a facing blade bats the projectile back (or bursts it after a long rally).
      if (!remove && TUNE.deflect && tryDeflect(pr)) remove = true;

      if (!remove) {
        for (const t of state.fighters) {
          if (!t.alive || t === pr.owner) continue;
          if (Math.hypot(t.x - pr.x, t.y - pr.y) <= t.radius + pr.r) {
            const pIdxBefore = state.projectiles.indexOf(pr);
            if (pIdxBefore !== -1) state.projectiles.splice(pIdxBefore, 1);
            // A returned projectile is credited to its deflector as "deflect" damage (so it
            // never counts toward WILDCARD's dice stats).
            applyDamage(pr.owner, t, pr.damage, pr.x, pr.y, pr.vx, pr.vy, false, 0.25, pr.rally ? "deflect" : "proj");
            remove = false;
            i = Math.min(i, state.projectiles.length);
            break;
          }
        }
      }
      if (remove) {
        const curIdx = state.projectiles.indexOf(pr);
        if (curIdx !== -1) state.projectiles.splice(curIdx, 1);
      }
    }
  }

  function updateVisuals(dt, rawDt) {
    updateImpactFx(dt);
    stepClashFx(dt);
    if (state.wallFlash > 0) state.wallFlash = Math.max(0, state.wallFlash - dt * 2.6);
    if (state.impactFrameTimer > 0) state.impactFrameTimer = Math.max(0, state.impactFrameTimer - rawDt);
    if (state.duelAlertTimer > 0) {
      state.duelAlertTimer -= rawDt;
      if (state.duelAlertTimer <= 0 && ui.duelAlertBanner) ui.duelAlertBanner.classList.remove("show");
    }
    if (state.secretBanner) {
      state.secretBanner.life -= rawDt;
      if (state.secretBanner.life <= 0) state.secretBanner = null;
    }

    // Separate visual shake offsets from true physical collider x/y!
    if (state.shakeTime > 0) {
      state.shakeTime -= rawDt;
      const curMag = state.shakeIntensity * clamp(state.shakeTime / 0.2, 0, 1);
      for (const f of state.fighters) {
        f.renderOffsetX = (Math.random() - 0.5) * curMag * 1.4;
        f.renderOffsetY = (Math.random() - 0.5) * curMag * 1.4;
      }
      if (state.shakeTime <= 0) {
        state.shakeIntensity = 0;
        for (const f of state.fighters) { f.renderOffsetX = 0; f.renderOffsetY = 0; }
      }
    }

    for (const bmp of state.bumpers) {
      if (bmp.flash > 0) bmp.flash = Math.max(0, bmp.flash - dt * 3);
    }
    let kfChanged = false;
    for (let i = state.killFeedItems.length - 1; i >= 0; i--) {
      state.killFeedItems[i].life -= rawDt;
      if (state.killFeedItems[i].life <= 0) { state.killFeedItems.splice(i, 1); kfChanged = true; }
    }
    if (kfChanged) renderKillFeed();

    const decayArr = (arr, stepFn) => {
      for (let i = arr.length - 1; i >= 0; i--) {
        arr[i].life -= dt;
        if (stepFn) stepFn(arr[i]);
        if (arr[i].life <= 0) arr.splice(i, 1);
      }
    };
    decayArr(state.ripples, (rp) => { rp.r = 8 + (rp.maxR - 8) * (1 - rp.life / rp.maxLife); });
    decayArr(state.shockwaves, (sw) => { sw.r = 12 + (sw.maxR - 12) * (1 - sw.life / sw.maxLife); });
    decayArr(state.beams);
    decayArr(state.slashes);
    decayArr(state.shatterCracks);
    decayArr(state.afterimages);

    for (let i = state.impacts.length - 1; i >= 0; i--) {
      state.impacts[i].life -= rawDt;
      if (state.impacts[i].life <= 0) state.impacts.splice(i, 1);
    }

    const drag = Math.pow(0.18, dt);
    for (let i = state.shatterShards.length - 1; i >= 0; i--) {
      const sh = state.shatterShards[i];
      sh.x += sh.vx * dt; sh.y += sh.vy * dt;
      sh.vx *= drag; sh.vy *= drag;
      sh.rot += sh.vRot * dt;
      sh.life -= dt;
      if (sh.life <= 0) state.shatterShards.splice(i, 1);
    }

    const pDrag = Math.pow(0.06, dt);
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= pDrag; p.vy *= pDrag;
      p.life -= dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }

    for (let i = state.texts.length - 1; i >= 0; i--) {
      const t = state.texts[i];
      t.y += t.vy * dt;
      t.vy *= Math.pow(0.2, dt);
      t.life -= dt;
      if (t.life <= 0) state.texts.splice(i, 1);
    }

    if (!HEADLESS) {
      for (const pr of state.projectiles) {
        if (!pr.trail) pr.trail = [];
        pr.trail.push({ x: pr.x, y: pr.y });
        if (pr.trail.length > 7) pr.trail.shift();
      }
    }

    // Exponential-smoothed dynamic Sakuga tension camera (zoom + tilt + widescreen bars + climax aura)
    const [fp1, fp2] = state.fighters;
    let targetCamX = ARENA_SIZE * 0.5;
    let targetCamY = ARENA_SIZE * 0.5;
    let targetZoom = 1.0;
    let targetTilt = 0;
    let sengitTarget = 0;
    let targetBars = 0;

    const p1Low = fp1 && fp1.alive && fp1.hp / Math.max(1, fp1.maxHp) <= 0.45;
    const p2Low = fp2 && fp2.alive && fp2.hp / Math.max(1, fp2.maxHp) <= 0.45;
    const eitherOverdrive = Boolean((fp1 && fp1.overdriveTimer > 0) || (fp2 && fp2.overdriveTimer > 0));
    const eitherDashing = Boolean((fp1 && fp1.moveState === "dash") || (fp2 && fp2.moveState === "dash"));
    const distF = fp1 && fp2 && fp1.alive && fp2.alive ? Math.hypot(fp1.x - fp2.x, fp1.y - fp2.y) : 999;

    if (state.clash.active) {
      const clashProg = clamp(state.clash.timer / Math.max(0.1, state.clash.duration), 0, 1);
      targetCamX = state.clash.midX;
      targetCamY = state.clash.midY;
      targetZoom = 1 + (0.20 + 0.14 * clashProg) * CLASH_TIER[clashFx.tier].cam; // bigger clash, closer camera
      targetTilt = Math.sin(animNow() * 0.024) * (0.012 + 0.012 * clashProg);
      sengitTarget = 0.85;
      targetBars = 26;
    } else if (fp1 && fp2 && fp1.alive && fp2.alive) {
      targetCamX = (fp1.x + fp2.x) * 0.5;
      targetCamY = (fp1.y + fp2.y) * 0.5;
      if (state.finalShowdownTriggered && (p1Low || p2Low || distF < 250)) {
        targetZoom = distF < 190 ? 1.26 : 1.21;
        sengitTarget = p1Low || p2Low ? 0.90 : 0.65;
        targetBars = p1Low || p2Low ? 24 : 14;
      } else if (state.parryStreak >= 2 && state.blackFlashCooldown <= 0.25) {
        // Tier 2: a parry streak one step from Black Flash leans in, but cinema bars stay
        // reserved for tier-3 moments (Guard Break, Phase Break, KO) so they keep their weight.
        targetZoom = 1.12;
        sengitTarget = 0.5;
      } else if ((eitherDashing && distF < 225) || distF < 175) {
        // Tier 1: ordinary exchanges only drift the camera a little.
        targetZoom = 1.08;
      } else if (eitherOverdrive || state.domain.active) {
        targetZoom = 1.07;
        sengitTarget = 0.55;
      }
    }

    if (state.dramaSlow.timer > 0) {
      if ((state.dramaSlow.tier || 3) >= 3) {
        sengitTarget = Math.max(sengitTarget, 0.95);
        targetBars = Math.max(targetBars, 26);
      } else {
        sengitTarget = Math.max(sengitTarget, 0.5);
      }
    }
    if (state.koPending) {
      sengitTarget = 1.0;
      targetBars = 28;
    } else if (state.intro.active && !state.preroll.active) {
      targetBars = 24;
    }
    if (state.preroll.active) targetBars = 0;

    if (targetZoom > 1.001) {
      const halfSpan = (ARENA_SIZE * 0.5) / targetZoom;
      targetCamX = clamp(targetCamX, halfSpan, ARENA_SIZE - halfSpan);
      targetCamY = clamp(targetCamY, halfSpan, ARENA_SIZE - halfSpan);
    }
    if (state.cam.focusTimer > 0) state.cam.focusTimer = Math.max(0, state.cam.focusTimer - rawDt);
    const camBlend = 1 - Math.exp(-8.5 * rawDt);
    const fastBlend = 1 - Math.exp(-11 * rawDt);
    state.cam.x += (targetCamX - state.cam.x) * camBlend;
    state.cam.y += (targetCamY - state.cam.y) * camBlend;
    state.cam.zoom += (targetZoom - state.cam.zoom) * camBlend;
    state.cam.tilt += (targetTilt - state.cam.tilt) * fastBlend;
    state.cam.cinemaBars += (targetBars - (state.cam.cinemaBars || 0)) * camBlend;
    state.cam.sengitPulse += (sengitTarget - (state.cam.sengitPulse || 0)) * camBlend;
  }

  function renderDomainHalf(id, x0, w0, H, isLight) {
    if (!id) return;
    const now = animNow();
    const cx = ARENA_SIZE * 0.5;
    const cy = H * 0.5;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, 0, w0, H);
    ctx.clip();
    if (id === "aether") {
      const pulse = 0.14 + 0.05 * Math.sin(now * 0.004);
      ctx.strokeStyle = `rgba(56, 189, 248, ${pulse})`;
      ctx.lineWidth = 1.2;
      for (let g = 0; g <= ARENA_SIZE; g += 44) {
        ctx.beginPath(); ctx.moveTo(g, 0); ctx.lineTo(g, H); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, g); ctx.lineTo(ARENA_SIZE, g); ctx.stroke();
      }
      ctx.strokeStyle = "rgba(125, 211, 252, 0.22)";
      ctx.lineWidth = 2;
      const rRing = 120 + ((now * 0.06) % 160);
      ctx.globalAlpha = clamp(1 - (rRing - 120) / 160, 0, 1) * 0.55;
      ctx.beginPath();
      ctx.arc(cx, cy, rRing, 0, TWO_PI);
      ctx.stroke();
    } else if (id === "crimson") {
      const pulse = 0.16 + 0.05 * Math.sin(now * 0.006);
      const rg = ctx.createRadialGradient(cx, cy, 55, cx, cy, 340);
      rg.addColorStop(0, "rgba(244, 63, 94, 0.04)");
      rg.addColorStop(1, `rgba(225, 29, 72, ${pulse})`);
      ctx.fillStyle = rg;
      ctx.fillRect(x0, 0, w0, H);
      // Drifting spectral slash marks inside Crimson domain
      ctx.strokeStyle = "rgba(251, 113, 133, 0.22)";
      ctx.lineWidth = 1.8;
      ctx.lineCap = "round";
      for (let k = 0; k < 6; k++) {
        const ang = k * 1.05 + Math.sin(now * 0.001 + k) * 0.25;
        const rad = 110 + (k % 3) * 72;
        const sx = cx + Math.cos(ang + now * 0.0004) * rad;
        const sy = cy + Math.sin(ang + now * 0.0004) * rad;
        const sa = ang + 0.9;
        ctx.beginPath();
        ctx.moveTo(sx - Math.cos(sa) * 18, sy - Math.sin(sa) * 18);
        ctx.lineTo(sx + Math.cos(sa) * 18, sy + Math.sin(sa) * 18);
        ctx.stroke();
      }
    } else if (id === "tempest") {
      const rot = now * 0.0028;
      for (let k = 0; k < 6; k++) {
        ctx.strokeStyle = k % 2 === 0 ? "rgba(163, 230, 53, 0.20)" : "rgba(56, 189, 248, 0.15)";
        ctx.lineWidth = k % 2 === 0 ? 3.2 : 2.0;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(cx, cy, 155 + (k % 3) * 44, rot * (k % 2 === 0 ? 1 : -0.7) + k * 1.05, rot * (k % 2 === 0 ? 1 : -0.7) + k * 1.05 + 0.95);
        ctx.stroke();
      }
    } else if (id === "abyss") {
      ctx.fillStyle = isLight ? "rgba(126, 34, 206, 0.10)" : "rgba(88, 28, 135, 0.20)";
      ctx.fillRect(x0, 0, w0, H);
      ctx.strokeStyle = "rgba(192, 132, 252, 0.22)";
      ctx.lineWidth = 2;
      for (let r = 0; r < 2; r++) {
        const rPulse = ((now * 0.09 + r * 65) % 130);
        ctx.globalAlpha = clamp(1 - rPulse / 130, 0.15, 0.85);
        ctx.beginPath();
        ctx.arc(cx, cy, 210 - rPulse, 0, TWO_PI);
        ctx.stroke();
      }
    } else if (id === "solar") {
      const sg = ctx.createRadialGradient(cx, cy, 85, cx, cy, 330);
      sg.addColorStop(0, "rgba(250, 204, 21, 0.04)");
      sg.addColorStop(1, "rgba(245, 158, 11, 0.20)");
      ctx.fillStyle = sg;
      ctx.fillRect(x0, 0, w0, H);
      // Soft rotating sunbeams
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(now * 0.0005);
      ctx.fillStyle = "rgba(253, 224, 71, 0.07)";
      for (let k = 0; k < 6; k++) {
        ctx.rotate(TWO_PI / 6);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(360, -28);
        ctx.lineTo(360, 28);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    } else if (id === "aegis") {
      const pulse = 0.14 + 0.05 * Math.sin(now * 0.0045);
      ctx.strokeStyle = `rgba(251, 146, 60, ${pulse})`;
      ctx.lineWidth = 1.4;
      const step = 54;
      for (let gx = 27; gx < ARENA_SIZE; gx += step) {
        for (let gy = 27; gy < H; gy += step) {
          ctx.beginPath();
          for (let s = 0; s < 6; s++) {
            const a = (s * TWO_PI) / 6;
            const px = gx + Math.cos(a) * 18;
            const py = gy + Math.sin(a) * 18;
            if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();
        }
      }
    } else if (id === "zenith") {
      // Ascension: thin light shafts rising up the arena (render-only, wall-clock driven).
      ctx.lineCap = "round";
      for (let k = 0; k < 14; k++) {
        const lx = x0 + ((k * 97.3) % Math.max(1, w0));
        const rise = (now * (0.05 + (k % 4) * 0.012) + k * 131) % (H + 160);
        const ly = H + 80 - rise;
        const lg = ctx.createLinearGradient(lx, ly, lx, ly + 120);
        lg.addColorStop(0, "rgba(253, 230, 138, 0.30)");
        lg.addColorStop(1, "rgba(226, 232, 240, 0)");
        ctx.strokeStyle = lg;
        ctx.lineWidth = 2 + (k % 3);
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx, ly + 120);
        ctx.stroke();
      }
    } else if (id === "wildcard") {
      // Fortune: gold coins tumbling down the arena (render-only, wall-clock driven).
      ctx.lineWidth = 1.4;
      for (let k = 0; k < 16; k++) {
        const cx = x0 + ((k * 89.7) % Math.max(1, w0));
        const cy = ((now * (0.06 + (k % 5) * 0.012) + k * 151) % (H + 60)) - 30;
        const flip = Math.max(0.15, Math.abs(Math.sin(now * 0.004 + k)));
        ctx.fillStyle = "rgba(251, 191, 36, 0.30)";
        ctx.strokeStyle = "rgba(253, 230, 138, 0.45)";
        ctx.beginPath();
        ctx.ellipse(cx, cy, 7 * flip, 7, 0, 0, TWO_PI);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // WILDCARD's die over the core: it tumbles while the roll is pending (render-only random
  // faces), then lands on the real face(s). In Phase 3 two dice show and the kept one is lit.
  function drawWildcardDice(g, f) {
    const d = f.wcDie;
    const total = d.total || 0.5;
    const rolling = d.pending > 0;
    const now = animNow();
    const big = Boolean(d.big);
    const size = big ? 40 : 28;
    // Above the core, unless that is near the top wall (the zoomed camera crops it there):
    // then below, under the name label.
    const above = f.y - f.radius - (big ? 58 : 44);
    const y = above < WALL_PAD + size * 1.6 ? f.y + f.radius + (big ? 52 : 44) : above;
    const faces = d.d2 ? [d.d1, d.d2] : [d.d1];
    const best = Math.max(d.d1, d.d2 || 0);
    const snake = d.d2 > 0 && d.d1 === 1 && d.d2 === 1;
    const showMax = d.showMax || 0.9;
    const fade = rolling ? 1 : clamp(d.show / 0.25, 0, 1);
    const gap = big ? 25 : 16;
    g.save();
    if (big && rolling) {
      // Pulsing glow under the tumbling dice.
      g.globalAlpha = 0.2 + 0.12 * Math.sin(now * 0.02);
      g.fillStyle = f.color;
      g.beginPath();
      g.arc(f.x, y, size * (faces.length === 2 ? 1.35 : 0.95), 0, TWO_PI);
      g.fill();
    }
    faces.forEach((face, i) => {
      const x = f.x + (faces.length === 2 ? (i ? gap : -gap) : 0);
      // In a two-dice big roll the first die stops early; the second keeps everyone waiting.
      const landsAt = big && faces.length === 2 && i === 0 ? total * 0.45 : 0;
      const landed = !rolling || d.pending <= landsAt;
      const since = !rolling ? landsAt + (showMax - d.show) : landsAt - d.pending; // seconds since it landed
      const allDone = !rolling;
      const kept = !allDone || snake || faces.length === 1 || (face === best && (i === 0 || faces[0] !== best));
      const shown = landed ? face : 1 + ((Math.floor(now / (big ? 55 : 70)) + i * 3) % 6);
      const lift = landed
        ? (since < 0.28 ? -Math.abs(Math.sin(since * 22)) * (big ? 9 : 6) * (1 - since / 0.28) : 0)
        : -Math.abs(Math.sin(d.pending * (big ? 20 : 14))) * (big ? 12 : 8);
      const rot = landed ? 0 : (now / (big ? 45 : 60) + i) % TWO_PI;
      const pop = landed && since < 0.2 ? 1 + (0.2 - since) * 2 : 1;
      const lucky = landed && face === 6;
      const bust = landed && face === 1;
      g.globalAlpha = fade * (kept ? 1 : 0.45);
      if (lucky && kept) {
        g.save();
        g.globalAlpha = fade * 0.5;
        g.fillStyle = "#fbbf24";
        g.beginPath();
        g.arc(x, y, size * 0.95, 0, TWO_PI);
        g.fill();
        g.restore();
      }
      drawDie(g, x, y + lift, size * (kept ? pop : 0.85), shown, {
        rot,
        fill: lucky ? "#fde68a" : bust ? "#fecaca" : "#f8fafc",
        stroke: "#0f172a",
        pip: bust ? "#e11d48" : "#0f172a",
        lw: big ? 2.8 : 2.2,
      });
    });
    g.restore();
  }

  function drawDomainClashSeam(g, W, H, p1, p2) {
    const now = animNow();
    const midX = W * 0.5;
    g.save();
    g.globalCompositeOperation = "lighter";
    const grad = g.createLinearGradient(midX - 28, 0, midX + 28, 0);
    grad.addColorStop(0, `rgba(${p1 ? p1.rgb.join(",") : "56,189,248"}, 0)`);
    grad.addColorStop(0.5, "rgba(253, 224, 71, 0.24)");
    grad.addColorStop(1, `rgba(${p2 ? p2.rgb.join(",") : "244,63,94"}, 0)`);
    g.fillStyle = grad;
    g.fillRect(midX - 28, WALL_PAD, 56, H - WALL_PAD * 2);

    // Crackling jagged seam line
    g.strokeStyle = "#fde047";
    g.lineWidth = 3;
    g.globalAlpha = 0.72;
    g.beginPath();
    const segs = 14;
    for (let s = 0; s <= segs; s++) {
      const y = lerp(WALL_PAD + 4, H - WALL_PAD - 4, s / segs);
      const jitter = s === 0 || s === segs ? 0 : Math.sin(now * 0.025 + s * 2.7) * 7;
      if (s === 0) g.moveTo(midX, y);
      else g.lineTo(midX + jitter, y);
    }
    g.stroke();
    g.strokeStyle = "#ffffff";
    g.lineWidth = 1.2;
    g.globalAlpha = 0.85;
    g.stroke();
    g.restore();
  }

  function drawVoidWell(g, w, now) {
    const a = clamp(w.life / w.maxLife, 0, 1);
    g.save();
    g.globalAlpha = a * 0.92;
    const vg = g.createRadialGradient(w.x, w.y, 4, w.x, w.y, w.r);
    vg.addColorStop(0, "rgba(10, 4, 24, 0.88)");
    vg.addColorStop(0.32, "rgba(88, 28, 135, 0.42)");
    vg.addColorStop(0.75, "rgba(168, 85, 247, 0.16)");
    vg.addColorStop(1, "rgba(168, 85, 247, 0)");
    g.fillStyle = vg;
    g.beginPath();
    g.arc(w.x, w.y, w.r, 0, TWO_PI);
    g.fill();

    // 3 spinning vortex spiral arms
    const spin = -now * 0.005;
    g.strokeStyle = "#e879f9";
    g.lineWidth = 2.0;
    g.lineCap = "round";
    for (let arm = 0; arm < 3; arm++) {
      const baseA = spin + (arm * TWO_PI) / 3;
      g.globalAlpha = a * 0.55;
      g.beginPath();
      for (let st = 0; st <= 10; st++) {
        const f = st / 10;
        const r = w.r * (0.14 + 0.78 * f);
        const ang = baseA + f * 1.45;
        const px = w.x + Math.cos(ang) * r;
        const py = w.y + Math.sin(ang) * r;
        if (st === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.stroke();
    }

    // Dark event-horizon core + outer pull boundary
    g.globalAlpha = a * 0.9;
    g.beginPath();
    g.arc(w.x, w.y, Math.max(8, w.r * 0.16), 0, TWO_PI);
    g.fillStyle = "#05020e";
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = "#e879f9";
    g.stroke();

    g.strokeStyle = w.color;
    g.lineWidth = 2.2;
    g.setLineDash([6, 5]);
    g.lineDashOffset = -now * 0.05;
    g.beginPath();
    g.arc(w.x, w.y, w.r, 0, TWO_PI);
    g.stroke();
    g.restore();
  }

  function drawProjectile(g, pr, isLight, isImpactFrame) {
    const useGlow = !isLight || isImpactFrame;
    const ang = Math.atan2(pr.vy, pr.vx);
    const now = animNow();

    // Tapered motion trail behind projectile
    if (pr.trail && pr.trail.length > 1) {
      g.save();
      if (useGlow) g.globalCompositeOperation = "lighter";
      g.lineCap = "round";
      for (let i = 1; i < pr.trail.length; i++) {
        const p0 = pr.trail[i - 1];
        const p1 = pr.trail[i];
        if (Math.hypot(p1.x - p0.x, p1.y - p0.y) > 85) continue;
        const frac = i / (pr.trail.length - 1);
        g.strokeStyle = pr.color;
        g.globalAlpha = frac * frac * (useGlow ? 0.55 : 0.42);
        g.lineWidth = Math.max(1.5, pr.r * 1.25 * frac);
        g.beginPath();
        g.moveTo(p0.x, p0.y);
        g.lineTo(p1.x, p1.y);
        g.stroke();
      }
      g.restore();
    }

    g.save();
    g.translate(pr.x, pr.y);
    if (pr.kind === "wind_slash") {
      // Crescent Wind Blade oriented along travel velocity
      g.rotate(ang);
      if (useGlow) {
        g.globalCompositeOperation = "lighter";
        g.strokeStyle = pr.color;
        g.globalAlpha = 0.45;
        g.lineWidth = 8;
        g.lineCap = "round";
        g.beginPath();
        g.arc(-4, 0, pr.r * 1.35, -1.15, 1.15);
        g.stroke();
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = 1;
      }
      g.beginPath();
      g.arc(-3, 0, pr.r * 1.35, -1.25, 1.25);
      g.quadraticCurveTo(pr.r * 0.2, 0, -3 + Math.cos(1.25) * pr.r * 1.35, Math.sin(1.25) * pr.r * 1.35);
      g.closePath();
      g.fillStyle = pr.color;
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = useGlow ? "#ffffff" : "#0f172a";
      g.stroke();
    } else if (pr.kind === "flare") {
      // Blazing Solar Comet Diamond + Corona
      g.rotate(ang);
      if (useGlow) {
        g.globalCompositeOperation = "lighter";
        const fg = g.createRadialGradient(0, 0, 2, 0, 0, pr.r * 2.3);
        fg.addColorStop(0, "rgba(254, 240, 138, 0.7)");
        fg.addColorStop(0.5, "rgba(251, 146, 60, 0.35)");
        fg.addColorStop(1, "rgba(251, 146, 60, 0)");
        g.fillStyle = fg;
        g.beginPath();
        g.arc(0, 0, pr.r * 2.3, 0, TWO_PI);
        g.fill();
        g.globalCompositeOperation = "source-over";
      }
      g.beginPath();
      g.moveTo(pr.r * 1.45, 0);
      g.lineTo(0, pr.r * 0.9);
      g.lineTo(-pr.r * 1.6, 0);
      g.lineTo(0, -pr.r * 0.9);
      g.closePath();
      g.fillStyle = pr.color;
      g.fill();
      g.lineWidth = 1.8;
      g.strokeStyle = "#fef08a";
      g.stroke();
      g.beginPath();
      g.arc(0, 0, pr.r * 0.42, 0, TWO_PI);
      g.fillStyle = "#ffffff";
      g.fill();
    } else if (pr.kind === "blue_orb" || pr.kind === "red_orb") {
      // Polarity Energy Sphere with orbiting halo ring & bright white core
      if (useGlow) {
        g.globalCompositeOperation = "lighter";
        const og = g.createRadialGradient(0, 0, 2, 0, 0, pr.r * 2.2);
        og.addColorStop(0, "#ffffff");
        og.addColorStop(0.45, pr.color);
        og.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = og;
        g.globalAlpha = 0.55;
        g.beginPath();
        g.arc(0, 0, pr.r * 2.2, 0, TWO_PI);
        g.fill();
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = 1;
      }
      g.save();
      g.rotate(now * (pr.kind === "blue_orb" ? 0.008 : -0.008));
      g.strokeStyle = pr.color;
      g.lineWidth = 2;
      g.setLineDash([6, 4]);
      g.beginPath();
      g.arc(0, 0, pr.r + 4, 0, TWO_PI);
      g.stroke();
      g.restore();

      g.beginPath();
      g.arc(0, 0, pr.r, 0, TWO_PI);
      g.fillStyle = pr.color;
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = useGlow ? "#ffffff" : "#0f172a";
      g.stroke();

      g.beginPath();
      g.arc(0, 0, pr.r * 0.45, 0, TWO_PI);
      g.fillStyle = "#ffffff";
      g.fill();
    } else if (pr.kind === "card") {
      // WILDCARD card fan: a small spinning playing card.
      g.rotate(now * 0.018);
      g.fillStyle = "#f8fafc";
      g.fillRect(-7, -10, 14, 20);
      g.lineWidth = 2;
      g.strokeStyle = "#10b981";
      g.strokeRect(-7, -10, 14, 20);
      g.beginPath();
      g.moveTo(0, -5);
      g.lineTo(3.6, 0);
      g.lineTo(0, 5);
      g.lineTo(-3.6, 0);
      g.closePath();
      g.fillStyle = "#e11d48";
      g.fill();
    } else {
      g.fillStyle = pr.color;
      g.strokeStyle = useGlow ? "#ffffff" : "#0f172a";
      g.lineWidth = 2;
      g.beginPath();
      g.arc(0, 0, pr.r, 0, TWO_PI);
      g.fill();
      g.stroke();
    }
    g.restore();
  }

  function drawBeamVfx(g, bm, useGlow) {
    const a = clamp(bm.life / bm.maxLife, 0, 1);
    const dx = bm.x2 - bm.x1;
    const dy = bm.y2 - bm.y1;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ang = Math.atan2(dy, dx);
    g.save();
    if (useGlow) g.globalCompositeOperation = "lighter";
    g.translate(bm.x1, bm.y1);
    g.rotate(ang);
    g.globalAlpha = a;

    if (bm.kind === "cleave" || bm.kind === "domain_cleave") {
      // Tapered razor anime slash lens
      const halfW = (bm.width * 0.9 + 2) * (0.4 + 0.6 * a);
      g.fillStyle = bm.color;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(len * 0.5, -halfW * 1.4, len, 0);
      g.quadraticCurveTo(len * 0.5, halfW * 1.4, 0, 0);
      g.closePath();
      g.fill();

      g.fillStyle = "#ffffff";
      g.beginPath();
      g.moveTo(len * 0.08, 0);
      g.quadraticCurveTo(len * 0.5, -halfW * 0.55, len * 0.92, 0);
      g.quadraticCurveTo(len * 0.5, halfW * 0.55, len * 0.08, 0);
      g.closePath();
      g.fill();
    } else if (bm.kind === "plasma") {
      // Multi-layered Kinetic Plasma Beam + shock collars
      const w = bm.width * (0.45 + 0.75 * a);
      g.lineCap = "round";
      g.strokeStyle = bm.color || "#fb923c";
      g.globalAlpha = a * 0.36;
      g.lineWidth = w * 2.1;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(len, 0);
      g.stroke();

      g.globalAlpha = a;
      g.strokeStyle = bm.color;
      g.lineWidth = w;
      g.stroke();

      g.strokeStyle = "#ffffff";
      g.lineWidth = Math.max(1.8, w * 0.36);
      g.stroke();

      // Traveling plasma rings along the beam
      const tProg = 1 - a;
      for (let k = 0; k < 3; k++) {
        const rx = ((tProg * 1.4 + k * 0.28) % 1) * len;
        g.strokeStyle = "#ffffff";
        g.globalAlpha = a * 0.68;
        g.lineWidth = 1.8;
        g.beginPath();
        g.ellipse(rx, 0, 3.2, w * 0.88, 0, 0, TWO_PI);
        g.stroke();
      }
    } else {
      g.lineCap = "round";
      g.strokeStyle = bm.color;
      g.lineWidth = bm.width * a + 1.5;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(len, 0);
      g.stroke();
      g.strokeStyle = "#ffffff";
      g.lineWidth = Math.max(1.5, bm.width * 0.35);
      g.stroke();
    }
    g.restore();
  }

  function drawSlashVfx(g, sl, useGlow) {
    const a = clamp(sl.life / sl.maxLife, 0, 1);
    const t = 1 - a;
    const len = (sl.heavy ? 28 : 19) + t * 14;
    const thick = (sl.heavy ? 5.5 : 3.8) * a;
    g.save();
    if (useGlow) g.globalCompositeOperation = "lighter";
    g.globalAlpha = a;
    g.translate(sl.x, sl.y);
    g.rotate(sl.ang || 0);
    const cuts = sl.parry ? [-0.68, 0.68] : [0, 1.38];
    for (const cAng of cuts) {
      g.save();
      g.rotate(cAng);
      g.fillStyle = sl.color;
      g.beginPath();
      g.moveTo(-len, 0);
      g.quadraticCurveTo(0, -thick * 1.3, len, 0);
      g.quadraticCurveTo(0, thick * 1.3, -len, 0);
      g.closePath();
      g.fill();
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.moveTo(-len * 0.75, 0);
      g.quadraticCurveTo(0, -thick * 0.45, len * 0.75, 0);
      g.quadraticCurveTo(0, thick * 0.45, -len * 0.75, 0);
      g.closePath();
      g.fill();
      g.restore();
    }
    g.restore();
  }

  function drawRadialSpeedLines(g, fx, fy, strength, color, outer, innerBase, innerSpan) {
    if (strength <= 0) return;
    let seed = (Math.floor(animNow() / 45) * 7919) % 233280;
    const rnd = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    g.save();
    g.fillStyle = color || "#ffffff";
    const n = 44;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TWO_PI + rnd() * 0.12;
      const inner = innerBase + rnd() * innerSpan;
      const w = 2.5 + rnd() * (outer > 700 ? 9 : 5.5);
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      g.beginPath();
      g.moveTo(fx + ca * inner, fy + sa * inner);
      g.lineTo(fx + ca * outer - sa * w, fy + sa * outer + ca * w);
      g.lineTo(fx + ca * outer + sa * w, fy + sa * outer - ca * w);
      g.closePath();
      g.globalAlpha = strength * (0.14 + rnd() * 0.24);
      g.fill();
    }
    g.restore();
  }

  function drawFxRings(g, targetFx, now, useGlow = true) {
    targetFx.rings = targetFx.rings.filter((rg) => now - rg.at < rg.dur * 1000);
    for (const rg of targetFx.rings) {
      const p = clamp((now - rg.at) / (rg.dur * 1000), 0, 1);
      const ep = easeOutCubic(p);
      const r = lerp(rg.r0, rg.r1, ep);
      g.save();
      if (useGlow) g.globalCompositeOperation = "lighter";
      g.globalAlpha = (1 - p) * 0.85;
      g.strokeStyle = rg.color;
      g.lineWidth = Math.max(1.5, rg.width * (1 - p));
      g.beginPath();
      g.arc(rg.x, rg.y, r, 0, TWO_PI);
      g.stroke();

      if (useGlow) {
        g.strokeStyle = "#ffffff";
        g.globalAlpha = (1 - p) * 0.6;
        g.lineWidth = Math.max(1, rg.width * 0.35 * (1 - p));
        g.stroke();
      }
      g.restore();
    }
  }

  function drawFxFlashes(g, targetFx, now, W, H, rIn, rOut, useGlow = true) {
    targetFx.flashes = targetFx.flashes.filter((fl) => now - fl.at < fl.dur * 1000);
    for (const fl of targetFx.flashes) {
      const p = (now - fl.at) / (fl.dur * 1000);
      if (p < 0 || p >= 1) continue;
      g.save();
      if (useGlow && fl.color !== "#000000" && fl.mode === "edge") g.globalCompositeOperation = "lighter";
      g.globalAlpha = fl.peak * (1 - p) * (1 - p);
      if (fl.mode === "edge") {
        const rgb = hexToRgb(fl.color).join(",");
        const grad = g.createRadialGradient(W / 2, H / 2, rIn, W / 2, H / 2, rOut);
        grad.addColorStop(0, `rgba(${rgb}, 0)`);
        grad.addColorStop(1, `rgba(${rgb}, 1)`);
        g.fillStyle = grad;
      } else {
        g.fillStyle = fl.color;
      }
      g.fillRect(0, 0, W, H);
      g.restore();
    }
  }

  // --- Arena skins (presentation only) ---
  // "classic" is the Sanctum look every Season 1 episode is recorded in. "s2" is Nova
  // Rift, the Season 2 look: a graphite floor with indigo and plum nebula light, a hex
  // lattice and a centre sigil, indigo walls with diamond studs, its own 9:16 backdrop
  // and two alternative KO looks. Every core keeps its colour, so the floor stays dark
  // and close to neutral where the cores fight (ABYSS purple, WILDCARD emerald, TEMPEST
  // lime, ZENITH white...), and the wall indigo sits between AETHER sky and ABYSS purple
  // instead of matching any core. Skins only change drawing: no match state, no rng().
  const NOVA = {
    floorIn: "#141321",
    floorOut: "#07070c",
    nebulaA: "99, 102, 241", // indigo, top-left
    nebulaB: "168, 41, 160", // plum, bottom-right
    lattice: "rgba(165, 180, 252, 0.08)",
    sigil: "129, 140, 248",
    wall: "#818cf8",
    wallInner: "rgba(224, 231, 255, 0.3)",
    stud: "#c7d2fe",
    studFill: "#0d0b1f",
    bezel: "#1c1942",
  };
  let bodySkinS2 = false; // body.skin-s2 (desktop bezel colour), synced by render()

  // Which skin the arena wears right now. League seasons decide for themselves so an
  // episode always looks like the rest of its season: Season 1 stays classic whatever
  // the Mods choice says (episodes are still being recorded), Season 2+ is Nova Rift
  // unless the owner picks Classic. Outside the league "Auto" is classic and "S2"
  // previews Nova Rift. The light theme always keeps the classic look.
  function arenaSkin() {
    // A Preview tab duel wears the look picked there (Nova Rift needs the dark theme).
    if (previewDuelOn()) return state.darkTheme ? preview.skin : "classic";
    if (!state.darkTheme || state.arenaSkin === "classic") return "classic";
    if (state.mode === "league" && state.leagueEp !== null && league) return league.season >= 2 ? "s2" : "classic";
    return state.arenaSkin === "s2" ? "s2" : "classic";
  }

  // Static floor layers, cached per theme, skin and pixel ratio: the background (screen
  // space) and the dot grid with the centre ring (world space, it moves with the camera).
  // Two image draws per frame replace a full-canvas gradient and ~290 tiny rects.
  const floorCache = { key: "", bg: null, grid: null };
  function floorLayers(isLight, skin = "classic") {
    const nova = skin === "s2" && !isLight;
    const key = `${isLight ? 1 : 0}|${DPR}|${nova ? "s2" : "classic"}`;
    if (floorCache.key === key) return floorCache;
    const W = ARENA_SIZE;
    const px = Math.round(W * DPR);
    const layer = () => {
      const c = document.createElement("canvas");
      c.width = px;
      c.height = px;
      const g = c.getContext("2d");
      g.setTransform(DPR, 0, 0, DPR, 0, 0);
      return [c, g];
    };
    const [bg, bgx] = layer();
    if (nova) {
      const [grid, gx] = layer();
      drawNovaFloor(bgx, gx, W);
      Object.assign(floorCache, { key, bg, grid });
      return floorCache;
    }
    if (isLight) {
      bgx.fillStyle = "#ffffff";
    } else {
      const grad = bgx.createRadialGradient(W / 2, W / 2, 40, W / 2, W / 2, W * 0.72);
      grad.addColorStop(0, "#0b1326");
      grad.addColorStop(1, "#050912");
      bgx.fillStyle = grad;
    }
    bgx.fillRect(0, 0, W, W);
    const [grid, gx] = layer();
    gx.fillStyle = isLight ? "rgba(15, 23, 42, 0.12)" : "rgba(148, 163, 184, 0.12)";
    for (let x = 32; x <= W - 32; x += 32) {
      for (let y = 32; y <= W - 32; y += 32) gx.fillRect(x - 1, y - 1, 2, 2);
    }
    gx.strokeStyle = isLight ? "rgba(15, 23, 42, 0.06)" : "rgba(56, 189, 248, 0.08)";
    gx.lineWidth = 1.5;
    gx.beginPath();
    gx.arc(W / 2, W / 2, 130, 0, TWO_PI);
    gx.stroke();
    Object.assign(floorCache, { key, bg, grid });
    return floorCache;
  }

  // Nova Rift floor, drawn once into the floor cache. bgx: screen-space background
  // (graphite, two faint nebula glows, a darker band outside the walls). gx: world-space
  // layer (hex lattice inside the walls, centre sigil).
  function drawNovaFloor(bgx, gx, W) {
    const c = W / 2;
    const base = bgx.createRadialGradient(c, c, 30, c, c, W * 0.74);
    base.addColorStop(0, NOVA.floorIn);
    base.addColorStop(1, NOVA.floorOut);
    bgx.fillStyle = base;
    bgx.fillRect(0, 0, W, W);
    const glow = (x, y, r, rgb, a) => {
      const gr = bgx.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(${rgb}, ${a})`);
      gr.addColorStop(1, `rgba(${rgb}, 0)`);
      bgx.fillStyle = gr;
      bgx.fillRect(0, 0, W, W);
    };
    glow(W * 0.08, W * 0.06, W * 0.62, NOVA.nebulaA, 0.22);
    glow(W * 0.94, W * 0.95, W * 0.56, NOVA.nebulaB, 0.13);
    bgx.fillStyle = "rgba(2, 2, 8, 0.6)";
    bgx.fillRect(0, 0, W, WALL_PAD);
    bgx.fillRect(0, W - WALL_PAD, W, WALL_PAD);
    bgx.fillRect(0, WALL_PAD, WALL_PAD, W - WALL_PAD * 2);
    bgx.fillRect(W - WALL_PAD, WALL_PAD, WALL_PAD, W - WALL_PAD * 2);

    // Hex lattice (pointy-top, centred on the arena), one path and one stroke.
    gx.save();
    gx.beginPath();
    gx.rect(WALL_PAD, WALL_PAD, W - WALL_PAD * 2, W - WALL_PAD * 2);
    gx.clip();
    const a = 19;
    const hw = Math.sqrt(3) * a;
    gx.beginPath();
    for (let row = -12; row <= 12; row++) {
      const cy = c + row * a * 1.5;
      const off = (((row % 2) + 2) % 2) * hw * 0.5;
      for (let col = -10; col <= 10; col++) {
        const cx = c + col * hw + off;
        for (let k = 0; k < 6; k++) {
          const ang = -Math.PI / 2 + (k * Math.PI) / 3;
          const x = cx + Math.cos(ang) * a;
          const y = cy + Math.sin(ang) * a;
          if (k === 0) gx.moveTo(x, y);
          else gx.lineTo(x, y);
        }
        gx.closePath();
      }
    }
    gx.strokeStyle = NOVA.lattice;
    gx.lineWidth = 1;
    gx.stroke();
    // A clean plate under the sigil.
    gx.globalCompositeOperation = "destination-out";
    const plate = gx.createRadialGradient(c, c, 96, c, c, 132);
    plate.addColorStop(0, "rgba(0, 0, 0, 0.85)");
    plate.addColorStop(1, "rgba(0, 0, 0, 0)");
    gx.fillStyle = plate;
    gx.fillRect(c - 140, c - 140, 280, 280);
    gx.globalCompositeOperation = "source-over";

    // Centre sigil: two rings, a tick crown, a hexagon and six spokes.
    const ring = (r, alpha, width) => {
      gx.strokeStyle = `rgba(${NOVA.sigil}, ${alpha})`;
      gx.lineWidth = width;
      gx.beginPath();
      gx.arc(c, c, r, 0, TWO_PI);
      gx.stroke();
    };
    ring(130, 0.24, 1.5);
    ring(121, 0.1, 1);
    ring(28, 0.16, 1.2);
    gx.strokeStyle = `rgba(${NOVA.sigil}, 0.22)`;
    gx.lineWidth = 1.2;
    gx.beginPath();
    for (let i = 0; i < 48; i++) {
      const ang = (i / 48) * TWO_PI;
      const len = i % 4 === 0 ? 9 : 4;
      gx.moveTo(c + Math.cos(ang) * 134, c + Math.sin(ang) * 134);
      gx.lineTo(c + Math.cos(ang) * (134 + len), c + Math.sin(ang) * (134 + len));
    }
    gx.stroke();
    gx.strokeStyle = "rgba(196, 181, 253, 0.12)";
    gx.beginPath();
    for (let k = 0; k <= 6; k++) {
      const ang = (k * Math.PI) / 3;
      const x = c + Math.cos(ang) * 84;
      const y = c + Math.sin(ang) * 84;
      if (k === 0) gx.moveTo(x, y);
      else gx.lineTo(x, y);
    }
    for (let k = 0; k < 6; k++) {
      const ang = (k * Math.PI) / 3;
      gx.moveTo(c + Math.cos(ang) * 28, c + Math.sin(ang) * 28);
      gx.lineTo(c + Math.cos(ang) * 84, c + Math.sin(ang) * 84);
    }
    gx.stroke();
    gx.restore();
  }

  // Light ambient motion on the Nova Rift floor (world space, two strokes a frame): a
  // dashed ring crawling around the sigil and two arcs turning the other way.
  function drawNovaAmbient(g, now) {
    const c = ARENA_SIZE / 2;
    g.save();
    g.lineCap = "round";
    g.strokeStyle = NOVA.wall;
    g.globalAlpha = 0.16;
    g.lineWidth = 2;
    g.setLineDash([22, 16]);
    g.lineDashOffset = -(now * 0.012) % 38;
    g.beginPath();
    g.arc(c, c, 152, 0, TWO_PI);
    g.stroke();
    g.setLineDash([]);
    const a = -(now * 0.0004) % TWO_PI;
    g.strokeStyle = "#c4b5fd";
    g.globalAlpha = 0.13;
    g.lineWidth = 2.5;
    g.beginPath();
    g.arc(c, c, 104, a, a + 0.7);
    g.moveTo(c + Math.cos(a + Math.PI) * 104, c + Math.sin(a + Math.PI) * 104);
    g.arc(c, c, 104, a + Math.PI, a + Math.PI + 0.7);
    g.stroke();
    g.restore();
  }

  // Nova Rift walls (screen space): a soft halo outside the wall only (a wide translucent
  // stroke, no shadowBlur), the indigo wall, an inner hairline and diamond studs on the
  // corners and wall midpoints. Wall hits and the shrinking border recolour it like the
  // classic wall.
  function drawNovaWalls(g, W, H, pad) {
    const flash = state.wallFlash > 0.08 ? (state.wallFlashCol || NOVA.wall) : null;
    const main = flash || (pad > WALL_PAD + 1 ? "#ef4444" : NOVA.wall);
    const iw = W - WALL_PAD * 2;
    const ih = H - WALL_PAD * 2;
    g.save();
    g.strokeStyle = flash || NOVA.wall;
    g.globalAlpha = 0.22;
    g.lineWidth = 8;
    g.strokeRect(WALL_PAD - 5.5, WALL_PAD - 5.5, iw + 11, ih + 11);
    g.globalAlpha = 1;
    g.strokeStyle = main;
    g.lineWidth = 3;
    g.strokeRect(WALL_PAD, WALL_PAD, iw, ih);
    g.strokeStyle = NOVA.wallInner;
    g.lineWidth = 1;
    g.strokeRect(WALL_PAD + 4.5, WALL_PAD + 4.5, iw - 9, ih - 9);
    const L = WALL_PAD;
    const R = W - WALL_PAD;
    const T = WALL_PAD;
    const B = H - WALL_PAD;
    const studs = [[L, T, 6.5], [W / 2, T, 4.5], [R, T, 6.5], [R, H / 2, 4.5], [R, B, 6.5], [W / 2, B, 4.5], [L, B, 6.5], [L, H / 2, 4.5]];
    g.beginPath();
    for (const [x, y, r] of studs) {
      g.moveTo(x, y - r);
      g.lineTo(x + r, y);
      g.lineTo(x, y + r);
      g.lineTo(x - r, y);
      g.closePath();
    }
    g.fillStyle = NOVA.studFill;
    g.fill();
    g.strokeStyle = flash || NOVA.stud;
    g.lineWidth = 1.6;
    g.stroke();
    g.restore();
  }

  // --- Season 2 KO looks (presentation only) ---
  // With the Nova Rift skin the KO plays one of two alternative looks; the classic skin
  // keeps the original. Both run on the render clock inside the existing KO hold and
  // slow motion (they are over ~1.5 s after the KO, before the winner card) and use
  // Math.random only for their shapes. The pick depends only on the finished match:
  // energy finishes go SUPERNOVA, impact finishes SHATTER, and every other finish
  // (plain melee) is decided by a hash of the seed, so a seed always shows the same KO.
  //   SHATTER: the screen glass cracks out from the KO point, holds, then falls away.
  //   SUPERNOVA: the frame darkens and implodes into the KO point, then bursts white.
  const KO_LOOK = { shatterFall: 0.62, shatterDur: 1.0, novaBurst: 0.3, novaDur: 1.45 };
  const KO_NOVA_FINISH = ["beam", "singularity", "blackflash", "overdrive", "lance", "jackpot"];
  const KO_SHATTER_FINISH = ["wall", "clash", "cleave", "warp"];

  function koLookKind() {
    if (arenaSkin() !== "s2") return "classic";
    const src = state.lastHitSource;
    if (KO_NOVA_FINISH.includes(src)) return "supernova";
    if (KO_SHATTER_FINISH.includes(src)) return "shatter";
    let h = (state.seed >>> 0) ^ 0x9e3779b9;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    h ^= h >>> 16;
    return (h >>> 0) % 2 === 0 ? "shatter" : "supernova";
  }

  // The point `dist` (straight-line distance from its start) along a crack, or null.
  function crackPointAt(pts, dist) {
    const [x0, y0] = pts[0];
    for (let k = 1; k < pts.length; k++) {
      const d1 = Math.hypot(pts[k][0] - x0, pts[k][1] - y0);
      if (d1 < dist) continue;
      const d0 = Math.hypot(pts[k - 1][0] - x0, pts[k - 1][1] - y0);
      const u = (dist - d0) / Math.max(1e-6, d1 - d0);
      return [lerp(pts[k - 1][0], pts[k][0], u), lerp(pts[k - 1][1], pts[k][1], u)];
    }
    return null;
  }

  // Glass cracks from (x, y) across a W x H frame as one Path2D: 11 jagged radial
  // cracks (every third one short), a branch off most of them and three spider-web
  // rings that sag toward the impact. `bits` are points the falling glass spawns from.
  function makeCracks(x, y, W, H, s, reach) {
    const path = new Path2D();
    const bits = [];
    const mains = [];
    const n = 11;
    const margin = 40 * s;
    const outside = (px, py) => px < -margin || px > W + margin || py < -margin || py > H + margin;
    const a0 = Math.random() * TWO_PI;
    for (let i = 0; i < n; i++) {
      const base = a0 + (i / n) * TWO_PI + (Math.random() - 0.5) * 0.4;
      const maxLen = i % 3 === 2 ? reach * (0.3 + Math.random() * 0.3) : reach + margin;
      const pts = [[x, y]];
      let px = x;
      let py = y;
      let len = 0;
      while (len < maxLen) {
        const step = (34 + Math.random() * 60) * s;
        const ang = base + (Math.random() - 0.5) * 0.55;
        px += Math.cos(ang) * step;
        py += Math.sin(ang) * step;
        len += step;
        pts.push([px, py]);
        if (outside(px, py)) break;
      }
      mains.push(pts);
      path.moveTo(x, y);
      for (let k = 1; k < pts.length; k++) {
        path.lineTo(pts[k][0], pts[k][1]);
        if (pts[k][0] > 0 && pts[k][0] < W && pts[k][1] > 0 && pts[k][1] < H) bits.push(pts[k]);
      }
      if (pts.length > 3 && Math.random() < 0.75) {
        const from = pts[1 + Math.floor(Math.random() * (pts.length - 2))];
        let bx = from[0];
        let by = from[1];
        const bAng = base + (Math.random() < 0.5 ? -1 : 1) * (0.4 + Math.random() * 0.4);
        const steps = 2 + Math.floor(Math.random() * 3);
        path.moveTo(bx, by);
        for (let k = 0; k < steps; k++) {
          const step = (26 + Math.random() * 40) * s;
          const ang = bAng + (Math.random() - 0.5) * 0.5;
          bx += Math.cos(ang) * step;
          by += Math.sin(ang) * step;
          path.lineTo(bx, by);
        }
      }
    }
    [70, 150, 255].forEach((r0, ri) => {
      const r = r0 * s * (0.85 + Math.random() * 0.3);
      const hits = mains.map((pts) => crackPointAt(pts, r));
      for (let i = 0; i < n; i++) {
        const p = hits[i];
        const q = hits[(i + 1) % n];
        if (!p || !q || Math.random() < 0.18 + ri * 0.14) continue;
        const mx = (p[0] + q[0]) / 2;
        const my = (p[1] + q[1]) / 2;
        const sag = 0.08 + Math.random() * 0.1;
        path.moveTo(p[0], p[1]);
        path.lineTo(mx + (x - mx) * sag, my + (y - my) * sag);
        path.lineTo(q[0], q[1]);
        bits.push([mx, my]);
      }
    });
    if (!bits.length) bits.push([x, y]);
    return { path, bits };
  }

  // Starts a Season 2 KO look in the 9:16 frame (reel) or the desktop arena, with its
  // first beat; stepKoLook fires the delayed one.
  function startKoLook(kind, f, reel, stampY) {
    const [x, y] = reel ? arenaToReel(f.x, f.y) : [f.x, f.y];
    const W = reel ? REEL_W : ARENA_SIZE;
    const H = reel ? REEL_H : ARENA_SIZE;
    const s = reel ? 1 : 0.6;
    const reach = Math.hypot(Math.max(x, W - x), Math.max(y, H - y));
    const look = { kind, at: animNow(), x, y, ax: f.x, ay: f.y, color: f.color, s, W, H, reach, stampY, fired: false };
    if (kind === "shatter") {
      Object.assign(look, makeCracks(x, y, W, H, s, reach));
    } else {
      look.spin = Math.random() * TWO_PI;
      look.rays = Array.from({ length: 14 }, (_, i) => ({ ang: (i / 14) * TWO_PI + (Math.random() - 0.5) * 0.25, len: 0.55 + Math.random() * 0.45, w: 10 + Math.random() * 12 }));
    }
    (reel ? reelFx : arenaFx).koLook = look;
    if (reel) {
      if (kind === "shatter") {
        fxFlash("#ffffff", 0.6, 0.22);
        fxFlash(f.color, 0.5, 0.8, "edge");
        fxShake(26, 0.45);
        fxPunch(0.085, 0.4, f.x, f.y);
        fxRing(reelFx, x, y, "#e0e7ff", 30, 460, 0.34, 12);
        fxStamp("K.O.", "#f43f5e", 220, stampY, 0.9);
      } else {
        fxFlash(f.color, 0.4, 0.4, "edge");
        fxShake(8, 0.32);
      }
    } else if (kind === "shatter") {
      fxFlash("#ffffff", 0.5, 0.22, "full", arenaFx);
      fxFlash(f.color, 0.45, 0.65, "edge", arenaFx);
      fxSpeedBurst(arenaFx, "#ffffff", 0.5, f.x, f.y);
      pushPunch(arenaFx, 0.07, 0.36, f.x, f.y);
    } else {
      fxFlash(f.color, 0.35, 0.35, "edge", arenaFx);
    }
  }

  // Delayed beat of a KO look (the glass falling, the supernova burst), fired once from
  // the render path when its time comes; clears the look when it is over.
  function stepKoLook(target, reel) {
    const k = target.koLook;
    if (!k) return;
    const t = (animNow() - k.at) / 1000;
    if (t >= (k.kind === "shatter" ? KO_LOOK.shatterDur : KO_LOOK.novaDur)) {
      target.koLook = null;
      return;
    }
    if (k.fired) return;
    if (k.kind === "shatter" && t >= KO_LOOK.shatterFall) {
      k.fired = true;
      if (!reel) return;
      for (let i = 0; i < 40; i++) {
        const [px, py] = k.bits[Math.floor(Math.random() * k.bits.length)];
        fxShards(px, py, ["#e0e7ff", "#ffffff", k.color], 1, [60, 300], [12, 32], 1.25, Math.PI / 2, 0.9);
      }
      fxShake(10, 0.22);
    } else if (k.kind === "supernova" && t >= KO_LOOK.novaBurst) {
      k.fired = true;
      if (reel) {
        fxFlash("#ffffff", 0.78, 0.42);
        fxFlash(k.color, 0.6, 0.9, "edge");
        fxShake(28, 0.5);
        fxPunch(0.1, 0.42, k.ax, k.ay);
        fxRing(reelFx, k.x, k.y, "#ffffff", 40, 980, 0.55, 16);
        fxRing(reelFx, k.x, k.y, k.color, 30, 720, 0.7, 12);
        fxShards(k.x, k.y, [k.color, "#ffffff", "#fde047"], 22, [800, 1600], [14, 32], 1.2);
        fxStamp("K.O.", "#fde047", 220, k.stampY, 0.85);
      } else {
        fxFlash("#ffffff", 0.7, 0.3, "full", arenaFx);
        fxFlash(k.color, 0.5, 0.7, "edge", arenaFx);
        fxRing(arenaFx, k.x, k.y, "#ffffff", 20, 420, 0.5, 10);
        fxRing(arenaFx, k.x, k.y, k.color, 16, 330, 0.6, 8);
        fxSpeedBurst(arenaFx, "#ffffff", 0.65, k.x, k.y);
        pushPunch(arenaFx, 0.08, 0.38, k.x, k.y);
      }
    }
  }

  function drawKoLook(g, target, now) {
    const k = target.koLook;
    if (!k) return;
    const t = (now - k.at) / 1000;
    if (t < 0) return;
    if (k.kind === "shatter") drawShatterLook(g, k, t);
    else drawSupernovaLook(g, k, t);
  }

  function drawShatterLook(g, k, t) {
    const fall = Math.max(0, t - KO_LOOK.shatterFall);
    const fade = clamp(1 - fall / 0.3, 0, 1);
    if (fade <= 0 || t >= KO_LOOK.shatterDur) return;
    const grow = easeOutCubic(clamp(t / 0.12, 0, 1));
    g.save();
    if (grow < 1) {
      g.beginPath();
      g.arc(k.x, k.y, Math.max(1, (k.reach + 60 * k.s) * grow), 0, TWO_PI);
      g.clip();
    }
    if (fall > 0) g.translate(0, 900 * k.s * fall * fall);
    g.lineJoin = "round";
    g.lineCap = "round";
    // Thick enough to read on a phone: a glow in the core's colour, a dark etch, white.
    g.globalAlpha = 0.3 * fade;
    g.strokeStyle = k.color;
    g.lineWidth = 12 * k.s;
    g.stroke(k.path);
    g.globalAlpha = 0.72 * fade;
    g.strokeStyle = "#020617";
    g.lineWidth = 5.5 * k.s;
    g.stroke(k.path);
    g.globalAlpha = fade;
    g.strokeStyle = "#ffffff";
    g.lineWidth = 2.6 * k.s;
    g.stroke(k.path);
    // Impact pit: a white glow on the KO point that fades fast.
    const pit = clamp(1 - t / 0.5, 0, 1);
    if (pit > 0) {
      const r = 46 * k.s;
      const pg = g.createRadialGradient(k.x, k.y, 0, k.x, k.y, r);
      pg.addColorStop(0, "rgba(255, 255, 255, 0.95)");
      pg.addColorStop(1, "rgba(255, 255, 255, 0)");
      g.globalAlpha = pit * fade;
      g.fillStyle = pg;
      g.fillRect(k.x - r, k.y - r, r * 2, r * 2);
    }
    g.restore();
  }

  function drawSupernovaLook(g, k, t) {
    const s = k.s;
    const B = KO_LOOK.novaBurst;
    if (t >= KO_LOOK.novaDur) return;
    g.save();
    if (t < B) {
      const u = t / B;
      const e = u * u;
      // The frame darkens from its edges in toward the KO point...
      const rIn = lerp(k.reach, 60 * s, e);
      const veil = g.createRadialGradient(k.x, k.y, rIn, k.x, k.y, rIn + 380 * s);
      veil.addColorStop(0, "rgba(3, 2, 12, 0)");
      veil.addColorStop(1, `rgba(3, 2, 12, ${(0.72 * Math.min(1, u * 1.4)).toFixed(3)})`);
      g.fillStyle = veil;
      g.fillRect(0, 0, k.W, k.H);
      // ...rings collapse into it...
      g.globalCompositeOperation = "lighter";
      for (let i = 0; i < 3; i++) {
        const p = clamp(u * 1.3 - i * 0.15, 0, 1);
        if (p <= 0 || p >= 1) continue;
        g.globalAlpha = 0.3 + 0.6 * p;
        g.strokeStyle = i === 1 ? "#ffffff" : k.color;
        g.lineWidth = (3 + 9 * p) * s;
        g.beginPath();
        g.arc(k.x, k.y, lerp(640 * s, 10 * s, p * p), 0, TWO_PI);
        g.stroke();
      }
      // ...and the collapsing core swells until it bursts.
      const cr = (8 + 30 * e) * s;
      g.globalAlpha = 0.55;
      g.fillStyle = k.color;
      g.beginPath();
      g.arc(k.x, k.y, cr * 1.8, 0, TWO_PI);
      g.fill();
      g.globalAlpha = 0.95;
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.arc(k.x, k.y, cr, 0, TWO_PI);
      g.fill();
    } else {
      // Burst: tapered rays in white and the core's colour, turning slowly as they fade.
      const v = clamp((t - B) / (KO_LOOK.novaDur - B), 0, 1);
      const fade = (1 - v) * (1 - v);
      const L = (240 + 1500 * easeOutCubic(Math.min(1, v * 1.8))) * s;
      const spin = k.spin + 0.3 * v;
      g.globalCompositeOperation = "lighter";
      for (let i = 0; i < k.rays.length; i++) {
        const r = k.rays[i];
        const a = r.ang + spin;
        const len = L * r.len;
        const w = r.w * s * (1 - 0.5 * v);
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        g.globalAlpha = 0.7 * fade;
        g.fillStyle = i % 2 ? k.color : "#ffffff";
        g.beginPath();
        g.moveTo(k.x - sa * w, k.y + ca * w);
        g.lineTo(k.x + ca * len, k.y + sa * len);
        g.lineTo(k.x + sa * w, k.y - ca * w);
        g.closePath();
        g.fill();
      }
      const cr = 70 * s * (1 - easeOutCubic(v));
      if (cr > 1) {
        g.globalAlpha = 0.9 * (1 - v);
        g.fillStyle = "#ffffff";
        g.beginPath();
        g.arc(k.x, k.y, cr, 0, TWO_PI);
        g.fill();
      }
    }
    g.restore();
  }

  // ---- Blade Storm Clash choreography (render only) ---------------------------------
  // One shape language per core, taken from its kit: AETHER rings and polarity orbs,
  // CRIMSON crescent cuts and a cross, TEMPEST spirals and wind streaks, ABYSS a dark
  // well with rings falling in, SOLAR rays and a beam, AEGIS hex plates and hex waves,
  // ZENITH rising chevrons and a falling pillar, WILDCARD cards and coins; any other core
  // gets arrowheads and a starburst in its colour. While the blades are locked each side
  // pushes with its own element, sized by its share of the clash bar so the art never
  // leans before the bar does; at the Guard Break the winner's signature takes over.

  const clashAltCache = new Map();
  function clashAltColor(f) {
    let c = clashAltCache.get(f.id);
    if (!c) {
      const kit = ARCHETYPES.find((k) => k.id === f.id);
      c = (kit && kit.secondary) || "#ffffff";
      clashAltCache.set(f.id, c);
    }
    return c;
  }

  function clashPoly(g, x, y, r, n, rot) {
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * TWO_PI;
      if (i === 0) g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      else g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    g.closePath();
  }

  // A tapered crescent facing `ang`: both arcs meet at the tips, thickest in the middle.
  function clashCrescent(g, x, y, r, ang, span, back) {
    const r2 = Math.sqrt(r * r + back * back + 2 * r * back * Math.cos(span));
    const inner = Math.atan2(r * Math.sin(span), r * Math.cos(span) + back);
    g.beginPath();
    g.arc(x, y, r, ang - span, ang + span);
    g.arc(x - Math.cos(ang) * back, y - Math.sin(ang) * back, r2, ang + inner, ang - inner, true);
    g.closePath();
  }

  // A thin diamond from (x1, y1) to (x2, y2), half width w at `mid` (0..1) of its length.
  function clashBlade(g, x1, y1, x2, y2, w, mid = 0.5) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * w;
    const ny = (dx / len) * w;
    const mx = x1 + dx * mid;
    const my = y1 + dy * mid;
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(mx + nx, my + ny);
    g.lineTo(x2, y2);
    g.lineTo(mx - nx, my - ny);
    g.closePath();
  }

  // An open arrowhead centred on (x, y), pointing along `ang`.
  function clashChevron(g, x, y, size, ang) {
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    g.beginPath();
    g.moveTo(x - ca * size * 0.5 - sa * size * 0.8, y - sa * size * 0.5 + ca * size * 0.8);
    g.lineTo(x + ca * size * 0.5, y + sa * size * 0.5);
    g.lineTo(x - ca * size * 0.5 + sa * size * 0.8, y - sa * size * 0.5 - ca * size * 0.8);
  }

  // Push elements, drawn under the cores while the blades are locked. o.x/o.y: the core,
  // o.ang: from the core toward the seam, o.share: its share of the clash bar (0..1),
  // o.amp: size (tier x share), o.k: line weight (tier), o.hi: highlight colour.
  const CLASH_PUSH = {
    aether(g, o) {
      // Repel barrier: arcs ripple out toward the seam while the polarity orbs circle.
      for (let i = 0; i < 3; i++) {
        const ph = (o.now * 0.0032 + i / 3) % 1;
        g.globalAlpha = (1 - ph) * (0.4 + 0.55 * o.share);
        g.strokeStyle = o.col;
        g.lineWidth = (5 - 3 * ph) * o.k;
        g.beginPath();
        g.arc(o.x, o.y, (46 + ph * 56) * o.amp, o.ang - 1.15, o.ang + 1.15);
        g.stroke();
      }
      g.globalAlpha = 0.6;
      g.strokeStyle = o.hi;
      g.lineWidth = 1.8 * o.k;
      g.beginPath();
      g.arc(o.x, o.y, 46 * o.amp, o.ang - 1.15, o.ang + 1.15);
      g.stroke();
      for (let i = 0; i < 2; i++) {
        const a = o.rot + o.now * 0.0065 * o.spin + i * Math.PI;
        const ox = o.x + Math.cos(a) * 64 * o.amp;
        const oy = o.y + Math.sin(a) * 64 * o.amp;
        g.globalAlpha = 0.95;
        g.fillStyle = i ? o.alt : o.col;
        g.beginPath();
        g.arc(ox, oy, 7.5 * o.k, 0, TWO_PI);
        g.fill();
        g.fillStyle = o.hi;
        g.beginPath();
        g.arc(ox, oy, 3 * o.k, 0, TWO_PI);
        g.fill();
      }
    },
    crimson(g, o) {
      // Rending crescents: cuts flick off both flanks of the core, one after another,
      // curling toward the seam (straight ahead the rival core would hide them).
      for (let i = 0; i < 4; i++) {
        const ph = (o.now * 0.0042 + i / 4) % 1;
        const a = o.ang + (i % 2 ? 1 : -1) * (i < 2 ? 0.85 : 1.55) * o.spin;
        const d = (22 + ph * 46) * o.amp;
        g.globalAlpha = Math.sin(ph * Math.PI) * (0.55 + 0.45 * o.share);
        g.fillStyle = i === 0 ? o.hi : o.col;
        clashCrescent(g, o.x + Math.cos(a) * d, o.y + Math.sin(a) * d, (40 + 10 * o.share) * o.amp, a + (i % 2 ? -0.35 : 0.35) * o.spin, 0.95, 16 * o.amp);
        g.fill();
      }
    },
    tempest(g, o) {
      // Gale spiral: wind arms whirl round the core and streaks stream toward the seam.
      g.lineCap = "round";
      for (let i = 0; i < 3; i++) {
        const base = o.rot + o.now * 0.0105 * o.spin + (i / 3) * TWO_PI;
        g.globalAlpha = 0.45 + 0.5 * o.share;
        g.strokeStyle = i === 0 ? o.alt : o.col;
        g.lineWidth = 3.6 * o.k;
        g.beginPath();
        for (let s = 0; s <= 8; s++) {
          const t = s / 8;
          const a = base + t * 2.0 * o.spin;
          const r = (36 + t * 58) * o.amp;
          if (s === 0) g.moveTo(o.x + Math.cos(a) * r, o.y + Math.sin(a) * r);
          else g.lineTo(o.x + Math.cos(a) * r, o.y + Math.sin(a) * r);
        }
        g.stroke();
      }
      const ca = Math.cos(o.ang);
      const sa = Math.sin(o.ang);
      g.strokeStyle = o.hi;
      g.lineWidth = 2.2 * o.k;
      for (let i = 0; i < 4; i++) {
        const ph = (o.now * 0.0055 + i * 0.29) % 1;
        const lat = (i < 2 ? i - 2.2 : i - 0.8) * 26 * o.amp;
        const d = (10 + ph * 70) * o.amp;
        const sx = o.x + ca * d - sa * lat;
        const sy = o.y + sa * d + ca * lat;
        g.globalAlpha = Math.sin(ph * Math.PI) * 0.8;
        g.beginPath();
        g.moveTo(sx - ca * 26 * o.amp, sy - sa * 26 * o.amp);
        g.lineTo(sx, sy);
        g.stroke();
      }
    },
    abyss(g, o) {
      // Gravity well: a dark eye under the core, dashed rings and streaks fall inward.
      const op = g.globalCompositeOperation;
      g.globalCompositeOperation = "source-over";
      g.globalAlpha = 0.4 + 0.3 * o.share;
      g.fillStyle = "#0b0418";
      g.beginPath();
      g.arc(o.x, o.y, 62 * o.amp, 0, TWO_PI);
      g.fill();
      g.globalCompositeOperation = op;
      g.setLineDash([10 * o.amp, 7 * o.amp]);
      for (let i = 0; i < 3; i++) {
        const ph = (o.now * 0.0024 + i / 3) % 1; // 0 far out, 1 at the core
        g.globalAlpha = Math.sin(ph * Math.PI) * (0.5 + 0.5 * o.share);
        g.strokeStyle = i % 2 ? o.alt : o.col;
        g.lineWidth = (1.8 + 3 * ph) * o.k;
        g.lineDashOffset = o.now * 0.03 * o.spin;
        g.beginPath();
        g.arc(o.x, o.y, (108 - 66 * ph) * o.amp, 0, TWO_PI);
        g.stroke();
      }
      g.setLineDash([]);
      g.strokeStyle = o.alt;
      g.lineWidth = 2.2 * o.k;
      for (let i = 0; i < 8; i++) {
        const a = o.rot + (i / 8) * TWO_PI + o.now * 0.0011 * o.spin;
        const ph = (o.now * 0.0038 + i * 0.37) % 1;
        const r0 = (116 - 54 * ph) * o.amp;
        const r1 = r0 - 20 * o.amp;
        g.globalAlpha = Math.sin(ph * Math.PI) * 0.75;
        g.beginPath();
        g.moveTo(o.x + Math.cos(a) * r0, o.y + Math.sin(a) * r0);
        g.lineTo(o.x + Math.cos(a + 0.14 * o.spin) * r1, o.y + Math.sin(a + 0.14 * o.spin) * r1);
        g.stroke();
      }
    },
    solar(g, o) {
      // Corona: flickering rays all round, longest toward the seam, on a hot ring.
      const n = 12;
      const r0 = 40 * o.amp;
      for (let i = 0; i < n; i++) {
        const a = o.rot + (i / n) * TWO_PI + o.now * 0.0008 * o.spin;
        const front = Math.max(0, Math.cos(a - o.ang));
        const len = (18 + 54 * front * front) * o.amp * (0.78 + 0.22 * Math.sin(o.now * 0.028 + i * 2.1)) * (0.7 + 0.5 * o.share);
        const w = (5.5 + 4 * front) * o.k;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        g.globalAlpha = 0.55 + 0.4 * o.share;
        g.fillStyle = i % 2 ? o.alt : o.col;
        g.beginPath();
        g.moveTo(o.x + ca * r0 - sa * w, o.y + sa * r0 + ca * w);
        g.lineTo(o.x + ca * (r0 + len), o.y + sa * (r0 + len));
        g.lineTo(o.x + ca * r0 + sa * w, o.y + sa * r0 - ca * w);
        g.closePath();
        g.fill();
      }
      g.globalAlpha = 0.65;
      g.strokeStyle = o.hi;
      g.lineWidth = 2.6 * o.k;
      g.beginPath();
      g.arc(o.x, o.y, r0, 0, TWO_PI);
      g.stroke();
    },
    aegis(g, o) {
      // Bastion wall: hex plates braced in an arc toward the seam, inside a hex frame.
      const plates = o.tier >= 2 ? 5 : 3;
      const R = (60 + 16 * o.share) * o.amp;
      const s = 15 * o.amp;
      const lit = Math.floor(o.now / 110) % plates;
      for (let i = 0; i < plates; i++) {
        const a = o.ang + (i - (plates - 1) / 2) * (plates > 3 ? 0.5 : 0.62);
        const hx = o.x + Math.cos(a) * R;
        const hy = o.y + Math.sin(a) * R;
        clashPoly(g, hx, hy, s, 6, a + Math.PI / 6);
        g.globalAlpha = (i === lit ? 0.5 : 0.22) + 0.3 * o.share;
        g.fillStyle = o.col;
        g.fill();
        g.globalAlpha = 0.95;
        g.strokeStyle = i === lit ? o.hi : o.alt;
        g.lineWidth = 2.4 * o.k;
        g.stroke();
      }
      clashPoly(g, o.x, o.y, 48 * o.amp, 6, o.ang + Math.PI / 6);
      g.globalAlpha = 0.45 + 0.35 * o.share;
      g.strokeStyle = o.col;
      g.lineWidth = 2.6 * o.k;
      g.stroke();
    },
    zenith(g, o) {
      // Ascension: chevrons climb the screen over the core, two spear tips lean in.
      g.lineCap = "round";
      g.lineJoin = "round";
      for (let i = 0; i < 4; i++) {
        const ph = (o.now * 0.0026 + i / 4) % 1;
        const cy = o.y + (30 - ph * 128) * o.amp;
        const w = (26 - 8 * ph) * o.amp;
        g.globalAlpha = Math.sin(ph * Math.PI) * (0.5 + 0.5 * o.share);
        g.strokeStyle = i % 2 ? o.alt : o.col;
        g.lineWidth = 3.8 * o.k;
        g.beginPath();
        g.moveTo(o.x - w, cy + w * 0.6);
        g.lineTo(o.x, cy);
        g.lineTo(o.x + w, cy + w * 0.6);
        g.stroke();
      }
      for (const side of [-1, 1]) {
        const a = o.ang + side * 0.8;
        const r1 = 34 * o.amp;
        const r2 = (84 + 18 * o.share) * o.amp;
        clashBlade(g, o.x + Math.cos(a) * r1, o.y + Math.sin(a) * r1, o.x + Math.cos(a) * r2, o.y + Math.sin(a) * r2, 6.5 * o.amp, 0.3);
        g.globalAlpha = 0.55 + 0.4 * o.share;
        g.fillStyle = o.col;
        g.fill();
        g.globalAlpha = 0.85;
        g.strokeStyle = o.alt;
        g.lineWidth = 1.6 * o.k;
        g.stroke();
      }
    },
    wildcard(g, o) {
      // Card fan: a hand of cards spreads toward the seam while coins circle the core.
      const cards = o.tier >= 2 ? 5 : 4;
      const R = (62 + 12 * o.share) * o.amp;
      const cw = 16 * o.amp;
      const chh = 23 * o.amp;
      for (let i = 0; i < cards; i++) {
        const a = o.ang + (i - (cards - 1) / 2) * 0.52 + Math.sin(o.now * 0.005 + i * 1.3) * 0.05;
        g.save();
        g.translate(o.x + Math.cos(a) * R, o.y + Math.sin(a) * R);
        g.rotate(a + Math.PI / 2);
        g.globalAlpha = 0.35 + 0.4 * o.share;
        g.fillStyle = o.col;
        g.fillRect(-cw / 2, -chh / 2, cw, chh);
        g.globalAlpha = 0.95;
        g.strokeStyle = o.alt;
        g.lineWidth = 2.2 * o.k;
        g.strokeRect(-cw / 2, -chh / 2, cw, chh);
        g.fillStyle = o.hi;
        g.beginPath();
        g.arc(0, 0, 2.8 * o.k, 0, TWO_PI);
        g.fill();
        g.restore();
      }
      g.strokeStyle = o.hi;
      g.lineWidth = 1.4 * o.k;
      for (let i = 0; i < 3; i++) {
        const a = o.rot + o.now * 0.005 * o.spin + (i / 3) * TWO_PI;
        const cx = o.x + Math.cos(a) * 48 * o.amp;
        const cy = o.y + Math.sin(a) * 48 * o.amp;
        g.globalAlpha = 0.95;
        g.fillStyle = o.alt;
        g.beginPath();
        g.arc(cx, cy, 5.5 * o.k, 0, TWO_PI);
        g.fill();
        g.beginPath();
        g.moveTo(cx - 2.2 * o.k, cy - 2.2 * o.k);
        g.lineTo(cx + 2.2 * o.k, cy + 2.2 * o.k);
        g.stroke();
      }
    },
    generic(g, o) {
      // Any other core: arrowheads in its colour march toward the seam on both flanks.
      g.lineJoin = "round";
      g.lineCap = "round";
      g.strokeStyle = o.col;
      g.lineWidth = 3.6 * o.k;
      for (let i = 0; i < 3; i++) {
        const ph = (o.now * 0.004 + i / 3) % 1;
        g.globalAlpha = Math.sin(ph * Math.PI) * (0.5 + 0.5 * o.share);
        for (const side of [-1, 1]) {
          const a = o.ang + side * 0.85;
          const d = (44 + ph * 44) * o.amp;
          clashChevron(g, o.x + Math.cos(a) * d, o.y + Math.sin(a) * d, 17 * o.amp, a);
          g.stroke();
        }
      }
    },
  };

  // Guard Break signatures, drawn over the cores for CLASH_TIER[].sig seconds of play.
  // b: the record from startClashSignature (b.x/b.y break point, b.ang launch line toward
  // the loser, b.lx/b.ly where the loser was struck). o.a: progress 0..1, o.sc: tier size.
  const CLASH_SIG = {
    aether(g, b, o) {
      // Polar collapse: the blue and red orbs spiral into the break point and fuse into
      // a void ring that blows outward, with a repel wave rolling after the loser.
      const inP = clamp(o.a / 0.24, 0, 1);
      if (inP < 1) {
        for (let i = 0; i < 2; i++) {
          const a = b.ang + Math.PI / 2 + i * Math.PI + inP * 2.4 * o.spin;
          const r = (1 - inP * inP) * 100 * o.sc;
          const x = b.x + Math.cos(a) * r;
          const y = b.y + Math.sin(a) * r;
          g.globalAlpha = 1;
          g.fillStyle = i ? o.alt : o.col;
          g.beginPath();
          g.arc(x, y, 10 * o.sc, 0, TWO_PI);
          g.fill();
          g.fillStyle = o.hi;
          g.beginPath();
          g.arc(x, y, 4 * o.sc, 0, TWO_PI);
          g.fill();
        }
      }
      const p = clamp((o.a - 0.2) / 0.8, 0, 1);
      if (p <= 0) return;
      const e = easeOutCubic(p);
      const rings = [["#c084fc", 1, 14], [o.col, 0.7, 7], [o.alt, 0.48, 6]];
      if (o.tier >= 3) rings.push([o.hi, 1.3, 4]);
      for (const [col, k, w] of rings) {
        g.globalAlpha = (1 - p) * 0.95;
        g.strokeStyle = col;
        g.lineWidth = w * o.sc * (1 - p) + 1;
        g.beginPath();
        g.arc(b.x, b.y, 14 + e * 200 * o.sc * k, 0, TWO_PI);
        g.stroke();
      }
      g.strokeStyle = o.hi;
      g.lineWidth = 2.4 * o.sc;
      g.globalAlpha = (1 - p) * 0.85;
      for (let i = 0; i < 8; i++) {
        const a = o.rot + (i * Math.PI) / 4;
        g.beginPath();
        g.moveTo(b.x + Math.cos(a) * e * 60 * o.sc, b.y + Math.sin(a) * e * 60 * o.sc);
        g.lineTo(b.x + Math.cos(a) * e * 165 * o.sc, b.y + Math.sin(a) * e * 165 * o.sc);
        g.stroke();
      }
      g.strokeStyle = o.col;
      g.lineWidth = (10 * (1 - p) + 1) * o.sc;
      g.beginPath();
      g.arc(b.x, b.y, 30 + e * 300 * o.sc, b.ang - 0.75, b.ang + 0.75);
      g.stroke();
    },
    crimson(g, b, o) {
      // Cross rend: two long cuts cross where the loser was struck (a third across the
      // launch line from tier 2); each wipes in, hangs, and fades.
      const L = 260 * o.sc;
      const fade = 1 - clamp((o.a - 0.5) / 0.5, 0, 1);
      const tilt = o.spin * 0.14;
      const cuts = [b.ang + Math.PI / 4 + tilt, b.ang - Math.PI / 4 + tilt];
      if (o.tier >= 2) cuts.push(b.ang + Math.PI / 2 - tilt * 0.5);
      for (let i = 0; i < cuts.length; i++) {
        const t = clamp((o.a - i * 0.08) / 0.14, 0, 1);
        if (t <= 0) continue;
        const ux = Math.cos(cuts[i]);
        const uy = Math.sin(cuts[i]);
        const len = (i === 2 ? 0.75 : 1) * L;
        const x1 = b.lx - (ux * len) / 2;
        const y1 = b.ly - (uy * len) / 2;
        const x2 = x1 + ux * len * easeOutCubic(t);
        const y2 = y1 + uy * len * easeOutCubic(t);
        g.globalAlpha = fade;
        g.fillStyle = o.col;
        clashBlade(g, x1, y1, x2, y2, 12 * o.sc * (0.45 + 0.55 * fade), 0.55);
        g.fill();
        g.fillStyle = o.hi;
        clashBlade(g, x1, y1, x2, y2, 3.6 * o.sc, 0.55);
        g.fill();
      }
      // Sparks shed off the cross.
      g.fillStyle = o.alt;
      for (let i = 0; i < 6; i++) {
        const s = b.seeds[i];
        const a = b.ang + (s - 0.5) * 2.4;
        const d = (20 + o.a * (120 + s * 120)) * o.sc;
        g.globalAlpha = fade * 0.9;
        clashBlade(g, b.lx + Math.cos(a) * d, b.ly + Math.sin(a) * d, b.lx + Math.cos(a) * (d + 18 * o.sc), b.ly + Math.sin(a) * (d + 18 * o.sc), 3 * o.sc);
        g.fill();
      }
    },
    tempest(g, b, o) {
      // Cyclone burst: spiral blade arms unwind from the break point while wind
      // crescents chase the loser down the launch line.
      const e = easeOutCubic(clamp(o.a / 0.7, 0, 1));
      const fade = 1 - clamp((o.a - 0.45) / 0.55, 0, 1);
      const arms = o.tier >= 2 ? 4 : 3;
      g.lineCap = "round";
      for (let i = 0; i < arms; i++) {
        const base = o.rot + (i / arms) * TWO_PI + o.a * 5 * o.spin;
        g.strokeStyle = i % 2 ? o.alt : o.col;
        g.globalAlpha = fade * 0.85;
        g.lineWidth = (9 - 6 * o.a) * o.sc;
        g.beginPath();
        for (let s = 0; s <= 10; s++) {
          const t = s / 10;
          const a = base + t * 2.6 * o.spin;
          const r = 10 + t * 200 * e * o.sc;
          if (s === 0) g.moveTo(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r);
          else g.lineTo(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r);
        }
        g.stroke();
      }
      const ca = Math.cos(b.ang);
      const sa = Math.sin(b.ang);
      for (let i = 0; i < 3; i++) {
        const d = 40 + clamp(o.a * 1.5 - i * 0.12, 0, 1) * 400 * o.sc;
        const lat = (i - 1) * 30 * o.sc;
        g.globalAlpha = fade * 0.95;
        g.fillStyle = i === 1 ? o.hi : o.col;
        clashCrescent(g, b.x + ca * d - sa * lat, b.y + sa * d + ca * lat, 34 * o.sc, b.ang, 1.0, 14 * o.sc);
        g.fill();
      }
    },
    abyss(g, b, o) {
      // Event horizon: a black well opens where the loser was struck, an accretion ring
      // spins round it and streaks fall in, then it snaps shut with a flash.
      const grow = easeOutCubic(clamp(o.a / 0.22, 0, 1));
      const shut = clamp((o.a - 0.7) / 0.2, 0, 1);
      const R = 58 * o.sc * grow * (1 - shut * shut);
      if (R > 0.5) {
        const op = g.globalCompositeOperation;
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = 0.9;
        g.fillStyle = "#05010d";
        g.beginPath();
        g.arc(b.lx, b.ly, R, 0, TWO_PI);
        g.fill();
        g.globalCompositeOperation = op;
        g.globalAlpha = 0.95;
        g.strokeStyle = o.col;
        g.lineWidth = 4.5 * o.sc;
        g.stroke();
        g.strokeStyle = o.alt;
        g.lineWidth = 3 * o.sc;
        g.beginPath();
        g.ellipse(b.lx, b.ly, R * 1.9, R * 0.5, o.rot + o.a * 3.2 * o.spin, 0, TWO_PI);
        g.stroke();
        g.strokeStyle = o.hi;
        g.lineWidth = 2 * o.sc;
        for (let i = 0; i < 10; i++) {
          const a = o.rot + i * (TWO_PI / 10) + o.a * 1.6 * o.spin;
          const ph = (o.a * 2.6 + b.seeds[i]) % 1;
          const r0 = R * (3.6 - 2.3 * ph);
          g.globalAlpha = Math.sin(ph * Math.PI) * 0.85;
          g.beginPath();
          g.moveTo(b.lx + Math.cos(a) * r0, b.ly + Math.sin(a) * r0);
          g.lineTo(b.lx + Math.cos(a + 0.2 * o.spin) * (r0 - 26 * o.sc), b.ly + Math.sin(a + 0.2 * o.spin) * (r0 - 26 * o.sc));
          g.stroke();
        }
      }
      if (shut > 0) {
        const p = clamp((o.a - 0.7) / 0.3, 0, 1);
        g.globalAlpha = 1 - p;
        g.strokeStyle = o.alt;
        g.lineWidth = (8 * (1 - p) + 1) * o.sc;
        g.beginPath();
        g.arc(b.lx, b.ly, 8 + easeOutCubic(p) * 150 * o.sc, 0, TWO_PI);
        g.stroke();
      }
    },
    solar(g, b, o) {
      // Solar lance: a wide beam fires down the launch line from the break point, a
      // sunburst at its root and flares skipping off to the sides.
      const ext = easeOutCubic(clamp(o.a / 0.14, 0, 1));
      const fade = 1 - clamp((o.a - 0.35) / 0.65, 0, 1);
      const beams = o.tier >= 2 ? [[0, 1, 1], [0.3, 0.7, 0.45], [-0.3, 0.7, 0.45]] : [[0, 1, 1]];
      g.lineCap = "round";
      for (const [off, lenK, wK] of beams) {
        const a = b.ang + off;
        const len = 430 * o.sc * ext * lenK;
        const W = (32 * fade + 2) * o.sc * wK;
        const x2 = b.x + Math.cos(a) * len;
        const y2 = b.y + Math.sin(a) * len;
        for (const [col, wk, al] of [[o.alt, 1, 0.55], [o.col, 0.6, 0.9], [o.hi, 0.24, 1]]) {
          g.globalAlpha = fade * al;
          g.strokeStyle = col;
          g.lineWidth = W * wk;
          g.beginPath();
          g.moveTo(b.x, b.y);
          g.lineTo(x2, y2);
          g.stroke();
        }
      }
      const rays = 12;
      const r0 = 16 * o.sc;
      for (let i = 0; i < rays; i++) {
        const a = o.rot + (i / rays) * TWO_PI;
        const len = (40 + 90 * (1 - o.a)) * o.sc * (i % 2 ? 0.6 : 1);
        const w = 6 * o.sc;
        const rc = Math.cos(a);
        const rs = Math.sin(a);
        g.globalAlpha = fade * 0.9;
        g.fillStyle = i % 2 ? o.alt : o.col;
        g.beginPath();
        g.moveTo(b.x + rc * r0 - rs * w, b.y + rs * r0 + rc * w);
        g.lineTo(b.x + rc * (r0 + len), b.y + rs * (r0 + len));
        g.lineTo(b.x + rc * r0 + rs * w, b.y + rs * r0 - rc * w);
        g.closePath();
        g.fill();
      }
      g.fillStyle = o.hi;
      for (let i = 0; i < 4; i++) {
        const s = b.seeds[i];
        const a = b.ang + (i % 2 ? 1 : -1) * (0.45 + s * 0.5);
        const d = (30 + o.a * (260 + s * 160)) * o.sc;
        g.globalAlpha = fade;
        g.beginPath();
        g.arc(b.x + Math.cos(a) * d, b.y + Math.sin(a) * d, 5 * o.sc, 0, TWO_PI);
        g.fill();
      }
    },
    aegis(g, b, o) {
      // Bastion nova: hexagonal shock waves roll out of the break point, flat face to the
      // loser, while a wall of hex plates slams after it.
      const waves = o.tier >= 2 ? 3 : 2;
      for (let k = 0; k < waves; k++) {
        const p = clamp((o.a - k * 0.13) / 0.7, 0, 1);
        if (p <= 0 || p >= 1) continue;
        clashPoly(g, b.x, b.y, 20 + easeOutCubic(p) * 210 * o.sc, 6, b.ang + Math.PI / 6);
        g.globalAlpha = (1 - p) * 0.95;
        g.strokeStyle = k === 0 ? o.col : k === 1 ? o.alt : o.hi;
        g.lineWidth = (11 - 8 * p) * o.sc;
        g.stroke();
      }
      const ca = Math.cos(b.ang);
      const sa = Math.sin(b.ang);
      const d = 30 + easeOutCubic(clamp(o.a / 0.3, 0, 1)) * 120 * o.sc;
      const fade = 1 - clamp((o.a - 0.45) / 0.55, 0, 1);
      for (let i = -1; i <= 1; i++) {
        const px = b.x + ca * (d - Math.abs(i) * 10 * o.sc) - sa * i * 32 * o.sc;
        const py = b.y + sa * (d - Math.abs(i) * 10 * o.sc) + ca * i * 32 * o.sc;
        clashPoly(g, px, py, 17 * o.sc, 6, b.ang + Math.PI / 6);
        g.globalAlpha = 0.55 * fade;
        g.fillStyle = o.col;
        g.fill();
        g.globalAlpha = fade;
        g.strokeStyle = o.hi;
        g.lineWidth = 2.6 * o.sc;
        g.stroke();
      }
    },
    zenith(g, b, o) {
      // Summit lance: a pillar of light drops from the top of the arena onto the loser's
      // spot, the impact rings out, and chevrons rise off the winner.
      const drop = easeOutCubic(clamp(o.a / 0.12, 0, 1));
      const fade = 1 - clamp((o.a - 0.4) / 0.6, 0, 1);
      const top = WALL_PAD;
      const pillars = o.tier >= 2 ? [[0, 1, 0], [-44, 0.45, 0.06], [44, 0.45, 0.06]] : [[0, 1, 0]];
      g.lineCap = "butt";
      for (const [dx, wK, delay] of pillars) {
        const dd = easeOutCubic(clamp((o.a - delay) / 0.12, 0, 1));
        if (dd <= 0) continue;
        const x = b.lx + dx * o.sc;
        const yEnd = top + (b.ly - top) * dd;
        const W = (28 * fade + 3) * o.sc * wK;
        for (const [col, wk, al] of [[o.alt, 1, 0.6], [o.col, 0.55, 0.95], [o.hi, 0.2, 1]]) {
          g.globalAlpha = fade * al;
          g.strokeStyle = col;
          g.lineWidth = W * wk;
          g.beginPath();
          g.moveTo(x, top);
          g.lineTo(x, yEnd);
          g.stroke();
        }
      }
      if (drop >= 1) {
        const p = clamp((o.a - 0.12) / 0.6, 0, 1);
        g.globalAlpha = 1 - p;
        g.strokeStyle = o.col;
        g.lineWidth = (8 * (1 - p) + 1) * o.sc;
        g.beginPath();
        g.arc(b.lx, b.ly, 10 + easeOutCubic(p) * 140 * o.sc, 0, TWO_PI);
        g.stroke();
      }
      g.lineCap = "round";
      g.lineJoin = "round";
      for (let i = 0; i < 3; i++) {
        const t = clamp(o.a * 1.4 - i * 0.15, 0, 1);
        if (t <= 0) continue;
        const cy = o.wy - (24 + t * 170) * o.sc;
        const w = 24 * o.sc;
        g.globalAlpha = fade * (1 - t * 0.5);
        g.strokeStyle = i % 2 ? o.alt : o.col;
        g.lineWidth = 5 * o.sc;
        g.beginPath();
        g.moveTo(o.wx - w, cy + w * 0.6);
        g.lineTo(o.wx, cy);
        g.lineTo(o.wx + w, cy + w * 0.6);
        g.stroke();
      }
    },
    wildcard(g, b, o) {
      // Jackpot spray: cards fan out down the launch line and gold coins burst round them.
      const cards = o.tier >= 2 ? 7 : 5;
      const fade = 1 - clamp((o.a - 0.45) / 0.55, 0, 1);
      const out = easeOutCubic(clamp(o.a * 1.6, 0, 1));
      const cw = 23 * o.sc;
      const chh = 32 * o.sc;
      for (let i = 0; i < cards; i++) {
        const s = b.seeds[i];
        const a = b.ang + (i / (cards - 1) - 0.5) * 1.6 + (s - 0.5) * 0.2;
        const d = 24 + out * (170 + s * 90) * o.sc;
        g.save();
        g.translate(b.x + Math.cos(a) * d, b.y + Math.sin(a) * d);
        g.rotate(a + Math.PI / 2 + o.a * (4 + s * 4) * o.spin);
        g.globalAlpha = 0.6 * fade;
        g.fillStyle = o.col;
        g.fillRect(-cw / 2, -chh / 2, cw, chh);
        g.globalAlpha = fade;
        g.strokeStyle = o.alt;
        g.lineWidth = 2.6 * o.sc;
        g.strokeRect(-cw / 2, -chh / 2, cw, chh);
        g.fillStyle = o.hi;
        g.beginPath();
        g.arc(0, 0, 3.4 * o.sc, 0, TWO_PI);
        g.fill();
        g.restore();
      }
      g.strokeStyle = o.hi;
      g.lineWidth = 1.6 * o.sc;
      for (let i = 0; i < 10; i++) {
        const s = b.seeds[(i + 3) % b.seeds.length];
        const a = b.ang + (i / 9 - 0.5) * 2.6 + (s - 0.5) * 0.3;
        const d = 18 + out * (110 + s * 170) * o.sc;
        const cx = b.x + Math.cos(a) * d;
        const cy = b.y + Math.sin(a) * d;
        g.globalAlpha = fade;
        g.fillStyle = o.alt;
        g.beginPath();
        g.arc(cx, cy, 8 * o.sc, 0, TWO_PI);
        g.fill();
        g.beginPath();
        g.moveTo(cx - 3.2 * o.sc, cy - 3.2 * o.sc);
        g.lineTo(cx + 3.2 * o.sc, cy + 3.2 * o.sc);
        g.stroke();
      }
    },
    generic(g, b, o) {
      // Any other core: a starburst at the break point and arrowheads down the launch line.
      const e = easeOutCubic(clamp(o.a / 0.5, 0, 1));
      const fade = 1 - clamp((o.a - 0.4) / 0.6, 0, 1);
      for (let i = 0; i < 12; i++) {
        const a = o.rot + (i / 12) * TWO_PI;
        const len = (30 + e * 130) * o.sc * (i % 2 ? 0.6 : 1);
        g.globalAlpha = fade * 0.9;
        g.fillStyle = i % 2 ? o.hi : o.col;
        clashBlade(g, b.x, b.y, b.x + Math.cos(a) * len, b.y + Math.sin(a) * len, 6 * o.sc, 0.25);
        g.fill();
      }
      g.strokeStyle = o.col;
      g.lineWidth = 5 * o.sc;
      g.lineJoin = "round";
      g.lineCap = "round";
      for (let i = 0; i < 3; i++) {
        const d = 40 + clamp(o.a * 1.5 - i * 0.15, 0, 1) * 300 * o.sc;
        g.globalAlpha = fade;
        clashChevron(g, b.x + Math.cos(b.ang) * d, b.y + Math.sin(b.ang) * d, 26 * o.sc, b.ang);
        g.stroke();
      }
    },
  };

  // One scratch object for the per-frame draw parameters (no allocation per frame).
  const clashDrawOpts = { x: 0, y: 0, ang: 0, share: 0.5, u: 0, now: 0, amp: 1, k: 1, col: "#ffffff", alt: "#ffffff", hi: "#ffffff", spin: 1, rot: 0, tier: 0, a: 0, sc: 1, wx: 0, wy: 0 };

  function drawClashPush(g, f, ang, share, u, now, hi) {
    const look = clashFx;
    const T = CLASH_TIER[look.tier];
    const o = clashDrawOpts;
    o.x = f.x;
    o.y = f.y;
    o.ang = ang;
    o.share = share;
    o.u = u;
    o.now = now;
    // Bigger for the side holding more of the bar, a little bigger as the push builds.
    o.amp = T.size * (0.78 + 0.5 * share) * (0.86 + 0.14 * u);
    o.k = T.size;
    o.col = f.color;
    o.alt = clashAltColor(f);
    o.hi = hi;
    o.spin = look.spin * (f.slot % 2 ? -1 : 1);
    o.rot = look.rot + f.slot * 1.3;
    o.tier = look.tier;
    g.save();
    (CLASH_PUSH[f.id] || CLASH_PUSH.generic)(g, o);
    g.restore();
  }

  // Starts the winner's Guard Break signature. Called by fxMoment("guardBreak"), which
  // stepClash fires right after it settles cl.resolvedWinner. Returns the winner.
  function startClashSignature(x, y) {
    const cl = state.clash;
    if (cl.resolvedWinner !== 0 && cl.resolvedWinner !== 1) return null;
    const w = state.fighters[cl.resolvedWinner === 0 ? cl.p1Idx : cl.p2Idx];
    const l = state.fighters[cl.resolvedWinner === 0 ? cl.p2Idx : cl.p1Idx];
    if (!w || !l) return null;
    if (clashFx.order !== state.clashes) primeClashFx();
    const dir = cl.resolvedWinner === 0 ? 1 : -1;
    const seeds = [];
    for (let i = 0; i < 12; i++) seeds.push(Math.random());
    clashFx.brk = {
      id: w.id,
      col: w.color,
      alt: clashAltColor(w),
      x,
      y,
      ang: Math.atan2(dir * Math.sin(cl.axisAng), dir * Math.cos(cl.axisAng)),
      lx: l.x, // where the loser was struck (it is launched from here)
      ly: l.y,
      wSlot: w.slot,
      tier: clashFx.tier,
      spin: clashFx.spin,
      rot: clashFx.rot,
      seeds,
      age: 0,
      dur: CLASH_TIER[clashFx.tier].sig,
    };
    return w;
  }

  function drawClashSignature(g, useGlow, isLight) {
    const b = clashFx.brk;
    if (!b) return;
    const w = state.fighters[b.wSlot];
    const o = clashDrawOpts;
    o.a = clamp(b.age / b.dur, 0, 1);
    o.sc = CLASH_TIER[b.tier].size;
    o.col = b.col;
    o.alt = b.alt;
    o.hi = isLight && !useGlow ? "#0f172a" : "#ffffff";
    o.spin = b.spin;
    o.rot = b.rot;
    o.tier = b.tier;
    o.now = animNow();
    o.wx = w ? w.x : b.x;
    o.wy = w ? w.y : b.y;
    g.save();
    if (useGlow) g.globalCompositeOperation = "lighter";
    (CLASH_SIG[b.id] || CLASH_SIG.generic)(g, b, o);
    g.restore();
  }

  function drawBladeStormClash(g, cl, p1, p2, now, useGlow, isLight) {
    if (!p1 || !p2) return;
    const lockX = (p1.x + p2.x) * 0.5;
    const lockY = (p1.y + p2.y) * 0.5;
    const perp = cl.axisAng + Math.PI * 0.5;
    const isAct1 = cl.timer < 0.35;
    // The look of this clash (tier, variation); planned at clashStart, or here if missed.
    if (clashFx.order !== state.clashes) primeClashFx();
    const T = CLASH_TIER[clashFx.tier];

    g.save();
    if (useGlow) g.globalCompositeOperation = "lighter";

    if (isAct1) {
      // Act 1: Magnetic convergence tethers + contracting target lock ring
      const p = clamp(cl.timer / 0.35, 0, 1);
      const pullR = lerp(115, 24, easeOutCubic(p)) * T.size;
      g.strokeStyle = "#fde047";
      g.globalAlpha = 0.3 + 0.65 * p;
      g.lineWidth = 2 + 2.5 * p;
      g.beginPath();
      g.arc(cl.midX, cl.midY, pullR, 0, TWO_PI);
      g.stroke();

      for (const f of [p1, p2]) {
        g.strokeStyle = f.color;
        g.globalAlpha = 0.75;
        g.lineWidth = 3.2;
        g.beginPath();
        g.moveTo(f.x, f.y);
        g.lineTo(cl.midX, cl.midY);
        g.stroke();
        g.strokeStyle = "#ffffff";
        g.lineWidth = 1.3;
        g.stroke();
      }
      g.restore();
      return;
    }

    // Act 2: Escalating Blade Storm & Tug-of-War Pressure Domes
    const u = clamp((cl.timer - 0.35) / 1.50, 0, 1);
    const balFrac = clamp(0.5 + cl.balance * 0.46, 0.08, 0.92);
    const p1Leads = cl.balance >= 0;
    const decisive = Math.abs(cl.balance) >= 0.08;
    const leadCol = decisive ? (p1Leads ? p1.color : p2.color) : "#fde047";

    // Each side pushes into the seam with its own element (CLASH_PUSH), sized by its
    // share of the bar, so the art leans exactly when and as far as the bar does.
    const hi = isLight && !useGlow ? "#0f172a" : "#ffffff";
    drawClashPush(g, p1, cl.axisAng, balFrac, u, now, hi);
    drawClashPush(g, p2, cl.axisAng + Math.PI, 1 - balFrac, u, now, hi);

    // Split tug-of-war perimeter ring biased cleanly by winner share
    const splitAng = cl.axisAng + (balFrac - 0.5) * Math.PI * 1.5;
    g.lineWidth = 4.6;
    g.globalAlpha = p1Leads || !decisive ? 0.88 : 0.38;
    g.strokeStyle = p1.color;
    g.beginPath();
    g.arc(lockX, lockY, 66 + 10 * u, cl.axisAng - Math.PI * 0.5, splitAng);
    g.stroke();
    g.globalAlpha = !p1Leads || !decisive ? 0.88 : 0.38;
    g.strokeStyle = p2.color;
    g.beginPath();
    g.arc(lockX, lockY, 66 + 10 * u, splitAng, cl.axisAng + Math.PI * 1.5);
    g.stroke();

    // Multi-layered sweeping crescent blade-storm arcs (more of them in bigger clashes)
    const bladeCount = 3 + clashFx.tier;
    for (let k = 0; k < bladeCount; k++) {
      const dir = k % 2 === 0 ? 1 : -1;
      const rad = 28 + k * 9.5 + Math.sin(now * 0.04 + k) * 4;
      const ang = now * (0.011 + k * 0.0025) * dir + k * 1.25;
      const span = 0.7 + 0.55 * u;
      g.strokeStyle = k === 0 ? "#ffffff" : k === 4 && decisive ? leadCol : k % 2 === 0 ? p1.color : p2.color;
      g.globalAlpha = 0.42 + 0.36 * u;
      g.lineWidth = k === 0 ? 3.5 : 5.5 + 2.5 * u;
      g.lineCap = "round";
      g.beginPath();
      g.arc(lockX, lockY, rad, ang, ang + span);
      g.stroke();
    }

    // Crackling lightning bolts bridging P1 <-> P2 + pre-break flares tinted by leader
    g.globalAlpha = 0.88;
    for (let b = 0; b < 3; b++) {
      g.strokeStyle = b === 0 ? leadCol : b === 1 ? "#fde047" : "#ffffff";
      g.lineWidth = b === 0 ? 3.2 : 1.6;
      g.beginPath();
      g.moveTo(p1.x, p1.y);
      for (let st = 1; st <= 4; st++) {
        const f = st / 5;
        const j = Math.sin(now * 0.075 + st * 2.3 + b * 1.9) * (12 + 9 * u);
        g.lineTo(lerp(p1.x, p2.x, f) + Math.cos(perp) * j, lerp(p1.y, p2.y, f) + Math.sin(perp) * j);
      }
      g.lineTo(p2.x, p2.y);
      g.stroke();
    }

    if (u > 0.68) {
      const surge = (u - 0.68) / 0.32;
      g.globalAlpha = 0.55 + 0.4 * surge;
      for (let s = 0; s < 4; s++) {
        const sa = now * 0.02 + s * (Math.PI * 0.5);
        const sLen = 48 + 38 * surge + Math.sin(now * 0.09 + s) * 12;
        g.strokeStyle = s % 2 === 0 ? leadCol : "#ffffff";
        g.lineWidth = 2.4;
        g.beginPath();
        g.moveTo(lockX, lockY);
        g.lineTo(lockX + Math.cos(sa) * sLen * 0.55 + Math.sin(sa) * 7, lockY + Math.sin(sa) * sLen * 0.55 - Math.cos(sa) * 7);
        g.lineTo(lockX + Math.cos(sa) * sLen, lockY + Math.sin(sa) * sLen);
        g.stroke();
      }
    }

    // Anime 4-point star flare core at lock midpoint (aura shifts to dominant fighter)
    const flare = (15 + 11 * u + Math.sin(now * 0.075) * 5) * T.size;
    const starR = flare * (1.7 + 0.5 * u);
    g.save();
    g.translate(lockX, lockY);
    g.rotate(perp);
    g.globalAlpha = 0.94;
    g.fillStyle = decisive ? leadCol : "#fde047";
    g.beginPath();
    for (let p = 0; p < 8; p++) {
      const a = (p * Math.PI) / 4;
      const rr = p % 2 === 0 ? starR : flare * 0.55;
      if (p === 0) g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    g.closePath();
    g.fill();

    g.beginPath();
    g.arc(0, 0, flare, 0, TWO_PI);
    g.fillStyle = "#ffffff";
    g.fill();
    g.lineWidth = 3.2;
    g.strokeStyle = isLight && !useGlow ? "#0f172a" : leadCol;
    g.stroke();
    g.restore();

    g.restore();
  }

  // Clear Clash HUD panel showing who is winning, live % share, 50% center notch & surge bar.
  function drawClashHud(g, cl, cp1, cp2, W, H) {
    if (!cp1 || !cp2) return;
    const lockX = (cp1.x + cp2.x) * 0.5;
    const lockY = (cp1.y + cp2.y) * 0.5;
    const tagX = clamp(lockX, WALL_PAD + 118, W - WALL_PAD - 118);
    const tagY = clamp(lockY > 185 ? lockY - 108 : lockY + 108, WALL_PAD + 34, H - WALL_PAD - 34);

    const isAct1 = cl.timer < 0.35;
    const u = isAct1 ? 0 : clamp((cl.timer - 0.35) / 1.50, 0, 1);
    const bal = isAct1 ? 0.5 : clamp(0.5 + cl.balance * 0.46, 0.08, 0.92);
    const p1Pct = Math.round(bal * 100);
    const p2Pct = 100 - p1Pct;
    const even = isAct1 || Math.abs(cl.balance) < 0.06;
    const p1Leads = cl.balance >= 0;
    const leader = p1Leads ? cp1 : cp2;
    const accentCol = even ? "#fde047" : leader.color;

    let statusText = "⚡ CLASH ENGAGED";
    if (!isAct1) {
      if (even) statusText = "⚡ BLADE STORM • EVEN";
      else if (u > 0.56 && Math.abs(cl.balance) >= 0.24) statusText = `⚡ ${leader.name} OVERPOWERING!`;
      else statusText = p1Leads ? `◀ ${leader.name} LEADING` : `${leader.name} LEADING ▶`;
    }

    const panelW = 220;
    const panelH = 44;
    const barW = 200;
    const barH = 9;
    const barX = -barW * 0.5;
    const barY = 8;
    const splitW = barW * bal;

    g.save();
    g.translate(tagX, tagY);

    // Backing panel
    g.fillStyle = "rgba(6, 10, 22, 0.94)";
    g.fillRect(-panelW * 0.5, -24, panelW, panelH);
    g.strokeStyle = accentCol;
    g.lineWidth = 1.6;
    g.strokeRect(-panelW * 0.5, -24, panelW, panelH);

    // Status headline
    g.fillStyle = accentCol;
    g.font = "900 10px 'Segoe UI', sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(statusText, 0, -14.5);

    // Fighter names & live percentage share
    g.font = "900 9.5px 'Segoe UI', sans-serif";
    g.textAlign = "left";
    g.globalAlpha = even || p1Leads ? 1 : 0.55;
    g.fillStyle = cp1.color;
    g.fillText(`${cp1.name} ${p1Pct}%`, barX, -2.5);

    g.textAlign = "right";
    g.globalAlpha = even || !p1Leads ? 1 : 0.55;
    g.fillStyle = cp2.color;
    g.fillText(`${p2Pct}% ${cp2.name}`, barX + barW, -2.5);
    g.globalAlpha = 1;

    // Split Tug-of-War meter bar
    g.fillStyle = "#020617";
    g.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);

    // Left (P1) fill
    g.globalAlpha = even || p1Leads ? 1 : 0.36;
    g.fillStyle = cp1.color;
    g.fillRect(barX, barY, splitW, barH);
    if (p1Leads && !even) {
      g.fillStyle = "rgba(255, 255, 255, 0.35)";
      g.fillRect(barX, barY, splitW, 2.5);
    }

    // Right (P2) fill
    g.globalAlpha = even || !p1Leads ? 1 : 0.36;
    g.fillStyle = cp2.color;
    g.fillRect(barX + splitW, barY, barW - splitW, barH);
    if (!p1Leads && !even) {
      g.fillStyle = "rgba(255, 255, 255, 0.35)";
      g.fillRect(barX + splitW, barY, barW - splitW, 2.5);
    }
    g.globalAlpha = 1;

    // Fixed 50% center benchmark notches (top & bottom)
    g.fillStyle = "#fde047";
    g.fillRect(-1, barY - 2, 2, 3);
    g.fillRect(-1, barY + barH - 1, 2, 3);

    // Moving clash divider needle
    const curX = barX + splitW;
    g.fillStyle = "#ffffff";
    g.fillRect(curX - 1.5, barY - 2.5, 3, barH + 5);

    // Cause chips (clashCauseChips): on each fighter's half of the panel, on the panel's
    // far side from the cores. They pop in with the convergence and fade early in the push.
    const chipFade = clamp((1.1 - cl.timer) / 0.25, 0, 1);
    if (chipFade > 0 && clashFx.order === state.clashes) {
      const chipH = 15;
      const rows = Math.max(clashFx.chips[0].length, clashFx.chips[1].length);
      const roomUp = tagY - 24 - rows * (chipH + 3) > WALL_PAD + 4;
      const roomDown = tagY + 20 + rows * (chipH + 3) < H - WALL_PAD - 4;
      const up = tagY < lockY ? roomUp || !roomDown : !roomDown && roomUp;
      g.font = "900 10px 'Segoe UI', sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      for (let side = 0; side < 2; side++) {
        const col = side === 0 ? cp1.color : cp2.color;
        clashFx.chips[side].forEach((chip, i) => {
          const pop = clamp((cl.timer - 0.03 - (i * 2 + side) * 0.05) / 0.1, 0, 1);
          if (pop <= 0) return;
          const cw = g.measureText(chip.text).width + 12;
          const cx = side === 0 ? barX + cw / 2 : barX + barW - cw / 2;
          const cy = up ? -24 - 3 - chipH / 2 - i * (chipH + 3) : 20 + 3 + chipH / 2 + i * (chipH + 3);
          const s = 0.6 + 0.4 * easeOutBack(pop);
          g.save();
          g.translate(cx, cy);
          g.scale(s, s);
          g.globalAlpha = chipFade * Math.min(1, pop * 2);
          g.fillStyle = "rgba(6, 10, 22, 0.94)";
          g.fillRect(-cw / 2, -chipH / 2, cw, chipH);
          g.strokeStyle = col;
          g.lineWidth = 1.4;
          g.strokeRect(-cw / 2, -chipH / 2, cw, chipH);
          g.fillStyle = col;
          g.fillText(chip.text, 0, 0.5);
          g.restore();
        });
      }
    }

    g.restore();
  }

  function render() {
    const W = ARENA_SIZE;
    const H = ARENA_SIZE;
    const cx = W / 2;
    const cy = H / 2;
    const now = animNow();
    const isLight = !state.darkTheme;
    const isImpactFrame = state.impactFrameTimer > 0;
    const useGlow = !isLight || isImpactFrame;
    const desktopMode = !reelFxOn();
    const nova = arenaSkin() === "s2";
    if (nova !== bodySkinS2) {
      bodySkinS2 = nova;
      document.body.classList.toggle("skin-s2", nova);
    }

    ctx.save();
    if (typeof ctx.setTransform === "function") ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    // High-Contrast Dark Impact Frame (60fps video compression safe!) vs Normal Arena
    const floor = floorLayers(isLight, nova ? "s2" : "classic");
    if (isImpactFrame) {
      ctx.fillStyle = "#020206";
      ctx.fillRect(0, 0, W, H);
    } else {
      ctx.drawImage(floor.bg, 0, 0, W, H);
    }

    // Sakuga Camera: KO Focus Zoom, Climax Focus Snap, Tilt & Dynamic Midpoint Zoom
    const cam = getArenaCamera();
    if (cam.zoom > 1.001 || Math.abs(cam.tilt) > 0.0005) {
      ctx.translate(cx, cy);
      if (Math.abs(cam.tilt) > 0.0005) ctx.rotate(cam.tilt);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.camX, -cam.camY);
    }
    if (desktopMode) {
      const pu = arenaFx.punch;
      const pl = fxLeft(pu, now);
      const pz = 1 + pu.amt * pl * pl;
      if (pz > 1.0005) {
        ctx.translate(pu.x, pu.y);
        ctx.scale(pz, pz);
        ctx.translate(-pu.x, -pu.y);
      }
    }

    // shakeTime only decays in updateVisuals, which does not run while paused,
    // so a pause mid-shake used to jitter forever.
    if (state.shakeTime > 0 && !state.paused) {
      ctx.translate((Math.random() - 0.5) * state.shakeIntensity * 1.8, (Math.random() - 0.5) * state.shakeIntensity * 1.8);
    }

    if (!isImpactFrame) {
      // Subtle Arena Blueprint Dot Grid + Center Ring (cached image) + Awakened Domain Overlay + Persistent Battle Scars
      ctx.drawImage(floor.grid, 0, 0, W, H);
      if (nova) drawNovaAmbient(ctx, now);

      if (state.domain.active) {
        if (state.domain.clash) {
          renderDomainHalf(state.domain.p1Id, 0, W * 0.5, H, isLight);
          renderDomainHalf(state.domain.p2Id, W * 0.5, W * 0.5, H, isLight);
          drawDomainClashSeam(ctx, W, H, state.fighters[state.domain.owner1] || state.fighters[0], state.fighters[state.domain.owner2] || state.fighters[1]);
        } else {
          renderDomainHalf(state.domain.p1Id || state.domain.p2Id, 0, W, H, isLight);
        }
      }
      ctx.save();
      ctx.globalAlpha = isLight ? 0.58 : 0.78;
      ctx.drawImage(scarCanvas, 0, 0);
      ctx.restore();
      drawImpactFloor(ctx, isLight, useGlow);
    } else {
      // High-Contrast Anime Black Flash Frame: Crimson Distortion + Multi-Fork Lightning!
      const seed0 = state.impactBoltSeeds[0];
      const bx = seed0 ? seed0.cx : cx;
      const by = seed0 ? seed0.cy : cy;
      ctx.save();
      const bGrad = ctx.createRadialGradient(bx, by, 8, bx, by, 230);
      bGrad.addColorStop(0, "rgba(239, 68, 68, 0.42)");
      bGrad.addColorStop(0.35, "rgba(127, 29, 29, 0.25)");
      bGrad.addColorStop(1, "rgba(2, 2, 6, 0)");
      ctx.fillStyle = bGrad;
      ctx.fillRect(0, 0, W, H);

      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(bx, by, 42 + (0.105 - state.impactFrameTimer) * 520, 0, TWO_PI);
      ctx.stroke();

      for (let idx = 0; idx < state.impactBoltSeeds.length; idx++) {
        const b = state.impactBoltSeeds[idx];
        const isRed = state.paused ? idx % 2 === 0 : Math.random() < 0.55;
        ctx.strokeStyle = isRed ? "#ef4444" : "#ffffff";
        ctx.lineWidth = isRed ? 4.2 : 2.6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(b.cx, b.cy);
        let lx = b.cx; let ly = b.cy;
        for (let s = 1; s <= 5; s++) {
          const jag = (s % 2 === 0 ? 1 : -1) * (14 + (idx % 3) * 5);
          lx = b.cx + Math.cos(b.ang) * (b.len * s * 0.22) - Math.sin(b.ang) * jag;
          ly = b.cy + Math.sin(b.ang) * (b.len * s * 0.22) + Math.cos(b.ang) * jag;
          ctx.lineTo(lx, ly);
          if (s === 3) {
            const forkAng = b.ang + (idx % 2 === 0 ? 0.42 : -0.42);
            ctx.moveTo(lx, ly);
            ctx.lineTo(lx + Math.cos(forkAng) * 34, ly + Math.sin(forkAng) * 34);
            ctx.moveTo(lx, ly);
          }
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // Void Wells (Animated Gravitational Vortex)
    for (const w of state.wells) {
      drawVoidWell(ctx, w, now);
    }
    if (state.ult.active) drawUltFloor(ctx, now);

    // Map 2: Pinball Reactor Pillars
    for (const bmp of state.bumpers) {
      ctx.save();
      if (bmp.flash > 0 && useGlow) {
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = "rgba(253, 224, 71, 0.35)";
        ctx.beginPath();
        ctx.arc(bmp.x, bmp.y, bmp.r * 1.9, 0, TWO_PI);
        ctx.fill();
        ctx.globalCompositeOperation = "source-over";
      }
      ctx.beginPath();
      ctx.arc(bmp.x, bmp.y, bmp.r, 0, TWO_PI);
      ctx.fillStyle = bmp.flash > 0 ? "#fde047" : isLight ? "#f1f5f9" : "#1e293b";
      ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = bmp.flash > 0 ? "#ffffff" : "#38bdf8";
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bmp.x, bmp.y, bmp.r * 0.45, 0, TWO_PI);
      ctx.fillStyle = "#38bdf8";
      ctx.fill();
      ctx.restore();
    }

    // Map 3: Overcharge Core Crystal
    if (state.crystal) {
      const cr = state.crystal;
      ctx.save();
      ctx.translate(cr.x, cr.y);
      if (cr.active) {
        if (useGlow) {
          const cg = ctx.createRadialGradient(0, 0, 4, 0, 0, cr.r * 2.1);
          cg.addColorStop(0, cr.hp <= 1 ? "rgba(253, 224, 71, 0.35)" : "rgba(56, 189, 248, 0.30)");
          cg.addColorStop(1, "rgba(56, 189, 248, 0)");
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.arc(0, 0, cr.r * 2.1, 0, TWO_PI);
          ctx.fill();
        }
        ctx.rotate(now * 0.0014);
        ctx.beginPath();
        for (let s = 0; s < 4; s++) {
          const ang = (s * Math.PI) / 2;
          const rx = Math.cos(ang) * cr.r;
          const ry = Math.sin(ang) * cr.r;
          if (s === 0) ctx.moveTo(rx, ry); else ctx.lineTo(rx, ry);
        }
        ctx.closePath();
        ctx.fillStyle = cr.flash > 0 ? "#ffffff" : "#0ea5e9";
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = cr.hp <= 1 ? "#fde047" : "#bae6fd";
        ctx.stroke();
        ctx.rotate(-now * 0.0014);
        ctx.fillStyle = "#ffffff";
        ctx.font = "900 10px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(`${cr.hp}/${cr.maxHp}`, 0, 0);
      } else {
        ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, cr.r * 0.8, 0, TWO_PI);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Orbs & Overclock Relic
    for (const o of state.orbs) {
      const rr = o.r + Math.sin(o.pulse) * 2;
      ctx.save();
      if (useGlow) {
        const og = ctx.createRadialGradient(o.x, o.y, 2, o.x, o.y, rr * 2.1);
        og.addColorStop(0, `rgba(${hexToRgb(o.color).join(",")}, 0.34)`);
        og.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = og;
        ctx.beginPath();
        ctx.arc(o.x, o.y, rr * 2.1, 0, TWO_PI);
        ctx.fill();
      }
      if (o.kind === "relic") {
        ctx.beginPath();
        ctx.arc(o.x, o.y, rr + 5, 0, TWO_PI);
        ctx.strokeStyle = "#fde047";
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.lineDashOffset = -now * 0.04;
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.beginPath();
      ctx.arc(o.x, o.y, rr, 0, TWO_PI);
      ctx.fillStyle = isLight ? "#ffffff" : "#0f172a";
      ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = o.color;
      ctx.stroke();
      if (o.kind === "relic") {
        ctx.fillStyle = "#fde047";
        ctx.beginPath();
        ctx.moveTo(o.x, o.y - 7);
        ctx.lineTo(o.x + 7, o.y);
        ctx.lineTo(o.x, o.y + 7);
        ctx.lineTo(o.x - 7, o.y);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = o.color;
      ctx.font = "900 9.5px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(o.label, o.x, o.y + rr + 11);
      ctx.restore();
    }

    // In-Place Blade Storm Clash! (Magnetic Convergence, Pressure Domes, Blade Storm & Star Flare)
    if (state.clash.active) {
      drawBladeStormClash(ctx, state.clash, state.fighters[state.clash.p1Idx] || state.fighters[0], state.fighters[state.clash.p2Idx] || state.fighters[1], now, useGlow, isLight);
    }

    // Ripples & Double-Ring Shockwaves & Beams
    for (const rp of state.ripples) {
      ctx.save();
      ctx.globalAlpha = clamp(rp.life / rp.maxLife, 0, 1) * 0.78;
      ctx.strokeStyle = rp.color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    }
    for (const sw of state.shockwaves) {
      const a = clamp(sw.life / sw.maxLife, 0, 1);
      ctx.save();
      if (useGlow) ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = a * 0.9;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 2 + 4.5 * a;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, TWO_PI);
      ctx.stroke();

      ctx.globalAlpha = a * 0.55;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, Math.max(4, sw.r * 0.84), 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    }
    for (const bm of state.beams) {
      drawBeamVfx(ctx, bm, useGlow);
    }

    // Afterimage Echoes (full weapon + core silhouette!)
    if (state.afterimages.length > 0) {
      ctx.save();
      if (useGlow) ctx.globalCompositeOperation = "lighter";
      for (const ag of state.afterimages) {
        drawAfterimageGhost(ctx, ag, isLight && !isImpactFrame);
      }
      ctx.restore();
    }

    // Tapered Dual-Layer Aura Ribbons + Dash Speed Wake + Fighters
    for (const f of state.fighters) {
      if (!f.alive) continue;
      if (f.trail.length > 1) {
        const rgb = f.overdriveTimer > 0 ? "253, 224, 71" : f.rgb.join(", ");
        ctx.save();
        if (useGlow) ctx.globalCompositeOperation = "lighter";
        ctx.lineCap = "round";
        for (let i = 1; i < f.trail.length; i++) {
          const frac = i / (f.trail.length - 1);
          const p0 = f.trail[i - 1];
          const p1 = f.trail[i];
          ctx.strokeStyle = `rgba(${rgb}, ${(0.44 * frac * frac).toFixed(3)})`;
          ctx.lineWidth = 2 + (f.radius * 0.48) * frac;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
          if (f.moveState === "dash" || f.overdriveTimer > 0) {
            ctx.strokeStyle = `rgba(255, 255, 255, ${(0.34 * frac * frac).toFixed(3)})`;
            ctx.lineWidth = 1 + 3.5 * frac;
            ctx.stroke();
          }
        }
        ctx.restore();
      }
      // Directional Dash Speed Wake Chevrons
      if (f.moveState === "dash" && f.dashAngle !== undefined) {
        ctx.save();
        if (useGlow) ctx.globalCompositeOperation = "lighter";
        ctx.translate(f.x, f.y);
        ctx.rotate(f.dashAngle);
        ctx.strokeStyle = f.color;
        ctx.lineWidth = 2.4;
        ctx.lineCap = "round";
        for (let c = 0; c < 2; c++) {
          const off = -f.radius - 10 - c * 11;
          ctx.globalAlpha = 0.55 - c * 0.22;
          ctx.beginPath();
          ctx.moveTo(off - 9, -11 + c * 2);
          ctx.lineTo(off, 0);
          ctx.lineTo(off - 9, 11 - c * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (isImpactFrame) {
        drawAfterimageGhost(ctx, { ...f, x: f.x - 5, y: f.y - 2, color: "#38bdf8", alpha: 0.48, life: 1, maxLife: 1 }, false);
        drawAfterimageGhost(ctx, { ...f, x: f.x + 5, y: f.y + 2, color: "#f43f5e", alpha: 0.48, life: 1, maxLife: 1 }, false);
      }
      // AETHER's iris keeps its eye on the nearest alive opponent (render-only field).
      const foe = nearestEnemy(f);
      if (foe) f.lookAng = Math.atan2(foe.y - f.y, foe.x - f.x);
      const fxKind = coreIndicator(f);
      drawCoreUnderFx(ctx, f, isLight && !isImpactFrame);
      drawCoreFighter(ctx, f, isLight && !isImpactFrame, {
        // The CLASH READY / charging ring replaces the dashed overcharge halo.
        noChargeHalo: fxKind === "clash" || fxKind === "charge",
        // One parry from Black Flash: the motion arc turns red as a tease.
        arcCol: blackFlashPrimed() ? "#ef4444" : null,
      });
      drawSkillPips(ctx, f, fxKind === "skill");
      drawLethalLock(ctx, f, state.fighters.indexOf(f), isLight && !isImpactFrame);
      drawCoreFx(ctx, f, fxKind, isLight && !isImpactFrame);
      drawSeason3Marks(ctx, f, now, fxKind);

      // Fighter Name + HP Label cleanly outlined beneath Core
      ctx.save();
      ctx.font = state.fighters.length >= 7 ? "900 9.5px 'Segoe UI', sans-serif" : "900 11px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.lineJoin = "round";
      ctx.lineWidth = 3;
      ctx.strokeStyle = isLight && !isImpactFrame ? "rgba(255,255,255,0.92)" : "rgba(7,11,20,0.90)";
      const nameTxt = f.id === "zenith" ? `${f.name} LV${f.zenLevel} · ${Math.ceil(f.hp)}` : `${f.name} · ${Math.ceil(f.hp)}`;
      ctx.strokeText(nameTxt, f.x, f.y + f.radius + 17);
      ctx.fillStyle = isImpactFrame || !isLight ? "#f8fafc" : "#0f172a";
      ctx.fillText(nameTxt, f.x, f.y + f.radius + 17);
      ctx.restore();
      if (f.wcDie) drawWildcardDice(ctx, f);
    }

    // Phase 3 AETHER Blue + Red Singularity Magnetic Attraction Arc
    for (const pr of state.projectiles) {
      if (pr.kind === "blue_orb" && pr.owner && pr.owner.phaseStage >= 3) {
        const red = state.projectiles.find((o) => o !== pr && o.owner === pr.owner && o.kind === "red_orb");
        if (red) {
          const dist = Math.hypot(red.x - pr.x, red.y - pr.y);
          if (dist < 280) {
            ctx.save();
            if (useGlow) ctx.globalCompositeOperation = "lighter";
            ctx.globalAlpha = clamp(1 - dist / 280, 0.25, 0.9);
            ctx.strokeStyle = "#c084fc";
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(pr.x, pr.y);
            const perpA = Math.atan2(red.y - pr.y, red.x - pr.x) + Math.PI * 0.5;
            for (let s = 1; s <= 3; s++) {
              const f = s / 4;
              const j = Math.sin(now * 0.05 + s * 2.5) * 9;
              ctx.lineTo(lerp(pr.x, red.x, f) + Math.cos(perpA) * j, lerp(pr.y, red.y, f) + Math.sin(perpA) * j);
            }
            ctx.lineTo(red.x, red.y);
            ctx.stroke();
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.restore();
          }
        }
      }
    }

    // Projectiles (Wind Slash Crescents, Polarity Orbs, Solar Flares)
    for (const pr of state.projectiles) {
      drawProjectile(ctx, pr, isLight, isImpactFrame);
      drawRallyMark(ctx, pr);
    }

    // Angled Razor Slashes
    for (const sl of state.slashes) {
      drawSlashVfx(ctx, sl, useGlow);
    }

    // Geometric Starbursts: rays built with plain trig and filled as two paths per burst
    // (coloured and white) instead of a save/rotate/fill/restore per ray.
    if (state.impacts.length) {
      ctx.save();
      if (useGlow) ctx.globalCompositeOperation = "lighter";
      for (const im of state.impacts) {
        const lr = clamp(im.life / im.maxLife, 0, 1);
        const t = 1 - lr;
        const rOut = im.radius * (0.52 + 0.78 * t);
        const rCore = Math.max(2.2, im.radius * 0.16 * lr);
        const w = 2.6 * lr;
        const r0 = rCore * 0.35;
        ctx.globalAlpha = Math.min(1, lr * 1.45);
        for (let pass = 0; pass < 2; pass++) {
          ctx.beginPath();
          for (let k = pass; k < im.rays; k += 2) {
            const ang = im.rot + (im.directional ? ((k / Math.max(1, im.rays - 1)) - 0.5) * 1.75 : (k * TWO_PI) / im.rays);
            const rLen = rOut * (k % 2 === 0 ? 1.0 : 0.72);
            const ca = Math.cos(ang);
            const sa = Math.sin(ang);
            ctx.moveTo(im.x + r0 * ca + w * sa, im.y + r0 * sa - w * ca);
            ctx.lineTo(im.x + rLen * ca, im.y + rLen * sa);
            ctx.lineTo(im.x + r0 * ca - w * sa, im.y + r0 * sa + w * ca);
            ctx.closePath();
          }
          ctx.fillStyle = pass === 0 ? im.color : "#ffffff";
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(im.x, im.y, rCore, 0, TWO_PI);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
      }
      ctx.restore();
    }

    // Shatter Cracks & Shards
    for (const cr of state.shatterCracks) {
      const a = clamp(cr.life / cr.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = cr.color;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      for (let i = 0; i < cr.count; i++) {
        const ang = cr.baseRot + (i * TWO_PI) / cr.count;
        ctx.moveTo(cr.x + Math.cos(ang) * 5, cr.y + Math.sin(ang) * 5);
        ctx.lineTo(cr.x + Math.cos(ang) * cr.r * (2 - a), cr.y + Math.sin(ang) * cr.r * (2 - a));
      }
      ctx.stroke();
      ctx.restore();
    }
    if (state.shatterShards.length) {
      ctx.save();
      if (useGlow) ctx.globalCompositeOperation = "lighter";
      for (const sh of state.shatterShards) {
        const lr = clamp(sh.life / sh.maxLife, 0, 1);
        ctx.save();
        ctx.globalAlpha = clamp(lr * 1.25, 0, 1);
        ctx.translate(sh.x, sh.y);
        ctx.rotate(sh.rot);
        ctx.fillStyle = sh.color;
        ctx.strokeStyle = isLight && sh.color === "#ffffff" ? "#0f172a" : sh.stroke;
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(sh.pts[0].x, sh.pts[0].y);
        for (let k = 1; k < sh.pts.length; k++) ctx.lineTo(sh.pts[k].x, sh.pts[k].y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // Streak Spark Needles & Particles: one save and one blend mode for the whole batch
    // (switching the blend mode per particle broke the GPU batching).
    if (state.particles.length) {
      ctx.save();
      if (useGlow) ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      for (const p of state.particles) {
        const a = clamp(p.life / p.maxLife, 0, 1);
        ctx.globalAlpha = a;
        if (p.streak) {
          const spd = Math.hypot(p.vx, p.vy);
          if (spd > 28) {
            const ux = p.vx / spd; const uy = p.vy / spd;
            const tail = Math.min(22, Math.max(7, spd * 0.052)) * a;
            ctx.strokeStyle = p.color;
            ctx.lineWidth = p.size;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x - ux * tail, p.y - uy * tail);
            ctx.stroke();
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = Math.max(1, p.size * 0.45);
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x - ux * tail * 0.45, p.y - uy * tail * 0.45);
            ctx.stroke();
            continue;
          }
        }
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }

    drawUltTop(ctx, now, useGlow);
    drawImpactTop(ctx, isLight, useGlow);

    // Guard Break signature of the clash winner: over the cores, under the numbers.
    if (clashFx.brk && !state.finished) drawClashSignature(ctx, useGlow, isLight);

    // Clean Pop-In Combat Numbers
    for (const t of state.texts) {
      const el = t.maxLife - t.life;
      const pop = el < 0.11 ? 0.65 + 0.45 * Math.sin((el / 0.11) * (Math.PI * 0.5)) : 1.0;
      const alpha = (t.life < 0.24 ? clamp(t.life / 0.24, 0, 1) : 1) * (t.alpha ?? 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(t.x, t.y);
      ctx.scale(pop, pop);
      ctx.font = `900 ${Math.round(13.5 * t.scale)}px 'Segoe UI', sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.lineWidth = 3.8;
      const isWhite = t.color === "#ffffff";
      ctx.strokeStyle = isLight && isWhite && !isImpactFrame ? "rgba(255,255,255,0.98)" : "rgba(7,11,20,0.94)";
      ctx.strokeText(t.text, 0, 0);
      ctx.fillStyle = isLight && isWhite && !isImpactFrame ? "#0f172a" : t.color;
      ctx.fillText(t.text, 0, 0);
      ctx.restore();
    }
    drawFxLabel(ctx, isLight && !isImpactFrame);

    // Blade Storm Clash Banner + Live Tug-of-War Power Bar rendered cleanly above Clash
    if (state.clash.active) {
      drawClashHud(ctx, state.clash, state.fighters[state.clash.p1Idx] || state.fighters[0], state.fighters[state.clash.p2Idx] || state.fighters[1], W, H);
    }

    // Shrinking Hazard Wall Boundary (rendered inside world transform when shrunk)
    const pad = state.wallInset;
    if (pad > WALL_PAD + 1) {
      ctx.save();
      ctx.strokeStyle = "#ef4444";
      ctx.lineWidth = 2.8;
      ctx.setLineDash([10, 6]);
      ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);
      ctx.restore();
    }
    drawWallStepBand(ctx, W, H);

    ctx.restore();

    // Screen-Space Outer Arena Bezel, Waktu Sengit Climax FX, Cinema Letterbox & Ring FX
    ctx.save();
    if (typeof ctx.setTransform === "function") ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const barH = clamp(state.cam.cinemaBars || 0, 0, 32);
    const spPulse = clamp(state.cam.sengitPulse || 0, 0, 1);

    ctx.save();
    ctx.beginPath();
    ctx.rect(WALL_PAD, WALL_PAD, W - WALL_PAD * 2, H - WALL_PAD * 2);
    ctx.clip();

    if (spPulse > 0.08 && !isImpactFrame && !state.intro.active) {
      const beat = 0.6 + 0.4 * Math.sin(now * 0.015);
      drawRadialSpeedLines(ctx, cx, cy, spPulse * 0.34 * beat, isLight ? "#0f172a" : state.clash.active ? "#fde047" : "#f43f5e", 520, 195, 70);
      if (useGlow) {
        const eGrad = ctx.createRadialGradient(cx, cy, W * 0.33, cx, cy, W * 0.62);
        const eCol = state.clash.active || state.finalShowdownTriggered ? "250, 204, 21" : "244, 63, 94";
        eGrad.addColorStop(0, `rgba(${eCol}, 0)`);
        eGrad.addColorStop(1, `rgba(${eCol}, ${(0.18 * spPulse * beat).toFixed(3)})`);
        ctx.fillStyle = eGrad;
        ctx.fillRect(WALL_PAD, WALL_PAD, W - WALL_PAD * 2, H - WALL_PAD * 2);
      }
    }

    if (desktopMode) {
      const sbLeft = fxLeft(arenaFx.speedBurst, now);
      let sStr = sbLeft * 0.72;
      let sCol = arenaFx.speedBurst.color;
      let sX = arenaFx.speedBurst.x;
      let sY = arenaFx.speedBurst.y;
      if (state.koPending) {
        const age = (state.koDuration || 2) - state.koTimer;
        const koStr = clamp(1 - age / 1.5, 0, 1);
        if (koStr > sStr) { sStr = koStr; sCol = "#ffffff"; sX = state.koFocus.x; sY = state.koFocus.y; }
      } else if (state.clash.active) {
        const u = clamp((state.clash.timer - 0.35) / 1.50, 0, 1);
        const clashStr = state.clash.timer < 0.35 ? 0.36 : 0.52 + 0.38 * u;
        if (clashStr > sStr) {
          const lead = state.fighters[state.clash.balance >= 0 ? state.clash.p1Idx : state.clash.p2Idx];
          sStr = clashStr;
          sCol = u > 0.68 && lead ? lead.color : "#ffffff";
          sX = state.clash.midX;
          sY = state.clash.midY;
        }
      }
      if (sStr > 0) {
        drawRadialSpeedLines(ctx, sX, sY, sStr, isLight && sCol === "#ffffff" ? "#0f172a" : sCol, 520, 130, 100);
      }
      stepKoLook(arenaFx, false);
      drawKoLook(ctx, arenaFx, now);
      drawFxRings(ctx, arenaFx, now, useGlow);
      drawFxFlashes(ctx, arenaFx, now, W, H, 140, 410, useGlow);
    }

    if (barH > 0.8) {
      const barAlpha = clamp((barH / 26) * 0.90, 0, 0.92);
      ctx.fillStyle = `rgba(2, 6, 23, ${barAlpha.toFixed(3)})`;
      ctx.fillRect(WALL_PAD, WALL_PAD, W - WALL_PAD * 2, barH);
      ctx.fillRect(WALL_PAD, H - WALL_PAD - barH, W - WALL_PAD * 2, barH);
      ctx.fillStyle = `rgba(253, 224, 71, ${(barAlpha * 0.38).toFixed(3)})`;
      ctx.fillRect(WALL_PAD, WALL_PAD + barH - 1.5, W - WALL_PAD * 2, 1.5);
      ctx.fillRect(WALL_PAD, H - WALL_PAD - barH, W - WALL_PAD * 2, 1.5);
    }
    ctx.restore();

    if (state.wallFlash > 0) {
      const wRgb = hexToRgb(state.wallFlashCol || "#38bdf8").join(",");
      ctx.save();
      if (useGlow) ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = `rgba(${wRgb}, ${(clamp(state.wallFlash * 2.2, 0, 0.55)).toFixed(3)})`;
      ctx.lineWidth = 5.5;
      ctx.strokeRect(WALL_PAD + 1, WALL_PAD + 1, W - WALL_PAD * 2 - 2, H - WALL_PAD * 2 - 2);
      ctx.restore();
    }

    if (nova) {
      drawNovaWalls(ctx, W, H, pad);
    } else {
      ctx.strokeStyle = state.wallFlash > 0.08 ? (state.wallFlashCol || "#38bdf8") : pad > WALL_PAD + 1 ? "#ef4444" : isLight ? "#0f172a" : "#38bdf8";
      ctx.lineWidth = 3.5;
      ctx.strokeRect(WALL_PAD, WALL_PAD, W - WALL_PAD * 2, H - WALL_PAD * 2);

      // Subtle Arena Corner Tech Brackets
      ctx.strokeStyle = state.wallFlash > 0.08 ? (state.wallFlashCol || "#38bdf8") : isLight ? "rgba(15,23,42,0.45)" : "rgba(148,163,184,0.45)";
      ctx.lineWidth = 2;
      const bLen = 14;
      const bIn = WALL_PAD + 7;
      const bOut = W - WALL_PAD - 7;
      ctx.beginPath();
      ctx.moveTo(bIn, bIn + bLen); ctx.lineTo(bIn, bIn); ctx.lineTo(bIn + bLen, bIn);
      ctx.moveTo(bOut - bLen, bIn); ctx.lineTo(bOut, bIn); ctx.lineTo(bOut, bIn + bLen);
      ctx.moveTo(bIn, bOut - bLen); ctx.lineTo(bIn, bOut); ctx.lineTo(bIn + bLen, bOut);
      ctx.moveTo(bOut - bLen, bOut); ctx.lineTo(bOut, bOut); ctx.lineTo(bOut, bOut - bLen);
      ctx.stroke();
    }

    // Tilted Corner Combo Streak Badges (comboCount >= 4)
    for (const f of state.fighters) {
      if (!f.alive || f.comboCount < 4) continue;
      ctx.save();
      const bx = f.slot % 2 === 0 ? 86 : W - 86;
      const by = Math.min(H - 60, 68 + Math.floor(f.slot / 2) * 26);
      ctx.translate(bx, by);
      ctx.rotate(f.slot % 2 === 0 ? -0.07 : 0.07);
      ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
      ctx.fillRect(-58, -11, 116, 22);
      ctx.strokeStyle = f.color;
      ctx.lineWidth = 1.8;
      ctx.strokeRect(-58, -11, 116, 22);
      ctx.fillStyle = "#fde047";
      ctx.font = "900 10.5px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`${f.comboCount} HIT COMBO!`, 0, 0);
      ctx.restore();
    }

    // Secret / Domain / Final Showdown Banner Drawn Inside Screen Space (visible in Clean HUD).
    // In 9:16 Clip mode the Reels compositor draws it larger in its callout slot instead.
    if (state.secretBanner && !state.clipMode) {
      const sb = state.secretBanner;
      const fade = clamp(sb.life / 0.35, 0, 1) * clamp((sb.maxLife - sb.life) / 0.12, 0, 1);
      ctx.globalAlpha = fade;
      ctx.fillStyle = "rgba(15, 23, 42, 0.94)";
      ctx.fillRect(cx - 190, 24, 380, 28);
      ctx.strokeStyle = sb.color;
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - 190, 24, 380, 28);
      ctx.fillStyle = "#fde047";
      ctx.font = "900 12px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(sb.text, cx, 38);
      ctx.globalAlpha = 1;
    }

    // Opening Face-Off (0.0-1.1s): Diagonal VS Split & Rivalry Subtitle
    if (state.intro.active) {
      const [ip1, ip2] = state.fighters;
      const prog = clamp(state.intro.timer / state.intro.duration, 0, 1);
      const fade = prog > 0.85 ? clamp((1 - prog) / 0.15, 0, 1) : clamp(prog / 0.15, 0, 1);
      // In 9:16 Clip mode (and while recording) the Reels frame carries the face-off:
      // skill cards fly out of the cores, so the arena gets only a light tint and no
      // centre plate, which used to cover half of both cores.
      const reelFaceOff = state.clipMode || recorderState.active;
      if (ip1 && ip2) {
        ctx.save();
        ctx.globalAlpha = fade;
        // Diagonal tint split
        ctx.fillStyle = isLight ? "rgba(15, 23, 42, 0.10)" : reelFaceOff ? "rgba(15, 23, 42, 0.12)" : "rgba(15, 23, 42, 0.42)";
        ctx.fillRect(WALL_PAD, WALL_PAD, W - WALL_PAD * 2, H - WALL_PAD * 2);

        // The cores are frozen until the dash, so give them a render-only heartbeat.
        const beat = (animNow() % 600) / 600;
        for (const f of state.fighters) {
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.radius + 6 + 16 * beat, 0, TWO_PI);
          ctx.strokeStyle = f.color;
          ctx.lineWidth = 3;
          ctx.globalAlpha = fade * 0.6 * (1 - beat);
          ctx.stroke();
        }
        ctx.globalAlpha = fade;

        // Diagonal Glowing Razor Divider
        ctx.strokeStyle = state.intro.rivalry ? state.intro.rivalry.color : "#fde047";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(WALL_PAD, H * 0.72);
        ctx.lineTo(W - WALL_PAD, H * 0.28);
        ctx.stroke();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // P1 vs P2 Face-Off Title Plates (+ each core's one-line rule), desktop view only
        if (!reelFaceOff) {
          const plateH = state.intro.rivalry ? 92 : 72;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = "rgba(15, 23, 42, 0.94)";
          ctx.fillRect(cx - 205, cy - 36, 410, plateH);
          ctx.strokeStyle = state.intro.rivalry ? "#fde047" : "#38bdf8";
          ctx.lineWidth = 2.2;
          ctx.strokeRect(cx - 205, cy - 36, 410, plateH);

          ctx.font = "900 20px 'Segoe UI', sans-serif";
          ctx.fillStyle = ip1.color;
          ctx.fillText(ip1.name, cx - 105, cy - 12);
          ctx.fillStyle = "#fde047";
          ctx.font = "900 15px 'Segoe UI', sans-serif";
          ctx.fillText("VS", cx, cy - 12);
          ctx.font = "900 20px 'Segoe UI', sans-serif";
          ctx.fillStyle = ip2.color;
          ctx.fillText(ip2.name, cx + 105, cy - 12);

          ctx.font = "800 9.5px 'Segoe UI', sans-serif";
          ctx.fillStyle = "#e2e8f0";
          ctx.fillText(kitRule(ip1.kit), cx - 105, cy + 12);
          ctx.fillText(kitRule(ip2.kit), cx + 105, cy + 12);

          if (state.intro.rivalry) {
            ctx.fillStyle = "#fde047";
            ctx.font = "900 11px 'Segoe UI', sans-serif";
            ctx.fillText(state.intro.rivalry.tag, cx, cy + 38);
          }
        }
        ctx.restore();
      }
    }
    ctx.restore();

    // Slow-Mo Victory Splash Banner (with Dramatic Finish Tag)
    if (state.koPending && state.wonSplash && state.wonSplash.elapsed >= state.wonSplash.delay) {
      const sp = state.wonSplash;
      const t = clamp((sp.elapsed - sp.delay) / 0.42, 0, 1);
      const scale = 0.75 + 0.25 * Math.sin(t * Math.PI * 0.5);
      const fadeOut = clamp(state.koTimer / 0.24, 0, 1);

      ctx.save();
      if (typeof ctx.setTransform === "function") ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.globalAlpha = clamp(t * 2.4, 0, 1) * fadeOut;
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);

      const boxW = Math.min(430, W - 54);
      ctx.fillStyle = "rgba(15, 23, 42, 0.95)";
      ctx.fillRect(-boxW / 2, -45, boxW, 90);
      ctx.lineWidth = 3;
      ctx.strokeStyle = sp.color;
      ctx.strokeRect(-boxW / 2, -45, boxW, 90);

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#fde047";
      ctx.font = "900 11.5px 'Segoe UI', sans-serif";
      ctx.fillText(formatFinishTag(state.lastHitSource), 0, -19);
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 26px 'Segoe UI', sans-serif";
      ctx.fillText(`${sp.winnerName} WINS!`, 0, 12);
      ctx.restore();
    }
  }

  // --- HUD & Setup UI ---
  // One name per skill: the face-off rule, the Reels skill card and the text that
  // pops when the skill fires all use kit.skillName, so the intro teaches the word
  // viewers will see again.
  function skillTitle(kit) {
    return String(kit.skillName || "").toUpperCase();
  }

  // What the skill pips count.
  function triggerLabel(kit) {
    switch (kit.id) {
      case "aether": return `${kit.threshold} BLOCKS`;
      case "crimson": return `${kit.threshold} HITS`;
      case "tempest": return `${kit.threshold} PARRIES`;
      case "abyss": return `${kit.threshold} HITS TAKEN`;
      case "solar": return `${kit.threshold} HEAT`;
      case "aegis": return `${kit.threshold} BLOCKED`;
      case "zenith": return `${kit.threshold} HITS`;
      case "wildcard": return `${kit.threshold} BOUNCES`;
      default: return "";
    }
  }

  function kitRule(kit) {
    const trigger = triggerLabel(kit);
    return trigger ? `${trigger} → ${skillTitle(kit)}` : skillTitle(kit);
  }

  // Marks a signature skill firing (skill card flash and ×N counter in the Reels HUD).
  function noteSkillFired(f) {
    f.skillFiredAt = state.elapsed;
    f.skillCount += 1;
    f.wallCharge = 0; // ruleset 3 wall-bounce skill counts from the last skill
    fxMoment("skill", { f });
  }

  // Progress toward the core's signature skill, drawn as pips on the core and in
  // the Reels HUD: { n pips, filled, ready (glowing), cooling (greyed out) }, or a
  // continuous fraction when the threshold is a damage amount (AEGIS).
  function skillMeter(f) {
    const k = f.kit;
    if (f.id === "tempest") return { n: k.threshold, filled: clamp(f.parryLocalStreak, 0, k.threshold), cooling: state.elapsed < f.galeReadyAt };
    if (f.id === "aegis") return { n: 0, frac: clamp(f.condCount / k.threshold, 0, 1) };
    if (f.id === "solar" && state.elapsed < f.thermalReadyAt) return { n: k.threshold, filled: 0, cooling: true };
    if (f.id === "abyss" && f.warpReady) return { n: k.threshold, filled: k.threshold, ready: true };
    return { n: k.threshold, filled: clamp(Math.floor(f.condCount), 0, k.threshold) };
  }

  // Pips around the inside rim of the core (between the nucleus and the edge).
  function drawSkillPips(g, f, almost = false) {
    const m = skillMeter(f);
    const r = f.radius;
    g.save();
    g.translate(f.x + (f.renderOffsetX || 0), f.y + (f.renderOffsetY || 0));
    g.scale(f.scaleX || 1, f.scaleY || 1); // squash with the core on hits
    const ringR = r * 0.82;
    if (almost && m.n > 0) {
      // SKILL READY: the last empty pip blinks in the core's colour (the one that fires it).
      const a = -Math.PI / 2 + (m.filled / m.n) * TWO_PI;
      const blink = 0.5 + 0.5 * Math.sin(animNow() * 0.019);
      g.beginPath();
      g.arc(Math.cos(a) * ringR, Math.sin(a) * ringR, (m.n > 5 ? 2.3 : 2.7) + 1.6 * blink, 0, TWO_PI);
      g.fillStyle = f.color;
      g.globalAlpha = 0.35 + 0.65 * blink;
      g.fill();
      g.globalAlpha = 1;
    }
    if (m.n === 0) {
      g.lineWidth = 3.2;
      g.lineCap = "round";
      g.strokeStyle = "rgba(15, 23, 42, 0.7)";
      g.beginPath();
      g.arc(0, 0, ringR, 0, TWO_PI);
      g.stroke();
      if (m.frac > 0) {
        g.strokeStyle = m.frac > 0.65 ? "#fde047" : "#ffffff";
        g.beginPath();
        g.arc(0, 0, ringR, -Math.PI / 2, -Math.PI / 2 + TWO_PI * m.frac);
        g.stroke();
      }
    } else {
      const pipR = m.n > 5 ? 2.3 : 2.7;
      for (let i = 0; i < m.n; i++) {
        const a = -Math.PI / 2 + (i / m.n) * TWO_PI;
        const on = i < m.filled;
        g.beginPath();
        g.arc(Math.cos(a) * ringR, Math.sin(a) * ringR, pipR, 0, TWO_PI);
        g.fillStyle = m.cooling ? "rgba(148, 163, 184, 0.35)" : on ? (m.ready ? "#fde047" : "#ffffff") : "rgba(15, 23, 42, 0.85)";
        g.fill();
        if (!on || m.cooling) {
          // Empty pips keep a light rim so the whole counter reads at a glance.
          g.lineWidth = 1;
          g.strokeStyle = "rgba(226, 232, 240, 0.6)";
          g.stroke();
        }
      }
    }
    g.restore();
  }

  function formatCondTracker(f) {
    if (f.id === "aether") return `Blk ${f.condCount}/${f.kit.threshold} · Heal ${f.phaseHealsUsed}/2`;
    if (f.id === "crimson") return `Clk ${f.condCount}/${f.kit.threshold} · +${Math.round(f.pierceBonus * 100)}% Prc`;
    if (f.id === "tempest") return `Parry ${f.parryLocalStreak}/${f.kit.threshold} · +${f.tempestSpeedStacks * 14}% Spd`;
    if (f.id === "abyss") return `Hit ${f.condCount}/${f.kit.threshold}${f.warpReady ? " · SIPHON!" : ""}`;
    if (f.id === "solar") return `Heat ${f.condCount}/${f.kit.threshold}`;
    if (f.id === "aegis") return `Abs ${Math.round(f.condCount)}/${f.kit.threshold} · Heal ${f.phaseHealsUsed}/2`;
    if (f.id === "zenith") return `Hit ${f.condCount}/${f.kit.threshold} · Lv ${f.zenLevel}/${f.kit.levelMax || 4}`;
    if (f.id === "wildcard") return `Bounce ${f.condCount}/${f.kit.threshold}${f.wcLoaded ? ` · x${f.kit.loadedMul || 2} READY` : ""}`;
    return "";
  }

  function buildScoreCards() {
    if (HEADLESS || !ui.duelCards || !ui.hpTugBar) return;
    ui.duelCards.innerHTML = "";
    const count = state.fighters.length;
    ui.duelCards.classList.toggle("is-multi", count > 2);
    ui.duelCards.classList.toggle("is-dense", count >= 7);
    state.hudNodes = [];

    state.fighters.forEach((f, idx) => {
      const card = document.createElement("div");
      card.className = `f-card ${state.pickedSide === idx ? "picked" : ""}`;
      card.style.setProperty("--f-color", f.color);
      card.innerHTML = `
        <div class="f-card-head">
          <div class="f-identity">
            <div class="f-emblem" style="color:${f.color}">${f.kit.iconSvg}</div>
            <div>
              <div class="f-name">${escapeHtml(f.name)}</div>
              <div class="f-role">${f.kit.title} · Phase <span class="f-stage">1</span></div>
            </div>
          </div>
          <div class="f-hp-readout">
            <div class="f-hp-big">${Math.ceil(f.hp)}</div>
            <div class="f-hp-max">/ ${f.maxHp} HP</div>
          </div>
        </div>
        <div class="f-phase-row">
          <div class="f-phase-pips"></div>
          <span class="f-phase-label">${f.phasesLeft}/${f.totalPhases} Phases</span>
        </div>
        <div class="f-hp-track">
          <div class="f-hp-trail" style="width:100%"></div>
          <div class="f-hp-fill" style="width:100%;background:${f.color}"></div>
        </div>
        <div class="f-tension-track" title="Tension / Force Clash Meter">
          <div class="f-tension-fill" style="width:0%"></div>
        </div>
        <div class="f-skill-line">${f.kit.skillShort}</div>
        <div class="f-secret-line"><span class="f-secret-tag">SECRET</span> ${f.kit.secretShort || f.kit.awakeDesc}</div>
        <div class="f-card-foot">
          <div class="f-foot-left">
            <span class="f-dmg">DMG: 0</span>
            <span class="f-scale-mini">${formatCondTracker(f)}</span>
          </div>
          <span class="f-buff-pill">0% TENS</span>
        </div>
      `;
      ui.duelCards.appendChild(card);
      const pipsEl = card.querySelector(".f-phase-pips");
      const pipEls = [];
      if (pipsEl) {
        for (let p = 0; p < f.totalPhases; p++) {
          const pip = document.createElement("span");
          pip.className = `phase-pip ${p >= f.phasesLeft ? "broken" : ""}`;
          pipsEl.appendChild(pip);
          pipEls.push(pip);
        }
      }
      state.hudNodes.push({
        card,
        stage: card.querySelector(".f-stage"),
        hpBig: card.querySelector(".f-hp-big"),
        hpMax: card.querySelector(".f-hp-max"),
        pips: pipsEl,
        pipEls,
        lastPhasesLeft: f.phasesLeft,
        phaseLabel: card.querySelector(".f-phase-label"),
        trail: card.querySelector(".f-hp-trail"),
        fill: card.querySelector(".f-hp-fill"),
        tens: card.querySelector(".f-tension-fill"),
        dmg: card.querySelector(".f-dmg"),
        scaleMini: card.querySelector(".f-scale-mini"),
        secretLine: card.querySelector(".f-secret-line"),
        buff: card.querySelector(".f-buff-pill"),
      });
    });

    ui.hpTugBar.innerHTML = "";
    state.tugNodes = state.fighters.map((f) => {
      const seg = document.createElement("div");
      seg.className = "tug-seg";
      seg.style.background = f.color;
      const pctEl = document.createElement("span");
      pctEl.className = "tug-pct";
      pctEl.textContent = "50%";
      seg.appendChild(pctEl);
      ui.hpTugBar.appendChild(seg);
      return { seg, pctEl };
    });
  }

  function updateHud() {
    if (HEADLESS) return;
    trackLeadSwing();
    if (!state.clipMode) {
      const totals = state.fighters.map(remainingHp);
      const sum = totals.reduce((a, b) => a + b, 0);
      state.tugNodes.forEach(({ seg, pctEl }, i) => {
        const pct = sum > 0 ? (totals[i] / sum) * 100 : 100 / Math.max(1, state.tugNodes.length);
        seg.classList.toggle("is-empty", pct <= 0);
        seg.style.width = `${pct}%`;
        const minPctLabel = state.fighters.length >= 7 ? 11 : state.fighters.length > 2 ? 12 : 14;
        if (pct >= minPctLabel) {
          pctEl.style.display = "";
          pctEl.textContent = `${Math.round(pct)}%`;
        } else {
          pctEl.style.display = "none";
        }
      });

      state.fighters.forEach((f, i) => {
        const n = state.hudNodes[i];
        if (!n) return;
        const pct = clamp((f.hp / f.maxHp) * 100, 0, 100);
        n.card.classList.toggle("dead", !f.alive);
        n.card.classList.toggle("overdrive", f.overdriveTimer > 0);
        n.card.classList.toggle("picked", state.pickedSide === i);
        if (n.secretLine) n.secretLine.classList.toggle("is-awake", f.phaseStage >= 3 || f.overdriveTimer > 0);
        n.stage.textContent = String(f.phaseStage);
        n.hpBig.textContent = f.alive ? Math.ceil(f.hp) : "KO";
        if (n.hpMax) n.hpMax.textContent = `/ ${f.maxHp} HP`;
        n.fill.style.width = `${pct}%`;
        n.trail.style.width = `${pct}%`;
        n.tens.style.width = `${clamp(f.tension, 0, 100)}%`;
        n.dmg.textContent = state.fighters.length > 2 ? `DMG: ${Math.round(f.damageDealt)} · KO ${f.kills || 0}` : `DMG: ${Math.round(f.damageDealt)}`;
        n.scaleMini.textContent = formatCondTracker(f);
        n.phaseLabel.textContent = `${f.phasesLeft}/${f.totalPhases} Phases`;

        // Toggle only changed .phase-pip classes (preserves CSS transition & avoids DOM thrashing!)
        if (n.pipEls && n.lastPhasesLeft !== f.phasesLeft) {
          n.lastPhasesLeft = f.phasesLeft;
          for (let p = 0; p < n.pipEls.length; p++) {
            n.pipEls[p].classList.toggle("broken", p >= f.phasesLeft);
          }
        }

        n.buff.className = `f-buff-pill ${f.overdriveTimer > 0 || f.overcharged ? "rage" : ""}`;
        if (!f.alive) n.buff.textContent = "KO";
        else if (f.overdriveTimer > 0) n.buff.textContent = `OVERDRIVE ${f.overdriveTimer.toFixed(1)}s`;
        else if (f.overcharged) n.buff.textContent = "CLASH READY!";
        else n.buff.textContent = `${Math.round(f.tension)}% TENS`;
      });
    }

    if (ui.predictPill) {
      const show = persistentStats.predictTotal > 0;
      ui.predictPill.classList.toggle("hidden", !show);
      if (show) ui.predictPill.textContent = `${persistentStats.predictWins}/${persistentStats.predictTotal} Picks`;
    }
  }

  function syncRoyaleControls() {
    const inRoyale = state.mode === "royale" || (state.mode === "custom" && (state.custom.fighterCount || 2) > 2);
    if (ui.royaleBar) ui.royaleBar.classList.toggle("hidden", state.mode !== "royale");
    if (ui.duelPickerBox) ui.duelPickerBox.classList.toggle("hidden", inRoyale);
    if (ui.royaleRosterBox) ui.royaleRosterBox.classList.toggle("hidden", !inRoyale);
    const titleEl = document.getElementById("readyTitle");
    if (titleEl) {
      titleEl.textContent = inRoyale
        ? `${state.fighters.length}P Free-For-All Battle Royale`
        : "1v1 Multi-Phase Force Duel";
    }
    if (ui.royaleSizeGroup) {
      ui.royaleSizeGroup.querySelectorAll(".seg-btn").forEach((b) => {
        b.classList.toggle("active", Number(b.dataset.count) === state.royaleCount);
      });
    }
    if (ui.royaleCountInput) ui.royaleCountInput.value = String(state.royaleCount);
  }

  function setRoyaleCount(n) {
    state.royaleCount = clamp(Math.round(Number(n) || 4), 3, 16);
    if (state.mode !== "royale") {
      state.mode = "royale";
      state.leagueEp = null;
      syncModeButtons();
    }
    syncRoyaleControls();
    resetMatch(false);
    buildMatchupUI();
  }

  function shuffleRoyaleLineup() {
    const arr = ARCHETYPES.map((_, i) => i);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    state.royaleOrder = arr;
    resetMatch(false);
    buildMatchupUI();
  }

  function buildMatchupUI() {
    syncRoyaleControls();
    const inRoyale = state.mode === "royale" || (state.mode === "custom" && (state.custom.fighterCount || 2) > 2);
    if (ui.royaleLineupPills && inRoyale) {
      ui.royaleLineupPills.innerHTML = "";
      state.fighters.forEach((f, idx) => {
        const picked = state.pickedSide === idx;
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = `royale-chip ${picked ? "is-picked" : ""}`;
        chip.style.setProperty("--f-color", f.color);
        chip.title = `Predict ${f.name} as Royale Winner`;
        chip.innerHTML = `
          <span class="royale-chip-dot" style="background:${f.color}"></span>
          <span class="royale-chip-name">#${idx + 1} ${escapeHtml(f.name)}</span>
          <span class="royale-chip-pick">${picked ? "★" : "☆"}</span>
        `;
        chip.addEventListener("click", () => {
          sound.playUiClick();
          state.pickedSide = state.pickedSide === idx ? null : idx;
          buildMatchupUI();
          updateHud();
        });
        ui.royaleLineupPills.appendChild(chip);
      });
    }
    if (ui.duelP1Pills && ui.duelP2Pills) {
      const fill = (cont, slot) => {
        cont.innerHTML = "";
        ARCHETYPES.forEach((a, idx) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = `duel-pill ${state.duelPair[slot] === idx ? "active" : ""}`;
          btn.style.setProperty("--p-color", a.color);
          btn.textContent = a.name;
          btn.addEventListener("click", () => {
            state.duelPair[slot] = idx;
            if (state.mode === "custom" || state.mode === "league") {
              state.mode = "standard";
              state.leagueEp = null;
              syncModeButtons();
            }
            resetMatch(false);
            buildMatchupUI();
          });
          cont.appendChild(btn);
        });
      };
      fill(ui.duelP1Pills, 0);
      fill(ui.duelP2Pills, 1);
    }

    if (ui.btnPickP1 && ui.btnPickP2) {
      ui.btnPickP1.classList.toggle("active", state.pickedSide === 0);
      ui.btnPickP1.setAttribute("aria-pressed", state.pickedSide === 0 ? "true" : "false");
      ui.btnPickP1.textContent = state.pickedSide === 0 ? "★ Picked P1" : "☆ Predict Win";

      ui.btnPickP2.classList.toggle("active", state.pickedSide === 1);
      ui.btnPickP2.setAttribute("aria-pressed", state.pickedSide === 1 ? "true" : "false");
      ui.btnPickP2.textContent = state.pickedSide === 1 ? "★ Picked P2" : "☆ Predict Win";
    }

    if (ui.readyRoster) {
      ui.readyRoster.innerHTML = "";
      ARCHETYPES.forEach((a, idx) => {
        const isP1 = state.duelPair[0] === idx;
        const isP2 = state.duelPair[1] === idx;
        const item = document.createElement("button");
        item.type = "button";
        item.className = `roster-item ${isP1 ? "picked-p1" : ""} ${isP2 ? "picked-p2" : ""}`;
        item.style.setProperty("--r-color", a.color);
        item.innerHTML = `
          <div class="roster-head">
            <div class="roster-id">
              <div class="roster-item-icon" style="color:${a.color}">${a.iconSvg}</div>
              <div>
                <strong>${a.name}</strong>
                <small>${a.title} • ${a.reverseOnParry ? "Agile" : "Heavy"}</small>
              </div>
            </div>
          </div>
          <div class="roster-skill">${a.skillDesc}</div>
          <div class="roster-secret"><span class="secret-chip">SECRET</span> ${a.awakeDesc}</div>
          <div class="roster-foot">
            <span class="roster-scale">${a.skillName}</span>
            <span style="font-size:11px;font-weight:800;color:var(--muted)">${isP1 && isP2 ? "P1 & P2" : isP1 ? "SLOT P1" : isP2 ? "SLOT P2" : "Tap -> P1"}</span>
          </div>
        `;
        item.addEventListener("click", () => {
          if (state.mode === "royale") {
            const cur = state.royaleOrder.filter((x) => x !== idx);
            state.royaleOrder = [idx, ...cur];
            resetMatch(false);
            buildMatchupUI();
            return;
          }
          state.duelPair[0] = idx;
          if (state.mode === "league") {
            state.mode = "standard";
            state.leagueEp = null;
            syncModeButtons();
          }
          resetMatch(false);
          buildMatchupUI();
        });
        ui.readyRoster.appendChild(item);
      });
    }
  }

  function normalizeCustomConfig(raw) {
    const def = defaultCustomConfig();
    if (!raw || typeof raw !== "object") return def;
    return {
      p1: sanitizeFighterConfig(raw.p1, def.p1),
      p2: sanitizeFighterConfig(raw.p2, def.p2),
      fighterCount: clamp(parseInt(raw.fighterCount ?? def.fighterCount, 10) || 2, 2, 16),
      speedMul: clamp(parseFloat(raw.speedMul ?? def.speedMul) || 1, 0.75, 1.45),
      ultMul: clamp(parseFloat(raw.ultMul ?? def.ultMul) || 1, 0.5, 2.5),
      critRate: clamp(parseInt(raw.critRate ?? def.critRate, 10) || 12, 5, 35),
    };
  }

  function syncCustomEditorFields() {
    const fillSelect = (sel, val) => {
      if (!sel) return;
      if (sel.options.length === 0) {
        ARCHETYPES.forEach((a, i) => {
          const opt = document.createElement("option");
          opt.value = String(i);
          opt.textContent = `${a.name} (${a.skillName})`;
          sel.appendChild(opt);
        });
      }
      sel.value = String(val);
    };
    const fillTraitSelect = (sel, val) => {
      if (!sel) return;
      if (sel.options.length === 0) {
        TRAITS.forEach((t) => {
          const opt = document.createElement("option");
          opt.value = t.id;
          opt.textContent = t.name;
          sel.appendChild(opt);
        });
      }
      sel.value = TRAITS.some((t) => t.id === val) ? val : "none";
    };
    state.custom = normalizeCustomConfig(state.custom);
    const c = state.custom;
    if (ui.cP1Name) ui.cP1Name.value = c.p1.name;
    fillSelect(ui.cP1Kit, c.p1.kit);
    if (ui.cP1Color) ui.cP1Color.value = c.p1.color;
    if (ui.cP1Phases) ui.cP1Phases.value = String(c.p1.phases);
    if (ui.cP1Hp) ui.cP1Hp.value = String(c.p1.hpPerPhase);
    fillTraitSelect(ui.cP1Trait, c.p1.trait);

    if (ui.cP2Name) ui.cP2Name.value = c.p2.name;
    fillSelect(ui.cP2Kit, c.p2.kit);
    if (ui.cP2Color) ui.cP2Color.value = c.p2.color;
    if (ui.cP2Phases) ui.cP2Phases.value = String(c.p2.phases);
    if (ui.cP2Hp) ui.cP2Hp.value = String(c.p2.hpPerPhase);
    fillTraitSelect(ui.cP2Trait, c.p2.trait);

    if (ui.cSpeedMul) ui.cSpeedMul.value = String(c.speedMul);
    if (ui.valSpeedMul) ui.valSpeedMul.textContent = `${Number(c.speedMul).toFixed(2)}×`;
    if (ui.cUltMul) ui.cUltMul.value = String(c.ultMul);
    if (ui.valUltMul) ui.valUltMul.textContent = `${Number(c.ultMul).toFixed(2)}×`;
    if (ui.cCritRate) ui.cCritRate.value = String(c.critRate);
    if (ui.valCritRate) ui.valCritRate.textContent = `${c.critRate}%`;
    if (ui.cFighterCount) ui.cFighterCount.value = String(c.fighterCount || 2);
    if (ui.valFighterCount) {
      const fc = c.fighterCount || 2;
      ui.valFighterCount.textContent = fc <= 2 ? "2 Fighters (1v1)" : `${fc} Fighters (Royale)`;
    }
  }

  function readCustomFromInputs() {
    // Route through normalizeCustomConfig so kit index 0 (AETHER) survives for P2
    // and names/colors get the same bounds as imported share codes.
    state.custom = normalizeCustomConfig({
      p1: {
        name: ui.cP1Name?.value,
        kit: ui.cP1Kit?.value,
        color: ui.cP1Color?.value,
        phases: ui.cP1Phases?.value,
        hpPerPhase: ui.cP1Hp?.value,
        trait: ui.cP1Trait?.value,
      },
      p2: {
        name: ui.cP2Name?.value,
        kit: ui.cP2Kit?.value,
        color: ui.cP2Color?.value,
        phases: ui.cP2Phases?.value,
        hpPerPhase: ui.cP2Hp?.value,
        trait: ui.cP2Trait?.value,
      },
      speedMul: ui.cSpeedMul?.value,
      ultMul: ui.cUltMul?.value,
      critRate: ui.cCritRate?.value,
      fighterCount: ui.cFighterCount?.value,
    });
  }

  function switchSetupTab(tab) {
    // Leaving the Preview tab ends the preview: the real league and setup come back.
    if (tab !== "preview") exitPreview();
    state.setupTab = tab;
    if (ui.introTabGroup) {
      ui.introTabGroup.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
    }
    if (ui.introRosterView) ui.introRosterView.classList.toggle("hidden", tab !== "roster");
    if (ui.introCustomView) ui.introCustomView.classList.toggle("hidden", tab !== "custom");
    if (ui.introHistoryView) ui.introHistoryView.classList.toggle("hidden", tab !== "history");
    if (ui.introLeagueView) ui.introLeagueView.classList.toggle("hidden", tab !== "league");
    showPreviewTab(tab === "preview");
    if (tab === "custom") syncCustomEditorFields();
    if (tab === "history") renderHistoryPanel();
    if (tab === "league") {
      if (!((!state.running || state.finished) && enterLeagueMode(false))) renderLeaguePanel();
    }
  }

  function renderHistoryPanel() {
    if (!ui.historySummary || !ui.historyList) return;
    ui.historySummary.innerHTML = `
      <span>Duels: ${persistentStats.totalMatches}</span>
      <span>Clashes: ${persistentStats.clashes}</span>
      <span>Black Flashes: ${persistentStats.blackFlashes}</span>
    `;
    if (!persistentStats.history.length) {
      ui.historyList.innerHTML = `<div class="hist-empty">No duel history yet. Hit FIGHT!</div>`;
      return;
    }
    ui.historyList.innerHTML = persistentStats.history.map((h) => `
      <div class="hist-row">
        <span><strong style="color:${safeColor(h.color)}">${escapeHtml(h.winner)}</strong> vs ${escapeHtml(h.loser)} (${escapeHtml(h.mode)})</span>
        <span>${escapeHtml(h.time)}</span>
      </div>
    `).join("");
  }

  function renderBracketCardsHtml(t) {
    const nameAt = (idx) => (idx !== null && ARCHETYPES[idx] ? ARCHETYPES[idx].name : "TBD");
    const row = (label, a, b, winIdx, active) => `
      <div class="bracket-match ${winIdx !== null ? "is-done" : active ? "is-active" : ""}">
        <span>${label}</span>
        <span>${nameAt(a)} vs ${nameAt(b)}</span>
        <strong style="color:#fde047">${winIdx !== null ? `★ ${nameAt(winIdx)}` : active ? "NEXT" : "WAIT"}</strong>
      </div>
    `;
    return [
      row("SF 1", t.seeds[0], t.seeds[1], t.winners[0], t.round === 0),
      row("SF 2", t.seeds[2], t.seeds[3], t.winners[1], t.round === 1),
      row("FINAL", t.winners[0], t.winners[1], t.winners[2], t.round === 2),
    ].join("");
  }

  function advanceTourneyRound() {
    if (!state.tourney) return false;
    resetMatch(true, true);
    return true;
  }

  function finalizeVictory() {
    state.koPending = false;
    state.running = false;
    state.finished = true;
    state.projectiles = [];
    state.wells = [];
    if (ui.slowMoBadge) ui.slowMoBadge.classList.add("hidden");
    fxMoment("result");

    const champ = state.fighters.find((f) => f.alive) || state.fighters[0];
    const loser = state.fighters.find((f) => f !== champ) || state.fighters[1];
    const timeStr = formatTime(state.elapsed);

    // Preview tab matches are a sandbox: they stay out of the stats and history.
    const keepStats = !preview.on;
    if (keepStats) {
      persistentStats.totalMatches += 1;
      persistentStats.clashes += state.clashes;
      persistentStats.blackFlashes += state.blackFlashes;
    }
    let predWin = null;
    if (state.pickedSide !== null) {
      if (keepStats) persistentStats.predictTotal += 1;
      predWin = state.fighters[state.pickedSide] === champ;
      if (predWin && keepStats) persistentStats.predictWins += 1;
    }
    if (keepStats) {
      persistentStats.history.unshift({
        winner: champ.name,
        loser: state.fighters.length > 2 ? `${state.fighters.length} Fighters` : loser.name,
        color: champ.color,
        mode: state.fighters.length > 2 ? `${state.fighters.length}P ${state.mode === "custom" ? "Custom" : "Royale"}` : state.mode,
        time: timeStr,
      });
      if (persistentStats.history.length > 12) persistentStats.history.length = 12;
      saveStats(persistentStats);
    }
    const leagueEp = currentLeagueEpisode();
    const tableBefore = leagueEp ? leagueTable() : null;
    const leagueCounted = recordLeagueResult(champ, loser);
    // The Reels outro animates the table from before this result to after it.
    state.leagueOutro = leagueEp
      ? { at: animNow(), counted: leagueCounted, before: tableBefore, after: leagueTable(), cueTick: false, cueSort: false, cueNext: false }
      : null;

    // Gauntlet 1v5 & 4-Core Bracket Multi-Round Transitions
    let tourneySummary = null;
    if (state.tourney && state.tourney.kind === "gauntlet") {
      const t = state.tourney;
      const p1Won = champ === state.fighters[0];
      if (p1Won && t.round < t.queue.length - 1) {
        const cleared = t.round + 1;
        t.p1Carry = {
          phasesLeft: Math.min(champ.totalPhases, champ.phasesLeft + 1),
          hp: Math.min(champ.maxHp, champ.hp + Math.round(champ.maxHp * 0.40)),
        };
        t.round += 1;
        const nextOpp = ARCHETYPES[t.queue[t.round]];
        if (ui.tourneyBadge) ui.tourneyBadge.textContent = `GAUNTLET 1v5 (${cleared}/5)`;
        if (ui.tourneyTitle) ui.tourneyTitle.textContent = `ROUND ${cleared} CLEAR!`;
        if (ui.tourneySub) ui.tourneySub.textContent = `+40% HP & +1 Phase Recovered • Next: ${nextOpp ? nextOpp.name : "BOSS"}`;
        if (ui.tourneyBracketGrid) ui.tourneyBracketGrid.innerHTML = "";
        if (ui.tourneyOverlay) ui.tourneyOverlay.classList.remove("hidden");
        state.tourneyTimerId = setTimeout(advanceTourneyRound, 2000);
        updateHud();
        syncTransport();
        return;
      }
      tourneySummary = p1Won ? "GAUNTLET CHAMPION (5/5)!" : `ELIMINATED AT ROUND ${t.round + 1}/5`;
    } else if (state.tourney && state.tourney.kind === "bracket") {
      const t = state.tourney;
      const winKitIdx = ARCHETYPES.indexOf(champ.kit);
      t.winners[t.round] = winKitIdx >= 0 ? winKitIdx : 0;
      if (t.round < 2) {
        const doneRound = t.round;
        t.round += 1;
        if (ui.tourneyBadge) ui.tourneyBadge.textContent = "4-CORE TOURNAMENT";
        if (ui.tourneyTitle) ui.tourneyTitle.textContent = doneRound === 0 ? `SF1: ${champ.name} ADVANCES!` : `SF2: ${champ.name} ADVANCES!`;
        if (ui.tourneySub) ui.tourneySub.textContent = t.round === 1 ? "Up Next: Semifinal 2..." : "Up Next: GRAND FINAL!";
        if (ui.tourneyBracketGrid) ui.tourneyBracketGrid.innerHTML = renderBracketCardsHtml(t);
        if (ui.tourneyOverlay) ui.tourneyOverlay.classList.remove("hidden");
        state.tourneyTimerId = setTimeout(advanceTourneyRound, 2400);
        updateHud();
        syncTransport();
        return;
      }
      tourneySummary = `TOURNAMENT CHAMPION! (${champ.name})`;
    }

    if (ui.winnerAvatar) {
      ui.winnerAvatar.style.color = champ.color;
      ui.winnerAvatar.style.borderColor = champ.color;
      ui.winnerAvatar.innerHTML = champ.kit.iconSvg;
    }
    if (ui.winnerTitle) {
      ui.winnerTitle.textContent = tourneySummary ? tourneySummary : `${champ.name} WINS!`;
      ui.winnerTitle.style.color = champ.color;
    }
    if (ui.winnerFinishBadge) {
      ui.winnerFinishBadge.textContent = formatFinishTag(state.lastHitSource);
      ui.winnerFinishBadge.classList.remove("hidden");
    }
    if (ui.winnerSub) {
      let sub = `Won in ${timeStr} • Remaining Phase ${champ.phasesLeft}/${champ.totalPhases} (${Math.ceil(champ.hp)} HP)`;
      if (leagueEp && preview.on) {
        sub += ` • Preview ${leagueStageLabel(leagueEp)}: not saved`;
      } else if (leagueEp) {
        sub += leagueCounted
          ? ` • League ${leagueStageLabel(leagueEp)}: result saved`
          : ` • League ${leagueStageLabel(leagueEp)}: replay, the first result stands`;
      }
      ui.winnerSub.textContent = sub;
    }
    if (ui.winnerPredictBanner) {
      if (predWin === null) ui.winnerPredictBanner.classList.add("hidden");
      else {
        ui.winnerPredictBanner.className = `predict-result ${predWin ? "win" : "lose"}`;
        ui.winnerPredictBanner.textContent = predWin ? "★ Prediction Correct!" : "✗ Prediction Missed!";
      }
    }
    if (ui.winnerStatsGrid) {
      ui.winnerStatsGrid.innerHTML = `
        <div class="win-stat"><strong>${timeStr}</strong><span>Duration</span></div>
        <div class="win-stat"><strong>${state.parries}</strong><span>Parries</span></div>
        <div class="win-stat"><strong>${state.clashes}</strong><span>Force Clashes</span></div>
        <div class="win-stat"><strong>${state.blackFlashes}</strong><span>Black Flashes</span></div>
      `;
    }
    if (ui.winnerBreakdown) {
      const ranked = [...state.fighters].sort((a, b) => {
        if (a.alive !== b.alive) return a.alive ? -1 : 1;
        if (a.eliminatedOrder !== b.eliminatedOrder) return (b.eliminatedOrder || 0) - (a.eliminatedOrder || 0);
        return b.damageDealt - a.damageDealt;
      });
      ui.winnerBreakdown.innerHTML = ranked.map((f, rank) => `
        <div class="wb-row">
          <span>${state.fighters.length > 2 ? `#${rank + 1} ` : ""}<strong style="color:${safeColor(f.color)}">${escapeHtml(f.name)}</strong> (${f.kit.skillName})</span>
          <span>DMG ${Math.round(f.damageDealt)} • ${state.fighters.length > 2 ? `KOs ${f.kills || 0}` : `Heal ${Math.round(f.healedTotal)}`} • Crits ${f.critsLanded}</span>
        </div>
      `).join("");
    }
    if (ui.btnRematch) ui.btnRematch.textContent = leagueEp && nextLeagueIndex() >= 0 ? "▶ NEXT EPISODE" : "↻ REMATCH";
    if (ui.btnWinRedoEp) ui.btnWinRedoEp.classList.toggle("hidden", !leagueEp);
    if (ui.winnerOverlay) ui.winnerOverlay.classList.remove("hidden");
    updateHud();
    syncTransport();
  }

  function formatTime(sec) {
    const s = Math.floor(sec);
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  }

  function syncModeButtons() {
    if (ui.modeGroup) {
      ui.modeGroup.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.mode === state.mode));
    }
    syncRoyaleControls();
  }

  // --- Event Bindings ---
  ui.modeGroup?.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (state.scanning) return;
      // Any mode button leaves the Preview tab's sandbox first.
      exitPreview();
      if (btn.dataset.mode === "league") {
        enterLeagueMode(true);
        setSetupOpen(true);
        switchSetupTab("league");
        return;
      }
      state.mode = btn.dataset.mode;
      state.leagueEp = null;
      syncModeButtons();
      if (state.mode === "custom") {
        setSetupOpen(true);
        switchSetupTab("custom");
      }
      resetMatch(false);
      buildMatchupUI();
    });
  });

  ui.royaleSizeGroup?.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (state.scanning) return;
      sound.playUiClick();
      setRoyaleCount(btn.dataset.count);
    });
  });
  ui.btnRoyaleMinus?.addEventListener("click", () => {
    if (state.scanning) return;
    sound.playUiClick();
    setRoyaleCount(state.royaleCount - 1);
  });
  ui.btnRoyalePlus?.addEventListener("click", () => {
    if (state.scanning) return;
    sound.playUiClick();
    setRoyaleCount(state.royaleCount + 1);
  });
  ui.royaleCountInput?.addEventListener("change", () => {
    if (state.scanning) return;
    setRoyaleCount(ui.royaleCountInput.value);
  });
  ui.btnShuffleRoyale?.addEventListener("click", () => {
    if (state.scanning) return;
    sound.playUiClick();
    shuffleRoyaleLineup();
  });
  ui.btnSetupShuffleRoyale?.addEventListener("click", () => {
    if (state.scanning) return;
    sound.playUiClick();
    shuffleRoyaleLineup();
  });

  ui.speedGroup?.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.simSpeed = parseFloat(btn.dataset.speed) || 1;
      ui.speedGroup.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
    });
  });

  ui.btnMods?.addEventListener("click", () => {
    const isHidden = ui.modsBar?.classList.toggle("hidden");
    setToggleVisual(ui.btnMods, !isHidden);
    ui.btnMods.setAttribute("aria-expanded", !isHidden ? "true" : "false");
  });

  ui.btnTheme?.addEventListener("click", () => {
    state.darkTheme = !state.darkTheme;
    document.body.classList.toggle("dark-theme", state.darkTheme);
    setToggleVisual(ui.btnTheme, state.darkTheme, state.darkTheme ? "Dark" : "Light");
    const svg = state.darkTheme ? SVG_MOON : SVG_SUN;
    const oldSvg = ui.btnTheme.querySelector("svg");
    if (oldSvg) oldSvg.outerHTML = svg;
  });

  function toggleClipMode(skipInitialRender = false) {
    state.clipMode = !state.clipMode;
    document.body.classList.toggle("clip-mode", state.clipMode);
    setToggleVisual(ui.btnClip, state.clipMode);
    forceHiDpiArena = state.clipMode;
    setupCanvas();
    if (!state.clipMode) updateHud();
    if (state.clipMode && !skipInitialRender) {
      render();
      renderReel();
    }
  }

  function toggleCleanMode() {
    state.cleanMode = !state.cleanMode;
    document.body.classList.toggle("clean-mode", state.cleanMode);
    setToggleVisual(ui.btnClean, state.cleanMode);
    if (ui.btnShowUi) ui.btnShowUi.classList.toggle("hidden", !state.cleanMode);
  }

  // ---------------------------------------------------------------------------
  // 9:16 REELS COMPOSITOR
  // Draws a 1080x1920 frame from the live arena canvas with a broadcast HUD kept
  // inside Instagram's safe zone (top ~14% sits under the Reels header, bottom
  // ~35% under the caption/username, right ~120px under the like/comment column).
  // Clip mode shows this canvas and the recorder records it, so what you see is
  // exactly what ends up in the video.
  // ---------------------------------------------------------------------------
  const REEL_W = 1080;
  const REEL_H = 1920;
  const REEL_MARGIN_X = 120;
  const REEL_ARENA = { x: 120, y: 404, size: 840 };
  const REEL_OUTRO_MS = 2600; // keep recording this long after the winner card appears
  const REEL_FONT = "'Segoe UI', system-ui, -apple-system, sans-serif";

  // Only two bands outside the HUD stay visible under the Reels, TikTok and Shorts
  // UI on every app (third-party measurements, Aug 2026): y 180-270 and y 1320-1520.
  // The series strip and the skill ribbon live there; everything else in the empty
  // bands is colour and light only.
  const REEL_STRIP_Y = 225;
  const REEL_PROMPT_Y = 1287;
  const REEL_SLOT = { w: 410, h: 150, top: 1322, cx: [325, 755] };
  const REEL_SLOT_CY = REEL_SLOT.top + REEL_SLOT.h / 2;
  const REEL_CARD_STAGE_Y = 1075; // lower arena is empty at the face-off: cards pause here

  // Face-off timeline, in seconds of the 1.1 s intro clock.
  const INTRO_HP_START = 0.1; // HP segments fill from "VS" outward...
  const INTRO_HP_FILL = 0.35; // ...over this long
  const INTRO_CARD_IN = [[0.15, 0.35], [0.3, 0.5]]; // P1 / P2 card grows out of its core
  const INTRO_CARD_DROP = [0.75, 0.95]; // both cards drop into the ribbon
  const INTRO_CARD_LAND = 0.95;
  const INTRO_HOOK_FADE = [0.95, 1.1];
  const PROMPT_FROM = 4; // "call it" prompt: one transient line, seconds 4-7
  const PROMPT_FOR = 3;
  const PROMPT_TEXT = "CALL IT BEFORE THE KO";

  // Duel HUD band above the arena, top to bottom: the series strip (a lead callout
  // takes its place for a moment), the momentum bar, names and HP, the phase segments
  // with "VS" between them, the clash meters, then the phase tags with the clock and
  // its pills (Sudden Overdrive DMG multiplier on the left, fast-forward on the right).
  const REEL_BAND = { momentumY: 253, nameY: 292, barY: 316, barH: 28, meterY: 350, meterH: 11, tagY: 381, pillY: 366, pillH: 30 };
  // Lead callouts. The lead flips on the same 4% hysteresis as simulateDuel's flip count,
  // but a callout also needs the new lead to hold for a beat, a minimum margin, a gap
  // since the last one and a free label slot, so jitter around even never repeats it.
  // On 105 live duels (S1 and S2 rules): 0-3 callouts per match, 1.2 on average,
  // against 1.6 raw flips.
  const LEAD_CALL = {
    sample: 0.25, // s of match time between lead samples
    hyst: 0.04, // HP-share lead that counts as leading
    hold: 0.25, // s the new lead must hold...
    minLead: 0.045, // ...and at least this margin
    cooldown: 4, // s of match time between two callouts
    max: 3, // callouts per match at most
    comeback: 0.2, // deficit (share of all HP) the new leader climbed out of: COMEBACK
    waitMs: 2600, // how long a callout may wait for the label slot before it is dropped
    showMs: 1800, // on screen this long
  };
  const OD_COUNTDOWN = 3; // s of "OVERDRIVE IN 3..2..1" before Sudden Overdrive

  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);
  const easeOutBack = (x) => 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2);
  const easeInOut = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
  const toReelX = (x) => REEL_ARENA.x + (x * REEL_ARENA.size) / ARENA_SIZE;
  const toReelY = (y) => REEL_ARENA.y + (y * REEL_ARENA.size) / ARENA_SIZE;

  // Seconds into the face-off, or null outside it.
  function introClock() {
    return state.intro.active ? state.intro.timer : null;
  }

  // Skill intro screen (before the face-off): two cards slide in one after the
  // other, then morph smoothly into the ribbon slots with clean breathing room.
  const PREROLL_CARD = { x: 140, w: 800, h: 293, cy: [692, 1084] };
  const PREROLL_IN = [[0, 0.3], [0.25, 0.55]];
  const portraitCanvas = document.createElement("canvas");
  portraitCanvas.width = 360;
  portraitCanvas.height = 360;
  const portraitCtx = portraitCanvas.getContext("2d");

  // A fighter (or a kit preview) with its weapons turning, drawn offscreen first:
  // drawCoreFighter sets absolute opacities internally, which would ignore fades.
  // `pc`: a bigger scratch canvas for large portraits; `clockMs`: the spin clock
  // (default: the match animation clock, which stops while paused).
  function drawPortrait(g, f, px, py, scale, pc = portraitCanvas, clockMs = null) {
    const pctx = pc === portraitCanvas ? portraitCtx : pc.getContext("2d");
    if (!pctx) return;
    const half = pc.width / 2;
    pctx.setTransform(1, 0, 0, 1, 0, 0);
    pctx.clearRect(0, 0, pc.width, pc.height);
    pctx.translate(half, half);
    pctx.scale(scale, scale);
    const spin = (clockMs === null ? animNow() : clockMs) * 0.0022 * (f.spinDir || 1);
    drawCoreFighter(pctx, {
      ...f,
      x: 0, y: 0, renderOffsetX: 0, renderOffsetY: 0, scaleX: 1, scaleY: 1,
      flashTimer: 0, moveState: "stalk", relic: null, critChain: 0, overdriveTimer: 0,
      weaponAngles: f.weaponAngles.map((a) => a + spin),
    }, false);
    g.drawImage(pc, px - half, py - half);
  }

  // Enough of a fighter for drawCoreFighter, built from a kit (for "up next").
  function kitPreview(kitIdx, slot) {
    const kit = ARCHETYPES[kitIdx];
    return {
      kit, id: kit.id, slot, color: kit.color, rgb: hexToRgb(kit.color), radius: kit.radius,
      weaponAngles: Array.from({ length: kit.weaponCount }, (_, i) => (i * TWO_PI) / kit.weaponCount),
      weaponReach: kit.weaponReach, spinDir: slot === 0 ? 1 : -1,
      phasesLeft: 3, totalPhases: 3, phaseStage: 1, hp: 1, maxHp: 1, shield: 0,
      auraSpin: 0, condCount: 0, parryLocalStreak: 0, warpReady: false,
    };
  }
  // After a skill intro the face-off morphs each description card straight into
  // its ribbon slot (instead of growing a new card out of the core).
  const INTRO_MORPH_LAND = 0.8;

  // The skill intro only exists in the Reels frame, so it only runs when that frame
  // is on screen or being recorded.
  function armPreroll(on) {
    const show = Boolean(on) && !HEADLESS && state.fighters.length === 2 && state.skillIntro && (state.clipMode || recorderState.active);
    state.preroll = { active: show, t: 0, dur: PREROLL_DUR, used: show };
  }

  function playPrerollCues(t0, t1) {
    if (HEADLESS) return;
    const crossed = (x) => t0 < x && t1 >= x;
    if (crossed(0.01)) sound.playIntroCue("whoosh", -0.7);
    if (crossed(PREROLL_IN[1][0] + 0.01)) sound.playIntroCue("whoosh", 0.7);
  }

  // What the skill does, in one sentence a viewer can read in a couple of seconds.
  function skillBlurb(kit) {
    const n = kit.threshold;
    switch (kit.id) {
      case "aether": return `Every ${n} blocks: heals 10% and fires two orbs.`;
      case "crimson": return `Every ${n} hits: a cross cleave that pierces shields.`;
      case "tempest": return `${n} parries in a row: wind slashes and +5% crit.`;
      case "abyss": return `Every ${n} hits taken: a void well, and the next strike drains HP.`;
      case "solar": return `${n} heat from hits and parries: a plasma beam and flares.`;
      case "aegis": return `After blocking ${n} damage: a nova blast and a 12% heal.`;
      case "zenith": return `Every ${n} hits: the spear levels up and bursts.`;
      case "wildcard": return `Every ${n} wall bounces: a die roll. 6 = JACKPOT.`;
      default: return String(kit.skillDesc || "");
    }
  }

  // Word-wraps `text` into at most `maxLines` lines, shrinking the font if needed.
  function wrapReelText(g, text, maxW, size, maxLines, weight = 700) {
    for (let s = size; s >= 20; s -= 2) {
      g.font = `${weight} ${s}px ${REEL_FONT}`;
      const lines = [];
      let line = "";
      for (const word of String(text).split(/\s+/)) {
        const next = line ? `${line} ${word}` : word;
        if (line && g.measureText(next).width > maxW) {
          lines.push(line);
          line = word;
        } else {
          line = next;
        }
      }
      if (line) lines.push(line);
      if (lines.length <= maxLines) return { lines, size: s };
    }
    return { lines: [String(text)], size: 20 };
  }

  const prerollCardCache = new Map();

  // League rank line on a skill-intro card ("#2 • 3-1"), "" outside the league. In a
  // relegation match: last season's place and record, or "NEW CHALLENGER".
  function introRankLabel(f) {
    const ep = currentLeagueEpisode();
    if (!ep) return "";
    const kitIdx = ARCHETYPES.indexOf(f.kit);
    if (ep.stage === "REL") {
      if (kitIdx === ep.b) return "NEW CHALLENGER";
      const prev = (league.archive || []).find((x) => x.season === league.season - 1);
      const pos = prev ? prev.table.findIndex((r) => r[0] === kitIdx) : -1;
      return pos < 0 ? "" : `S${prev.season} #${pos + 1}  •  ${prev.table[pos][1]}-${prev.table[pos][2]}`;
    }
    const table = leagueTable();
    const pos = table.findIndex((r) => r.i === kitIdx);
    if (pos < 0) return "";
    return `#${pos + 1}  •  ${table[pos].w}-${table[pos].l}`;
  }

  // Gold badge on a past champion's intro card: "S1 CHAMPION", "S1 + S3 CHAMPION" or
  // "3X CHAMPION" (league only).
  function introChampLabel(f) {
    if (!currentLeagueEpisode()) return "";
    const kitIdx = ARCHETYPES.indexOf(f.kit);
    const titles = (league.archive || []).filter((x) => x.complete && x.champion === kitIdx && x.season < league.season).map((x) => x.season);
    if (!titles.length) return "";
    if (titles.length <= 2) return `${titles.map((n) => `S${n}`).join(" + ")} CHAMPION`;
    return `${titles.length}X CHAMPION`;
  }

  // Past league meetings of the two cores (every stage of every archived season), as
  // seen from the top card: { a, b, seasons } or null when they never met.
  function pastHeadToHead(kA, kB) {
    let a = 0;
    let b = 0;
    const seasons = new Set();
    for (const x of league.archive || []) {
      if (x.season >= league.season) continue;
      for (const e of x.eps) {
        if (!((e[1] === kA && e[2] === kB) || (e[1] === kB && e[2] === kA))) continue;
        if (e[3] === kA) a += 1;
        else b += 1;
        seasons.add(x.season);
      }
    }
    return a + b ? { a, b, seasons: [...seasons].sort((p, q) => p - q) } : null;
  }

  // Plate under the skill-intro cards: the relegation stakes, or the past head-to-head.
  function drawIntroHistoryPlate(g, alpha) {
    const ep = currentLeagueEpisode();
    const [fa, fb] = state.fighters;
    if (!ep || !fa || !fb || alpha <= 0) return;
    let parts;
    let edge;
    if (ep.stage === "REL") {
      parts = [["RELEGATION MATCH", "#ef4444"], ["  •  LOSER IS OUT", "#ffffff"]];
      edge = "#ef4444";
    } else {
      const h = pastHeadToHead(ARCHETYPES.indexOf(fa.kit), ARCHETYPES.indexOf(fb.kit));
      if (!h) return;
      const tag = h.seasons.length === 1 ? `S${h.seasons[0]} H2H` : `S${h.seasons[0]}-S${h.seasons[h.seasons.length - 1]} H2H`;
      parts = [[`${tag}   `, "#94a3b8"], [fa.name, fa.color], [`  ${h.a} - ${h.b}  `, "#ffffff"], [fb.name, fb.color]];
      edge = "#fde047";
    }
    const size = 30;
    g.save();
    g.globalAlpha = clamp(alpha, 0, 1);
    g.font = `900 ${size}px ${REEL_FONT}`;
    const widths = parts.map(([t]) => g.measureText(t).width);
    const total = widths.reduce((sum, v) => sum + v, 0);
    const scale = Math.min(1, 760 / total);
    const cy = 1284;
    const pw = total * scale + 56;
    reelRoundRect(g, REEL_W / 2 - pw / 2, cy - 27, pw, 54, 27);
    g.fillStyle = "rgba(2, 6, 23, 0.94)";
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = edge;
    g.stroke();
    g.translate(REEL_W / 2 - (total * scale) / 2, cy + 1);
    g.scale(scale, scale);
    let cx = 0;
    parts.forEach(([t, col], i) => {
      reelText(g, t, cx, 0, size, col, "left", 900);
      cx += widths[i];
    });
    g.restore();
  }

  function getCachedIntroCard(f, slot, bodyless, rankLabel, champLabel = "") {
    // The name is drawn into the card, so it is part of the key: a custom fighter renamed
    // without changing kit or colour used to keep showing its old name.
    // The skill sentence carries ruleset numbers (S1 and S2 differ), so it is keyed too.
    const key = `${slot}:${bodyless ? 1 : 0}:${f.id}:${f.color}:${f.name}:${rankLabel}:${champLabel}:${skillBlurb(f.kit)}`;
    const cached = prerollCardCache.get(key);
    if (cached) return cached;
    const { x, w, h } = PREROLL_CARD;
    const cy = PREROLL_CARD.cy[slot];
    const top = cy - h / 2;
    const padX = 8;
    const padTop = 32; // room for the rank pill and champion badge above the card
    const off = document.createElement("canvas");
    off.width = w + padX * 2;
    off.height = h + padTop + 16;
    const og = off.getContext("2d");
    const portraitLeft = slot === 0;
    const px = portraitLeft ? x + 150 : x + w - 150;

    og.save();
    og.translate(padX - x, padTop - top);

    if (!bodyless) {
      reelRoundRect(og, x, top, w, h, 26);
      og.fillStyle = "rgba(2, 6, 23, 0.94)";
      og.fill();
      og.lineWidth = 5;
      og.strokeStyle = f.color;
      og.stroke();
    }

    const glow = og.createRadialGradient(px, cy, 10, px, cy, 150);
    glow.addColorStop(0, `rgba(${f.rgb.join(",")}, 0.35)`);
    glow.addColorStop(1, "rgba(2, 6, 23, 0)");
    og.fillStyle = glow;
    og.fillRect(px - 150, top + 6, 300, h - 12);

    if (rankLabel) {
      og.font = `900 24px ${REEL_FONT}`;
      const pw = og.measureText(rankLabel).width + 36;
      const pillX = x + w - pw - 24;
      reelRoundRect(og, pillX, top - 18, pw, 36, 18);
      og.fillStyle = f.color;
      og.fill();
      og.fillStyle = "#0f172a";
      og.textAlign = "center";
      og.textBaseline = "middle";
      og.fillText(rankLabel, pillX + pw / 2, top);
    }
    if (champLabel) {
      // Gold champion badge on the other end of the top edge, with a drawn crown. On the
      // lower card the name sits under it, so it rides higher on the edge there.
      og.font = `900 24px ${REEL_FONT}`;
      const bw = og.measureText(champLabel).width + 78;
      const bx = x + 24;
      const by = slot === 0 ? top : top - 12;
      reelRoundRect(og, bx, by - 18, bw, 36, 18);
      og.fillStyle = "#fbbf24";
      og.fill();
      og.lineWidth = 3;
      og.strokeStyle = "#78350f";
      og.stroke();
      const kx = bx + 30;
      og.beginPath();
      og.moveTo(kx - 14, by + 9);
      og.lineTo(kx - 16, by - 9);
      og.lineTo(kx - 7, by - 1);
      og.lineTo(kx, by - 12);
      og.lineTo(kx + 7, by - 1);
      og.lineTo(kx + 16, by - 9);
      og.lineTo(kx + 14, by + 9);
      og.closePath();
      og.fillStyle = "#78350f";
      og.fill();
      og.fillStyle = "#1c1917";
      og.textAlign = "left";
      og.textBaseline = "middle";
      og.fillText(champLabel, bx + 54, by + 1);
    }

    const tx = portraitLeft ? x + 300 : x + 30;
    const tw = w - 330;
    reelText(og, f.name, tx, top + 40, reelFitSize(og, f.name, tw, 52), f.color, "left");
    reelText(og, String(f.kit.title || "").toUpperCase(), tx, top + 80, 22, "#94a3b8", "left", 800);
    const skill = skillTitle(f.kit);
    reelText(og, skill, tx, top + 118, reelFitSize(og, skill, tw, 34), "#ffffff", "left");
    const { lines, size } = wrapReelText(og, skillBlurb(f.kit), tw, 24, 2);
    lines.forEach((ln, i) => reelText(og, ln, tx, top + 156 + i * (size + 3), size, "#f1f5f9", "left", 700));
    const secBaseY = top + 156 + lines.length * (size + 3) + 12;
    const badgeW = 92;
    const badgeH = 24;
    reelRoundRect(og, tx, secBaseY - badgeH * 0.5, badgeW, badgeH, 6);
    og.fillStyle = "#fde047";
    og.fill();
    og.font = `900 15px ${REEL_FONT}`;
    og.textAlign = "center";
    og.textBaseline = "middle";
    og.fillStyle = "#020617";
    og.fillText("SECRET", tx + badgeW * 0.5, secBaseY + 1);
    const secText = String(f.kit.secretShort || f.kit.awakeDesc || "");
    const sec = wrapReelText(og, secText, tw - badgeW - 14, 22, 2, 700);
    sec.lines.forEach((ln, i) => reelText(og, ln, tx + badgeW + 12, secBaseY + i * (sec.size + 3), sec.size, "#fef08a", "left", 800));
    og.restore();

    if (prerollCardCache.size > 24) prerollCardCache.clear();
    const entry = { canvas: off, padX, padTop };
    prerollCardCache.set(key, entry);
    return entry;
  }

  // `bodyless`: contents only, drawn inside the ribbon card's body while it morphs.
  function drawSkillIntroCard(g, f, slot, dx, alpha, bodyless = false) {
    const { x, w, h } = PREROLL_CARD;
    const cy = PREROLL_CARD.cy[slot];
    const top = cy - h / 2;
    const portraitLeft = slot === 0;
    const px = portraitLeft ? x + 150 : x + w - 150;
    const rankLabel = introRankLabel(f);
    const champLabel = introChampLabel(f);

    const cached = getCachedIntroCard(f, slot, bodyless, rankLabel, champLabel);
    g.save();
    g.globalAlpha = clamp(alpha, 0, 1);
    g.translate(dx, 0);
    g.drawImage(cached.canvas, x - cached.padX, top - cached.padTop);
    drawPortrait(g, f, px, cy, 1.6);
    g.restore();
  }

  // `morphT` null: the skill intro itself (cards slide in). A number: seconds into
  // the face-off that follows, while each description card shrinks into its slot.
  function drawSkillIntro(g, morphT = null) {
    const pr = state.preroll;
    const fs = state.fighters;
    if (fs.length < 2 || (morphT === null && !pr.active)) return;
    const morphing = morphT !== null;
    const dim = morphing ? 1 - clamp(morphT / 0.5, 0, 1) : 1;
    if (dim > 0) {
      g.save();
      reelRoundRect(g, REEL_ARENA.x, REEL_ARENA.y, REEL_ARENA.size, REEL_ARENA.size, 24);
      g.fillStyle = `rgba(2, 6, 23, ${0.72 * dim})`;
      g.fill();
      g.restore();
    }
    fs.forEach((f, slot) => {
      if (morphing) return; // the ribbon draws the morphing cards
      const [a, b] = PREROLL_IN[slot];
      if (pr.t < a) return;
      const p = clamp((pr.t - a) / (b - a), 0, 1);
      const dx = (1 - easeOutCubic(p)) * (slot === 0 ? -160 : 160);
      drawSkillIntroCard(g, f, slot, dx, Math.min(1, p * 1.5));
    });
    const vsAlpha = morphing ? 1 - clamp(morphT / 0.25, 0, 1) : clamp((pr.t - PREROLL_IN[1][0]) / 0.3, 0, 1);
    if (vsAlpha > 0) {
      drawIntroHistoryPlate(g, vsAlpha);
      drawOddsBar(g, 888, vsAlpha);
      g.save();
      g.globalAlpha = vsAlpha;
      g.beginPath();
      g.arc(REEL_W / 2, 888, 34, 0, TWO_PI);
      g.fillStyle = "#0f172a";
      g.fill();
      g.lineWidth = 4;
      g.strokeStyle = "#fde047";
      g.stroke();
      reelText(g, "VS", REEL_W / 2, 889, 32, "#fde047");
      g.restore();
    }
  }

  // Face-off sound, keyed to the intro clock so it lines up with the cards at any
  // frame rate. Called from the sim tick; sound only, never the seeded RNG. The
  // "fight" hit at the end of the face-off lives in fxMoment("fight").
  function playIntroCues(t0, t1) {
    if (HEADLESS || !(state.clipMode || recorderState.active)) return;
    const crossed = (x) => t0 < x && t1 >= x;
    const segs = Math.max(1, ...state.fighters.map((f) => f.totalPhases));
    for (let k = 0; k < segs; k++) {
      if (crossed(INTRO_HP_START + (k * INTRO_HP_FILL) / segs)) {
        sound.playIntroCue("tick", -0.6);
        sound.playIntroCue("tick", 0.6);
      }
    }
    if (state.preroll.used) {
      // The cards already whooshed in during the skill intro; now they just land.
      if (crossed(INTRO_MORPH_LAND)) sound.playIntroCue("lock", 0);
      return;
    }
    if (crossed(INTRO_CARD_IN[0][0])) sound.playIntroCue("whoosh", -0.7);
    if (crossed(INTRO_CARD_IN[1][0])) sound.playIntroCue("whoosh", 0.7);
    if (crossed(INTRO_CARD_LAND)) sound.playIntroCue("lock", 0);
  }
  const reelCanvas = document.getElementById("reelCanvas");
  const reelCtx = reelCanvas ? reelCanvas.getContext("2d", { alpha: false }) : null;
  const reelBaseCanvases = {}; // static 9:16 backdrop per arena skin

  function getReelBaseCanvas(skin = "classic") {
    if (reelBaseCanvases[skin]) return reelBaseCanvases[skin];
    const c = document.createElement("canvas");
    c.width = REEL_W;
    c.height = REEL_H;
    const g = c.getContext("2d", { alpha: false });
    if (skin === "s2") {
      drawNovaBackdrop(g);
    } else {
      const bg = g.createLinearGradient(0, 0, 0, REEL_H);
      bg.addColorStop(0, "#050913");
      bg.addColorStop(0.5, "#0a1020");
      bg.addColorStop(1, "#050913");
      g.fillStyle = bg;
      g.fillRect(0, 0, REEL_W, REEL_H);
    }
    reelBaseCanvases[skin] = c;
    return c;
  }

  // Nova Rift 9:16 backdrop, drawn once: deep indigo-black, a faint diagonal rift of
  // light, a sparse star field and a hex lattice fading out toward the arena. The stars
  // come from a fixed local sequence (not the match RNG), so every clip has the same sky.
  function drawNovaBackdrop(g) {
    const bg = g.createLinearGradient(0, 0, 0, REEL_H);
    bg.addColorStop(0, "#06050f");
    bg.addColorStop(0.5, "#0d0b22");
    bg.addColorStop(1, "#06050f");
    g.fillStyle = bg;
    g.fillRect(0, 0, REEL_W, REEL_H);
    g.save();
    g.translate(REEL_W / 2, REEL_H / 2);
    g.rotate(-0.5);
    const band = g.createLinearGradient(0, -260, 0, 260);
    band.addColorStop(0, "rgba(99, 102, 241, 0)");
    band.addColorStop(0.45, "rgba(129, 140, 248, 0.11)");
    band.addColorStop(0.55, "rgba(192, 132, 252, 0.09)");
    band.addColorStop(1, "rgba(168, 41, 160, 0)");
    g.fillStyle = band;
    g.fillRect(-1400, -260, 2800, 520);
    g.restore();
    let seed = 0x5eed2;
    const rnd = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    g.fillStyle = "#e0e7ff";
    for (let i = 0; i < 140; i++) {
      const x = rnd() * REEL_W;
      const y = rnd() * REEL_H;
      const r = 0.6 + rnd() * 1.6;
      g.globalAlpha = 0.12 + rnd() * 0.4;
      g.beginPath();
      g.arc(x, y, r, 0, TWO_PI);
      g.fill();
    }
    g.globalAlpha = 1;
    const a = 34;
    const hw = Math.sqrt(3) * a;
    g.beginPath();
    for (let row = 0, cy = 0; cy < REEL_H + a; row++, cy = row * a * 1.5) {
      const off = (row % 2) * hw * 0.5;
      for (let cx = -hw + off; cx < REEL_W + hw; cx += hw) {
        for (let k = 0; k < 6; k++) {
          const ang = -Math.PI / 2 + (k * Math.PI) / 3;
          if (k === 0) g.moveTo(cx + Math.cos(ang) * a, cy + Math.sin(ang) * a);
          else g.lineTo(cx + Math.cos(ang) * a, cy + Math.sin(ang) * a);
        }
        g.closePath();
      }
    }
    g.strokeStyle = "rgba(165, 180, 252, 0.05)";
    g.lineWidth = 1.2;
    g.stroke();
    // The lattice fades out toward the arena so the backdrop stays quiet behind the HUD.
    const mid = REEL_ARENA.y + REEL_ARENA.size / 2;
    const fadeOut = g.createLinearGradient(0, 0, 0, REEL_H);
    fadeOut.addColorStop(0, "rgba(6, 5, 15, 0)");
    fadeOut.addColorStop(clamp((mid - 520) / REEL_H, 0, 1), "rgba(13, 11, 34, 0.75)");
    fadeOut.addColorStop(clamp((mid + 520) / REEL_H, 0, 1), "rgba(13, 11, 34, 0.75)");
    fadeOut.addColorStop(1, "rgba(6, 5, 15, 0)");
    g.fillStyle = fadeOut;
    g.fillRect(0, 0, REEL_W, REEL_H);
  }

  function reelRoundRect(g, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, w / 2, h / 2));
    g.beginPath();
    g.moveTo(x + rr, y);
    g.arcTo(x + w, y, x + w, y + h, rr);
    g.arcTo(x + w, y + h, x, y + h, rr);
    g.arcTo(x, y + h, x, y, rr);
    g.arcTo(x, y, x + w, y, rr);
    g.closePath();
  }

  function reelFitSize(g, text, maxW, size, weight = 900) {
    let s = size;
    g.font = `${weight} ${s}px ${REEL_FONT}`;
    while (s > 18 && g.measureText(text).width > maxW) {
      s -= 2;
      g.font = `${weight} ${s}px ${REEL_FONT}`;
    }
    return s;
  }

  function reelText(g, text, x, y, size, color, align = "center", weight = 900) {
    g.font = `${weight} ${size}px ${REEL_FONT}`;
    g.textAlign = align;
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.lineWidth = Math.max(4, size * 0.16);
    g.strokeStyle = "rgba(2, 6, 23, 0.92)";
    g.strokeText(text, x, y);
    g.fillStyle = color;
    g.fillText(text, x, y);
  }

  function totalHpFor(f) {
    let total = 0;
    for (let v = 1; v <= f.totalPhases; v++) total += phaseHpFor(f, v);
    return total || 1;
  }

  // Biggest deficit (share of own total HP) each fighter recovered from; feeds the
  // COMEBACK tag on the winner card.
  function trackLeadSwing() {
    if (state.finished || state.fighters.length < 2) return;
    if (state.fighters.length === 2) {
      const [a, b] = state.fighters;
      const fa = remainingHp(a) / totalHpFor(a);
      const fb = remainingHp(b) / totalHpFor(b);
      state.leadSwing[0] = Math.max(state.leadSwing[0], fb - fa);
      state.leadSwing[1] = Math.max(state.leadSwing[1], fa - fb);
      return;
    }
    const shares = state.fighters.map((f) => (f.alive ? remainingHp(f) / totalHpFor(f) : 0));
    state.fighters.forEach((f, idx) => {
      if (!f.alive) return;
      let maxOther = 0;
      for (let j = 0; j < shares.length; j++) if (j !== idx && shares[j] > maxOther) maxOther = shares[j];
      state.leadSwing[idx] = Math.max(state.leadSwing[idx] || 0, maxOther - shares[idx]);
    });
  }

  function drawReelFighterHud(g, f, slot) {
    const left = slot === 0;
    const barW = 380;
    const barH = REEL_BAND.barH;
    const barY = REEL_BAND.barY;
    const outerX = left ? REEL_MARGIN_X : REEL_W - REEL_MARGIN_X;
    const innerX = left ? REEL_MARGIN_X + barW : REEL_W - REEL_MARGIN_X - barW;

    // Fighting-game bar feel (render-only memo): a white trail stays where HP was just
    // lost and drains after a beat, and the bars shake and flash white on a hit.
    const now = animNow();
    const t = introClock();
    const R = remainingHp(f);
    const total = totalHpFor(f);
    const m = f.hudHit || (f.hudHit = { lastR: R, trail: R, hitAt: -1e9, hitAmt: 0, lastT: now });
    const dtm = clamp((now - m.lastT) / 1000, 0, 0.1);
    m.lastT = now;
    if (R < m.lastR - 0.01) {
      m.hitAt = now;
      m.hitAmt = m.lastR - R;
    }
    if (R > m.trail || t !== null) m.trail = R;
    else if (now - m.hitAt > 380) m.trail = Math.max(R, m.trail - Math.max(total * 0.5, (m.trail - R) * 3.5) * dtm);
    m.lastR = R;
    const hitAge = now - m.hitAt;
    // Bleed/burn ticks only flash; real hits (1.5%+ of all HP) also shake the bars.
    const hitShare = m.hitAmt / total;
    const shakeMag = hitAge < 200 && hitShare >= 0.015 && !state.paused ? clamp(hitShare * 260, 3, 12) * (1 - hitAge / 200) : 0;
    const hitFlash = hitAge < 90 ? 1 - hitAge / 90 : 0;

    const nameSize = reelFitSize(g, f.name, 260, 44);
    reelText(g, f.name, outerX, REEL_BAND.nameY, nameSize, f.color, left ? "left" : "right");
    g.save();
    if (shakeMag > 0) g.translate((Math.random() - 0.5) * 2 * shakeMag, (Math.random() - 0.5) * shakeMag);
    const hpTxt = f.alive ? String(Math.ceil(Math.max(0, f.hp))) : "KO";
    // On the last legs the HP number and the last segment throb red with the heartbeat.
    const heart = f.alive ? dangerBeat(f) : 0;
    const hpCol = !f.alive ? "#f43f5e" : hitFlash > 0 ? "#fecaca" : heart > 0.35 ? "#f87171" : "#ffffff";
    reelText(g, hpTxt, innerX, REEL_BAND.nameY, 40 + Math.round(4 * heart), hpCol, left ? "right" : "left");

    // One segment per phase, sized by that phase's HP, anchored at the centre:
    // damage eats the outer segment first and the last phase sits next to "VS".
    // Segment v holds the HP between the phases below it and its own capacity, so the
    // fill (and the trail) come straight from the HP still standing.
    const n = Math.max(1, f.totalPhases);
    const gap = 8;
    const weights = [];
    for (let v = 1; v <= n; v++) weights.push(phaseHpFor(f, v));
    const wSum = weights.reduce((sum, w) => sum + w, 0) || 1;
    const usable = barW - gap * (n - 1);
    // Face-off: the bars start empty and fill segment by segment from "VS" outward,
    // which introduces the phases without a word of text.
    const segDur = INTRO_HP_FILL / n;
    const segs = f.hudSegs || (f.hudSegs = []);
    segs.length = n;
    let cursor = innerX;
    let below = 0;
    for (let v = 1; v <= n; v++) {
      const cap = weights[v - 1];
      const segW = usable * (cap / wSum);
      const sx = left ? cursor - segW : cursor;
      segs[v - 1] = { x: sx, y: barY, w: segW, h: barH };
      reelRoundRect(g, sx, barY, segW, barH, 8);
      g.fillStyle = "rgba(15, 23, 42, 0.88)";
      g.fill();
      let fill = clamp((R - below) / cap, 0, 1);
      if (t !== null) fill *= clamp((t - INTRO_HP_START - (v - 1) * segDur) / segDur, 0, 1);
      const trailFill = t === null ? clamp((m.trail - below) / cap, 0, 1) : 0;
      if (trailFill > fill) {
        const tw = Math.max(6, segW * trailFill);
        reelRoundRect(g, left ? sx + segW - tw : sx, barY, tw, barH, 8);
        g.fillStyle = "rgba(255, 241, 242, 0.92)";
        g.fill();
      }
      if (fill > 0) {
        const fw = Math.max(6, segW * fill);
        reelRoundRect(g, left ? sx + segW - fw : sx, barY, fw, barH, 8);
        g.fillStyle = f.color;
        g.fill();
        if (hitFlash > 0) {
          g.fillStyle = `rgba(255, 255, 255, ${0.65 * hitFlash})`;
          g.fill();
        }
      }
      reelRoundRect(g, sx, barY, segW, barH, 8);
      g.lineWidth = 3;
      g.strokeStyle = f.alive && v === f.phasesLeft ? "rgba(255, 255, 255, 0.9)" : "rgba(148, 163, 184, 0.4)";
      g.stroke();
      cursor = left ? sx - gap : sx + segW + gap;
      below += cap;
    }
    if (heart > 0.02 && segs[0]) {
      const s = segs[0];
      reelRoundRect(g, s.x - 4, s.y - 4, s.w + 8, s.h + 8, 11);
      g.lineWidth = 2 + 5 * heart;
      g.strokeStyle = `rgba(239, 68, 68, ${(0.3 + 0.7 * heart).toFixed(3)})`;
      g.stroke();
    }
    g.restore();
    const ready = drawClashMeter(g, f, left, outerX, barW);

    // Row under the bars: phase tag only (the timer sits under "VS"). The skill rule
    // and pips moved to the ribbon below the arena, where they can be read.
    let tag = `PHASE ${f.totalPhases - f.phasesLeft + 1}/${f.totalPhases}`;
    let tagColor = "#cbd5e1";
    if (!f.alive) {
      tag = "SHATTERED";
      tagColor = "#f43f5e";
    } else if (f.phasesLeft === 1 && f.totalPhases > 1) {
      tag = "LAST PHASE!";
      tagColor = Math.floor(animNow() / 260) % 2 === 0 ? "#f43f5e" : "#fde047";
    }
    const pb = state.lastPhaseBreak;
    if (f.alive && pb && pb.victim === slot && state.elapsed - pb.at < 1.2) {
      tagColor = Math.floor((state.elapsed - pb.at) / 0.15) % 2 === 0 ? "#ffffff" : f.color;
    }
    if (currentLeagueEpisode()) tag = `${leagueRecord(ARCHETYPES.indexOf(f.kit))} • ${tag}`;
    // An overcharged core waits for the other one to fill up: the tag announces it
    // until the clash starts (usually about a second, sometimes several).
    if (ready) {
      tag = "CLASH READY!";
      tagColor = Math.sin(animNow() / 95) > 0 ? "#ffffff" : "#fde047"; // in step with the meter
    }
    reelText(g, tag, outerX, REEL_BAND.tagY, reelFitSize(g, tag, 225, 30, 800), tagColor, left ? "left" : "right", 800);
  }

  // Clash meter under the HP bar: the tension that starts a Blade Storm Clash once both
  // cores reach 100. It fills from the outer edge toward "VS", so the two meters race
  // to the middle and the ~6 s between clashes reads as a countdown. Gold for both
  // cores: it is clash energy, not health. Returns true while the core is overcharged.
  function drawClashMeter(g, f, left, outerX, barW) {
    const now = animNow();
    const y = REEL_BAND.meterY;
    const h = REEL_BAND.meterH;
    const x0 = left ? outerX : outerX - barW;
    const target = clamp(f.tension || 0, 0, 100);
    // Render-only memo: the fill eases toward the tension, and the clash start (both
    // meters spent at once) flashes the spent bar white as it drains.
    const m = f.hudMeter || (f.hudMeter = { v: target, lastT: now, spentAt: -1e9 });
    const dt = clamp((now - m.lastT) / 1000, 0, 0.1);
    m.lastT = now;
    if (target < m.v - 40) m.spentAt = now;
    m.v += (target - m.v) * Math.min(1, dt * (target < m.v ? 9 : 14));
    if (introClock() !== null || Math.abs(target - m.v) < 0.05) m.v = target;
    const live = f.alive && state.running && !state.finished && !state.koPending && !state.clash.active;
    const ready = live && Boolean(f.overcharged);
    const pulse = ready ? 0.5 + 0.5 * Math.sin(now / 95) : 0;

    reelRoundRect(g, x0, y, barW, h, h / 2);
    if (ready) {
      // Soft halo from two wide translucent strokes (no shadowBlur on the HUD).
      g.save();
      g.strokeStyle = "#fde047";
      g.globalAlpha *= 0.14 + 0.16 * pulse;
      g.lineWidth = 16;
      g.stroke();
      g.globalAlpha *= 1.8;
      g.lineWidth = 8;
      g.stroke();
      g.restore();
    }
    g.fillStyle = "rgba(15, 23, 42, 0.9)";
    g.fill();
    const frac = clamp(m.v / 100, 0, 1);
    if (frac > 0.004) {
      const fw = Math.max(h, barW * frac);
      reelRoundRect(g, left ? x0 : x0 + barW - fw, y, fw, h, h / 2);
      g.fillStyle = ready ? (pulse > 0.5 ? "#ffffff" : "#fde047") : frac >= 0.75 ? "#fde047" : "#f59e0b";
      g.fill();
      // Bright leading edge, so even a slow passive fill visibly moves.
      if (!ready && frac < 0.995) {
        const ex = left ? x0 + fw - 5 : x0 + barW - fw + 1;
        g.fillStyle = "rgba(255, 251, 235, 0.95)";
        g.fillRect(ex, y + 2, 4, h - 4);
      }
    }
    // Quarter notches: progress toward the clash can be read at a glance.
    g.fillStyle = "rgba(2, 6, 23, 0.75)";
    for (let k = 1; k < 4; k++) g.fillRect(x0 + (barW * k) / 4 - 1, y + 1, 2, h - 2);
    const spent = now - m.spentAt;
    if (spent < 260) {
      reelRoundRect(g, x0, y, barW, h, h / 2);
      g.fillStyle = `rgba(255, 255, 255, ${(0.85 * (1 - spent / 260)).toFixed(3)})`;
      g.fill();
    }
    reelRoundRect(g, x0, y, barW, h, h / 2);
    g.lineWidth = 2;
    g.strokeStyle = ready ? "#ffffff" : frac >= 0.75 ? "rgba(253, 224, 71, 0.85)" : "rgba(148, 163, 184, 0.45)";
    g.stroke();
    return ready;
  }

  // A skill card: the face-off card and the ribbon slot are one component, so what
  // viewers start reading during the intro keeps standing below the arena.
  // Line 1: skill name (the same word that pops when it fires). Line 2: what the
  // pips count, then the pips (or a bar when the threshold is an amount of damage).
  function drawSkillCard(g, f, cx, cy, o = {}) {
    const w = REEL_SLOT.w;
    const h = REEL_SLOT.h;
    const grey = Boolean(o.grey);
    g.save();
    g.globalAlpha = clamp(o.alpha ?? 1, 0, 1);
    g.translate(cx, cy);
    g.scale(o.scale ?? 1, o.scale ?? 1);

    reelRoundRect(g, -w / 2, -h / 2, w, h, 20);
    if (o.glow) {
      // Soft halo from two wide translucent strokes instead of a shadowBlur, which is a
      // blur pass on the GPU for both cards on every frame of the Final Showdown.
      const ga = g.globalAlpha;
      g.strokeStyle = f.color;
      g.globalAlpha = ga * 0.12;
      g.lineWidth = o.glow * 1.5;
      g.stroke();
      g.globalAlpha = ga * 0.22;
      g.lineWidth = o.glow * 0.75;
      g.stroke();
      g.globalAlpha = ga;
    }
    g.fillStyle = "rgba(2, 6, 23, 0.88)";
    g.fill();
    if (o.flash > 0) {
      g.save();
      g.globalAlpha *= clamp(o.flash, 0, 1) * 0.6;
      g.fillStyle = f.color;
      g.fill();
      g.restore();
    }
    g.lineWidth = o.border ?? 4;
    g.strokeStyle = grey ? "rgba(148, 163, 184, 0.55)" : o.lit ? "#ffffff" : f.color;
    g.stroke();

    // Morph from the skill intro: the old contents fade out inside this body, then
    // the card's own contents fade in.
    if (o.underlay) o.underlay(g);
    const contentAlpha = clamp(o.contentAlpha ?? 1, 0, 1);
    if (contentAlpha <= 0) {
      g.restore();
      return;
    }
    g.globalAlpha = clamp(o.alpha ?? 1, 0, 1) * contentAlpha;

    const title = skillTitle(f.kit);
    reelText(g, title, 0, -31, reelFitSize(g, title, 320, 44), grey ? "#94a3b8" : f.color);

    const m = skillMeter(f);
    const trig = triggerLabel(f.kit);
    const pr = 12;
    const pipGap = 10;
    const pipsW = m.n > 0 ? m.n * pr * 2 + (m.n - 1) * pipGap : 110;
    const spacing = trig ? 16 : 0;
    const ts = trig ? reelFitSize(g, trig, 320 - pipsW - spacing, 30, 800) : 30;
    g.font = `800 ${ts}px ${REEL_FONT}`;
    const tw = trig ? g.measureText(trig).width : 0;
    let x = -(tw + spacing + pipsW) / 2;
    const y = 33;
    if (trig) {
      reelText(g, trig, x, y, ts, grey ? "#94a3b8" : "#ffffff", "left", 800);
      x += tw + spacing;
    }
    if (m.n > 0) {
      for (let i = 0; i < m.n; i++) {
        const on = !o.empty && !grey && i < m.filled;
        g.beginPath();
        g.arc(x + pr + i * (pr * 2 + pipGap), y, pr, 0, TWO_PI);
        g.fillStyle = m.cooling || grey ? "rgba(148, 163, 184, 0.28)" : on ? (m.ready ? "#ffffff" : f.color) : "rgba(15, 23, 42, 0.95)";
        g.fill();
        g.lineWidth = 3;
        g.strokeStyle = on && !m.cooling ? "#ffffff" : "rgba(148, 163, 184, 0.6)";
        g.stroke();
      }
    } else {
      const bh = 16;
      const frac = o.empty || grey ? 0 : m.frac;
      reelRoundRect(g, x, y - bh / 2, pipsW, bh, 8);
      g.fillStyle = "rgba(15, 23, 42, 0.95)";
      g.fill();
      if (frac > 0) {
        reelRoundRect(g, x, y - bh / 2, Math.max(12, pipsW * frac), bh, 8);
        g.fillStyle = frac > 0.65 ? "#ffffff" : f.color;
        g.fill();
      }
      reelRoundRect(g, x, y - bh / 2, pipsW, bh, 8);
      g.lineWidth = 3;
      g.strokeStyle = "rgba(255, 255, 255, 0.7)";
      g.stroke();
    }

    // How many times the skill has fired: a small pill sitting on the top edge.
    if (o.count > 0) {
      const label = `×${o.count}`;
      reelRoundRect(g, w / 2 - 82, -h / 2 - 16, 64, 32, 16);
      g.fillStyle = grey ? "#475569" : f.color;
      g.fill();
      g.font = `900 22px ${REEL_FONT}`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = "#0f172a";
      g.fillText(label, w / 2 - 50, -h / 2);
    }
    g.restore();
  }

  // Ready to fire on the next trigger (or charged, like ABYSS's siphon).
  function skillAlmostReady(f) {
    const m = skillMeter(f);
    if (m.cooling) return false;
    if (m.ready) return true;
    return m.n > 0 ? m.n > 1 && m.filled === m.n - 1 : m.frac >= 0.75;
  }

  // Live numbers under each skill card (crits, heals, damage) plus the skill's
  // active + secret descriptions, so viewers clearly see both kits.
  const REEL_STATS = { top: 1484, h: 278 };
  const statsPanelCache = new Map();

  function getCachedStatsBackdrop(f, w, h, grey, isAwake) {
    // Keyed on the skill sentence too: its numbers follow the ruleset (S1 vs S2).
    const key = `${f.id}:${f.color}:${w}x${h}:${grey ? 1 : 0}:${isAwake ? 1 : 0}:${skillBlurb(f.kit)}`;
    const hit = statsPanelCache.get(key);
    if (hit) return hit;
    const off = document.createElement("canvas");
    off.width = w + 8;
    off.height = h + 8;
    const og = off.getContext("2d");
    const ox = 4;
    const oy = 4;

    reelRoundRect(og, ox, oy, w, h, 18);
    og.fillStyle = "rgba(2, 6, 23, 0.84)";
    og.fill();
    og.lineWidth = 2;
    og.strokeStyle = grey ? "rgba(148, 163, 184, 0.35)" : `rgba(${f.rgb.join(",")}, 0.55)`;
    og.stroke();

    const colW = w / 3;
    ["DMG", "CRIT", "HEAL"].forEach((label, i) => {
      reelText(og, label, ox + colW * (i + 0.5), oy + 70, 18, "#94a3b8", "center", 800);
    });

    og.beginPath();
    og.moveTo(ox + 22, oy + 90);
    og.lineTo(ox + w - 22, oy + 90);
    og.lineWidth = 2;
    og.strokeStyle = "rgba(148, 163, 184, 0.25)";
    og.stroke();
    const { lines, size } = wrapReelText(og, skillBlurb(f.kit), w - 40, 24, 2);
    lines.forEach((ln, i) => reelText(og, ln, ox + w / 2, oy + 116 + i * (size + 5), size, grey ? "#94a3b8" : "#f1f5f9", "center", 700));

    og.beginPath();
    og.moveTo(ox + 22, oy + 174);
    og.lineTo(ox + w - 22, oy + 174);
    og.lineWidth = 1.5;
    og.strokeStyle = grey ? "rgba(148, 163, 184, 0.2)" : "rgba(253, 224, 71, 0.28)";
    og.stroke();

    const pillW = 140;
    const pillH = 24;
    const pillY = oy + 183;
    reelRoundRect(og, ox + w / 2 - pillW / 2, pillY, pillW, pillH, 6);
    og.fillStyle = grey ? "rgba(148, 163, 184, 0.25)" : isAwake ? "#fde047" : "rgba(250, 204, 21, 0.22)";
    og.fill();
    if (!grey && !isAwake) {
      og.lineWidth = 1.5;
      og.strokeStyle = "rgba(253, 224, 71, 0.55)";
      og.stroke();
    }
    og.font = `900 15px ${REEL_FONT}`;
    og.textAlign = "center";
    og.textBaseline = "middle";
    og.fillStyle = grey ? "#cbd5e1" : isAwake ? "#020617" : "#fde047";
    og.fillText("SECRET SKILL", ox + w / 2, pillY + pillH * 0.5 + 1);

    const secBlur = String(f.kit.secretShort || f.kit.awakeDesc || "");
    const sec = wrapReelText(og, secBlur, w - 36, 23, 2);
    sec.lines.forEach((ln, i) => reelText(og, ln, ox + w / 2, pillY + 42 + i * (sec.size + 4), sec.size, grey ? "#94a3b8" : isAwake ? "#fde047" : "#fef9c3", "center", 700));

    if (statsPanelCache.size > 32) statsPanelCache.clear();
    statsPanelCache.set(key, off);
    return off;
  }

  function drawStatsPanel(g, f, slot, o = {}) {
    const w = REEL_SLOT.w;
    const x = REEL_SLOT.cx[slot] - w / 2;
    const y = REEL_STATS.top;
    const h = REEL_STATS.h;
    const grey = Boolean(o.grey);
    const isAwake = (f.phaseStage || 1) >= 3 || (f.overdriveTimer || 0) > 0;
    const backdrop = getCachedStatsBackdrop(f, w, h, grey, isAwake);

    g.save();
    g.globalAlpha = clamp(o.alpha ?? 1, 0, 1);
    g.drawImage(backdrop, x - 4, y - 4);

    // Values pop in the fighter's colour for a moment when a crit or heal lands.
    const now = animNow();
    const memo = f.hudStats || (f.hudStats = { crit: f.critsLanded, heal: Math.round(f.healedTotal), critAt: -1e9, healAt: -1e9 });
    const heal = Math.round(f.healedTotal);
    if (f.critsLanded !== memo.crit) { memo.crit = f.critsLanded; memo.critAt = now; }
    if (heal !== memo.heal) { memo.heal = heal; memo.healAt = now; }
    const stats = [
      String(Math.round(f.damageDealt)),
      String(f.critsLanded),
      `+${heal}`,
    ];
    const ats = [-1e9, memo.critAt, memo.healAt];
    const colW = w / 3;
    for (let i = 0; i < 3; i++) {
      const sx = x + colW * (i + 0.5);
      const hot = !grey && now - ats[i] < 450;
      reelText(g, stats[i], sx, y + 38, hot ? 38 : 34, grey ? "#94a3b8" : hot ? f.color : "#ffffff");
    }
    g.restore();
  }

  function drawReelRoyaleLeaderboard(g) {
    const fs = state.fighters;
    const ranked = [...fs].sort((a, b) => {
      if (a.alive !== b.alive) return a.alive ? -1 : 1;
      if (a.alive && b.alive) {
        const ra = remainingHp(a) / totalHpFor(a);
        const rb = remainingHp(b) / totalHpFor(b);
        if (Math.abs(rb - ra) > 0.001) return rb - ra;
        return (b.kills || 0) - (a.kills || 0);
      }
      return (b.eliminatedOrder || 0) - (a.eliminatedOrder || 0);
    });
    const shown = ranked.slice(0, Math.min(16, ranked.length));
    const cols = shown.length <= 4 ? 2 : shown.length <= 9 ? 3 : 4;
    const rows = Math.ceil(shown.length / cols);
    const padX = REEL_MARGIN_X;
    const gap = cols >= 4 ? 12 : 16;
    const cardW = (REEL_W - padX * 2 - gap * (cols - 1)) / cols;
    const totalH = 420;
    const rowGap = cols >= 4 ? 10 : 12;
    const cardH = Math.min(128, (totalH - rowGap * (rows - 1)) / rows);
    const startY = REEL_SLOT.top;

    g.save();
    shown.forEach((f, idx) => {
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      const x = padX + c * (cardW + gap);
      const y = startY + r * (cardH + rowGap);
      g.save();
      g.globalAlpha = f.alive ? 1 : 0.42;
      reelRoundRect(g, x, y, cardW, cardH, 14);
      g.fillStyle = "rgba(2, 6, 23, 0.88)";
      g.fill();
      g.lineWidth = f.alive && idx === 0 ? 3 : 2;
      g.strokeStyle = f.alive ? f.color : "rgba(148, 163, 184, 0.35)";
      g.stroke();

      const dense4 = cols >= 4;
      const hpStr = f.alive ? `${Math.ceil(Math.max(0, f.hp))}${dense4 ? "" : " HP"}` : "OUT";
      reelText(g, `#${idx + 1} ${f.name}`, x + 10, y + Math.round(cardH * 0.28), dense4 ? 17 : shown.length > 6 ? 20 : 25, f.color, "left");
      reelText(g, hpStr, x + cardW - 10, y + Math.round(cardH * 0.28), dense4 ? 17 : shown.length > 6 ? 19 : 24, f.alive ? "#ffffff" : "#f43f5e", "right");

      const barX = x + 10;
      const barY = y + Math.round(cardH * 0.50);
      const barW = cardW - 20;
      const barH = dense4 ? 8 : 10;
      reelRoundRect(g, barX, barY, barW, barH, 4);
      g.fillStyle = "rgba(15, 23, 42, 0.9)";
      g.fill();
      const fillRatio = f.alive ? clamp(remainingHp(f) / totalHpFor(f), 0, 1) : 0;
      if (fillRatio > 0) {
        reelRoundRect(g, barX, barY, Math.max(8, barW * fillRatio), barH, 4);
        g.fillStyle = f.color;
        g.fill();
      }
      const foot = dense4 ? `P${f.phasesLeft}/${f.totalPhases} · ${Math.round(f.damageDealt)}D · ${f.kills || 0}K` : `P${f.phasesLeft}/${f.totalPhases}  •  DMG ${Math.round(f.damageDealt)}  •  KO ${f.kills || 0}`;
      reelText(g, foot, x + 10, y + Math.round(cardH * 0.78), dense4 ? 14 : shown.length > 6 ? 16 : 19, "#cbd5e1", "left", 700);
      g.restore();
    });
    g.restore();
  }

  function drawReelRoyaleHud(g) {
    const fs = state.fighters;
    const aliveCnt = fs.filter((f) => f.alive).length;
    reelText(g, `ALIVE ${aliveCnt}/${fs.length}  •  ${formatTime(state.elapsed)}`, REEL_W / 2, 258, 24, "#fde047", "center", 900);
    const cols = fs.length <= 4 ? 2 : fs.length <= 9 ? 3 : 4;
    const shown = fs.slice(0, Math.min(16, fs.length));
    const gapX = 10;
    const gapY = 6;
    const padX = REEL_MARGIN_X;
    const cellW = (REEL_W - padX * 2 - gapX * (cols - 1)) / cols;
    const rows = Math.ceil(shown.length / cols);
    const cellH = Math.min(52, Math.floor((114 - gapY * (rows - 1)) / rows));
    const baseY = 278;
    shown.forEach((f, idx) => {
      const c = idx % cols;
      const r = Math.floor(idx / cols);
      const x = padX + c * (cellW + gapX);
      const y = baseY + r * (cellH + gapY);
      g.save();
      g.globalAlpha = f.alive ? 1 : 0.36;
      reelRoundRect(g, x, y, cellW, cellH, 8);
      g.fillStyle = "rgba(2, 6, 23, 0.88)";
      g.fill();
      const fill = f.alive ? clamp(remainingHp(f) / totalHpFor(f), 0, 1) : 0;
      if (fill > 0) {
        reelRoundRect(g, x + 2, y + 2, Math.max(6, (cellW - 4) * fill), cellH - 4, 6);
        g.globalAlpha = f.alive ? 0.28 : 0;
        g.fillStyle = f.color;
        g.fill();
        g.globalAlpha = f.alive ? 1 : 0.36;
      }
      g.lineWidth = 2;
      g.strokeStyle = f.alive ? f.color : "rgba(148, 163, 184, 0.35)";
      g.stroke();
      const fSize = rows >= 4 ? 15 : rows === 3 ? 18 : 22;
      reelText(g, f.name, x + 10, y + cellH * 0.5, fSize, f.color, "left");
      reelText(g, f.alive ? String(Math.ceil(f.hp)) : "OUT", x + cellW - 10, y + cellH * 0.5, fSize, f.alive ? "#ffffff" : "#f43f5e", "right");
      g.restore();
    });
  }

  // The two skill cards below the arena. During a plain face-off each card grows
  // out of its core, pauses in the empty lower arena, then drops into its slot;
  // after a skill intro the description cards morph straight into the slots.
  function drawSkillRibbon(g) {
    const fs = state.fighters;
    if (fs.length < 2) return;
    if (fs.length > 2) {
      drawReelRoyaleLeaderboard(g);
      return;
    }
    const t = introClock();
    const koP = state.finished ? 1 : state.koPending ? clamp((state.koDuration - state.koTimer) / 0.5, 0, 1) : 0;
    const champ = koP > 0 ? fs.find((f) => f.alive) : null;
    const showdown = state.finalShowdownTriggered && fs.every((f) => f.alive) && !state.finished;
    const morph = state.preroll.used;
    const land = morph ? INTRO_MORPH_LAND : INTRO_CARD_LAND;

    fs.forEach((f, slot) => {
      const cx = REEL_SLOT.cx[slot];
      if (state.preroll.active) {
        // Keep only the resting target frames visible below until preroll hands off to morph.
        g.save();
        g.globalAlpha = 0.3;
        reelRoundRect(g, cx - REEL_SLOT.w / 2, REEL_SLOT.top, REEL_SLOT.w, REEL_SLOT.h, 20);
        g.lineWidth = 3;
        g.strokeStyle = f.color;
        g.stroke();
        g.restore();
        return;
      }
      if (t !== null && t >= land) drawStatsPanel(g, f, slot, { alpha: clamp((t - land) / 0.15, 0, 1) });
      if (t !== null && morph) {
        if (t < land) {
          g.save();
          g.globalAlpha = 0.3;
          reelRoundRect(g, cx - REEL_SLOT.w / 2, REEL_SLOT.top, REEL_SLOT.w, REEL_SLOT.h, 20);
          g.lineWidth = 3;
          g.strokeStyle = f.color;
          g.stroke();
          g.restore();
        }
        // One card body shrinks from the description card into the slot; the
        // description fades out inside it (0.10-0.22 s), then the ribbon content
        // fades in (0.20-0.32 s), so the two layers never pile up.
        const e = easeInOut(clamp(t / land, 0, 1));
        const fromY = PREROLL_CARD.cy[slot];
        const descAlpha = 1 - clamp((t - 0.1) / 0.12, 0, 1);
        const k = REEL_SLOT.w / PREROLL_CARD.w;
        drawSkillCard(g, f, lerp(REEL_W / 2, cx, e), lerp(fromY, REEL_SLOT_CY, e), {
          scale: lerp(1 / k, 1, e),
          contentAlpha: clamp((t - 0.2) / 0.12, 0, 1),
          underlay: descAlpha > 0 ? (gg) => {
            gg.save();
            gg.scale(k, k);
            gg.translate(-REEL_W / 2, -fromY);
            drawSkillIntroCard(gg, f, slot, 0, descAlpha, true);
            gg.restore();
          } : null,
          flash: t >= land ? clamp(1 - (t - land) / 0.1, 0, 1) : 0,
          empty: true,
        });
        return;
      }
      if (t !== null) {
        if (t < INTRO_CARD_LAND) {
          g.save();
          g.globalAlpha = 0.3;
          reelRoundRect(g, cx - REEL_SLOT.w / 2, REEL_SLOT.top, REEL_SLOT.w, REEL_SLOT.h, 20);
          g.lineWidth = 3;
          g.strokeStyle = f.color;
          g.stroke();
          g.restore();
        }
        const [a, b] = INTRO_CARD_IN[slot];
        if (t < a) return;
        let x = cx;
        let y = REEL_CARD_STAGE_Y;
        let scale = 1;
        let alpha = 1;
        let flash = 0;
        if (t < b) {
          const p = (t - a) / (b - a);
          x = lerp(toReelX(f.x), cx, easeOutCubic(p));
          y = lerp(toReelY(f.y), REEL_CARD_STAGE_Y, easeOutCubic(p));
          scale = 0.25 + 0.75 * easeOutBack(p);
          alpha = clamp(p * 3, 0, 1);
        } else if (t >= INTRO_CARD_DROP[0] && t < INTRO_CARD_DROP[1]) {
          const p = (t - INTRO_CARD_DROP[0]) / (INTRO_CARD_DROP[1] - INTRO_CARD_DROP[0]);
          y = lerp(REEL_CARD_STAGE_Y, REEL_SLOT_CY, easeInOut(p));
        } else if (t >= INTRO_CARD_DROP[1]) {
          y = REEL_SLOT_CY;
          flash = clamp(1 - (t - INTRO_CARD_LAND) / 0.1, 0, 1);
        }
        drawSkillCard(g, f, x, y, { scale, alpha, flash, empty: true });
        return;
      }

      // Sim time stops at the KO, so a skill fired on the last tick would flash forever.
      // The card lights up when the skill's light streak (drawSkillLinks) reaches it.
      const since = state.elapsed - f.skillFiredAt - SKILL_LINK;
      const firing = koP === 0 && since >= 0 && since < 0.3;
      const o = { count: f.skillCount };
      if (firing) {
        o.flash = clamp(1 - since / 0.15, 0, 1);
        o.scale = 1 + 0.08 * Math.sin((Math.PI * since) / 0.3);
      } else if (f.alive && !state.finished && skillAlmostReady(f)) {
        const ph = (animNow() % 500) / 500;
        o.border = 4 + 4 * (0.5 - 0.5 * Math.cos(ph * TWO_PI));
        o.glow = 18;
      }
      if (showdown) o.glow = Math.max(o.glow || 0, 22);
      if (champ) {
        if (f === champ) {
          o.lit = koP > 0.5;
          o.glow = 26 * koP;
        } else {
          o.grey = koP > 0.5;
          o.alpha = 1 - 0.35 * koP;
        }
      }
      drawStatsPanel(g, f, slot, { grey: o.grey, alpha: o.alpha });
      drawSkillCard(g, f, cx, REEL_SLOT_CY, o);
      if (firing) {
        const rp = clamp(since / 0.28, 0, 1);
        const pad = 28 * easeOutCubic(rp);
        g.save();
        g.globalCompositeOperation = "lighter";
        g.globalAlpha = (1 - rp) * 0.85;
        reelRoundRect(g, cx - REEL_SLOT.w / 2 - pad * 0.5, REEL_SLOT.top - pad * 0.5, REEL_SLOT.w + pad, REEL_SLOT.h + pad, 20 + pad * 0.3);
        g.lineWidth = Math.max(2, 7 * (1 - rp));
        g.strokeStyle = f.color;
        g.stroke();
        g.restore();
      }
    });
  }

  // --- Reels frame effects: drawing (see reelFx near the top of the file) ---
  const SKILL_LINK = 0.14; // s (sim time) for a fired skill's light to reach its card

  // A fired skill sends a streak of light from the core down to its card, so the
  // viewer connects what happened in the arena with the card that lights up.
  function drawSkillLinks(g) {
    if (state.fighters.length > 2 || introClock() !== null || state.koPending || state.finished) return;
    state.fighters.forEach((f, slot) => {
      const since = state.elapsed - f.skillFiredAt;
      if (!f.alive || since < 0 || since >= SKILL_LINK) return;
      const p = since / SKILL_LINK;
      const [x0, y0] = arenaToReel(f.x, f.y);
      const x1 = REEL_SLOT.cx[slot];
      const y1 = REEL_SLOT.top + 8;
      const head = p * p;
      const tail = Math.max(0, head - 0.45);
      const hx = lerp(x0, x1, head);
      const hy = lerp(y0, y1, head);
      g.save();
      g.globalCompositeOperation = "lighter";
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(lerp(x0, x1, tail), lerp(y0, y1, tail));
      g.lineTo(hx, hy);
      g.lineWidth = 18;
      g.globalAlpha = 0.45;
      g.strokeStyle = f.color;
      g.stroke();
      g.lineWidth = 10;
      g.globalAlpha = 0.95;
      g.stroke();
      g.lineWidth = 4;
      g.strokeStyle = "#ffffff";
      g.stroke();
      g.beginPath();
      g.arc(hx, hy, 14, 0, TWO_PI);
      g.fillStyle = "#ffffff";
      g.fill();
      g.restore();
    });
  }

  function newEmber(scatter) {
    const life = 5 + Math.random() * 6;
    return {
      x: Math.random() * REEL_W,
      y: scatter ? Math.random() * REEL_H : REEL_H + 10,
      vy: 28 + Math.random() * 52,
      r: 2.2 + Math.random() * 3.0,
      alpha: 0.22 + Math.random() * 0.25,
      sway: 0.6 + Math.random() * 1.2,
      phase: Math.random() * TWO_PI,
      life,
      maxLife: life,
    };
  }

  // Advances every frame effect by the render clock (frozen while paused).
  function stepReelFx() {
    const now = animNow();
    const dt = clamp((now - reelFx.last) / 1000, 0, 0.05);
    reelFx.last = now;
    if (!reelFx.embers.length) for (let i = 0; i < 26; i++) reelFx.embers.push(newEmber(true));
    stepKoLook(reelFx, true);
    if (dt <= 0) return;
    const hot = state.finalShowdownTriggered && !state.finished ? 1.85 : state.domain.active && !state.finished ? 1.35 : 1;
    for (const e of reelFx.embers) {
      e.y -= e.vy * hot * dt;
      e.x += Math.sin((now / 1000) * e.sway + e.phase) * 14 * dt;
      e.life -= dt;
      if (e.y < -10 || e.life <= 0) Object.assign(e, newEmber(false));
    }
    for (let i = reelFx.shards.length - 1; i >= 0; i--) {
      const s = reelFx.shards[i];
      s.vy += 1800 * dt;
      s.vx *= Math.pow(0.55, dt);
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += s.vr * dt;
      s.life -= dt;
      if (s.life <= 0 || s.y > REEL_H + 80) reelFx.shards.splice(i, 1);
    }
    const drag = Math.pow(0.3, dt);
    for (let i = reelFx.confetti.length - 1; i >= 0; i--) {
      const c = reelFx.confetti[i];
      if (c.delay > 0) {
        c.delay -= dt;
        continue;
      }
      c.vx *= drag;
      c.vy = c.vy * drag + 900 * dt;
      c.x += (c.vx + Math.sin(c.flip) * 40) * dt;
      c.y += c.vy * dt;
      c.rot += c.vr * dt;
      c.flip += 9 * dt;
      c.life -= dt;
      if (c.life <= 0 || c.y > REEL_H + 40) reelFx.confetti.splice(i, 1);
    }
    reelFx.flashes = reelFx.flashes.filter((fl) => now - fl.at < fl.dur * 1000);
    reelFx.rings = reelFx.rings.filter((rg) => now - rg.at < rg.dur * 1000);
    if (reelFx.stamp && now - reelFx.stamp.at >= reelFx.stamp.dur * 1000) reelFx.stamp = null;
  }

  // Embers drifting up the frame, in each fighter's colour on its half. Drawn behind
  // the arena, so they only show in the bands and margins around it.
  function drawEmbers(g) {
    const fs = state.fighters;
    const hot = state.finalShowdownTriggered && !state.finished ? 1.55 : state.domain.active && !state.finished ? 1.25 : 1;
    g.save();
    g.globalCompositeOperation = "lighter";
    g.lineCap = "round";
    for (const e of reelFx.embers) {
      const f = fs[e.x < REEL_W / 2 ? 0 : 1];
      const fade = clamp(e.life / 1.2, 0, 1) * clamp((e.maxLife - e.life) / 0.8, 0, 1);
      const a = clamp(e.alpha * fade * hot, 0, 1);
      const col = f ? f.color : "#94a3b8";

      g.strokeStyle = col;
      g.lineWidth = e.r * 1.6;
      g.globalAlpha = a * 0.85;
      g.beginPath();
      g.moveTo(e.x, e.y);
      g.lineTo(e.x, e.y + e.vy * 0.14 * hot);
      g.stroke();

      g.fillStyle = "#ffffff";
      g.globalAlpha = a * 0.72;
      g.beginPath();
      g.arc(e.x, e.y, e.r * 0.65, 0, TWO_PI);
      g.fill();
    }
    g.restore();
  }

  // Manga speed lines converging on the action, clipped to the arena: KO slow-mo,
  // Force Clash, Black Flash, Guard Break, Phase Break, Overdrive, and Miracle.
  function drawSpeedLines(g) {
    const now = animNow();
    let strength = fxLeft(reelFx.speedBurst, now) * 0.82;
    let color = reelFx.speedBurst.color || "#ffffff";
    let fx = reelFx.speedBurst.x;
    let fy = reelFx.speedBurst.y;
    if (state.koPending) {
      const age = (state.koDuration || 2) - state.koTimer;
      const koStr = clamp(1 - age / 1.5, 0, 1);
      if (koStr >= strength) {
        strength = koStr;
        color = "#ffffff";
        [fx, fy] = arenaToReel(state.koFocus.x, state.koFocus.y);
      }
    } else if (state.clash.active) {
      const u = clamp((state.clash.timer - 0.35) / 1.50, 0, 1);
      const clashStr = state.clash.timer < 0.35 ? 0.38 : 0.55 + 0.36 * u;
      if (clashStr >= strength) {
        const lead = state.fighters[state.clash.balance >= 0 ? state.clash.p1Idx : state.clash.p2Idx];
        strength = clashStr;
        color = u > 0.68 && lead ? lead.color : "#ffffff";
        [fx, fy] = arenaToReel(state.clash.midX, state.clash.midY);
      }
    }
    if (strength <= 0) return;
    g.save();
    reelRoundRect(g, REEL_ARENA.x, REEL_ARENA.y, REEL_ARENA.size, REEL_ARENA.size, 24);
    g.clip();
    drawRadialSpeedLines(g, fx, fy, strength, color, 1000, 240, 170);
    g.restore();
  }

  // The world goes quiet around the arena as the tension rises: everything behind the
  // arena, HUD and ribbon darkens (they are drawn on top and stay bright).
  function drawTensionDim(g) {
    const a = 0.4 * tensionFx.level;
    if (a < 0.01) return;
    g.fillStyle = `rgba(2, 4, 10, ${a.toFixed(3)})`;
    g.fillRect(0, 0, REEL_W, REEL_H);
  }

  // A core on its last legs (final phase, under 30% HP): its side of the frame
  // pulses red on every heartbeat.
  function drawDanger(g) {
    if (!state.running || state.finished || state.koPending || introClock() !== null) return;
    state.fighters.forEach((f, slot) => {
      if (!f.alive || f.phasesLeft !== 1) return;
      const share = f.hp / Math.max(1, f.maxHp);
      if (share >= TENSION.danger) return;
      const beat = dangerBeat(f);
      const a = (0.14 + 0.36 * beat) * (1 - (share / TENSION.danger) * 0.4);
      const x0 = slot % 2 === 0 ? 0 : REEL_W;
      const x1 = slot % 2 === 0 ? 300 : REEL_W - 300;
      const grad = g.createLinearGradient(x0, 0, x1, 0);
      grad.addColorStop(0, `rgba(239, 68, 68, ${a})`);
      grad.addColorStop(1, "rgba(239, 68, 68, 0)");
      g.fillStyle = grad;
      g.fillRect(Math.min(x0, x1), 0, 300, REEL_H);
    });
  }

  // FIGHT! / K.O.: slams in from big, holds, then lifts away.
  function drawStamp(g) {
    const st = reelFx.stamp;
    if (!st) return;
    const t = (animNow() - st.at) / 1000;
    if (t < 0 || t >= st.dur) return;
    const inP = clamp(t / 0.12, 0, 1);
    const outP = clamp((t - (st.dur - 0.16)) / 0.16, 0, 1);
    const scale = (2.3 - 1.3 * easeOutCubic(inP)) * (1 + 0.12 * outP);
    const cx = REEL_W / 2;
    const cy = st.y;
    g.save();
    if (t < 0.32) {
      const rp = t / 0.32;
      g.globalAlpha = (1 - rp) * 0.8;
      g.beginPath();
      g.arc(cx, cy, 90 + 360 * easeOutCubic(rp), 0, TWO_PI);
      g.lineWidth = 2 + 14 * (1 - rp);
      g.strokeStyle = st.color;
      g.stroke();
    }
    g.globalAlpha = clamp(inP * 2, 0, 1) * (1 - outP);
    g.translate(cx, cy);
    g.rotate(-0.06);
    g.scale(scale, scale);
    g.font = `italic 900 ${st.size}px ${REEL_FONT}`;
    // Longer stamps ("LAST HIT WINS!") shrink to fit the frame once landed.
    const fitW = g.measureText(st.text).width;
    if (fitW > REEL_W - 140) g.scale((REEL_W - 140) / fitW, (REEL_W - 140) / fitW);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    // Halo from a wide translucent stroke in the stamp colour. A 36px shadowBlur on
    // letters this big (scaled up to 2.3x while slamming in) is a huge blur pass for
    // the GPU, right at the busiest moments of a clip.
    const ga = g.globalAlpha;
    g.globalAlpha = ga * 0.3;
    g.lineWidth = 34;
    g.strokeStyle = st.color;
    g.strokeText(st.text, 0, 0);
    g.globalAlpha = ga;
    g.lineWidth = 16;
    g.strokeStyle = "#020617";
    g.strokeText(st.text, 0, 0);
    const grad = g.createLinearGradient(0, -st.size / 2, 0, st.size / 2);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.55, st.color);
    grad.addColorStop(1, st.color);
    g.fillStyle = grad;
    g.fillText(st.text, 0, 0);
    g.restore();
  }

  function drawShards(g) {
    for (const s of reelFx.shards) {
      g.save();
      g.globalAlpha = clamp(s.life / 0.35, 0, 1);
      g.translate(s.x, s.y);
      g.rotate(s.rot);
      g.beginPath();
      s.pts.forEach(([px, py], k) => (k ? g.lineTo(px, py) : g.moveTo(px, py)));
      g.closePath();
      g.fillStyle = s.color;
      g.fill();
      g.lineWidth = 1.1;
      g.strokeStyle = "rgba(255, 255, 255, 0.52)";
      g.stroke();
      g.restore();
    }
  }

  function drawConfetti(g) {
    for (const c of reelFx.confetti) {
      if (c.delay > 0) continue;
      g.save();
      g.globalAlpha = clamp(c.life / 0.5, 0, 1);
      g.translate(c.x, c.y);
      g.rotate(c.rot);
      g.scale(1, Math.cos(c.flip)); // tumbling paper
      g.fillStyle = c.color;
      g.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      g.restore();
    }
  }

  // Full-frame flashes (white pop, dark impact frame) and coloured edge glows.
  function drawFlashes(g) {
    drawFxFlashes(g, reelFx, animNow(), REEL_W, REEL_H, 360, 1150);
  }

  // Colour and light for the bands nobody can read through the app UI: the top
  // glows sit behind the HUD, the bottom glows behind the ribbon, and both pulse in
  // the colour of whoever just broke a phase.
  function drawReelGlows(g) {
    const fs = state.fighters;
    if (fs.length < 2) return;
    const pb = state.lastPhaseBreak;
    const pbAge = pb ? state.elapsed - pb.at : 99;
    const pulse = pbAge < 0.4 ? 1 - pbAge / 0.4 : 0;
    const glowFs = fs.length <= 2 ? fs : [...fs].filter((x) => x.alive).slice(0, 2);
    glowFs.forEach((f, slot) => {
      const rgb = (pulse > 0 && fs[pb.breaker] ? fs[pb.breaker] : f).rgb.join(",");
      const gx = slot === 0 ? 180 : REEL_W - 180;
      const top = g.createRadialGradient(gx, 340, 10, gx, 340, 420);
      top.addColorStop(0, `rgba(${rgb}, ${0.28 + 0.14 * pulse})`);
      top.addColorStop(1, "rgba(5, 9, 19, 0)");
      g.fillStyle = top;
      g.fillRect(0, 0, REEL_W, 900);

      const bx = REEL_SLOT.cx[slot % 2];
      const hot = f.alive && !state.finished && introClock() === null && skillAlmostReady(f) ? 0.07 : 0;
      const bottom = g.createRadialGradient(bx, 1400, 10, bx, 1400, 300);
      bottom.addColorStop(0, `rgba(${rgb}, ${Math.min(0.25, 0.16 + hot + 0.09 * pulse)})`);
      bottom.addColorStop(1, "rgba(5, 9, 19, 0)");
      g.fillStyle = bottom;
      g.fillRect(0, 1100, REEL_W, 600);
    });
  }

  // ---- Episode story: one pre-match angle per league episode for the opening hook, the
  // "call it" prompt, the captions, the cover and the League panel. It reads only the
  // results of the episodes before it and past seasons, so it never gives its own
  // episode away and reads the same before and after the episode is played.
  // Presentation only: no rng(), nothing here touches the duel.
  const STORY_PROMPTS = ["CALL IT BEFORE THE KO", "PICK A SIDE BEFORE THE KO", "LOCK IN YOUR PICK", "WHO TAKES THIS ONE?"];
  const STORY_HOOKS = ["WHO WINS?", "WHO TAKES IT?", "PICK A SIDE!"];
  const storyCache = new Map();

  // Stories for every episode of a season, cached on everything they read.
  function leagueStories(lg = league) {
    const key = JSON.stringify([
      lg.season,
      (lg.archive || []).map((x) => [x.season, x.complete, x.champion, x.eps.length]),
      lg.episodes.map((e) => [e.stage, e.a, e.b, e.result ? e.result.w : -1]),
    ]);
    let list = storyCache.get(key);
    if (!list) {
      list = [];
      let prev = "";
      lg.episodes.forEach((e, i) => {
        const story = buildEpisodeStory(lg, i, prev);
        list.push(story);
        prev = story.kind;
      });
      if (storyCache.size > 32) storyCache.clear();
      storyCache.set(key, list);
    }
    return list;
  }

  function episodeStory(ep = currentLeagueEpisode()) {
    if (!ep) return null;
    const i = league.episodes.indexOf(ep);
    return i < 0 ? null : leagueStories(league)[i] || null;
  }

  // Top-4 stakes of a round-robin episode for its two cores, from wins alone, over every
  // outcome of the other unplayed round-robin episodes. Ties count against each claim,
  // so a claim holds whatever the tiebreak says:
  //   must   - after a loss here, 4 cores are strictly ahead in every outcome, while a
  //            win still leaves a way in;
  //   clinch - after a win here, at most 3 cores are level or ahead in every outcome,
  //            while a loss would not already be enough.
  function playoffStakes(roster, wins, ep, rest) {
    if (rest.length > 10 || roster.length < 5) return null;
    const at = new Map(roster.map((k, i) => [k, i]));
    const ia = at.get(ep.a);
    const ib = at.get(ep.b);
    const pairs = rest.map((e) => [at.get(e.a), at.get(e.b)]);
    if (ia === undefined || ib === undefined || pairs.some(([p, q]) => p === undefined || q === undefined)) return null;
    const out = [0, 1].map(() => ({ outOnLoss: true, outOnWin: true, inOnWin: true, inOnLoss: true }));
    const w = new Array(roster.length);
    for (let mask = 0; mask < 1 << pairs.length; mask++) {
      for (let i = 0; i < w.length; i++) w[i] = wins[i];
      pairs.forEach(([p, q], j) => { w[mask & (1 << j) ? p : q] += 1; });
      [[ia, ib], [ib, ia]].forEach(([x, y], side) => {
        const o = out[side];
        for (const xWins of [true, false]) {
          w[xWins ? x : y] += 1;
          let ahead = 0;
          let level = 0;
          for (let k = 0; k < w.length; k++) {
            if (k === x) continue;
            if (w[k] > w[x]) ahead += 1;
            if (w[k] >= w[x]) level += 1;
          }
          if (xWins) {
            if (level > 3) o.inOnWin = false;
            if (ahead < 4) o.outOnWin = false;
          } else {
            if (ahead < 4) o.outOnLoss = false;
            if (level > 3) o.inOnLoss = false;
          }
          w[xWins ? x : y] -= 1;
        }
      });
    }
    return out.map((o) => ({ must: o.outOnLoss && !o.outOnWin, clinch: o.inOnWin && !o.inOnLoss }));
  }

  // The episode's story: the first angle that holds, skipping the angle the episode
  // before used (playoff stakes always win). { kind, hook, line, prompt }.
  function buildEpisodeStory(lg, idx, prevKind) {
    const ep = lg.episodes[idx];
    const s = lg.season;
    const nm = (k) => (ARCHETYPES[k] ? ARCHETYPES[k].name : "?");
    const A = nm(ep.a);
    const B = nm(ep.b);
    const same = (a, b, p, q) => (a === p && b === q) || (a === q && b === p);
    const base = STORY_PROMPTS[(ep.ep - 1) % STORY_PROMPTS.length];
    const cands = [];
    const add = (kind, hook, line, prompt = base, force = false) => cands.push({ kind, hook, line, prompt, force });
    const prevSeason = (lg.archive || []).find((x) => x.season === s - 1) || null;
    const prevPlayoff = (stage) => (prevSeason ? prevSeason.eps.find((x) => x[0] === stage && same(x[1], x[2], ep.a, ep.b)) : null);
    const champ = prevSeason && prevSeason.complete ? prevSeason.champion : null;
    const rrPrior = lg.episodes.slice(0, idx).filter((e) => e.stage === "RR" && e.result);

    if (ep.stage === "REL") {
      add("rel", "WHO STAYS?", "", "IN OR OUT? CALL IT");
    } else if (ep.stage !== "RR") {
      const isFinal = ep.stage === "FINAL";
      const prompt = isFinal ? "WHO'S THE CHAMP? CALL IT" : "LOSER GOES HOME. CALL IT";
      const met = rrPrior.find((e) => same(e.a, e.b, ep.a, ep.b));
      if (isFinal && prevPlayoff("FINAL")) add("rematch", `S${s - 1} FINAL REMATCH`, `A rematch of the Season ${s - 1} Grand Final.`, prompt);
      if (isFinal && champ !== null && (ep.a === champ || ep.b === champ)) add("repeat", `${nm(champ)}: BACK TO BACK?`, `Season ${s - 1} champion ${nm(champ)} goes for back-to-back titles.`, prompt);
      if (met) add("revenge", `REVENGE FOR ${nm(met.result.l)}?`, `${nm(met.result.l)} lost the round-robin meeting.`, prompt);
      if (isFinal) add("crown", "WHO TAKES THE CROWN?", `One match for the Season ${s} crown.`, prompt);
      else add("semi", "WINNER TO THE FINAL", "Winner goes to the Grand Final, loser goes home.", prompt);
    } else {
      const roster = leagueRoster(lg);
      const st = new Map(roster.map((k) => [k, { w: 0, l: 0, run: 0 }]));
      for (const e of rrPrior) {
        const win = st.get(e.result.w);
        const loss = st.get(e.result.l);
        if (!win || !loss) continue;
        win.w += 1;
        loss.l += 1;
        win.run = win.run > 0 ? win.run + 1 : 1;
        loss.run = loss.run < 0 ? loss.run - 1 : -1;
      }
      const sa = st.get(ep.a) || { w: 0, l: 0, run: 0 };
      const sb = st.get(ep.b) || { w: 0, l: 0, run: 0 };
      const both = [[A, sa], [B, sb]];
      // Every other round-robin episode without a result from before this one.
      const rest = lg.episodes.filter((e, i) => e.stage === "RR" && i !== idx && !(i < idx && e.result));

      const stakes = playoffStakes(roster, roster.map((k) => st.get(k).w), ep, rest);
      if (stakes) {
        const [pa, pb] = stakes;
        if (pa.must && pb.must) add("stakes", "WIN OR GO HOME", "Win or go home: the loser is out of the playoff race.", "WHO SURVIVES? CALL IT", true);
        else if (pa.must || pb.must) {
          const x = pa.must ? A : B;
          add("stakes", `${x} MUST WIN`, `${x} must win to stay in the playoff race.`, "WHO SURVIVES? CALL IT", true);
        } else if (pa.clinch && pb.clinch) add("stakes", "WINNER CLINCHES TOP 4", "The winner clinches a top-4 playoff spot.", base, true);
        else if (pa.clinch || pb.clinch) {
          const x = pa.clinch ? A : B;
          add("stakes", `${x} CAN CLINCH TOP 4`, `A win clinches ${x} a top-4 playoff spot.`, base, true);
        }
      }
      if (prevPlayoff("FINAL")) add("rematch", `S${s - 1} FINAL REMATCH`, `A rematch of the Season ${s - 1} Grand Final.`);
      else if (prevPlayoff("SF1") || prevPlayoff("SF2")) add("rematch", `S${s - 1} SEMIFINAL REMATCH`, `A rematch of a Season ${s - 1} semifinal.`);
      if (champ !== null && (ep.a === champ || ep.b === champ) && !rrPrior.some((e) => e.a === champ || e.b === champ)) {
        add("champ", `THE S${s - 1} CHAMP RETURNS`, `Season ${s - 1} champion ${nm(champ)} opens its title defense.`);
      }
      if (!rrPrior.length) {
        if (relegationEpisode(lg)) add("opener", "THE ROUND ROBIN BEGINS", `The Season ${s} round robin kicks off.`);
        else add("opener", `SEASON ${s} BEGINS`, `Season ${s} kicks off.`);
      }
      const others = roster.filter((k) => k !== ep.a && k !== ep.b).map((k) => st.get(k).w);
      const third = others.length ? Math.max(...others) : 0;
      if (sa.w + sa.l >= 2 && sb.w + sb.l >= 2 && sa.w > third && sb.w > third) {
        add("top", "#1 vs #2", "#1 vs #2 at the top of the table.", "WHO TAKES TOP SPOT? CALL IT");
      }
      const unbeaten = (x) => x.w >= 2 && x.l === 0;
      const winless = (x) => x.l >= 2 && x.w === 0;
      const streakPrompt = "STREAK OR UPSET? CALL IT";
      const u = both.find(([, x]) => unbeaten(x));
      const z = both.find(([, x]) => winless(x));
      if (u && z) add("mismatch", "UNBEATEN vs WINLESS", `${u[0]} is unbeaten (${u[1].w}-0), ${z[0]} is still winless (0-${z[1].l}).`, streakPrompt);
      if (unbeaten(sa) && unbeaten(sb)) add("unbeaten2", "BATTLE OF THE UNBEATEN", `Both are unbeaten (${sa.w}-0 and ${sb.w}-0): one run ends here.`, streakPrompt);
      const hot = both.filter(([, x]) => x.run >= 2).sort((p, q) => q[1].run - p[1].run)[0];
      if (hot) add("hot", `${hot[0]} GOES FOR ${hot[1].run + 1} STRAIGHT`, `${hot[0]} has won ${hot[1].run} in a row.`, streakPrompt);
      const cold = both.filter(([, x]) => x.run <= -2).sort((p, q) => p[1].run - q[1].run)[0];
      if (cold) add("cold", `CAN ${cold[0]} END THE SLIDE?`, `${cold[0]} has lost ${-cold[1].run} in a row.`, "DOES THE SLIDE END? CALL IT");
      if (winless(sa) && winless(sb)) add("winless2", "WHO GETS A FIRST WIN?", "Both are still looking for a first win.", "FIRST WIN FOR WHO? CALL IT");
      if (u) add("unbeaten", `CAN ${u[0]} STAY UNBEATEN?`, `${u[0]} is unbeaten so far (${u[1].w}-0).`, streakPrompt);
      if (z) add("winless", `FIRST WIN FOR ${z[0]}?`, `${z[0]} is still looking for a first win (0-${z[1].l}).`, "FIRST WIN OR NOT? CALL IT");
      // Past seasons: a one-sided history of two or more meetings, or a first meeting.
      let ha = 0;
      let hb = 0;
      for (const x of lg.archive || []) {
        if (x.season >= s) continue;
        for (const e of x.eps) {
          if (!same(e[1], e[2], ep.a, ep.b)) continue;
          if (e[3] === ep.a) ha += 1;
          else hb += 1;
        }
      }
      if (ha + hb >= 2 && (ha === 0 || hb === 0)) {
        const x = ha === 0 ? A : B;
        add("revenge", `REVENGE FOR ${x}?`, `${x} lost every past meeting (0-${ha + hb}).`, "PAYBACK OR REPEAT? CALL IT");
      }
      if (s > 1 && ha + hb === 0) add("first", "FIRST EVER MEETING", `${A} and ${B} have never met before.`);
      const rival = findRivalry(ARCHETYPES[ep.a] && ARCHETYPES[ep.a].id, ARCHETYPES[ep.b] && ARCHETYPES[ep.b].id);
      if (rival) {
        const tag = rival.tag.split("//").pop().trim();
        add("rivalry", tag, `Rivalry: ${tag}.`);
      }
      if (!rest.length) add("last", "LAST ROUND-ROBIN MATCH", "The last round-robin match before the playoffs.");
      // Early-season angles: a core's first match, or a bounce-back after a loss.
      const fresh = both.find(([, x]) => x.w + x.l === 0);
      if (fresh && rrPrior.length) add("debut", `${fresh[0]}'S ${s === 1 ? "LEAGUE" : "SEASON"} DEBUT`, `${fresh[0]} plays its first match of Season ${s}.`);
      const down = both.find(([, x]) => x.run < 0);
      if (down) add("bounce", `CAN ${down[0]} BOUNCE BACK?`, `${down[0]} lost its last match.`, "BOUNCE BACK OR NOT? CALL IT");
    }
    const pick = cands.find((c) => c.force || c.kind !== prevKind)
      || { kind: "plain", hook: STORY_HOOKS[(ep.ep - 1) % STORY_HOOKS.length], line: "", prompt: base };
    return { kind: pick.kind, hook: pick.hook, line: pick.line, prompt: pick.prompt };
  }

  // The opening hook: the episode's story in the league, a plain question elsewhere.
  function reelHookText() {
    const story = episodeStory();
    return story ? story.hook : "WHO WINS?";
  }

  // Top strip: which show this is (league episode, tournament round, rivalry, mode).
  function reelSeriesLabel() {
    const ep = currentLeagueEpisode();
    if (ep) return `AURA LEAGUE S${league.season}  •  ${ep.stage === "RR" ? `EP ${String(ep.ep).padStart(2, "0")}` : leagueStageLabel(ep)}`;
    const t = state.tourney;
    if (t && t.kind === "gauntlet") return `AURA CLASH  •  GAUNTLET ${t.round + 1}/${t.queue.length}`;
    if (t && t.kind === "bracket") return `AURA CLASH  •  ${["SEMIFINAL 1", "SEMIFINAL 2", "GRAND FINAL"][t.round] || "BRACKET"}`;
    if (state.fighters.length > 2) return `AURA CLASH  •  ${state.fighters.length}P ROYALE`;
    if (state.intro.rivalry) return `AURA CLASH  •  ${state.intro.rivalry.tag.split("//").pop().trim()}`;
    const modeLabel = { standard: "DUEL 3P", boss: "BOSS 5P", hyper: "HYPER", custom: "CUSTOM" }[state.mode] || String(state.mode).toUpperCase();
    return `AURA CLASH  •  ${modeLabel}`;
  }

  // One transient prompt line under the arena, once per match (seconds 4-7),
  // pushed back while a big callout is on screen.
  // --- Duel band: momentum, lead callouts, Sudden Overdrive ------------------------
  // Render-only memo for the duel band, keyed on the fighter objects (resetMatch builds
  // new ones, so every match starts clean). The simulation never reads it. Leads are
  // sampled on the match clock, so tempo and frame rate never change when a callout
  // fires; callouts are shown on the render clock, so they stay readable at any tempo.
  const bandHud = { a: null, b: null };

  function bandHudFor(a, b) {
    if (bandHud.a !== a || bandHud.b !== b) {
      Object.assign(bandHud, {
        a, b, nextSample: 0, sign: 0, called: 0, pend: null, deficit: [0, 0], lastCallAt: -1e9, calls: 0,
        queued: null, label: null, shown: 0.5, lastT: animNow(), flashAt: -1e9, odTick: null, odMul: null, odAt: -1e9, log: [],
      });
    }
    return bandHud;
  }

  // HP-share lead of the left core: the "who leads" measure of simulateDuel.
  function leadShare(a, b) {
    return remainingHp(a) / totalHpFor(a) - remainingHp(b) / totalHpFor(b);
  }

  // One lead sample per LEAD_CALL.sample s of match time. A flip uses simulateDuel's 4%
  // hysteresis; it becomes a callout once the new lead has held and grown enough, the
  // last callout is far enough back and the match has callouts left. COMEBACK when the
  // new leader had been behind by LEAD_CALL.comeback of all its HP since it last led.
  function sampleLead(m, a, b, now) {
    const t = state.elapsed;
    if (t < m.nextSample) return;
    m.nextSample = t + LEAD_CALL.sample;
    const lead = leadShare(a, b);
    if (lead < 0) m.deficit[0] = Math.max(m.deficit[0], -lead);
    if (lead > 0) m.deficit[1] = Math.max(m.deficit[1], lead);
    const sg = lead > LEAD_CALL.hyst ? 1 : lead < -LEAD_CALL.hyst ? -1 : m.sign;
    if (m.sign === 0 && sg !== 0) {
      // First lead of the match: nothing changed hands yet.
      m.called = sg;
      m.deficit[sg > 0 ? 0 : 1] = 0;
    } else if (sg !== m.sign) {
      m.pend = sg !== m.called ? { sign: sg, since: t } : null;
    }
    m.sign = sg;
    const p = m.pend;
    if (!p || t - p.since < LEAD_CALL.hold || Math.abs(lead) < LEAD_CALL.minLead) return;
    const slot = sg > 0 ? 0 : 1;
    if (t - m.lastCallAt >= LEAD_CALL.cooldown && m.calls < LEAD_CALL.max) {
      m.queued = { kind: m.deficit[slot] >= LEAD_CALL.comeback ? "comeback" : "lead", slot, at: now, t };
      m.lastCallAt = t;
    }
    m.called = sg;
    m.deficit[slot] = 0;
    m.pend = null;
  }

  // The one transient label slot is taken: story hook, secret or alert banner (the
  // order renderReel draws them in), the "call it" prompt or the overdrive countdown.
  function reelLabelBusy() {
    if (state.preroll.active || introClock() !== null || (!state.running && !state.finished)) return true;
    if (state.finished) return false;
    if (state.secretBanner || (state.duelAlertTimer > 0 && ui.duelAlertBanner)) return true;
    if (overdriveCountdownLeft() !== null) return true;
    return state.promptAt !== null && state.elapsed - state.promptAt <= PROMPT_FOR;
  }

  // Per Reels frame (duels): lead samples, the label queue and the overdrive ticks.
  // Returns the memo, or null outside a live duel.
  function stepBandHud(now) {
    const [a, b] = state.fighters;
    if (state.fighters.length !== 2 || !a || !b) return null;
    const m = bandHudFor(a, b);
    const dt = clamp((now - m.lastT) / 1000, 0, 0.1);
    m.lastT = now;
    const live = state.running && !state.finished && !state.koPending && !state.preroll.active && !state.intro.active;
    if (live) sampleLead(m, a, b, now);
    // Momentum bar target: the lead through a soft gain, so a 4% lead already moves the
    // split visibly and a big one does not pin it to the edge.
    const target = 0.5 + 0.5 * Math.tanh(2.4 * leadShare(a, b));
    m.shown += (target - m.shown) * Math.min(1, dt * 6);
    if (introClock() !== null || !state.running) m.shown = target;

    // Label queue: one callout at a time, never over another label.
    const busy = reelLabelBusy();
    const over = state.finished || state.koPending;
    if (m.label && (busy || over)) m.label.endAt = Math.min(m.label.endAt, now + 150);
    if (m.label && now >= m.label.endAt) m.label = null;
    if (m.queued && (over || now - m.queued.at > LEAD_CALL.waitMs)) m.queued = null;
    if (!m.label && m.queued && !busy && live) {
      const q = m.queued;
      m.queued = null;
      m.label = { kind: q.kind, slot: q.slot, at: now, endAt: now + LEAD_CALL.showMs };
      m.calls += 1;
      m.flashAt = now;
      m.log.push({ t: +state.elapsed.toFixed(2), detectedAt: q.t, kind: q.kind, slot: q.slot });
      if (!HEADLESS) sound.playLeadChange(q.kind === "comeback", q.slot === 0 ? -0.35 : 0.35);
    }

    // Sudden Overdrive: a tick per countdown second.
    const left = overdriveCountdownLeft();
    const tick = left === null ? null : Math.ceil(left);
    if (tick !== null && tick !== m.odTick && !HEADLESS) sound.playIntroCue("tick", 0);
    m.odTick = tick;
    return m;
  }

  // Momentum bar under the series strip: the two cores' colours split where the HP
  // lead puts it, a notch marks even, and a lead callout flashes it.
  function drawMomentumBar(g, a, b, m) {
    const now = animNow();
    const w = 520;
    const h = 10;
    const x = REEL_W / 2 - w / 2;
    const y = REEL_BAND.momentumY - h / 2;
    const split = x + w * clamp(m.shown, 0.03, 0.97);
    g.save();
    reelRoundRect(g, x - 3, y - 3, w + 6, h + 6, (h + 6) / 2);
    g.fillStyle = "rgba(2, 6, 23, 0.92)";
    g.fill();
    g.save();
    reelRoundRect(g, x, y, w, h, h / 2);
    g.clip();
    g.fillStyle = a.color;
    g.fillRect(x, y, split - x, h);
    g.fillStyle = b.color;
    g.fillRect(split, y, x + w - split, h);
    const fl = now - m.flashAt;
    if (fl < 450) {
      g.fillStyle = `rgba(255, 255, 255, ${(0.7 * (1 - fl / 450)).toFixed(3)})`;
      g.fillRect(x, y, w, h);
    }
    g.fillStyle = "rgba(2, 6, 23, 0.7)";
    g.fillRect(x + w / 2 - 1, y, 2, h);
    g.restore();
    // Split marker: grows for a moment when the lead changes hands.
    const pop = fl < 450 ? 1 + 0.6 * (1 - fl / 450) : 1;
    const mh = (h + 12) * pop;
    reelRoundRect(g, split - 3.5, REEL_BAND.momentumY - mh / 2, 7, mh, 3.5);
    g.fillStyle = "#ffffff";
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = "rgba(2, 6, 23, 0.92)";
    g.stroke();
    g.restore();
  }

  // Opacity of the lead callout now (0 when none): it takes the series strip's place.
  function bandLabelAlpha(m) {
    if (!m || !m.label) return 0;
    const now = animNow();
    return clamp((now - m.label.at) / 140, 0, 1) * clamp((m.label.endAt - now) / 220, 0, 1);
  }

  // LEAD CHANGE / COMEBACK in the strip row, in the new leader's colour, with a chevron
  // pointing at its side of the HUD.
  function drawBandLabel(g, m) {
    const alpha = bandLabelAlpha(m);
    if (alpha <= 0) return;
    const L = m.label;
    const f = state.fighters[L.slot];
    if (!f) return;
    const comeback = L.kind === "comeback";
    const text = comeback ? "COMEBACK!" : "LEAD CHANGE!";
    const age = animNow() - L.at;
    const scale = 1 + (comeback ? 0.35 : 0.22) * (1 - easeOutCubic(clamp(age / 220, 0, 1)));
    const size = comeback ? 38 : 36;
    g.save();
    g.globalAlpha *= alpha;
    g.font = `900 ${size}px ${REEL_FONT}`;
    const tw = g.measureText(text).width;
    const chev = 24;
    const w = tw + chev + 64;
    const h = size + 14;
    // A little above the strip's own line, so the pill clears the momentum bar.
    const cy = REEL_STRIP_Y - 6;
    g.translate(REEL_W / 2, cy);
    g.scale(scale, scale);
    reelRoundRect(g, -w / 2, -h / 2, w, h, h / 2);
    g.fillStyle = "rgba(2, 6, 23, 0.92)";
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = comeback ? "#fde047" : f.color;
    g.stroke();
    // Text and chevron side by side; the chevron sits toward (and points at) the leader.
    const toLeft = L.slot === 0;
    const textX = toLeft ? (chev + 10) / 2 : -(chev + 10) / 2;
    reelText(g, text, textX, 1, size, comeback ? "#fde047" : f.color);
    const cx = toLeft ? textX - tw / 2 - 14 - chev / 2 : textX + tw / 2 + 14 + chev / 2;
    const dir = toLeft ? -1 : 1;
    g.beginPath();
    g.moveTo(cx - dir * chev * 0.35, -chev * 0.5);
    g.lineTo(cx + dir * chev * 0.45, 0);
    g.lineTo(cx - dir * chev * 0.35, chev * 0.5);
    g.closePath();
    g.fillStyle = f.color;
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = "rgba(2, 6, 23, 0.92)";
    g.stroke();
    g.restore();
  }

  // Seconds left before Sudden Overdrive while its countdown shows, else null. Match
  // state and the director's forecast only, so the director can play it at real speed:
  // no countdown when this seed's KO comes first.
  function overdriveCountdownLeft() {
    if (state.fighters.length !== 2 || !state.running || state.finished || state.koPending) return null;
    const left = TUNE.overdriveStart - state.elapsed;
    if (left <= 0 || left > OD_COUNTDOWN) return null;
    const fc = state.forecast;
    if (fc && fc.live && fc.seed === state.seed && fc.time !== null && fc.time < TUNE.overdriveStart) return null;
    return left;
  }

  // Sudden Overdrive damage multiplier now: the ramp applyDamage uses (it restarts from
  // x1 when the Final Showdown begins after it). Read-only copy; keep the two in step.
  function overdriveDmgMul() {
    let rampClock = state.elapsed;
    if (state.finalShowdownAt !== null) rampClock = Math.min(rampClock, TUNE.overdriveStart + (state.elapsed - state.finalShowdownAt));
    return rampClock >= TUNE.overdriveStart ? 1 + (rampClock - TUNE.overdriveStart) * TUNE.overdriveRamp : 1;
  }

  // Clock under "VS". It turns into "OVERDRIVE IN 3..2..1" before Sudden Overdrive, then
  // runs orange with the DMG multiplier in a pill on its left (the fast-forward pill
  // sits on its right).
  function drawReelClock(g, m) {
    const y = REEL_BAND.tagY;
    const left = overdriveCountdownLeft();
    if (left !== null) {
      const n = Math.ceil(left);
      const into = n - left; // 0..1 into this second
      const pop = 1 + 0.45 * (1 - easeOutCubic(clamp(into / 0.25, 0, 1)));
      g.save();
      g.font = `900 26px ${REEL_FONT}`;
      const tw = g.measureText("OVERDRIVE IN").width;
      const total = tw + 14 + 24;
      const w = total + 56;
      const h = REEL_BAND.pillH + 4;
      const x0 = REEL_W / 2 - total / 2;
      reelRoundRect(g, REEL_W / 2 - w / 2, y - h / 2, w, h, h / 2);
      g.fillStyle = "rgba(69, 10, 10, 0.92)";
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = into < 0.2 ? "#ffffff" : "#f97316";
      g.stroke();
      reelText(g, "OVERDRIVE IN", x0, y + 1, 26, "#fed7aa", "left", 900);
      g.translate(x0 + tw + 14 + 12, y + 1);
      g.scale(pop, pop);
      reelText(g, String(n), 0, 0, 34, "#fb923c", "center", 900);
      g.restore();
      return;
    }
    const od = state.fighters.length === 2 && state.elapsed >= TUNE.overdriveStart && !state.finished;
    reelText(g, formatTime(state.elapsed), REEL_W / 2, y, 30, od ? "#fb923c" : "#e2e8f0", "center", 800);
    if (!od || state.koPending || !m) return;
    const mul = Math.floor(overdriveDmgMul() * 10) / 10;
    const now = animNow();
    if (m.odMul !== mul) {
      if (m.odMul !== null) m.odAt = now;
      m.odMul = mul;
    }
    const w = 128;
    const h = REEL_BAND.pillH;
    const x = REEL_W / 2 - 64 - w;
    const py = REEL_BAND.pillY;
    const hot = clamp(1 - (now - m.odAt) / 350, 0, 1);
    g.save();
    reelRoundRect(g, x, py, w, h, 12);
    g.fillStyle = "rgba(2, 6, 23, 0.85)";
    g.fill();
    if (hot > 0) {
      g.fillStyle = `rgba(249, 115, 22, ${(0.45 * hot).toFixed(3)})`;
      g.fill();
    }
    g.lineWidth = 2.5;
    g.strokeStyle = "#f97316";
    g.stroke();
    reelText(g, "DMG", x + 11, py + h / 2 + 1, 20, "#fdba74", "left", 900);
    reelText(g, `×${mul.toFixed(1)}`, x + w - 10, py + h / 2 + 1, 25 + Math.round(4 * hot), "#ffffff", "right", 900);
    g.restore();
  }

  function drawReelPrompt(g, calloutActive) {
    if (!state.running || state.finished || state.koPending) return;
    if (state.promptAt === null) {
      if (state.elapsed < PROMPT_FROM || calloutActive) return;
      state.promptAt = state.elapsed;
    }
    const age = state.elapsed - state.promptAt;
    if (age > PROMPT_FOR) return;
    g.save();
    g.globalAlpha = clamp(age / 0.2, 0, 1) * clamp((PROMPT_FOR - age) / 0.2, 0, 1);
    const story = episodeStory();
    const text = story ? story.prompt : PROMPT_TEXT;
    reelText(g, text, REEL_W / 2, REEL_PROMPT_Y, reelFitSize(g, text, 780, 36), "#ffffff");
    g.restore();
  }

  // Pre-fight win odds as a tug-of-war bar in the two fighters' colours.
  function drawOddsBar(g, cy, alpha) {
    const [a, b] = state.fighters;
    if (!a || !b || alpha <= 0) return;
    const pa = oddsPct(a);
    if (pa === null) return;
    const w = 680;
    const h = 36;
    const x = REEL_W / 2 - w / 2;
    const top = cy - h / 2;
    // The split never squeezes a side below room for its label.
    const split = x + w * clamp(pa / 100, 0.13, 0.87);
    g.save();
    g.globalAlpha = clamp(alpha, 0, 1);
    // Caption over the left end: the centre belongs to the VS badge.
    reelText(g, "WIN ODDS", x + 20, top - 15, 20, "#cbd5e1", "left", 800);
    reelRoundRect(g, x - 3, top - 3, w + 6, h + 6, (h + 6) / 2);
    g.fillStyle = "rgba(2, 6, 23, 0.92)";
    g.fill();
    g.save();
    reelRoundRect(g, x, top, w, h, h / 2);
    g.clip();
    g.fillStyle = a.color;
    g.fillRect(x, top, split - x, h);
    g.fillStyle = b.color;
    g.fillRect(split, top, x + w - split, h);
    g.fillStyle = "rgba(2, 6, 23, 0.85)";
    g.fillRect(split - 2, top, 4, h);
    g.restore();
    reelText(g, `${pa}%`, x + 18, cy + 1, 28, "#ffffff", "left");
    reelText(g, `${100 - pa}%`, x + w - 18, cy + 1, 28, "#ffffff", "right");
    g.restore();
  }

  // "Fast-forward" pill while auto tempo runs the match faster than real time: next
  // to the clock in a duel, in the arena corner in Royale (its HUD fills that row).
  function drawTempoBadge(g) {
    const m = state.tempo.mul;
    const a = clamp((m - 1.05) / 0.35, 0, 1);
    if (a <= 0 || state.finished || state.koPending || overdriveCountdownLeft() !== null) return;
    const w = 112;
    const duel = state.fighters.length <= 2;
    const h = duel ? REEL_BAND.pillH : 40;
    const x = duel ? REEL_W / 2 + 64 : REEL_ARENA.x + REEL_ARENA.size - w - 16;
    const y = duel ? REEL_BAND.pillY : REEL_ARENA.y + 16;
    const cy = y + h / 2;
    g.save();
    g.globalAlpha = a;
    reelRoundRect(g, x, y, w, h, 12);
    g.fillStyle = "rgba(2, 6, 23, 0.85)";
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = "#38bdf8";
    g.stroke();
    g.fillStyle = "#38bdf8";
    for (let k = 0; k < 2; k++) {
      const tx = x + 13 + k * 14;
      g.beginPath();
      g.moveTo(tx, cy - 9);
      g.lineTo(tx + 14, cy);
      g.lineTo(tx, cy + 9);
      g.closePath();
      g.fill();
    }
    reelText(g, `${m.toFixed(1)}x`, x + w - 12, cy + 1, 24, "#e2e8f0", "right", 900);
    g.restore();
  }

  function drawReelCallout(g, text, color, alpha, size = 40, scale = 1) {
    if (!text || alpha <= 0) return;
    g.save();
    g.globalAlpha = clamp(alpha, 0, 1);
    const maxW = REEL_ARENA.size - 80;
    const s = reelFitSize(g, text, maxW - 48, size);
    g.font = `900 ${s}px ${REEL_FONT}`;
    const w = Math.min(maxW, g.measureText(text).width + 60);
    const x = REEL_W / 2 - w / 2;
    const y = REEL_ARENA.y + 18;
    if (scale !== 1) {
      const cy = y + (s + 34) / 2;
      g.translate(REEL_W / 2, cy);
      g.scale(scale, scale);
      g.translate(-REEL_W / 2, -cy);
    }
    reelRoundRect(g, x, y, w, s + 34, 18);
    g.fillStyle = "rgba(2, 6, 23, 0.9)";
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = color;
    g.stroke();
    reelText(g, text, REEL_W / 2, y + (s + 34) / 2, s, "#fde047");
    g.restore();
  }

  function drawReelResultCard(g) {
    const overlayOpen = ui.tourneyOverlay && !ui.tourneyOverlay.classList.contains("hidden");
    if (!overlayOpen && currentLeagueEpisode()) {
      drawReelLeagueCard(g);
      return;
    }
    const x = 160;
    const w = REEL_W - 320;
    const y = 600;
    const h = overlayOpen ? 340 : 460;
    g.save();
    reelRoundRect(g, x, y, w, h, 28);
    g.fillStyle = "rgba(2, 6, 23, 0.97)";
    g.fill();

    if (overlayOpen) {
      g.lineWidth = 5;
      g.strokeStyle = "#fde047";
      g.stroke();
      reelText(g, (ui.tourneyBadge?.textContent || "TOURNAMENT").trim(), REEL_W / 2, y + 70, 30, "#94a3b8", "center", 800);
      const title = (ui.tourneyTitle?.textContent || "").trim();
      reelText(g, title, REEL_W / 2, y + 170, reelFitSize(g, title, w - 60, 72), "#fde047");
      const sub = (ui.tourneySub?.textContent || "").trim();
      reelText(g, sub, REEL_W / 2, y + 270, reelFitSize(g, sub, w - 60, 32, 800), "#ffffff", "center", 800);
      g.restore();
      return;
    }

    const champ = state.fighters.find((f) => f.alive) || state.fighters[0];
    if (!champ) {
      g.restore();
      return;
    }
    g.lineWidth = 6;
    g.strokeStyle = champ.color;
    g.stroke();

    const flair = winnerFlair(champ);
    const upsetPct = flair === "UPSET!" ? oddsPct(champ) : null;

    reelText(g, "WINNER", REEL_W / 2, y + 58, 30, "#94a3b8", "center", 800);
    reelText(g, champ.name, REEL_W / 2, y + 142, reelFitSize(g, champ.name, w - 60, 100), champ.color);
    reelText(g, flair || "WINS!", REEL_W / 2, y + 232, 58, flair === "UPSET!" ? "#f43f5e" : flair ? "#fde047" : "#ffffff");
    const finish = formatFinishTag(state.lastHitSource).split("//").pop().trim();
    reelText(g, `FINISH: ${finish}`, REEL_W / 2, y + 306, reelFitSize(g, `FINISH: ${finish}`, w - 60, 36, 800), "#fde047", "center", 800);
    const stats = `${upsetPct !== null ? `WIN ODDS ${upsetPct}%  •  ` : ""}${formatTime(state.elapsed)}  •  ${Math.ceil(Math.max(0, champ.hp))} HP LEFT  •  PHASE ${champ.totalPhases - champ.phasesLeft + 1}/${champ.totalPhases}`;
    reelText(g, stats, REEL_W / 2, y + 366, reelFitSize(g, stats, w - 60, 30, 700), "#e2e8f0", "center", 700);
    reelText(g, "WHO SHOULD FIGHT NEXT?", REEL_W / 2, y + 420, 30, "#94a3b8", "center", 800);
    g.restore();
  }

  function renderReel() {
    if (!reelCtx) return;
    const g = reelCtx;
    // The Patch Notes sequence owns the frame while it plays; the match stays as it was.
    if (patchNotes.active) {
      drawPatchNotes(g, patchNotesTime());
      return;
    }
    const [p1, p2] = state.fighters;
    stepReelFx();
    const now = animNow();
    const nova = arenaSkin() === "s2";

    g.drawImage(getReelBaseCanvas(nova ? "s2" : "classic"), 0, 0);
    drawReelGlows(g);
    drawEmbers(g);
    drawTensionDim(g);
    drawDanger(g);

    // Screen shake moves everything in front of the background.
    const sh = reelFx.shake;
    const sk = state.paused ? 0 : sh.mag * fxLeft(sh, now);
    g.save();
    if (sk > 0.2) g.translate((Math.random() - 0.5) * 2 * sk, (Math.random() - 0.5) * 2 * sk);

    // Arena (the live game canvas, rendered at 2x while in Clip mode), with the zoom
    // punch of the last big hit.
    g.save();
    reelRoundRect(g, REEL_ARENA.x - 8, REEL_ARENA.y - 8, REEL_ARENA.size + 16, REEL_ARENA.size + 16, 30);
    g.fillStyle = nova ? NOVA.bezel : "#1e293b";
    g.fill();
    if (nova) {
      g.strokeStyle = "rgba(129, 140, 248, 0.5)";
      g.lineWidth = 2;
      g.stroke();
    }
    reelRoundRect(g, REEL_ARENA.x, REEL_ARENA.y, REEL_ARENA.size, REEL_ARENA.size, 24);
    g.clip();
    const pu = reelFx.punch;
    const pl = fxLeft(pu, now);
    const pz = 1 + pu.amt * pl * pl;
    if (pz > 1.0005) {
      g.translate(pu.x, pu.y);
      g.scale(pz, pz);
      g.translate(-pu.x, -pu.y);
    }
    g.drawImage(canvas, REEL_ARENA.x, REEL_ARENA.y, REEL_ARENA.size, REEL_ARENA.size);
    g.restore();
    drawSpeedLines(g);

    // Arena rim burns during Final Showdown, Blade Storm Clash, or Awakened Domain / Domain Clash.
    const clashHot = state.clash.active;
    const cpA = clashHot ? (state.fighters[state.clash.p1Idx] || p1) : (state.domain.owner1 >= 0 ? state.fighters[state.domain.owner1] : p1);
    const cpB = clashHot ? (state.fighters[state.clash.p2Idx] || p2) : (state.domain.owner2 >= 0 ? state.fighters[state.domain.owner2] : p2);
    const aliveListReel = state.fighters.filter((f) => f.alive);
    const showRim = !state.finished && ((state.finalShowdownTriggered && aliveListReel.length <= 2) || state.domain.active || clashHot);
    if (cpA && showRim) {
      const fA = state.finalShowdownTriggered && aliveListReel.length === 2 ? aliveListReel[0] : cpA;
      const fB = (state.finalShowdownTriggered && aliveListReel.length === 2 ? aliveListReel[1] : cpB) || fA;
      g.save();
      const rim = g.createLinearGradient(REEL_ARENA.x, 0, REEL_ARENA.x + REEL_ARENA.size, 0);
      if (state.finalShowdownTriggered || state.domain.clash || clashHot) {
        rim.addColorStop(0, fA.color);
        rim.addColorStop(1, fB.color);
      } else {
        rim.addColorStop(0, fA.color);
        rim.addColorStop(1, fA.color);
      }
      reelRoundRect(g, REEL_ARENA.x - 6, REEL_ARENA.y - 6, REEL_ARENA.size + 12, REEL_ARENA.size + 12, 28);
      const rimW = state.finalShowdownTriggered || clashHot ? 6 : 4.5;
      const glowSize = state.finalShowdownTriggered || clashHot ? 24 : 16;
      g.strokeStyle = clashHot
        ? (state.clash.balance >= 0 ? fA.color : fB.color)
        : state.finalShowdownTriggered
          ? (Math.floor(animNow() / 400) % 2 === 0 ? fA.color : fB.color)
          : fA.color;
      g.globalAlpha = 0.12;
      g.lineWidth = rimW + glowSize * 1.3;
      g.stroke();
      g.globalAlpha = 0.24;
      g.lineWidth = rimW + glowSize * 0.55;
      g.stroke();
      g.globalAlpha = 1;
      g.lineWidth = rimW;
      g.strokeStyle = rim;
      g.stroke();
      g.restore();
    }

    // The skill intro shows its own cards; the HUD fades in with the face-off after it.
    const pre = state.preroll.active;
    const t = introClock();
    const hudAlpha = pre ? 0 : state.preroll.used && t !== null ? clamp(t / 0.25, 0, 1) : 1;
    const band = stepBandHud(now);
    if (hudAlpha > 0) {
      g.save();
      g.globalAlpha = hudAlpha;
      if (state.fighters.length > 2) {
        drawReelRoyaleHud(g);
      } else {
        if (p1 && p2) {
          drawReelFighterHud(g, p1, 0);
          drawReelFighterHud(g, p2, 1);
          if (band) drawMomentumBar(g, p1, p2, band);
        }
        // Timer sits under "VS" so it never collides with the HP numbers above the bars.
        reelText(g, "VS", REEL_W / 2, REEL_BAND.barY + REEL_BAND.barH / 2, 30, "#fde047");
        drawReelClock(g, band);
      }
      g.restore();
    }
    drawTempoBadge(g);
    const strip = reelSeriesLabel();
    const labelA = bandLabelAlpha(band);
    if (labelA < 1) {
      g.save();
      g.globalAlpha = 0.85 * (1 - labelA);
      reelText(g, strip, REEL_W / 2, REEL_STRIP_Y, reelFitSize(g, strip, 760, 34, 800), nova ? "#a5b4fc" : "#94a3b8", "center", 800);
      g.restore();
    }
    drawBandLabel(g, band);
    if (pre) drawSkillIntro(g);
    else if (state.preroll.used && t !== null) drawSkillIntro(g, t);

    // One big callout at a time: hook > secret banner > alert banner.
    const preFight = !state.running && !state.finished;
    let calloutActive = false;
    const hook = reelHookText();
    if (pre) {
      drawReelCallout(g, hook, "#fde047", 1, 64);
      calloutActive = true;
    } else if (t !== null || preFight) {
      const growIn = t !== null && !state.preroll.used;
      const scale = growIn ? 0.9 + 0.1 * easeOutCubic(clamp(t / 0.2, 0, 1)) : 1;
      const alpha = t !== null ? clamp(1 - (t - INTRO_HOOK_FADE[0]) / (INTRO_HOOK_FADE[1] - INTRO_HOOK_FADE[0]), 0, 1) : 1;
      drawReelCallout(g, hook, "#fde047", alpha, 64, scale);
      // Without the skill intro the odds sit under the hook for the face-off.
      if (t !== null && !state.preroll.used) drawOddsBar(g, 586, alpha * clamp(t / 0.2, 0, 1));
      calloutActive = true;
    } else if (!state.finished && state.secretBanner) {
      const sb = state.secretBanner;
      const fade = clamp(sb.life / 0.35, 0, 1) * clamp((sb.maxLife - sb.life) / 0.12, 0, 1);
      drawReelCallout(g, sb.text, sb.color, fade, 40);
      calloutActive = true;
    } else if (!state.finished && state.duelAlertTimer > 0 && ui.duelAlertBanner) {
      drawReelCallout(g, ui.duelAlertBanner.textContent.trim(), "#38bdf8", clamp(state.duelAlertTimer / 0.3, 0, 1), 34);
      calloutActive = true;
    }

    drawSkillLinks(g);
    drawSkillRibbon(g);
    drawUltReel(g);
    if (!ultBandShowing()) drawReelPrompt(g, calloutActive || labelA > 0);
    drawFxRings(g, reelFx, now);
    drawConfetti(g);
    if (state.finished) drawReelResultCard(g);
    drawKoLook(g, reelFx, now);
    drawStamp(g);
    drawShards(g);
    g.restore(); // screen shake
    drawFlashes(g);
    drawPreviewMark(g);
  }

  function winnerFlair(champ) {
    // The underdog by the pre-fight odds (Clip/REC duels) outranks every other flair.
    const odds = preFightOdds(champ);
    if (odds !== null && odds <= UPSET_ODDS) return "UPSET!";
    const slot = state.fighters.indexOf(champ);
    const lastPhaseShare = champ.phasesLeft === 1 ? champ.hp / champ.maxHp : 1;
    if ((state.leadSwing[slot] || 0) >= 0.2) return "COMEBACK!";
    if (champ.phasesLeft === 1 && lastPhaseShare <= 0.2) return "CLUTCH WIN!";
    if (champ.phasesLeft === champ.totalPhases) return "FLAWLESS!";
    return "";
  }

  // League episodes end on the standings: who won, the table after this result,
  // and the next episode as a reason to follow.
  // League outro after the KO (seconds on the render clock): the card pops in, the
  // standings appear as they were before this episode, the winner's W and the
  // loser's L tick up, rows slide to their new places with rank arrows, then the
  // next episode's fighters slide in.
  const LEAGUE_OUTRO = { card: 0.35, rows: 0.6, tick: 1.6, sort: [2.0, 2.8], next: 3.3 };
  const LEAGUE_OUTRO_MS = 6800; // a league REC keeps running this long after the winner card

  function leagueOutroTime() {
    const lo = state.leagueOutro;
    return lo ? (animNow() - lo.at) / 1000 : 99;
  }

  function leagueOutroCues(u) {
    const lo = state.leagueOutro;
    if (!lo || HEADLESS || !(state.clipMode || recorderState.active)) return;
    if (lo.counted && !lo.cueTick && u >= LEAGUE_OUTRO.tick) {
      lo.cueTick = true;
      sound.playSuccess();
      sound.playIntroCue("tick", -0.4);
      sound.playIntroCue("tick", 0.4);
    }
    if (lo.counted && !lo.cueSort && u >= LEAGUE_OUTRO.sort[0]) {
      lo.cueSort = true;
      const moved = lo.after.some((r, i) => lo.before[i] && lo.before[i].i !== r.i);
      if (moved) sound.playIntroCue("whoosh", 0);
    }
    if (!lo.cueNext && u >= LEAGUE_OUTRO.next) {
      lo.cueNext = true;
      sound.playUpNext();
      sound.playIntroCue("lock", 0);
    }
  }

  function drawLeagueStandings(g, x, top, w, u) {
    const lo = state.leagueOutro;
    const after = lo ? lo.after : leagueTable();
    const before = lo ? lo.before : after;
    const counted = Boolean(lo && lo.counted);
    const ticked = !counted || u >= LEAGUE_OUTRO.tick;
    const sortP = counted ? easeInOut(clamp((u - LEAGUE_OUTRO.sort[0]) / (LEAGUE_OUTRO.sort[1] - LEAGUE_OUTRO.sort[0]), 0, 1)) : 1;
    const settled = !counted || u >= LEAGUE_OUTRO.sort[1];
    const ids = state.fighters.map((f) => ARCHETYPES.indexOf(f.kit));
    const winIdx = ids[state.fighters.findIndex((f) => f.alive)];
    const rowH = 46;
    reelText(g, "STANDINGS", REEL_W / 2, top + 10, 24, "#94a3b8", "center", 800);

    after.forEach((r, newPos) => {
      const oldPos = Math.max(0, before.findIndex((b) => b.i === r.i));
      const appear = clamp((u - LEAGUE_OUTRO.rows - oldPos * 0.07) / 0.25, 0, 1);
      if (appear <= 0) return;
      const ry = top + 52 + lerp(oldPos, newPos, sortP) * rowH;
      const kit = ARCHETYPES[r.i];
      const inMatch = ids.includes(r.i);
      const rec = ticked ? r : before[oldPos] || r;
      g.save();
      g.globalAlpha *= appear;
      g.translate((1 - easeOutCubic(appear)) * -40, 0);
      if (inMatch) {
        reelRoundRect(g, x + 40, ry - 21, w - 80, 42, 12);
        g.fillStyle = `rgba(${hexToRgb(kit.color).join(",")}, 0.18)`;
        g.fill();
      }
      const shownPos = sortP > 0.5 ? newPos : oldPos;
      reelText(g, String(shownPos + 1), x + 80, ry, 28, "#94a3b8", "center", 800);
      reelText(g, kit.name, x + 130, ry, 30, inMatch ? kit.color : "#e2e8f0", "left", 900);

      // W-L: the two records of this episode pop when they change.
      const popAge = u - LEAGUE_OUTRO.tick;
      const popping = counted && inMatch && popAge >= 0 && popAge < 0.45;
      const recColor = popping ? (r.i === winIdx ? "#4ade80" : "#f87171") : inMatch ? "#ffffff" : "#cbd5e1";
      reelText(g, `${rec.w}-${rec.l}`, x + w - 70, ry, popping ? 30 + 10 * Math.sin((Math.PI * popAge) / 0.45) : 30, recColor, "right", 900);
      if (counted && inMatch && popAge >= 0 && popAge < 0.8) {
        g.save();
        g.globalAlpha *= 1 - popAge / 0.8;
        reelText(g, r.i === winIdx ? "+1 W" : "+1 L", x + w - 160, ry - 18 - popAge * 30, 22, r.i === winIdx ? "#4ade80" : "#f87171", "right", 900);
        g.restore();
      }
      // Rank change arrows once the rows have settled.
      if (settled && counted && oldPos !== newPos) {
        const up = newPos < oldPos;
        reelText(g, `${up ? "▲" : "▼"}${Math.abs(oldPos - newPos)}`, x + w - 140, ry, 22, up ? "#4ade80" : "#f87171", "right", 900);
      }
      g.restore();
    });
  }

  // Playoff episodes: the bracket instead of the (frozen) round-robin table.
  function drawLeagueBracket(g, x, top, w, u, ep) {
    reelText(g, "PLAYOFFS", REEL_W / 2, top + 10, 24, "#94a3b8", "center", 800);
    const eps = league.episodes;
    const byStage = (st) => eps.find((x) => x.stage === st);
    [["SEMIFINAL 1", byStage("SF1")], ["SEMIFINAL 2", byStage("SF2")], ["GRAND FINAL", byStage("FINAL")]].forEach(([label, e], i) => {
      const appear = clamp((u - LEAGUE_OUTRO.rows - i * 0.12) / 0.25, 0, 1);
      if (appear <= 0) return;
      const ry = top + 70 + i * 82;
      g.save();
      g.globalAlpha *= appear;
      reelText(g, label, x + 60, ry - 18, 20, "#94a3b8", "left", 800);
      const pair = e ? `${ARCHETYPES[e.a].name} vs ${ARCHETYPES[e.b].name}` : "TBD";
      reelText(g, pair, x + 60, ry + 14, 28, "#e2e8f0", "left", 900);
      const isThis = e === ep;
      if (e && e.result && (!isThis || u >= LEAGUE_OUTRO.tick)) {
        const pop = isThis ? clamp((u - LEAGUE_OUTRO.tick) / 0.3, 0, 1) : 1;
        const kw = ARCHETYPES[e.result.w];
        reelText(g, `★ ${kw.name}`, x + w - 60, ry + 14, 26 + 8 * (1 - pop), kw.color, "right", 900);
      }
      g.restore();
    });
  }

  // Relegation match outro: who keeps the league spot and who is out, stamped when the
  // records would tick on a round-robin card.
  function drawRelegationResult(g, x, top, w, u, ep) {
    reelText(g, `SEASON ${league.season} LEAGUE SPOT`, REEL_W / 2, top + 10, 24, "#94a3b8", "center", 800);
    if (!ep.result) return;
    const stamped = u >= LEAGUE_OUTRO.tick;
    const pop = stamped ? clamp((u - LEAGUE_OUTRO.tick) / 0.3, 0, 1) : 0;
    const winnerIsChallenger = ep.result.w === ep.b;
    [[ep.result.w, true], [ep.result.l, false]].forEach(([k, won], i) => {
      const appear = clamp((u - LEAGUE_OUTRO.rows - i * 0.12) / 0.25, 0, 1);
      if (appear <= 0) return;
      const kit = ARCHETYPES[k];
      const ry = top + 96 + i * 128;
      g.save();
      g.globalAlpha *= appear * (stamped && !won ? 0.55 + 0.45 * (1 - pop) : 1);
      g.translate((1 - easeOutCubic(appear)) * -40, 0);
      drawPortrait(g, kitPreview(k, i), x + 110, ry, 0.55);
      reelText(g, kit.name, x + 190, ry - 14, reelFitSize(g, kit.name, 300, 40), kit.color, "left", 900);
      const role = k === ep.b ? "NEW CHALLENGER" : `S${league.season - 1} LAST PLACE`;
      reelText(g, role, x + 190, ry + 24, 20, "#94a3b8", "left", 800);
      g.restore();
      if (!stamped) return;
      const tag = won ? (winnerIsChallenger ? "JOINS THE LEAGUE" : "STAYS IN") : "RELEGATED";
      const col = won ? "#4ade80" : "#ef4444";
      g.save();
      g.translate(x + w - 60, ry);
      g.rotate(won ? 0 : -0.08);
      const sc = 1 + 0.5 * (1 - easeOutCubic(pop));
      g.scale(sc, sc);
      g.globalAlpha *= pop;
      reelText(g, tag, 0, 0, reelFitSize(g, tag, 250, 34), col, "right", 900);
      g.restore();
    });
  }

  function drawLeagueUpNext(g, x, top, w, u, isFinal) {
    const p = clamp((u - LEAGUE_OUTRO.next) / 0.5, 0, 1);
    if (p <= 0) return;
    const e = easeOutCubic(p);
    g.save();
    g.globalAlpha *= p;
    g.beginPath();
    g.moveTo(x + 40, top);
    g.lineTo(x + w - 40, top);
    g.lineWidth = 2;
    g.strokeStyle = "rgba(148, 163, 184, 0.3)";
    g.stroke();
    const nextIdx = nextLeagueIndex();
    const next = nextIdx >= 0 ? league.episodes[nextIdx] : null;
    if (!next) {
      // A plain announcement: "follow for part 2" style asks can cost For You reach.
      reelText(g, isFinal ? `SEASON ${league.season + 1} COMING SOON` : "WHO WINS THE SEASON?", REEL_W / 2, top + 100, 40, "#ffffff");
      g.restore();
      return;
    }
    reelText(g, `UP NEXT  •  ${leagueStageLabel(next)}`, REEL_W / 2, top + 28, 26, "#fde047", "center", 900);
    const table = leagueTable();
    const recOf = (k) => {
      const r = table.find((row) => row.i === k);
      return r ? `${r.w}-${r.l}` : "0-0";
    };
    // Each fighter gets its own half: portrait, name, record, stacked.
    [[next.a, 0], [next.b, 1]].forEach(([k, side]) => {
      const kit = ARCHETYPES[k];
      const cx = x + w * (side === 0 ? 0.25 : 0.75) + (1 - e) * (side === 0 ? -160 : 160);
      drawPortrait(g, kitPreview(k, side), cx, top + 92, 0.7);
      reelText(g, kit.name, cx, top + 158, reelFitSize(g, kit.name, 300, 42), kit.color);
      reelText(g, recOf(k), cx, top + 192, 24, "#cbd5e1", "center", 800);
    });
    reelText(g, "VS", REEL_W / 2, top + 112, 44, "#fde047");
    g.restore();
  }

  function drawReelLeagueCard(g) {
    const ep = currentLeagueEpisode();
    const champ = state.fighters.find((f) => f.alive) || state.fighters[0];
    if (!ep || !champ) return;
    const u = leagueOutroTime();
    leagueOutroCues(u);
    const x = 160;
    const w = REEL_W - 320;
    const y = 470;
    const h = 760;
    const pop = clamp(u / LEAGUE_OUTRO.card, 0, 1);
    const s = 0.92 + 0.08 * easeOutCubic(pop);
    g.save();
    g.globalAlpha = pop;
    g.translate(REEL_W / 2, y + h / 2);
    g.scale(s, s);
    g.translate(-REEL_W / 2, -(y + h / 2));
    reelRoundRect(g, x, y, w, h, 28);
    g.fillStyle = "rgba(2, 6, 23, 0.98)"; // opaque: floating combat text behind it was bleeding through
    g.fill();
    g.lineWidth = 6;
    g.strokeStyle = champ.color;
    g.stroke();

    const isFinal = ep.stage === "FINAL";
    reelText(g, isFinal ? `SEASON ${league.season} CHAMPION` : `${leagueStageLabel(ep)}  •  WINNER`, REEL_W / 2, y + 46, 28, "#94a3b8", "center", 800);
    reelText(g, champ.name, REEL_W / 2, y + 112, reelFitSize(g, champ.name, w - 60, 84), champ.color);
    const flair = winnerFlair(champ);
    const flairText = flair === "UPSET!" ? `UPSET! ${oddsPct(champ)}% ODDS` : flair;
    const finish = formatFinishTag(state.lastHitSource).split("//").pop().trim();
    const line = `${flairText ? `${flairText}  •  ` : ""}${finish}`;
    reelText(g, line, REEL_W / 2, y + 178, reelFitSize(g, line, w - 60, 38, 900), "#fde047");

    if (ep.stage === "RR") drawLeagueStandings(g, x, y + 222, w, u);
    else if (ep.stage === "REL") drawRelegationResult(g, x, y + 222, w, u, ep);
    else drawLeagueBracket(g, x, y + 222, w, u, ep);
    drawLeagueUpNext(g, x, y + 548, w, u, isFinal);
    g.restore();
  }

  // ---------------------------------------------------------------------------
  // PATCH NOTES (9:16)
  // A ~12 s piece in the Reels frame announcing the next season's balance patch (see
  // patchNotesRules): a header slam, one row per `notes` entry of that ruleset (core art,
  // the change, a BUFF / NERF tag), then its optional `teaser` (a core drawn big). It is
  // built from RULESETS data only, so the next patch reuses it as is.
  // Pure presentation on wall-clock time: while it plays the match loop is held (no
  // ticks, no seeded RNG, nothing in `state` changes) and renderReel draws this
  // instead; when it ends the match frame comes back exactly as it was.
  // Safe zones (1080x1920): key text stays inside x 60-1020 and y 240-1620, i.e. in
  // the 3:4 profile-grid crop (y 240-1680) and above the caption / app UI at the bottom.
  // ---------------------------------------------------------------------------
  const PATCH = {
    // The first 0.45 s is the still background: the video encoder starts up with a stutter
    // or two, which then falls on identical frames.
    eyebrow: 0.45, // "AURA LEAGUE • SEASON N" drops in
    slam: 0.7, // "PATCH NOTES" slams in (lands 0.3 s later)
    rowsAt: 1.65, // the first row slides in
    rowGap: 1.6, // s between rows
    rowIn: 0.42, // slide-in time of a row
    pop: 0.5, // a row's new value pops this long after the row starts...
    stamp: 0.78, // ...and its BUFF / NERF tag stamps
    hold: 1.0, // s on the full list before the teaser
    teaser: 3.9, // length of the teaser beat
    endHold: 1.4, // a patch without a teaser ends on the full list for this long
    still: 1.0, // the last frame is then held perfectly still this long before REC stops:
    // a lagging video encoder catches up on still frames, so the end is not cut off
    tail: 0.35, // s after the REC stop before the match frame returns
  };
  const PATCH_KIND = {
    buff: { label: "BUFF", up: true, fill: "#22c55e", text: "#052e16", value: "#4ade80" },
    nerf: { label: "NERF", up: false, fill: "#ef4444", text: "#ffffff", value: "#f87171" },
    change: { label: "CHANGE", up: null, fill: "#38bdf8", text: "#082f49", value: "#7dd3fc" },
  };
  const PATCH_ROWS = { x: 80, w: 920, top: 572, bottom: 1590, gap: 26, maxH: 262 };
  const PATCH_Y = { eyebrow: 300, title: 410, sub: 502, teaserTitle: 640, core: 900, name: 1196, kit: 1266, line: 1340, chips: 1466 };
  const patchNotes = { active: false, rs: null, layers: null, start: 0, hold: null, rec: false, ended: false, dur: 0, cues: [] };
  let patchLayerCache = null;
  let patchProbeCtx = null;
  const patchBigCanvas = document.createElement("canvas");
  patchBigCanvas.width = 560;
  patchBigCanvas.height = 560;

  // The patch the next league season starts on: the ruleset of the season after the
  // current one, or, while that ruleset has no notes yet, the newest earlier one that has
  // (a patch still in the works never shows up half-written). Null when none has notes;
  // the League tab shows the Patch Notes buttons otherwise.
  function patchNotesRules() {
    const hasNotes = (rs) => Array.isArray(rs.notes) && rs.notes.some((n) => Array.isArray(n) && n.length >= 4);
    const next = rulesForSeason((league && league.season ? league.season : 1) + 1);
    for (let i = RULESETS.length - 1; i >= 0; i--) {
      if (RULESETS[i].id <= next && hasNotes(RULESETS[i])) return RULESETS[i];
    }
    return null;
  }

  function patchNotesFileBase(rs) {
    return cleanFilePart(`Aura League S${rs.fromSeason} - Patch Notes`, "Aura League - Patch Notes");
  }

  function patchNotesTime() {
    return patchNotes.hold !== null ? patchNotes.hold : (performance.now() - patchNotes.start) / 1000;
  }

  function patchProbe() {
    if (!patchProbeCtx) patchProbeCtx = document.createElement("canvas").getContext("2d");
    return patchProbeCtx;
  }

  // Offscreen layer, drawn once (glows may use shadowBlur here: it is never per frame).
  function patchLayer(w, h, draw) {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.ceil(w));
    c.height = Math.max(1, Math.ceil(h));
    draw(c.getContext("2d"), c.width, c.height);
    return c;
  }

  // Draws a cached layer centred on (cx, cy), scaled and faded.
  function blitPatchLayer(g, c, cx, cy, scale = 1, alpha = 1, rot = 0) {
    if (!c || alpha <= 0.003 || scale <= 0.001) return;
    g.save();
    g.globalAlpha *= Math.min(1, alpha);
    g.translate(cx, cy);
    if (rot) g.rotate(rot);
    if (scale !== 1) g.scale(scale, scale);
    g.drawImage(c, -c.width / 2, -c.height / 2);
    g.restore();
  }

  // One line of outlined text as a layer. `fill` may be [top, bottom] for a gradient;
  // `glow` adds a soft halo. The layer remembers its text width in `textW`.
  function patchTextLayer(text, size, fill, o = {}) {
    const weight = o.weight || 900;
    const spacing = o.spacing || 0;
    const probe = patchProbe();
    const s = reelFitSize(probe, text, o.maxW || 940, size, weight);
    const font = `${weight} ${s}px ${REEL_FONT}`;
    probe.font = font;
    if (spacing && "letterSpacing" in probe) probe.letterSpacing = `${spacing}px`;
    const tw = probe.measureText(text).width;
    if (spacing && "letterSpacing" in probe) probe.letterSpacing = "0px";
    const pad = Math.ceil(o.glow ? s * 0.5 : s * 0.2) + 6;
    const c = patchLayer(tw + pad * 2, s * 1.35 + pad * 2, (og, w, h) => {
      og.font = font;
      if (spacing && "letterSpacing" in og) og.letterSpacing = `${spacing}px`;
      og.textAlign = "center";
      og.textBaseline = "middle";
      og.lineJoin = "round";
      const x = w / 2 + spacing / 2; // letter spacing also trails the last letter
      const y = h / 2;
      let paint = fill;
      if (Array.isArray(fill)) {
        paint = og.createLinearGradient(0, y - s * 0.45, 0, y + s * 0.45);
        fill.forEach((col, i) => paint.addColorStop(i / Math.max(1, fill.length - 1), col));
      }
      if (o.glow) {
        og.save();
        og.shadowColor = o.glow;
        og.shadowBlur = s * 0.4;
        og.fillStyle = o.glow;
        og.fillText(text, x, y);
        og.fillText(text, x, y);
        og.restore();
      }
      og.strokeStyle = "rgba(2, 6, 23, 0.92)";
      og.lineWidth = Math.max(4, s * (o.strokeMul || 0.16));
      og.strokeText(text, x, y);
      og.fillStyle = paint;
      og.fillText(text, x, y);
    });
    c.textW = tw;
    return c;
  }

  // Text in a dark rounded pill with a coloured border.
  function patchPillLayer(text, size, color, border, maxW = 900) {
    const probe = patchProbe();
    const s = reelFitSize(probe, text, maxW - size * 1.6, size, 900);
    probe.font = `900 ${s}px ${REEL_FONT}`;
    const tw = probe.measureText(text).width;
    const h = Math.round(s * 1.8);
    const w = Math.round(tw + s * 1.6);
    const c = patchLayer(w + 12, h + 12, (og) => {
      og.translate(6, 6);
      reelRoundRect(og, 0, 0, w, h, h / 2);
      og.fillStyle = "rgba(2, 6, 23, 0.9)";
      og.fill();
      og.lineWidth = 3;
      og.strokeStyle = border;
      og.stroke();
      og.font = `900 ${s}px ${REEL_FONT}`;
      og.textAlign = "center";
      og.textBaseline = "middle";
      og.fillStyle = color;
      og.fillText(text, w / 2, h / 2 + 1);
    });
    c.boxW = w;
    return c;
  }

  function patchTriangle(g, x, cy, size, up, color) {
    g.beginPath();
    if (up) {
      g.moveTo(x, cy + size * 0.42);
      g.lineTo(x + size, cy + size * 0.42);
      g.lineTo(x + size / 2, cy - size * 0.48);
    } else {
      g.moveTo(x, cy - size * 0.42);
      g.lineTo(x + size, cy - size * 0.42);
      g.lineTo(x + size / 2, cy + size * 0.48);
    }
    g.closePath();
    g.fillStyle = color;
    g.fill();
  }

  // "BUFF ▲" / "NERF ▼" stamp (the triangle is drawn, not a font glyph).
  function patchTagLayer(st, size) {
    const probe = patchProbe();
    probe.font = `900 ${size}px ${REEL_FONT}`;
    const tw = probe.measureText(st.label).width;
    const tri = st.up === null ? 0 : size * 0.7;
    const h = Math.round(size * 1.75);
    const w = Math.round(tw + (tri ? tri + size * 0.4 : 0) + size * 1.3);
    const c = patchLayer(w + 12, h + 12, (og) => {
      og.translate(6, 6);
      reelRoundRect(og, 0, 0, w, h, h * 0.28);
      og.fillStyle = st.fill;
      og.fill();
      og.lineWidth = 3;
      og.strokeStyle = "rgba(2, 6, 23, 0.9)";
      og.stroke();
      og.font = `900 ${size}px ${REEL_FONT}`;
      og.textAlign = "left";
      og.textBaseline = "middle";
      og.fillStyle = st.text;
      og.fillText(st.label, size * 0.65, h / 2 + 1);
      if (tri) patchTriangle(og, size * 0.65 + tw + size * 0.4, h / 2, tri, st.up, st.text);
    });
    c.boxW = w;
    return c;
  }

  function patchArrow(g, x0, x1, y, head, color) {
    g.save();
    g.lineCap = "round";
    g.lineJoin = "round";
    for (const [col, extra] of [["rgba(2, 6, 23, 0.92)", 6], [color, 0]]) {
      g.strokeStyle = col;
      g.fillStyle = col;
      g.lineWidth = head * 0.7 + extra;
      g.beginPath();
      g.moveTo(x0, y);
      g.lineTo(x1 - head, y);
      g.stroke();
      g.beginPath();
      g.moveTo(x1 - head * 1.3 - extra * 0.4, y - head - extra * 0.5);
      g.lineTo(x1 + extra * 0.5, y);
      g.lineTo(x1 - head * 1.3 - extra * 0.4, y + head + extra * 0.5);
      g.closePath();
      g.fill();
    }
    g.restore();
  }

  // One patch note row: the card (body, core name, what changed, old value struck out,
  // arrow) is a cached layer; the portrait, the new value and the tag animate on top.
  function buildPatchRow(note, i, geo) {
    const [coreId, label, before, after, kindRaw] = note;
    const kitIdx = ARCHETYPES.findIndex((kk) => kk.id === coreId);
    const kit = kitIdx >= 0 ? ARCHETYPES[kitIdx] : null;
    const color = kit ? kit.color : "#94a3b8";
    const rgb = hexToRgb(color).join(", ");
    const kind = PATCH_KIND[kindRaw] ? kindRaw : "change";
    const st = PATCH_KIND[kind];
    const { x, w, h, k, top } = geo;
    const pad = 10;
    const px = 140 * k + 8; // portrait centre, from the card's left edge
    const tx = 292 * k; // text column
    const right = w - 30;
    const tag = patchTagLayer(st, Math.round(30 * k));
    const nameText = kit ? kit.name : String(coreId || "?").toUpperCase();
    const labelText = String(label || "");
    const valY = h * 0.79;
    const beforeText = String(before);
    const beforeSize = Math.round(58 * k);
    const probe = patchProbe();
    probe.font = `900 ${beforeSize}px ${REEL_FONT}`;
    const bw = probe.measureText(beforeText).width;
    const ax0 = tx + bw + 24 * k;
    const ax1 = ax0 + 74 * k;
    const afterLayer = patchTextLayer(String(after), Math.round(76 * k), st.value, { maxW: Math.max(80, right - ax1 - 24 * k) });
    const card = patchLayer(w + pad * 2, h + pad * 2, (og) => {
      og.translate(pad, pad);
      reelRoundRect(og, 0, 0, w, h, 26 * k);
      og.fillStyle = "rgba(8, 13, 28, 0.95)";
      og.fill();
      og.save();
      og.clip();
      const wash = og.createLinearGradient(0, 0, w * 0.6, 0);
      wash.addColorStop(0, `rgba(${rgb}, 0.32)`);
      wash.addColorStop(1, `rgba(${rgb}, 0)`);
      og.fillStyle = wash;
      og.fillRect(0, 0, w, h);
      const glow = og.createRadialGradient(px, h / 2, 8, px, h / 2, 150 * k);
      glow.addColorStop(0, `rgba(${rgb}, 0.5)`);
      glow.addColorStop(1, `rgba(${rgb}, 0)`);
      og.fillStyle = glow;
      og.fillRect(0, 0, w, h);
      og.fillStyle = color;
      og.fillRect(0, 0, 10, h);
      og.restore();
      reelRoundRect(og, 1.5, 1.5, w - 3, h - 3, 25 * k);
      og.lineWidth = 3;
      og.strokeStyle = `rgba(${rgb}, 0.85)`;
      og.stroke();
      const nameMax = right - tx - tag.boxW - 24;
      reelText(og, nameText, tx, h * 0.23, reelFitSize(og, nameText, nameMax, Math.round(58 * k)), color, "left");
      reelText(og, labelText, tx, h * 0.5, reelFitSize(og, labelText, right - tx, Math.round(34 * k), 800), "#f1f5f9", "left", 800);
      reelText(og, beforeText, tx, valY, beforeSize, "#94a3b8", "left");
      // The old value is struck out with a thin slash, so it still reads.
      og.lineCap = "round";
      og.strokeStyle = "rgba(2, 6, 23, 0.9)";
      og.lineWidth = Math.max(5, 7 * k);
      og.beginPath();
      og.moveTo(tx - 6, valY + 14 * k);
      og.lineTo(tx + bw + 6, valY - 10 * k);
      og.stroke();
      og.strokeStyle = "#e2e8f0";
      og.lineWidth = Math.max(2.5, 3 * k);
      og.stroke();
      patchArrow(og, ax0, ax1, valY + 2, 11 * k, st.value);
    });
    return {
      card, pad, x, top, w, h, k, kind, st,
      preview: kit ? kitPreview(kitIdx, i % 2) : null,
      portraitX: px,
      portraitScale: 1.35 * k,
      tag,
      tagX: right - tag.boxW / 2,
      tagY: h * 0.23,
      after: afterLayer,
      afterX: ax1 + 24 * k + afterLayer.textW / 2,
      afterY: valY,
    };
  }

  // Recap chip for the teaser card: core name in its colour and the BUFF / NERF arrow.
  function patchChipLayer(row, note, w) {
    const kit = row.preview ? row.preview.kit : null;
    const color = kit ? kit.color : "#94a3b8";
    const name = kit ? kit.name : String(note[0] || "?").toUpperCase();
    const h = 64;
    const c = patchLayer(w + 12, h + 12, (og) => {
      og.translate(6, 6);
      reelRoundRect(og, 0, 0, w, h, 18);
      og.fillStyle = "rgba(2, 6, 23, 0.9)";
      og.fill();
      og.lineWidth = 3;
      og.strokeStyle = color;
      og.stroke();
      const tri = row.st.up === null ? 0 : 26;
      const size = reelFitSize(og, name, w - 40 - (tri ? tri + 14 : 0), 30, 900);
      og.font = `900 ${size}px ${REEL_FONT}`;
      const tw = og.measureText(name).width;
      const x0 = (w - tw - (tri ? tri + 12 : 0)) / 2;
      og.textAlign = "left";
      og.textBaseline = "middle";
      og.fillStyle = color;
      og.fillText(name, x0, h / 2 + 1);
      if (tri) patchTriangle(og, x0 + tw + 12, h / 2, tri, row.st.up, row.st.value);
    });
    return c;
  }

  function getPatchBackground() {
    if (patchLayerCache && patchLayerCache.bg) return patchLayerCache.bg;
    return patchLayer(REEL_W, REEL_H, (og) => {
      const bg = og.createLinearGradient(0, 0, 0, REEL_H);
      bg.addColorStop(0, "#050913");
      bg.addColorStop(0.45, "#0b1226");
      bg.addColorStop(1, "#050913");
      og.fillStyle = bg;
      og.fillRect(0, 0, REEL_W, REEL_H);
      // Faint diagonal stripes: a "patch notes" texture that never competes with the text.
      og.save();
      og.strokeStyle = "rgba(148, 163, 184, 0.045)";
      og.lineWidth = 14;
      for (let d = -REEL_H; d < REEL_W + REEL_H; d += 56) {
        og.beginPath();
        og.moveTo(d, 0);
        og.lineTo(d - REEL_H * 0.6, REEL_H);
        og.stroke();
      }
      og.restore();
      const top = og.createRadialGradient(REEL_W / 2, 400, 40, REEL_W / 2, 400, 640);
      top.addColorStop(0, "rgba(253, 224, 71, 0.13)");
      top.addColorStop(1, "rgba(253, 224, 71, 0)");
      og.fillStyle = top;
      og.fillRect(0, 0, REEL_W, REEL_H);
      const vig = og.createRadialGradient(REEL_W / 2, REEL_H * 0.47, 380, REEL_W / 2, REEL_H * 0.47, 1150);
      vig.addColorStop(0, "rgba(0, 0, 0, 0)");
      vig.addColorStop(1, "rgba(0, 0, 0, 0.55)");
      og.fillStyle = vig;
      og.fillRect(0, 0, REEL_W, REEL_H);
    });
  }

  function buildPatchTeaser(tz, rows, notes, baseBg) {
    const kitIdx = ARCHETYPES.findIndex((kk) => kk.id === tz.core);
    const kit = kitIdx >= 0 ? ARCHETYPES[kitIdx] : null;
    const c1 = kit ? kit.color : "#fde047";
    const c2 = (kit && kit.secondary) || "#fbbf24";
    const rgb1 = hexToRgb(c1).join(", ");
    const rgb2 = hexToRgb(c2).join(", ");
    const cy = PATCH_Y.core;
    const n = rows.length;
    const chipGap = 18;
    const chipW = Math.min(280, (900 - chipGap * (n - 1)) / Math.max(1, n));
    // Sunburst behind the core: alternating wedges that fade out from the centre. It is
    // baked into the teaser background and stays still: a turning full-frame pattern made
    // the video encoder fall behind (the end of the recording went missing).
    const burst = patchLayer(650, 650, (og) => {
      const c = 325;
      const wedges = 18;
      for (let j = 0; j < wedges; j++) {
        const a0 = (j / wedges) * TWO_PI - Math.PI / 2;
        og.beginPath();
        og.moveTo(c, c);
        og.arc(c, c, c, a0, a0 + (TWO_PI / wedges) * 0.5);
        og.closePath();
        og.fillStyle = j % 2 ? `rgba(${rgb1}, 0.16)` : `rgba(${rgb2}, 0.11)`;
        og.fill();
      }
      og.globalCompositeOperation = "destination-in";
      const m = og.createRadialGradient(c, c, 30, c, c, c);
      m.addColorStop(0, "rgba(0, 0, 0, 1)");
      m.addColorStop(1, "rgba(0, 0, 0, 0)");
      og.fillStyle = m;
      og.fillRect(0, 0, 650, 650);
    });
    return {
      kit, c1, c2, rgb2,
      // `overcharged` adds the turning halo without Phase 3's battle-damage cracks.
      preview: kit ? { ...kitPreview(kitIdx, 0), overcharged: true } : null,
      // The patch background with the core's glow and the sunburst baked in: one
      // full-frame blit a frame.
      bg: patchLayer(REEL_W, REEL_H, (og) => {
        og.drawImage(baseBg, 0, 0);
        const a = og.createRadialGradient(REEL_W / 2, cy, 30, REEL_W / 2, cy, 640);
        a.addColorStop(0, `rgba(${rgb1}, 0.42)`);
        a.addColorStop(0.55, `rgba(${rgb1}, 0.12)`);
        a.addColorStop(1, `rgba(${rgb1}, 0)`);
        og.fillStyle = a;
        og.fillRect(0, 0, REEL_W, REEL_H);
        const b = og.createRadialGradient(REEL_W / 2, cy, 10, REEL_W / 2, cy, 300);
        b.addColorStop(0, `rgba(${rgb2}, 0.26)`);
        b.addColorStop(1, `rgba(${rgb2}, 0)`);
        og.fillStyle = b;
        og.fillRect(0, 0, REEL_W, REEL_H);
        og.globalAlpha = 0.95;
        og.drawImage(burst, REEL_W / 2 - 650, cy - 650, 1300, 1300);
        og.globalAlpha = 1;
      }),
      title: tz.title ? patchTextLayer(String(tz.title).toUpperCase(), 104, ["#fffbeb", c2], { glow: c1, maxW: 900 }) : null,
      name: kit ? patchTextLayer(kit.name, 116, c1, { glow: `rgba(${rgb2}, 0.75)`, maxW: 900, strokeMul: 0.12 }) : null,
      kitTitle: kit && kit.title ? patchTextLayer(String(kit.title).toUpperCase(), 30, c2, { weight: 800, spacing: 6 }) : null,
      line: tz.line ? patchPillLayer(String(tz.line), 36, "#ffffff", c2) : null,
      chips: rows.map((r, i) => patchChipLayer(r, notes[i], chipW)),
      chipW,
      chipGap,
    };
  }

  function getPatchLayers(rs) {
    if (patchLayerCache && patchLayerCache.rs === rs) return patchLayerCache;
    const bg = getPatchBackground();
    const notes = rs.notes.filter((n) => Array.isArray(n) && n.length >= 4);
    const n = notes.length;
    const R = PATCH_ROWS;
    const avail = R.bottom - R.top;
    const h = clamp((avail - R.gap * (n - 1)) / Math.max(1, n), 120, R.maxH);
    const top0 = R.top + (avail - (n * h + (n - 1) * R.gap)) / 2;
    const k = h / R.maxH;
    const rows = notes.map((note, i) => buildPatchRow(note, i, { x: R.x, w: R.w, h, k, top: top0 + i * (h + R.gap) }));
    const header = {
      eyebrow: patchTextLayer(`AURA LEAGUE  •  SEASON ${rs.fromSeason}`, 36, "#cbd5e1", { weight: 800, spacing: 6 }),
      title: patchTextLayer("PATCH NOTES", 136, ["#ffffff", "#fde047"], { glow: "rgba(253, 224, 71, 0.6)", maxW: 900, strokeMul: 0.1 }),
      sub: patchPillLayer(`${String(rs.name || `Ruleset ${rs.id}`).toUpperCase()}  •  ${n} CHANGE${n === 1 ? "" : "S"}`, 28, "#fde047", "rgba(253, 224, 71, 0.8)"),
      flash: patchLayer(REEL_W, 240, (og) => {
        const fl = og.createLinearGradient(0, 0, 0, 240);
        fl.addColorStop(0, "rgba(253, 224, 71, 0)");
        fl.addColorStop(0.5, "rgba(253, 224, 71, 0.4)");
        fl.addColorStop(1, "rgba(253, 224, 71, 0)");
        og.fillStyle = fl;
        og.fillRect(0, 0, REEL_W, 240);
      }),
    };
    const listDone = PATCH.rowsAt + Math.max(0, n - 1) * PATCH.rowGap + PATCH.stamp + 0.3;
    const teaser = rs.teaser ? buildPatchTeaser(rs.teaser, rows, notes, bg) : null;
    const teaserAt = listDone + PATCH.hold;
    const dur = teaser ? teaserAt + PATCH.teaser : listDone + PATCH.endHold;
    patchLayerCache = { rs, bg, rows, header, teaser, teaserAt, dur };
    return patchLayerCache;
  }

  // Sound cues, keyed to the sequence clock (sound only; the match is untouched).
  function patchSlamSound(big) {
    if (!sound.sfx(big ? "koSlam" : "slam", { vol: big ? 0.5 : 0.46 })) sound.playIntroCue("fight", 0);
  }

  function patchStampSound(kind) {
    if (kind === "buff") {
      if (!sound.sfx("rise", { vol: 0.34 })) sound.tone(520, 1240, 0.16, "triangle", 0.08);
    } else if (kind === "nerf") {
      sound.tone(560, 150, 0.3, "sawtooth", 0.05);
      if (!sound.sfx("drop", { vol: 0.36, rate: 0.75 })) sound.tone(300, 120, 0.2, "square", 0.05);
    }
    sound.playIntroCue("lock", 0.25);
  }

  function buildPatchCues(L) {
    const cues = [];
    const at = (t, fn) => cues.push({ t, fn, done: false });
    at(PATCH.eyebrow, () => sound.playIntroCue("whoosh", 0));
    at(PATCH.slam + 0.3, () => patchSlamSound(false));
    L.rows.forEach((r, i) => {
      const s = PATCH.rowsAt + i * PATCH.rowGap;
      at(s, () => sound.playIntroCue("whoosh", 0.6));
      at(s + PATCH.pop, () => sound.playIntroCue("tick", 0.3));
      at(s + PATCH.stamp, () => patchStampSound(r.kind));
    });
    const tz = L.teaser;
    if (tz) {
      const T = L.teaserAt;
      at(T - 1.0, () => sound.playRiser());
      at(T, () => sound.playIntroCue("whoosh", -0.5));
      at(T + 0.6, () => patchSlamSound(true));
      if (tz.preview) {
        for (let j = 0; j < 6; j++) at(T + 0.7 + j * 0.14, () => sound.playIntroCue("tick", j % 2 ? 0.35 : -0.35));
        at(T + 1.55, () => {
          if (!sound.sfx("powerUp", { vol: 0.42 })) sound.playSuccess();
        });
      }
      if (tz.line) at(T + 1.7, () => sound.playIntroCue("lock", 0));
      tz.chips.forEach((_, i) => at(T + 2.2 + i * 0.12, () => sound.playIntroCue("tick", (i / Math.max(1, tz.chips.length - 1) - 0.5) * 0.8)));
    }
    return cues.sort((a, b) => a.t - b.t);
  }

  function patchShake(t, t0, dur, amp) {
    const d = t - t0;
    if (d < 0 || d > dur) return [0, 0];
    const f = amp * (1 - d / dur) * (1 - d / dur);
    return [Math.sin(d * 97) * f, Math.cos(d * 71) * f];
  }

  function patchRing(g, x, y, r, color, alpha, width) {
    if (alpha <= 0.01) return;
    g.save();
    g.globalAlpha *= alpha;
    g.beginPath();
    g.arc(x, y, r, 0, TWO_PI);
    g.lineWidth = width;
    g.strokeStyle = color;
    g.stroke();
    g.restore();
  }

  // One frame of the sequence at `t` seconds. Every motion is a function of `t`, so a
  // frame can be redrawn exactly (the PNG still is the frame at the end).
  function drawPatchNotes(g, tIn) {
    const pn = patchNotes;
    const L = pn.layers;
    if (!L) return;
    const t = Math.min(tIn, L.dur); // past the end: the last frame, exactly (the still hold)
    const clockMs = pn.start + t * 1000; // portrait spin follows the sequence clock
    const cx = REEL_W / 2;
    g.save();
    g.globalAlpha = 1;
    const tz = L.teaser;
    const u = t - L.teaserAt; // seconds into the teaser
    const tbg = tz && u > 0 ? clamp(u / 0.4, 0, 1) : 0; // teaser background cross-fade
    if (tbg < 1) g.drawImage(L.bg, 0, 0);
    if (tbg > 0) {
      g.globalAlpha = tbg;
      g.drawImage(tz.bg, 0, 0);
      g.globalAlpha = 1;
    }

    const titleLand = PATCH.slam + 0.3;
    const [sx1, sy1] = patchShake(t, titleLand, 0.32, 12);
    const [sx2, sy2] = tz ? patchShake(t, L.teaserAt + 0.6, 0.36, 16) : [0, 0];
    const [sx3, sy3] = tz && tz.preview ? patchShake(t, L.teaserAt + 1.55, 0.3, 10) : [0, 0];
    g.save();
    g.translate(sx1 + sx2 + sx3, sy1 + sy2 + sy3);

    // Header (stays up for the whole piece, so the last frame still says what it is).
    const H = L.header;
    const pe = clamp((t - PATCH.eyebrow) / 0.35, 0, 1);
    if (pe > 0) blitPatchLayer(g, H.eyebrow, cx, PATCH_Y.eyebrow - (1 - easeOutCubic(pe)) * 46, 1, pe);
    const ps = clamp((t - PATCH.slam) / 0.3, 0, 1);
    if (ps > 0) {
      const fl = clamp((t - titleLand) / 0.45, 0, 1);
      if (fl > 0 && fl < 1) blitPatchLayer(g, H.flash, cx, PATCH_Y.title, 1, 1 - fl);
      blitPatchLayer(g, H.title, cx, PATCH_Y.title, lerp(2.6, 1, easeOutCubic(ps)), Math.min(1, ps * 2.5));
    }
    const pp = clamp((t - titleLand - 0.15) / 0.3, 0, 1);
    if (pp > 0) blitPatchLayer(g, H.sub, cx, PATCH_Y.sub, lerp(0.8, 1, easeOutBack(pp)), pp);

    // Rows: slide in from the right one at a time; the new value pops, the tag stamps.
    L.rows.forEach((r, i) => {
      const s = PATCH.rowsAt + i * PATCH.rowGap;
      const p = clamp((t - s) / PATCH.rowIn, 0, 1);
      if (p <= 0) return;
      let dx = (1 - easeOutCubic(p)) * 760;
      let alpha = Math.min(1, p * 1.6);
      if (tz && u > 0) {
        const q = clamp((u - i * 0.07) / 0.42, 0, 1);
        dx -= q * q * q * 1150;
        alpha *= 1 - q;
      }
      if (alpha <= 0.003) return;
      const x = r.x + dx;
      const cy = r.top + r.h / 2;
      g.save();
      g.globalAlpha = alpha;
      g.drawImage(r.card, x - r.pad, r.top - r.pad);
      if (r.preview) {
        const pop = clamp((t - s - 0.12) / 0.35, 0, 1);
        drawPortrait(g, r.preview, x + r.portraitX, cy, r.portraitScale * lerp(0.6, 1, easeOutBack(pop)), portraitCanvas, clockMs);
      }
      const vp = clamp((t - s - PATCH.pop) / 0.28, 0, 1);
      if (vp > 0) {
        const ringP = clamp((t - s - PATCH.pop) / 0.45, 0, 1);
        if (ringP < 1) patchRing(g, x + r.afterX, r.top + r.afterY, lerp(16, 78 * r.k, easeOutCubic(ringP)), r.st.value, 1 - ringP, 6 * (1 - ringP) + 1);
        blitPatchLayer(g, r.after, x + r.afterX, r.top + r.afterY, lerp(1.9, 1, easeOutBack(vp)), Math.min(1, vp * 3));
      }
      const tp = clamp((t - s - PATCH.stamp) / 0.22, 0, 1);
      if (tp > 0) blitPatchLayer(g, r.tag, x + r.tagX, r.top + r.tagY, lerp(2.2, 1, easeOutCubic(tp)), Math.min(1, tp * 2), -0.05);
      g.restore();
    });

    // Teaser: title slam, the core drawn big (a WILDCARD tumbles its die and lands a 6),
    // its name, the teaser line and a recap chip per change.
    if (tz && u > 0) {
      const pt = clamp((u - 0.3) / 0.3, 0, 1);
      if (pt > 0) {
        const fl = clamp((u - 0.6) / 0.45, 0, 1);
        if (fl > 0 && fl < 1) blitPatchLayer(g, H.flash, cx, PATCH_Y.teaserTitle, 1, 1 - fl);
        blitPatchLayer(g, tz.title, cx, PATCH_Y.teaserTitle, lerp(2.4, 1, easeOutCubic(pt)), Math.min(1, pt * 2.5));
      }
      const pc = clamp((u - 0.55) / 0.5, 0, 1);
      if (tz.preview && pc > 0) {
        const landed = u >= 1.55;
        const f = { ...tz.preview, wcFace: landed ? 6 : 1 + (Math.floor(u * 14) % 6), wcLoaded: landed, auraSpin: t * 1.6 };
        drawPortrait(g, f, cx, PATCH_Y.core, 3.1 * easeOutBack(pc), patchBigCanvas, clockMs);
        const lu = u - 1.55;
        if (lu >= 0 && lu < 0.8) {
          const q = lu / 0.8;
          const e = easeOutCubic(q);
          patchRing(g, cx, PATCH_Y.core, lerp(130, 560, e), tz.c2, 1 - q, 12 * (1 - q) + 2);
          patchRing(g, cx, PATCH_Y.core, lerp(100, 430, easeOutCubic(clamp((lu - 0.08) / 0.72, 0, 1))), tz.c1, 1 - q, 8 * (1 - q) + 2);
          g.save();
          g.globalAlpha = 1 - q;
          g.lineCap = "round";
          g.lineWidth = 7;
          for (let j = 0; j < 18; j++) {
            const a = (j / 18) * TWO_PI + 0.17;
            const r0 = lerp(170, 500, e);
            const len = 70 * (1 - q);
            g.strokeStyle = j % 2 ? tz.c1 : tz.c2;
            g.beginPath();
            g.moveTo(cx + Math.cos(a) * r0, PATCH_Y.core + Math.sin(a) * r0);
            g.lineTo(cx + Math.cos(a) * (r0 + len), PATCH_Y.core + Math.sin(a) * (r0 + len));
            g.stroke();
          }
          g.restore();
        }
      }
      const pn2 = clamp((u - 1.0) / 0.35, 0, 1);
      if (tz.name && pn2 > 0) blitPatchLayer(g, tz.name, cx, PATCH_Y.name + (1 - easeOutCubic(pn2)) * 36, 1, pn2);
      const pk = clamp((u - 1.2) / 0.35, 0, 1);
      if (tz.kitTitle && pk > 0) blitPatchLayer(g, tz.kitTitle, cx, PATCH_Y.kit, 1, pk);
      const pl = clamp((u - 1.7) / 0.25, 0, 1);
      if (tz.line && pl > 0) blitPatchLayer(g, tz.line, cx, PATCH_Y.line, lerp(1.5, 1, easeOutCubic(pl)), Math.min(1, pl * 2));
      const n = tz.chips.length;
      const rowW = n * tz.chipW + (n - 1) * tz.chipGap;
      tz.chips.forEach((chip, i) => {
        const pc2 = clamp((u - 2.2 - i * 0.12) / 0.25, 0, 1);
        if (pc2 <= 0) return;
        const chipX = cx - rowW / 2 + tz.chipW / 2 + i * (tz.chipW + tz.chipGap);
        blitPatchLayer(g, chip, chipX, PATCH_Y.chips, lerp(0.6, 1, easeOutBack(pc2)), pc2);
      });
      // JACKPOT flash when the die lands.
      const lf = u - 1.55;
      if (tz.preview && lf >= 0 && lf < 0.3) {
        g.fillStyle = `rgba(${tz.rgb2}, ${0.26 * (1 - lf / 0.3)})`;
        g.fillRect(-40, -40, REEL_W + 80, REEL_H + 80);
      }
    }
    g.restore();

    g.restore();
  }

  // Plays the sequence in the Clip frame (switching to it if needed). `rec`: started by
  // REC Patch Notes, which then saves the video and a still at its end.
  function startPatchNotes(rec = false) {
    const rs = patchNotesRules();
    if (!rs || HEADLESS || state.scanning || !reelCtx) return false;
    if (!state.clipMode) toggleClipMode(true);
    setSetupOpen(false);
    const L = getPatchLayers(rs);
    Object.assign(patchNotes, { active: true, rs, layers: L, start: performance.now(), hold: null, rec, ended: false, dur: L.dur, cues: buildPatchCues(L) });
    // The match's music, pulse and heartbeat pause with the match; the sequence has its own cues.
    sound.stepBgm(0);
    sound.stopTensionBed(false);
    // Draw the key beats once before frame 0 (header slam, full list, teaser cross-fade,
    // jackpot, end card): every cached layer reaches the GPU and every drawing path is
    // set up now, in the click, instead of as hitches early in the recording.
    const T = L.teaser ? L.teaserAt : L.dur;
    for (const wt of [PATCH.slam + 0.15, PATCH.slam + 0.45, T - 0.5, T + 0.3, T + 1.6, L.dur]) drawPatchNotes(reelCtx, Math.min(wt, L.dur));
    renderReel();
    return true;
  }

  function stopPatchNotes() {
    if (!patchNotes.active) return;
    patchNotes.active = false;
    patchNotes.rec = false;
    patchNotes.hold = null;
  }

  // The frame at the end of the sequence, drawn again into its own canvas (PNG still).
  function patchNotesStill() {
    const c = document.createElement("canvas");
    c.width = REEL_W;
    c.height = REEL_H;
    drawPatchNotes(c.getContext("2d", { alpha: false }), patchNotes.dur);
    return c;
  }

  // Once a frame (from the loop) while the sequence plays: sound cues, then the end.
  function stepPatchNotes() {
    const pn = patchNotes;
    if (!pn.active) return;
    const t = patchNotesTime();
    for (const c of pn.cues) {
      if (c.done || t < c.t) continue;
      c.done = true;
      // A cue more than a beat late (tab hitch, QA jump) is dropped, not stacked.
      if (pn.hold === null && t - c.t < 0.25) {
        try {
          c.fn();
        } catch {}
      }
    }
    sound.stepBgm(0);
    sound.stepPulse(0, 0);
    if (!pn.ended && t >= pn.dur + PATCH.still) {
      pn.ended = true;
      if (pn.rec && recorderState.active && recorderState.kind === "patchnotes") {
        recorderState.extras = { text: null, cover: null, still: patchNotesStill() };
        stopRecording();
      }
    }
    if (pn.hold === null && t >= pn.dur + PATCH.still + PATCH.tail) stopPatchNotes();
    // Clip mode turned off (C) during a preview: the 9:16 frame is gone, so is the preview.
    else if (!state.clipMode && !recorderState.active) stopPatchNotes();
  }

  // REC Patch Notes: the sequence from the top, recorded; it stops by itself at the end
  // and saves "Aura League S<n> - Patch Notes.mp4" plus a PNG of the last frame.
  function recordPatchNotes() {
    if (recorderState.active || state.scanning) return false;
    const rs = patchNotesRules();
    if (!rs) return false;
    if (!reelCanvas || typeof reelCanvas.captureStream !== "function" || typeof MediaRecorder === "undefined") {
      triggerAlertBanner("REC UNSUPPORTED IN THIS BROWSER");
      return false;
    }
    try {
      sound.ensure(true);
      if (!startPatchNotes(true)) return false;
      const base = patchNotesFileBase(rs);
      const { isMp4 } = startReelRecorder((mp4) => `${base}.${mp4 ? "mp4" : "webm"}`, "patchnotes");
      patchNotes.start = performance.now(); // the sequence starts with the recording
      pushKillFeed(`🔴 REC Patch Notes ${isMp4 ? "MP4" : "WEBM"} • stops by itself at the end (V to stop)`);
      return true;
    } catch {
      recorderState.active = false;
      recorderState.autoStop = false;
      syncRecordButton();
      stopPatchNotes();
      triggerAlertBanner("RECORDER ERROR");
      return false;
    }
  }

  const recorderState = { active: false, mr: null, chunks: [], autoStop: false, stopAt: 0, nextDrawAt: 0, fileName: "", extras: null, kind: "match" };
  const REC_FPS = 60;
  const REC_FRAME_MS = 1000 / REC_FPS;

  // Instagram wants MP4 (H.264 + AAC). Chrome/Edge can record that natively; other
  // browsers fall back to WebM, which CapCut or Instagram Edits can convert.
  const RECORDER_MIME_PREFS = [
    "video/mp4;codecs=avc1.64002A,mp4a.40.2",
    "video/mp4;codecs=avc1.640028,mp4a.40.2",
    "video/mp4;codecs=avc1,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];

  function pickRecorderMime() {
    if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return "";
    return RECORDER_MIME_PREFS.find((m) => MediaRecorder.isTypeSupported(m)) || "";
  }

  // The first recording of a page froze for most of a second about half a second in,
  // while the video encoder started up (in tests a second recording in the same tab was
  // smooth). A silent throwaway recording of a tiny canvas shortly after load pays that
  // cost before anyone presses REC. Nothing is saved.
  function warmUpRecorder() {
    try {
      const mime = pickRecorderMime();
      if (!mime) return;
      const c = document.createElement("canvas");
      c.width = 320;
      c.height = 576;
      const g = c.getContext("2d");
      if (!g || typeof c.captureStream !== "function") return;
      const stream = c.captureStream();
      let k = 0;
      const paint = setInterval(() => {
        g.fillStyle = k++ % 2 ? "#0f172a" : "#1e293b";
        g.fillRect(0, 0, c.width, c.height);
      }, 33);
      const done = () => {
        clearInterval(paint);
        stream.getTracks().forEach((t) => t.stop());
      };
      const mr = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2000000 });
      mr.ondataavailable = () => {};
      mr.onstop = done;
      mr.start(250);
      setTimeout(() => {
        try {
          mr.stop();
        } catch {
          done();
        }
      }, 900);
    } catch {}
  }
  if (!HEADLESS) setTimeout(warmUpRecorder, 1500);

  function cleanFilePart(text, fallback = "Fighter") {
    return String(text || "")
      .replace(/[<>:"/\\|?*\x00-\x1f]+/g, " ")
      .replace(/\s+/g, " ")
      .trim() || fallback;
  }

  function buildMediaFileName(ext, extra = "") {
    const fs = state.fighters;
    const [f1, f2] = fs;
    const n1 = cleanFilePart(f1 && f1.name, "P1");
    const n2 = cleanFilePart(f2 && f2.name, "P2");
    const ep = currentLeagueEpisode();
    const parts = [];

    if (ep) {
      const epTag = ep.stage === "RR"
        ? `EPS ${String(ep.ep).padStart(2, "0")}`
        : ep.stage === "SF1"
          ? "EPS 16 - Semifinal 1"
          : ep.stage === "SF2"
            ? "EPS 17 - Semifinal 2"
            : "EPS 18 - Grand Final";
      parts.push(`Aura League S${league.season}`, epTag, `${n1} vs ${n2}`);
    } else if (fs.length > 2) {
      parts.push("Aura Clash", `${fs.length}P Royale`, `Seed ${state.seed}`);
    } else if (state.tourney?.kind === "gauntlet") {
      parts.push("Aura Clash", `Gauntlet R${state.tourney.round + 1}`, `${n1} vs ${n2}`);
    } else if (state.tourney?.kind === "bracket") {
      const lbl = ["Semifinal 1", "Semifinal 2", "Grand Final"][state.tourney.round] || "Bracket";
      parts.push("Aura Clash", `Bracket ${lbl}`, `${n1} vs ${n2}`);
    } else {
      const modeTag = { standard: "1v1", boss: "Boss", hyper: "Hyper", custom: "Custom" }[state.mode] || "Duel";
      parts.push("Aura Clash", modeTag, `${n1} vs ${n2}`, `Seed ${state.seed}`);
    }

    if (extra) parts.push(cleanFilePart(extra));
    // Preview tab recordings say so in the file name too (never mistaken for an episode).
    if (preview.on) parts.unshift("PREVIEW");
    return `${parts.join(" - ")}.${ext}`;
  }

  function syncRecordButton() {
    if (!ui.btnRecord) return;
    ui.btnRecord.classList.toggle("is-recording", recorderState.active);
    ui.btnRecord.setAttribute("aria-pressed", recorderState.active ? "true" : "false");
    const lbl = ui.btnRecord.querySelector(".btn-label");
    if (lbl) lbl.textContent = recorderState.active ? "STOP" : "REC";
  }

  function stopRecording() {
    recorderState.autoStop = false;
    if (recorderState.mr && recorderState.mr.state !== "inactive") {
      try { recorderState.mr.stop(); } catch {}
      // Same task as stop(), so the match is still this clip's; the stop event (which
      // saves everything) is only dispatched afterwards. The Patch Notes recording has
      // no match captions or cover: it leaves its own still in `extras` (or nothing).
      if (!recorderState.extras && recorderState.kind !== "patchnotes") recorderState.extras = captureRecExtras(recorderState.fileName);
    }
  }

  // Starts MediaRecorder on the 9:16 Reels canvas with the game's audio. `nameFor(isMp4)`
  // names the file. kind "match": stops by itself after the winner card (loop) and saves
  // the clip's captions + cover; kind "patchnotes": the Patch Notes sequence stops it at
  // its end. Throws if the recorder cannot start (callers reset recorderState).
  function startReelRecorder(nameFor, kind = "match") {
    const vStream = reelCanvas.captureStream();
    const tracks = [...vStream.getVideoTracks()];
    const aStream = sound.getAudioStream ? sound.getAudioStream() : null;
    if (aStream) tracks.push(...aStream.getAudioTracks());
    const combined = new MediaStream(tracks);
    const mimeType = pickRecorderMime();
    const opts = { videoBitsPerSecond: 18000000, audioBitsPerSecond: 128000, videoBitrateMode: "variable" };
    if (mimeType) opts.mimeType = mimeType;
    let mr;
    try {
      mr = new MediaRecorder(combined, opts);
    } catch {
      delete opts.videoBitrateMode;
      mr = new MediaRecorder(combined, opts);
    }
    const isMp4 = (mr.mimeType || mimeType).includes("mp4");
    const fileName = nameFor(isMp4);

    recorderState.chunks = [];
    recorderState.mr = mr;
    recorderState.kind = kind;
    recorderState.fileName = fileName;
    recorderState.extras = null;
    recorderState.active = true;
    recorderState.autoStop = kind === "match";
    recorderState.stopAt = 0;
    recorderState.nextDrawAt = 0;
    mr.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) recorderState.chunks.push(ev.data);
    };
    mr.onstop = () => {
      recorderState.active = false;
      recorderState.autoStop = false;
      recorderState.stopAt = 0;
      syncRecordButton();
      const extras = recorderState.extras;
      recorderState.extras = null;
      try {
        if (recorderState.chunks.length > 0) {
          const blob = new Blob(recorderState.chunks, { type: mr.mimeType || (isMp4 ? "video/mp4" : "video/webm") });
          // Chrome's MP4 is fragmented with a 0 s duration in its header, so phones and
          // Google Drive read it as ~2 s. mp4-fix.js rebuilds it as a plain MP4 (no
          // re-encode); if that fails, the original is saved as before.
          const fixer = isMp4 && window.AuraMp4 ? window.AuraMp4.remuxFragmentedMp4 : null;
          (fixer ? fixer(blob).catch(() => blob) : Promise.resolve(blob)).then((out) => saveBlobAs(out, fileName));
          const saved = extras ? [extras.text && "captions", extras.cover && "cover", extras.still && "PNG"].filter(Boolean) : [];
          pushKillFeed(`💾 SAVED ${fileName}${saved.length ? ` + ${saved.join(" + ")}` : ""}`);
          saveRecExtras(extras, fileName);
        }
      } catch {}
      // Only the video track is ours to stop; the audio track belongs to the
      // sound engine's persistent stream and is reused by the next recording.
      vStream.getTracks().forEach((t) => t.stop());
    };
    mr.start(1000);
    syncRecordButton();
    return { isMp4, fileName };
  }

  // Records the 9:16 Reels canvas (1080x1920, HUD in the safe zone) with game audio.
  // Idle or finished: starts a fresh match so the clip opens on the face-off hook.
  // Mid-match: records from now. Either way it stops by itself after the winner card.
  function toggleRecording() {
    if (recorderState.active) {
      stopRecording();
      return false;
    }
    if (state.scanning) return false;
    if (!reelCanvas || typeof reelCanvas.captureStream !== "function" || typeof MediaRecorder === "undefined") {
      triggerAlertBanner("REC UNSUPPORTED IN THIS BROWSER");
      return false;
    }
    try {
      sound.ensure(true);
      // A match REC replaces a Patch Notes preview that is still playing.
      stopPatchNotes();
      if (!state.clipMode) toggleClipMode(true);
      setSetupOpen(false);
      if (!state.running || state.finished) {
        if (state.finished) advanceLeagueAfterResult();
        resetMatch(true);
      }
      // Pre-warm both Skill Intro cards before MediaRecorder begins encoding so t=0.25s stays stutter-free.
      if (state.preroll.active && state.fighters.length >= 2) {
        // Same rank label as the real draw (league episodes show one), and only the two
        // card slots that exist.
        state.fighters.slice(0, 2).forEach((f, slot) => getCachedIntroCard(f, slot, false, introRankLabel(f)));
      }
      render();
      renderReel();

      const { isMp4 } = startReelRecorder((mp4) => buildMediaFileName(mp4 ? "mp4" : "webm"), "match");
      pushKillFeed(`🔴 REC 9:16 ${isMp4 ? "MP4" : "WEBM"} • auto-stops after the KO (V to stop)`);
      return true;
    } catch {
      recorderState.active = false;
      recorderState.autoStop = false;
      syncRecordButton();
      triggerAlertBanner("RECORDER ERROR");
      return false;
    }
  }

  ui.btnClip?.addEventListener("click", toggleClipMode);
  ui.btnClean?.addEventListener("click", toggleCleanMode);
  ui.btnRecord?.addEventListener("click", toggleRecording);
  ui.btnShowUi?.addEventListener("click", toggleCleanMode);
  ui.btnIntro?.addEventListener("click", () => {
    const isHidden = ui.readyOverlay?.classList.contains("hidden");
    setSetupOpen(Boolean(isHidden));
  });
  ui.btnCloseReady?.addEventListener("click", () => setSetupOpen(false));

  ui.introTabGroup?.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchSetupTab(btn.dataset.tab));
  });

  ui.btnPickP1?.addEventListener("click", () => {
    state.pickedSide = state.pickedSide === 0 ? null : 0;
    buildMatchupUI();
    updateHud();
  });
  ui.btnPickP2?.addEventListener("click", () => {
    state.pickedSide = state.pickedSide === 1 ? null : 1;
    buildMatchupUI();
    updateHud();
  });

  ui.mapGroup?.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (state.scanning) return;
      state.map = btn.dataset.map || "sanctum";
      ui.mapGroup.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
      sound.playUiClick();
      leaveLeagueMode("STANDARD DUEL — LEFT LEAGUE RULES");
      resetMatch(false);
    });
  });

  // Arena skin is presentation only (floor, walls, 9:16 backdrop, KO look), so switching
  // it never resets the match or leaves league rules.
  ui.skinGroup?.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.arenaSkin = btn.dataset.skin || "auto";
      ui.skinGroup.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
      sound.playUiClick();
    });
  });

  const bindMod = (btn, key) => {
    btn?.addEventListener("click", () => {
      if (state.scanning) return;
      state.mods[key] = !state.mods[key];
      setToggleVisual(btn, state.mods[key]);
      if (key === "pulse") {
        sound.pulseEnabled = state.mods.pulse;
      } else {
        leaveLeagueMode("STANDARD DUEL — LEFT LEAGUE RULES");
        resetMatch(false);
      }
    });
  };
  bindMod(ui.modOrbs, "orbs");
  bindMod(ui.modShrink, "shrink");
  bindMod(ui.modSecrets, "secrets");
  bindMod(ui.modPulse, "pulse");
  // Presentation only (no effect on the match), so toggling it never resets anything.
  ui.modSkillIntro?.addEventListener("click", () => {
    state.skillIntro = !state.skillIntro;
    setToggleVisual(ui.modSkillIntro, state.skillIntro);
    if (!state.skillIntro) state.preroll.active = false;
  });
  // Also presentation only: tempo changes how fast the match plays, never how it ends.
  ui.modTempo?.addEventListener("click", () => {
    state.autoTempo = !state.autoTempo;
    setToggleVisual(ui.modTempo, state.autoTempo);
  });
  // Odds are worked out when a Clip/REC match starts, so turning them on shows from
  // the next match.
  ui.modOdds?.addEventListener("click", () => {
    state.showOdds = !state.showOdds;
    setToggleVisual(ui.modOdds, state.showOdds);
  });
  ui.modAnnouncer?.addEventListener("click", () => {
    sound.announcer = !sound.announcer;
    setToggleVisual(ui.modAnnouncer, sound.announcer);
  });

  function syncBgmUi() {
    setToggleVisual(ui.modBgm, sound.bgmEnabled);
    const isCustom = sound.bgmSource === "custom" && Boolean(sound.customBgm && sound.customBgm.buffer);
    if (ui.btnBgmFile) {
      ui.btnBgmFile.classList.toggle("active", isCustom);
      const rawName = isCustom ? sound.customBgm.name.replace(/\.[^.]+$/, "") : "";
      ui.btnBgmFile.textContent = isCustom ? `♪ ${rawName}` : "♪ Load Track";
      ui.btnBgmFile.title = isCustom
        ? `Custom BGM: ${sound.customBgm.name} (click to replace)`
        : "Import a custom .mp3, .ogg, or .wav Phonk track (mixed into REC)";
    }
    if (ui.btnBgmSynth) {
      ui.btnBgmSynth.classList.toggle("hidden", !isCustom);
    }
  }
  syncBgmUi();

  ui.modBgm?.addEventListener("click", () => {
    sound.bgmEnabled = !sound.bgmEnabled;
    if (sound.bgmEnabled) {
      sound.ensure();
      sound.playUiClick();
    } else if (sound.stopBgm) {
      sound.stopBgm(true);
    }
    syncBgmUi();
  });

  ui.btnBgmFile?.addEventListener("click", () => {
    sound.ensure();
    sound.playUiClick();
    ui.bgmFileInput?.click();
  });

  ui.bgmFileInput?.addEventListener("change", async (e) => {
    const file = e.target?.files?.[0];
    if (e.target) e.target.value = "";
    if (!file || !sound.loadCustomBgm) return;
    try {
      const ab = await file.arrayBuffer();
      const ok = await sound.loadCustomBgm(ab, file.name);
      syncBgmUi();
      if (ok) {
        triggerAlertBanner(`BGM LOADED // ${file.name.slice(0, 22).toUpperCase()}`);
      } else {
        triggerAlertBanner("UNSUPPORTED AUDIO FILE");
      }
    } catch {
      triggerAlertBanner("AUDIO LOAD FAILED");
    }
  });

  ui.btnBgmSynth?.addEventListener("click", () => {
    if (sound.clearCustomBgm) sound.clearCustomBgm();
    sound.bgmEnabled = true;
    sound.ensure();
    sound.playUiClick();
    syncBgmUi();
  });

  ui.btnShuffle?.addEventListener("click", () => {
    const a = Math.floor(Math.random() * ARCHETYPES.length);
    let b = Math.floor(Math.random() * ARCHETYPES.length);
    if (b === a) b = (a + 1) % ARCHETYPES.length;
    state.duelPair = [a, b];
    leaveLeagueMode();
    buildMatchupUI();
    resetMatch(false);
  });

  // Changing fighters, map or rules mid-league turns the match into a normal duel.
  function leaveLeagueMode(reason = "") {
    if (state.mode !== "league") return;
    state.mode = "standard";
    state.leagueEp = null;
    syncModeButtons();
    if (reason) triggerAlertBanner(reason);
  }

  document.addEventListener("pointerdown", () => sound.ensure(), { once: true, passive: true });

  ui.btnForceClash?.addEventListener("click", () => {
    if (state.lockedSeed !== null) return;
    sound.playUiClick();
    staleForecast();
    startForceClash(true);
  });
  ui.btnSpawnOrb?.addEventListener("click", () => {
    if (state.lockedSeed !== null) return;
    sound.playUiClick();
    if (state.running && !state.finished) {
      staleForecast();
      spawnArenaOrb(true);
    }
  });

  const startFight = () => {
    if (state.scanning) return;
    // FIGHT ends a Patch Notes preview (a Patch Notes REC plays to its end first).
    if (!recorderState.active) stopPatchNotes();
    setSetupOpen(false);
    sound.ensure();
    sound.playUiClick();
    if (state.finished) {
      advanceLeagueAfterResult();
      resetMatch(true);
    } else if (!state.running && state.elapsed < 0.05 && !state.intro.active && !state.clash.active && forecastAllowed()) {
      // Clip/REC: rebuild the same seed through a starting reset, which forecasts it
      // (auto tempo, win odds). The duel is identical to the one on screen.
      resetMatch(true, false, state.seed);
    } else {
      state.running = true;
      state.paused = false;
      if (state.elapsed < 0.05 && !state.intro.active && !state.clash.active) {
        state.intro.active = true;
        state.intro.timer = 0;
        state.intro.drawPlayed = false;
        armPreroll(true);
      }
    }
    syncTransport();
  };
  ui.btnStart?.addEventListener("click", startFight);
  ui.btnOverlayStart?.addEventListener("click", startFight);

  ui.btnPause?.addEventListener("click", () => {
    if (!state.running || state.finished) return;
    sound.playUiClick();
    state.paused = !state.paused;
    syncTransport();
  });
  // Reset (button or R) on a decided league episode used to wipe its result silently,
  // e.g. after rewatching a played episode. It now asks first; "Cancel" just resets the
  // match and the saved result stays.
  function handleResetAction() {
    const ep = currentLeagueEpisode();
    if (ep && ep.result && (!state.running || state.finished)) {
      if (window.confirm(`Clear the saved ${leagueStageLabel(ep)} result and replay it?`)) {
        restartLeagueEpisode(state.leagueEp, { autoStart: false });
        return;
      }
    }
    resetMatch(false);
  }
  ui.btnReset?.addEventListener("click", () => { sound.playUiClick(); handleResetAction(); });
  ui.btnWinRedoEp?.addEventListener("click", () => {
    sound.ensure();
    sound.playUiClick();
    if (!restartLeagueEpisode(state.leagueEp, { autoStart: true })) resetMatch(true);
  });
  ui.btnLeagueRedoEp?.addEventListener("click", () => {
    const cur = currentLeagueEpisode();
    if (!cur || !cur.result || state.scanning) return;
    sound.playUiClick();
    restartLeagueEpisode(state.leagueEp, { autoStart: false });
  });
  ui.btnSound?.addEventListener("click", () => {
    sound.enabled = !sound.enabled;
    if (sound.enabled) {
      sound.ensure();
      sound.playUiClick();
    } else {
      if (sound.stopBgm) sound.stopBgm(true);
      sound.stopTensionBed(true);
    }
    ui.btnSound.innerHTML = sound.enabled ? SVG_SOUND_ON : SVG_SOUND_OFF;
    ui.btnSound.setAttribute("aria-pressed", sound.enabled ? "true" : "false");
  });

  ui.btnRematch?.addEventListener("click", () => {
    sound.ensure();
    sound.playUiClick();
    advanceLeagueAfterResult();
    resetMatch(true);
  });
  ui.btnWinnerSetup?.addEventListener("click", () => {
    ui.winnerOverlay?.classList.add("hidden");
    setSetupOpen(true);
  });
  ui.btnCloseWin?.addEventListener("click", () => ui.winnerOverlay?.classList.add("hidden"));
  ui.btnCloseWinX?.addEventListener("click", () => ui.winnerOverlay?.classList.add("hidden"));

  // Auto Thumbnail Maker controls
  ui.btnThumb?.addEventListener("click", () => {
    sound.playUiClick();
    if (ui.thumbModal && !ui.thumbModal.classList.contains("hidden")) closeThumbMaker();
    else openThumbMaker();
  });
  ui.btnWinThumb?.addEventListener("click", () => {
    sound.playUiClick();
    openThumbMaker();
  });
  ui.btnWinCaptions?.addEventListener("click", () => {
    sound.playUiClick();
    openSocialModal();
  });
  ui.btnLeagueCaptions?.addEventListener("click", () => {
    sound.playUiClick();
    openSocialModal();
  });
  ui.btnThumbCaptions?.addEventListener("click", () => {
    sound.playUiClick();
    openSocialModal();
  });
  ui.btnCloseSocial?.addEventListener("click", () => {
    sound.playUiClick();
    closeSocialModal();
  });
  ui.socialModal?.addEventListener("click", (e) => {
    if (e.target === ui.socialModal) closeSocialModal();
  });
  ui.socialSpoilerGroup?.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.disabled) return;
      sound.playUiClick();
      socialState.includeWinner = btn.dataset.spoiler === "1";
      renderSocialModal();
    });
  });
  ui.scTitleOptGroup?.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      sound.playUiClick();
      socialState.titleIdx = Number(btn.dataset.tidx) || 0;
      renderSocialModal();
    });
  });
  ui.btnCopyYtTitle?.addEventListener("click", () => {
    sound.playUiClick();
    copySocialText(ui.scYtTitle?.value || "", ui.btnCopyYtTitle, "YouTube Title");
  });
  ui.btnCopyYtDesc?.addEventListener("click", () => {
    sound.playUiClick();
    copySocialText(ui.scYtDesc?.value || "", ui.btnCopyYtDesc, "YouTube Description");
  });
  ui.btnCopyIg?.addEventListener("click", () => {
    sound.playUiClick();
    copySocialText(ui.scIg?.value || "", ui.btnCopyIg, "Instagram Reels Caption");
  });
  ui.btnCopyTt?.addEventListener("click", () => {
    sound.playUiClick();
    copySocialText(ui.scTt?.value || "", ui.btnCopyTt, "TikTok Caption");
  });
  ui.btnCopyPin?.addEventListener("click", () => {
    sound.playUiClick();
    copySocialText(ui.scPin?.value || "", ui.btnCopyPin, "Pinned Comment");
  });
  ui.btnCopyAllSocial?.addEventListener("click", () => {
    sound.playUiClick();
    const pack = socialState.pack || buildSocialPack(socialState.includeWinner);
    const allText = [
      `=== ${pack.heading} ===`,
      "",
      "[YOUTUBE SHORTS TITLES]",
      ...pack.titles.map((t, i) => `${i + 1}. ${t}`),
      "",
      "[YOUTUBE SHORTS DESCRIPTION]",
      pack.ytDesc,
      "",
      "[INSTAGRAM REELS]",
      pack.igCaption,
      "",
      "[TIKTOK]",
      pack.ttCaption,
      "",
      "[PINNED COMMENT]",
      pack.pinComment,
    ].join("\n");
    copySocialText(allText, ui.btnCopyAllSocial, "Full Upload Sheet");
  });
  ui.btnCloseThumb?.addEventListener("click", () => {
    sound.playUiClick();
    closeThumbMaker();
  });
  ui.thumbModal?.addEventListener("click", (e) => {
    if (e.target === ui.thumbModal) closeThumbMaker();
  });
  ui.thumbRatioGroup?.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      sound.playUiClick();
      thumbState.ratio = btn.dataset.ratio || "16:9";
      renderThumbPreview();
    });
  });
  ui.thumbStyleGroup?.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      sound.playUiClick();
      thumbState.style = btn.dataset.style || "cyber";
      renderThumbPreview();
    });
  });
  ui.thumbSourceGroup?.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      sound.playUiClick();
      thumbState.source = btn.dataset.source || "peak";
      renderThumbPreview();
    });
  });
  [ui.tEyebrow, ui.tHeadline, ui.tSubhook].forEach((inp) => {
    inp?.addEventListener("input", renderThumbPreview);
  });
  ui.tShowPortraits?.addEventListener("change", renderThumbPreview);
  ui.btnRandHook?.addEventListener("click", () => {
    if (!window.AC_THUMB) return;
    sound.playUiClick();
    const res = window.AC_THUMB.nextHook(buildThumbMatchInfo(), thumbState.hookIdx);
    thumbState.hookIdx = res.index;
    if (ui.tSubhook) ui.tSubhook.value = res.hook;
    renderThumbPreview();
  });
  ui.btnRegenThumb?.addEventListener("click", () => {
    sound.playUiClick();
    applyThumbAutoPreset();
  });
  ui.btnDownloadThumb?.addEventListener("click", () => {
    if (!ui.thumbCanvas) return;
    sound.playUiClick();
    const ratioTag = thumbState.ratio === "9:16" ? "9x16" : "16x9";
    const name = buildMediaFileName("png", `Thumb ${ratioTag}`);
    const saveUrl = (url, revoke) => {
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (revoke) setTimeout(() => URL.revokeObjectURL(url), 10000);
      if (ui.thumbStatus) ui.thumbStatus.textContent = `Downloaded ${name}`;
    };
    if (typeof ui.thumbCanvas.toBlob === "function") {
      ui.thumbCanvas.toBlob((blob) => {
        if (!blob) return;
        saveUrl(URL.createObjectURL(blob), true);
      }, "image/png");
    } else if (typeof ui.thumbCanvas.toDataURL === "function") {
      saveUrl(ui.thumbCanvas.toDataURL("image/png"), false);
    }
  });
  ui.btnCopyThumb?.addEventListener("click", () => {
    if (!ui.thumbCanvas || typeof ui.thumbCanvas.toBlob !== "function" || !navigator.clipboard || typeof window.ClipboardItem !== "function") {
      if (ui.thumbStatus) ui.thumbStatus.textContent = "Clipboard PNG unavailable here — use Download PNG.";
      return;
    }
    sound.playUiClick();
    ui.thumbCanvas.toBlob(async (blob) => {
      if (!blob) return;
      try {
        await navigator.clipboard.write([new window.ClipboardItem({ "image/png": blob })]);
        if (ui.thumbStatus) ui.thumbStatus.textContent = "Copied PNG to clipboard!";
      } catch {
        if (ui.thumbStatus) ui.thumbStatus.textContent = "Clipboard denied — use Download PNG.";
      }
    }, "image/png");
  });

  // Find Best Duel, seed lock & League controls
  ui.btnScan?.addEventListener("click", () => {
    sound.playUiClick();
    scanDuels(SCAN_BATCH);
  });
  ui.scanResults?.addEventListener("click", (e) => {
    const row = e.target.closest(".scan-row");
    if (!row || state.scanning) return;
    const seed = Number(row.dataset.seed);
    if (!Number.isInteger(seed)) return;
    sound.playUiClick();
    lockSeed(seed);
    resetMatch(false);
  });
  ui.seedPill?.addEventListener("click", () => {
    if (state.scanning || !scanAllowed()) return;
    sound.playUiClick();
    if (state.lockedSeed !== null) unlockSeed(true);
    else lockSeed(state.seed);
  });
  // PLAY / REC start the next unplayed episode straight away; the episode list
  // below is for replaying a specific one.
  ui.btnLeaguePlay?.addEventListener("click", () => {
    const next = nextLeagueIndex();
    if (next < 0 || state.scanning) return;
    loadLeagueEpisode(next);
    startFight();
  });
  ui.btnLeagueRec?.addEventListener("click", () => {
    const next = nextLeagueIndex();
    if (next < 0 || state.scanning || recorderState.active) return;
    sound.playUiClick();
    loadLeagueEpisode(next);
    toggleRecording();
  });
  // Patch Notes of the newest ruleset: preview (from the top) or REC (saves MP4 + PNG).
  ui.btnPatchNotes?.addEventListener("click", () => {
    if (state.scanning || recorderState.active) return;
    sound.ensure(true);
    sound.playUiClick();
    startPatchNotes(false);
  });
  ui.btnPatchNotesRec?.addEventListener("click", () => {
    if (state.scanning || recorderState.active) return;
    sound.ensure(true);
    sound.playUiClick();
    recordPatchNotes();
  });
  ui.leagueEpisodes?.addEventListener("click", (e) => {
    const row = e.target.closest(".lg-ep");
    if (!row || state.scanning) return;
    const idx = Number(row.dataset.ep);
    if (!Number.isInteger(idx) || !league.episodes[idx]) return;
    sound.playUiClick();
    loadLeagueEpisode(idx);
  });
  function switchLeague(next) {
    league = next;
    saveLeague();
    if (state.mode === "league") loadLeagueEpisode(0);
    else renderLeaguePanel();
  }
  // "Season N ▶": the next season (new matchup order and seeds). The season it leaves
  // goes into Past Seasons (champion, table, every result), so a finished season moves
  // on straight away; leaving one halfway still asks.
  ui.btnLeagueReset?.addEventListener("click", () => {
    const played = leaguePlayedCount(league);
    const finished = league.episodes.some((e) => e.stage === "FINAL" && e.result);
    if (played && !finished && !window.confirm(`Season ${league.season} isn't finished (${played}/${leagueEpisodeTotal(league)} played). Start Season ${league.season + 1} anyway? The results so far are kept under Past Seasons.`)) return;
    sound.playUiClick();
    const next = league.season + 1;
    switchLeague(newSeason(next, archiveWithSeason(league)));
    triggerAlertBanner(`SEASON ${next} BEGINS`);
  });
  // Back to Season 1, episode 1 from anywhere: a fresh start of the whole league.
  // Seeds come from the season and episode number, so Season 1 replays the same duels.
  ui.btnLeagueRestart?.addEventListener("click", () => {
    const played = leaguePlayedCount(league);
    const past = (league.archive || []).length;
    const lost = [
      played ? `the ${played} result${played === 1 ? "" : "s"} of Season ${league.season}` : "",
      past ? `${past} past season${past === 1 ? "" : "s"}` : "",
    ].filter(Boolean).join(" and ");
    if ((played || past || league.season !== 1) && !window.confirm(`Reset the Aura League to Season 1, episode 1?${lost ? ` This clears ${lost} (Export Save first to keep a copy).` : ""}`)) return;
    sound.playUiClick();
    switchLeague(newSeason(1));
  });
  ui.btnLeagueExport?.addEventListener("click", () => {
    sound.playUiClick();
    const payload = {
      app: "aura-clash",
      v: 1,
      exportedAt: new Date().toISOString(),
      league,
      stats: persistentStats,
      custom: state.custom,
    };
    const stamp = new Date().toISOString().slice(0, 10);
    const filename = `aura-clash-league-s${league.season}-${stamp}.json`;
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    setLeagueSaveStatus(`Exported ${filename} (${leaguePlayedCount(league)} played)`, false, 5000);
  });
  ui.btnLeagueImport?.addEventListener("click", () => {
    sound.playUiClick();
    ui.leagueImportInput?.click();
  });
  ui.leagueImportInput?.addEventListener("change", async (e) => {
    const file = e.target?.files?.[0];
    if (e.target) e.target.value = "";
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      // Importing resets the match, which the scanner borrows while it runs.
      if (state.scanning) {
        setLeagueSaveStatus("Wait for Find Best Duel to finish, then import again.", true, 5000);
        return;
      }
      const res = importLeagueBackup(parsed);
      if (!res.ok) {
        setLeagueSaveStatus("Invalid save file format.", true, 5000);
        return;
      }
      setLeagueSaveStatus(`Imported Season ${res.season} (${res.played} played)`, false, 5000);
      triggerAlertBanner(`LEAGUE S${res.season} RESTORED`);
    } catch {
      setLeagueSaveStatus("Could not read save file.", true, 5000);
    }
  });

  // Custom Tab Controls & Presets
  document.querySelectorAll("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = btn.dataset.preset;
      if (p === "boss") {
        state.custom = { ...defaultCustomConfig(), p1: { kit: 0, name: "AETHER BOSS", color: "#38bdf8", phases: 5, hpPerPhase: 160 }, p2: { kit: 1, name: "CRIMSON", color: "#f43f5e", phases: 3, hpPerPhase: 160 }, speedMul: 1.08, ultMul: 1.15, critRate: 13 };
      } else if (p === "hyper") {
        state.custom = { ...defaultCustomConfig(), p1: { kit: 2, name: "TEMPEST", color: "#a3e635", phases: 3, hpPerPhase: 170 }, p2: { kit: 4, name: "SOLAR", color: "#eab308", phases: 3, hpPerPhase: 170 }, speedMul: 1.22, ultMul: 1.6, critRate: 16 };
      } else {
        state.custom = defaultCustomConfig();
      }
      syncCustomEditorFields();
      if (ui.cStatusMsg) ui.cStatusMsg.textContent = `Loaded preset: ${p}`;
    });
  });

  ui.cSpeedMul?.addEventListener("input", () => {
    if (ui.valSpeedMul) ui.valSpeedMul.textContent = `${parseFloat(ui.cSpeedMul.value).toFixed(2)}×`;
  });
  ui.cUltMul?.addEventListener("input", () => {
    if (ui.valUltMul) ui.valUltMul.textContent = `${parseFloat(ui.cUltMul.value).toFixed(2)}×`;
  });
  ui.cCritRate?.addEventListener("input", () => {
    if (ui.valCritRate) ui.valCritRate.textContent = `${ui.cCritRate.value}%`;
  });
  ui.cFighterCount?.addEventListener("input", () => {
    const v = parseInt(ui.cFighterCount.value, 10) || 2;
    if (ui.valFighterCount) ui.valFighterCount.textContent = v <= 2 ? "2 Fighters (1v1)" : `${v} Fighters (Royale)`;
  });

  ui.btnSavePreset?.addEventListener("click", () => {
    readCustomFromInputs();
    localSaveDirty = true;
    try {
      localStorage.setItem(PRESET_KEY, JSON.stringify(state.custom));
      syncSaveToDisk({ custom: state.custom });
      if (ui.cStatusMsg) ui.cStatusMsg.textContent = "Saved custom preset locally.";
    } catch {
      if (ui.cStatusMsg) ui.cStatusMsg.textContent = "Unable to save preset.";
    }
  });

  ui.btnLoadPreset?.addEventListener("click", () => {
    try {
      const raw = localStorage.getItem(PRESET_KEY);
      if (!raw) {
        if (ui.cStatusMsg) ui.cStatusMsg.textContent = "No saved preset found yet.";
        return;
      }
      state.custom = normalizeCustomConfig(JSON.parse(raw));
      syncCustomEditorFields();
      if (ui.cStatusMsg) ui.cStatusMsg.textContent = "Loaded saved preset.";
    } catch {
      if (ui.cStatusMsg) ui.cStatusMsg.textContent = "Saved preset corrupted.";
    }
  });

  ui.btnExportCode?.addEventListener("click", () => {
    readCustomFromInputs();
    const json = JSON.stringify(state.custom);
    const code = btoa(unescape(encodeURIComponent(json)));
    if (ui.cShareCode) {
      ui.cShareCode.value = code;
      ui.cShareCode.select();
    }
    if (ui.cStatusMsg) ui.cStatusMsg.textContent = "Exported share code!";
  });

  ui.btnImportCode?.addEventListener("click", () => {
    const val = (ui.cShareCode?.value || "").trim();
    if (!val) return;
    try {
      const parsed = val.startsWith("{") ? JSON.parse(val) : JSON.parse(decodeURIComponent(escape(atob(val))));
      if (!parsed.p1 || !parsed.p2) throw new Error("Invalid fields");
      state.custom = normalizeCustomConfig(parsed);
      syncCustomEditorFields();
      if (ui.cStatusMsg) ui.cStatusMsg.textContent = "Imported share code!";
    } catch {
      if (ui.cStatusMsg) ui.cStatusMsg.textContent = "Invalid share code format.";
    }
  });

  ui.btnApplyCustom?.addEventListener("click", () => {
    readCustomFromInputs();
    state.mode = "custom";
    syncModeButtons();
    setSetupOpen(false);
    resetMatch(true);
  });

  ui.btnClearStats?.addEventListener("click", () => {
    persistentStats = createEmptyStats();
    saveStats(persistentStats);
    renderHistoryPanel();
    updateHud();
  });
  ui.btnBackRoster?.addEventListener("click", () => switchSetupTab("roster"));

  // Global Keyboard Shortcuts (STRICTLY guarded against INPUT/TEXTAREA/SELECT typing!)
  window.addEventListener("keydown", (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    // Browser shortcuts (Ctrl+R reload, Ctrl+C copy...) are not game keys: Ctrl+R used to
    // trigger the game's R (Reset) on its way to reloading the page.
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const k = e.key.toLowerCase();
    if (e.code === "Space") e.preventDefault();
    if (state.scanning) return;
    // Every shortcut is a one-shot action; key auto-repeat used to re-fire K/L
    // overdrive every frame (freezing the match) and flicker pause/clip toggles.
    if (e.repeat) return;
    if (e.code === "Space") {
      if (!state.running || state.finished) startFight();
      else {
        state.paused = !state.paused;
        syncTransport();
      }
    } else if (k === "r") {
      handleResetAction();
    } else if (k === "1" || k === "2" || k === "3") {
      const spd = k === "1" ? 1 : k === "2" ? 1.5 : 2;
      state.simSpeed = spd;
      ui.speedGroup?.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", parseFloat(b.dataset.speed) === spd));
    } else if (k === "c") {
      toggleClipMode();
    } else if (k === "h") {
      toggleCleanMode();
    } else if (k === "v") {
      toggleRecording();
    } else if (k === "m") {
      ui.btnSound?.click();
    } else if (e.key === "Escape") {
      if (patchNotes.active && !recorderState.active) stopPatchNotes();
      else if (ui.socialModal && !ui.socialModal.classList.contains("hidden")) closeSocialModal();
      else if (ui.thumbModal && !ui.thumbModal.classList.contains("hidden")) closeThumbMaker();
      else if (!ui.readyOverlay?.classList.contains("hidden")) setSetupOpen(false);
      else if (!ui.winnerOverlay?.classList.contains("hidden")) ui.winnerOverlay.classList.add("hidden");
    } else if (k === "k" && state.running && !state.finished && !state.koPending && state.lockedSeed === null) {
      activateCritOverdrive(state.fighters[0], true);
    } else if (k === "l" && state.running && !state.finished && !state.koPending && state.lockedSeed === null) {
      activateCritOverdrive(state.fighters[1], true);
    }
  });

  // ---------------------------------------------------------------------------
  // SEEDS & FIND BEST DUEL
  // Every match runs on a seed. Locking a seed makes Reset, Rematch and REC replay
  // that exact duel. The scanner plays N seeds of the current setup off-screen (no
  // drawing, sound, particles or DOM work), scores how dramatic each duel was and
  // locks the best one, so the clip you record is the duel that was simulated.
  // ---------------------------------------------------------------------------
  const SCAN_BATCH = 30;
  const SCAN_KEEP = 12;
  const SCAN_MAX_TIME = 150; // s of sim time; anything longer is a stall, not a pick

  // Everything that changes how a seed plays out. Speed, theme and clip mode do not.
  function setupKey() {
    const key = {
      mode: state.mode,
      pair: state.duelPair,
      map: state.map,
      orbs: state.mods.orbs,
      shrink: state.mods.shrink,
      secrets: state.mods.secrets,
    };
    if (state.mode === "royale") {
      key.royaleCount = state.royaleCount;
      key.royaleOrder = state.royaleOrder;
    }
    if (state.mode === "custom") {
      key.custom = state.custom;
      // Fighters 3+ of a custom match come from the royale line-up, so a shuffle must
      // unlock the seed (it used to stay "locked" on a different line-up).
      if ((state.custom.fighterCount || 2) > 2) key.royaleOrder = state.royaleOrder;
    }
    if (state.mode === "league") key.ep = state.leagueEp;
    // A patch plays every seed differently (and gets its own win odds). Left out for
    // the first ruleset so locked seeds and odds from before rulesets keep their key.
    const rules = activeRulesId();
    if (rules !== RULESETS[0].id) key.rules = rules;
    return JSON.stringify(key);
  }

  function lockSeed(seed) {
    state.lockedSeed = seed;
    state.lockKey = setupKey();
    syncSeedUi();
    syncTransport();
  }

  function unlockSeed(sync = true) {
    state.lockedSeed = null;
    state.lockKey = "";
    if (sync) {
      syncSeedUi();
      syncTransport();
    }
  }

  // Tournaments chain several matches and league episodes keep their own seeds.
  function scanAllowed() {
    return state.mode === "standard" || state.mode === "boss" || state.mode === "hyper" || state.mode === "royale" || state.mode === "custom";
  }

  // Plays one seed to the KO off-screen, sampling the HP race every 0.25 s of sim
  // time the same way the balance simulations measure "sengit".
  function simulateDuel(seed, watch = null) {
    const wasHeadless = HEADLESS;
    const soundWas = sound.enabled;
    HEADLESS = true;
    sound.enabled = false;
    try {
      resetMatch(true, false, seed);
      const fs = state.fighters;
      if (fs.length <= 2) {
        const [A, B] = fs;
        const totA = totalHpFor(A);
        const totB = totalHpFor(B);
        let sign = 0;
        let flips = 0;
        const deficit = [0, 0];
        let showdownAt = null;
        let matchPoint = false;
        let ticks = 0;
        while (!state.koPending && !state.finished && state.elapsed < SCAN_MAX_TIME) {
          simTick();
          if (watch) watch();
          ticks += 1;
          if (ticks % 30 !== 0) continue;
          const lead = remainingHp(A) / totA - remainingHp(B) / totB;
          const sg = lead > 0.04 ? 1 : lead < -0.04 ? -1 : sign;
          if (sign !== 0 && sg !== sign) flips += 1;
          sign = sg;
          deficit[0] = Math.max(deficit[0], -lead);
          deficit[1] = Math.max(deficit[1], lead);
          if (A.alive && B.alive && A.phasesLeft === 1 && B.phasesLeft === 1) {
            if (showdownAt === null) showdownAt = state.elapsed;
            if (A.hp <= 0.35 * A.maxHp && B.hp <= 0.35 * B.maxHp) matchPoint = true;
          }
        }
        const w = A.alive && !B.alive ? 0 : B.alive && !A.alive ? 1 : -1;
        const champ = w >= 0 ? fs[w] : null;
        return {
          seed,
          winner: w,
          winnerName: champ ? champ.name : "NO KO",
          winnerColor: champ ? champ.color : "#94a3b8",
          time: state.elapsed,
          margin: champ ? remainingHp(champ) / totalHpFor(champ) : 1,
          comeback: w >= 0 ? deficit[w] : 0,
          flips,
          matchPoint,
          clutch: Boolean(champ && champ.phasesLeft === 1 && champ.hp <= 0.25 * champ.maxHp),
          showdown: showdownAt !== null ? state.elapsed - showdownAt : 0,
          finish: state.lastHitSource,
        };
      }

      // Multi-fighter Royale telemetry (3-16 contenders)
      const tots = fs.map(totalHpFor);
      const deficit = fs.map(() => 0);
      let leader = -1;
      let flips = 0;
      let showdownAt = null;
      let matchPoint = false;
      let ticks = 0;
      while (!state.koPending && !state.finished && state.elapsed < SCAN_MAX_TIME) {
        simTick();
        if (watch) watch();
        ticks += 1;
        if (ticks % 30 !== 0) continue;
        const shares = fs.map((f, idx) => (f.alive ? remainingHp(f) / tots[idx] : 0));
        let topIdx = -1;
        let topShare = -1;
        let secondShare = -1;
        let aliveCount = 0;
        for (let i = 0; i < fs.length; i++) {
          if (!fs[i].alive) continue;
          aliveCount += 1;
          if (shares[i] > topShare) {
            secondShare = topShare;
            topShare = shares[i];
            topIdx = i;
          } else if (shares[i] > secondShare) {
            secondShare = shares[i];
          }
        }
        if (topIdx >= 0 && topShare - Math.max(0, secondShare) > 0.04) {
          if (leader >= 0 && topIdx !== leader) flips += 1;
          leader = topIdx;
        }
        for (let i = 0; i < fs.length; i++) {
          if (fs[i].alive) deficit[i] = Math.max(deficit[i], topShare - shares[i]);
        }
        if (aliveCount === 2) {
          if (showdownAt === null) showdownAt = state.elapsed;
          const aliveTwo = fs.filter((f) => f.alive);
          if (aliveTwo[0].phasesLeft === 1 && aliveTwo[1].phasesLeft === 1 && aliveTwo[0].hp <= 0.35 * aliveTwo[0].maxHp && aliveTwo[1].hp <= 0.35 * aliveTwo[1].maxHp) {
            matchPoint = true;
          }
        }
      }
      const aliveIdx = fs.filter((f) => f.alive).map((f) => f.slot);
      const w = aliveIdx.length === 1 ? aliveIdx[0] : -1;
      const champ = w >= 0 ? fs[w] : null;
      return {
        seed,
        winner: w,
        winnerName: champ ? champ.name : "NO KO",
        winnerColor: champ ? champ.color : "#94a3b8",
        time: state.elapsed,
        margin: champ ? remainingHp(champ) / tots[w] : 1,
        comeback: w >= 0 ? deficit[w] : 0,
        flips,
        matchPoint,
        clutch: Boolean(champ && champ.phasesLeft === 1 && champ.hp <= 0.25 * champ.maxHp),
        showdown: showdownAt !== null ? state.elapsed - showdownAt : 0,
        finish: state.lastHitSource,
      };
    } finally {
      HEADLESS = wasHeadless;
      sound.enabled = soundWas;
    }
  }

  // Clip/REC forecast: single duels, Royale and league episodes. Gauntlet and Bracket
  // carry HP and the draw between rounds, which a fresh off-screen reset would lose.
  function forecastAllowed() {
    return (state.clipMode || recorderState.active) && (scanAllowed() || state.mode === "league");
  }

  // Plays `seed` to the KO off-screen and notes when the moments worth watching at
  // real speed happen: phase breaks, the Final Showdown, Royale eliminations, and when
  // each Blade Storm Clash starts (the first and last play at real speed, the rest are
  // eased like domains, see reelTempoTarget). Called by resetMatch, which then rebuilds
  // the live match from the same seed.
  function forecastMatch(seed) {
    const moments = [];
    const clashAt = [];
    let lastBreak = null;
    let showdown = false;
    let alive = -1;
    // In Royale phase breaks are constant; there the eliminations are the beats.
    const watch = () => {
      const t = state.elapsed;
      if (state.fighters.length <= 2 && state.lastPhaseBreak && state.lastPhaseBreak !== lastBreak) moments.push(t);
      lastBreak = state.lastPhaseBreak;
      if (state.finalShowdownTriggered && !showdown) moments.push(t);
      showdown = state.finalShowdownTriggered;
      let n = 0;
      for (const f of state.fighters) if (f.alive) n += 1;
      if (alive >= 0 && n < alive) moments.push(t);
      alive = n;
      if (state.clashes > clashAt.length) clashAt.push(t);
    };
    const r = simulateDuel(seed, watch);
    const fc = { seed, time: r.winner >= 0 ? r.time : null, winner: r.winner, moments, clashAt, odds: null, live: true };
    if (state.fighters.length === 2 && state.showOdds) fc.odds = matchOdds();
    return fc;
  }

  // A director action (Force Clash, Spawn Orb) changes the rest of the match, so the
  // forecast timeline no longer applies; the pre-fight odds still do.
  function staleForecast() {
    if (state.forecast) state.forecast.live = false;
  }

  // Chance of each side winning this setup, from ODDS_SIMS off-screen duels on seeds
  // derived from the setup itself (the same setup always shows the same odds).
  const oddsCache = new Map();
  function matchOdds() {
    const key = setupKey();
    const hit = oddsCache.get(key);
    if (hit) return hit;
    let h = 2166136261;
    for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
    let w0 = 0;
    let w1 = 0;
    for (let i = 0; i < ODDS_SIMS; i++) {
      const seed = 1 + ((((h >>> 0) + Math.imul(i + 1, 2654435761)) >>> 0) % 999999);
      const r = simulateDuel(seed);
      if (r.winner === 0) w0 += 1;
      else if (r.winner === 1) w1 += 1;
    }
    const p0 = (w0 + 1) / (w0 + w1 + 2); // never a flat 0% or 100%
    const odds = [p0, 1 - p0];
    oddsCache.set(key, odds);
    return odds;
  }

  // Pre-fight odds of `f` in the current Clip/REC duel, or null when not shown.
  function preFightOdds(f) {
    const fc = state.forecast;
    if (!state.showOdds || !fc || !fc.odds || fc.seed !== state.seed || state.fighters.length !== 2) return null;
    const slot = state.fighters.indexOf(f);
    return slot === 0 || slot === 1 ? fc.odds[slot] : null;
  }

  function oddsPct(f) {
    const p = preFightOdds(f);
    if (p === null) return null;
    const p0 = Math.round(state.forecast.odds[0] * 100);
    return state.fighters.indexOf(f) === 0 ? p0 : 100 - p0;
  }

  // Auto tempo target for this frame: real speed for the hook, the face-off, slow-mo,
  // each forecast moment (a beat before and after), the first and last clash and the last
  // TEMPO.finale seconds; other clashes and domains at their own speeds; TEMPO.fast for the
  // stretches in between.
  function reelTempoTarget() {
    if (!state.autoTempo || HEADLESS || state.simSpeed !== 1 || !(state.clipMode || recorderState.active)) return 1;
    if (state.preroll.active || state.intro.active || state.koPending) return 1;
    const t = state.elapsed;
    if (t < TEMPO.hook || state.dramaSlow.timer > 0) return 1;
    const duel = state.fighters.length <= 2;
    const pb = state.lastPhaseBreak;
    if (duel && pb && t - pb.at < TEMPO.tail) return 1;
    // The Sudden Overdrive countdown in the HUD band counts real seconds.
    if (overdriveCountdownLeft() !== null) return 1;
    const fc = state.forecast;
    const known = fc && fc.live && fc.seed === state.seed && fc.time !== null;
    if (known) {
      if (t >= fc.time - TEMPO.finale) return 1;
      for (const m of fc.moments) if (t >= m - TEMPO.lead && t <= m + TEMPO.tail) return 1;
      // The first and the last clash at real speed so their choreography reads.
      const ca = fc.clashAt;
      if (ca && ca.length) {
        if (t >= ca[0] - TEMPO.clashLead && t <= ca[0] + TEMPO.clashTail) return 1;
        const last = ca[ca.length - 1];
        if (t >= last - TEMPO.clashLead && t <= last + TEMPO.clashTail) return 1;
      }
    } else {
      // No forecast (tournament, director action, REC started mid-match): judge from
      // what is on screen and play the endgame at real speed.
      const alive = state.fighters.filter((f) => f.alive);
      if (state.finalShowdownTriggered || (alive.length <= 2 && alive.some((f) => f.phasesLeft === 1))) return 1;
    }
    if (state.ult.active) return 1; // ruleset 3: an ultimate always plays at real speed
    if (state.clash.active) return state.clashes === 1 ? 1 : TEMPO.clash; // no forecast: the first one still reads
    if (state.domain.active) return TEMPO.domain;
    return TEMPO.fast;
  }

  function stepReelTempo(rawDt) {
    const target = reelTempoTarget();
    const tp = state.tempo;
    tp.mul = target > tp.mul ? Math.min(target, tp.mul + TEMPO.up * rawDt) : Math.max(target, tp.mul - TEMPO.down * rawDt);
    return tp.mul;
  }

  // What kind of story a scanned duel tells. Find Best Duel rotates through the
  // first three so a series of clips is not always the same comeback.
  const STORY_TURNS = ["BACK & FORTH", "HELD ON", "COMEBACK"];
  const STORY_COLORS = { "BACK & FORTH": "#38bdf8", "HELD ON": "#a3e635", COMEBACK: "#f97316", "PHOTO FINISH": "#fde047", STEADY: "#94a3b8" };
  const STORY_MIN_SCORE = 30; // a story pick still has to be a good duel
  let scanStoryTurn = Math.floor(Math.random() * STORY_TURNS.length);

  function duelStory(r) {
    if (r.winner < 0) return "STEADY";
    if (r.flips >= 3) return "BACK & FORTH";
    if (r.comeback >= 0.2) return "COMEBACK";
    // Led from start to finish but only just held on.
    if (r.comeback <= 0.08 && r.margin <= 0.2) return "HELD ON";
    if (r.margin <= 0.08) return "PHOTO FINISH";
    return "STEADY";
  }

  // 0-100: the lead changed hands, the finish was tight, both were at death's door
  // in the last phase, the winner came back, the showdown lasted, an upset. Lead
  // swaps weigh more than a single comeback, which made every top pick the same
  // "first to break comes back" story.
  function dramaScore(r) {
    if (r.winner < 0) return 0;
    let s = 0;
    s += Math.min(1, r.comeback / 0.35) * 18;
    s += (1 - Math.min(1, r.margin / 0.3)) * 25;
    if (r.matchPoint) s += 12;
    s += Math.min(5, r.flips) * 7;
    s += Math.min(1, r.showdown / 12) * 10;
    if (r.upset) s += 8;
    if (r.time > 70) s -= 10; // long for a Reel
    return Math.round(clamp(s, 0, 100));
  }

  function dramaTags(r) {
    const tags = [];
    if (r.upset) tags.push(`UPSET ${Math.round(r.odds * 100)}%`);
    if (r.comeback >= 0.2) tags.push("COMEBACK");
    if (r.margin <= 0.08) tags.push(`PHOTO FINISH ${Math.max(1, Math.round(r.margin * 100))}%`);
    else if (r.clutch) tags.push("CLUTCH");
    if (r.matchPoint) tags.push("MATCH POINT");
    if (r.flips >= 3) tags.push(`${r.flips} LEAD SWAPS`);
    return tags;
  }

  function setScanStatus(text) {
    if (ui.scanStatus) ui.scanStatus.textContent = text;
  }

  async function scanDuels(count = SCAN_BATCH) {
    if (state.scanning || !scanAllowed() || recorderState.active) return null;
    const key = setupKey();
    if (!state.scan || state.scan.key !== key) state.scan = { key, tested: 0, results: [] };
    const scan = state.scan;
    const seen = new Set(scan.results.map((r) => r.seed));
    state.scanning = true;
    document.body.classList.add("is-scanning");
    if (ui.btnScan) ui.btnScan.disabled = true;
    try {
      // Win odds first (cached per setup): they mark upsets among the scanned duels.
      let odds = null;
      if (state.fighters.length === 2) {
        setScanStatus("Working out the win odds...");
        await new Promise((res) => setTimeout(res, 0));
        odds = matchOdds();
      }
      for (let i = 0; i < count; i++) {
        let seed = randomSeed();
        while (seen.has(seed)) seed = randomSeed();
        seen.add(seed);
        const r = simulateDuel(seed);
        r.odds = odds && r.winner >= 0 ? odds[r.winner] : null;
        r.upset = r.odds !== null && r.odds <= UPSET_ODDS;
        r.score = dramaScore(r);
        r.tags = dramaTags(r);
        r.story = duelStory(r);
        scan.results.push(r);
        scan.tested += 1;
        if (i % 3 === 2 || i === count - 1) {
          setScanStatus(`Simulating ${i + 1}/${count}...`);
          await new Promise((res) => setTimeout(res, 0));
        }
      }
      scan.results.sort((a, b) => b.score - a.score || a.time - b.time);
      // Lock the best duel of this turn's story (rotating), then show the best of each
      // other story, then the rest by score.
      const pool = scan.results;
      let pick = null;
      for (let k = 0; k < STORY_TURNS.length && !pick; k++) {
        const want = STORY_TURNS[(scanStoryTurn + k) % STORY_TURNS.length];
        pick = pool.find((r) => r.story === want && r.score >= STORY_MIN_SCORE) || null;
      }
      scanStoryTurn = (scanStoryTurn + 1) % STORY_TURNS.length;
      const ordered = pick ? [pick] : [];
      for (const st of STORY_TURNS) {
        const best = pool.find((r) => r.story === st && !ordered.includes(r));
        if (best && best.score >= STORY_MIN_SCORE) ordered.push(best);
      }
      for (const r of pool) if (!ordered.includes(r)) ordered.push(r);
      scan.results = ordered.slice(0, SCAN_KEEP);
    } finally {
      state.scanning = false;
      document.body.classList.remove("is-scanning");
    }
    if (scan.results[0]) lockSeed(scan.results[0].seed);
    resetMatch(false);
    return scan.results.slice(0, 5);
  }

  function renderScanPanel() {
    if (!ui.scanResults) return;
    const allowed = scanAllowed();
    const scan = state.scan && state.scan.key === setupKey() ? state.scan : null;
    if (ui.btnScan) {
      ui.btnScan.disabled = !allowed || state.scanning;
      ui.btnScan.textContent = scan && scan.tested ? `Scan ${SCAN_BATCH} more` : `Scan ${SCAN_BATCH} duels`;
    }
    if (!allowed) {
      setScanStatus(state.mode === "league" ? "League episodes play their own fixed seed." : "Works on single duels, not Gauntlet or Bracket.");
      ui.scanResults.innerHTML = "";
      return;
    }
    if (!scan || !scan.results.length) {
      setScanStatus("Simulates this matchup off-screen and locks the most dramatic duel.");
      ui.scanResults.innerHTML = "";
      return;
    }
    setScanStatus(`${scan.tested} duels simulated. Click one to lock it, then FIGHT or REC.`);
    ui.scanResults.innerHTML = scan.results.slice(0, 5).map((r) => `
      <button type="button" class="scan-row ${state.lockedSeed === r.seed ? "is-locked" : ""}" data-seed="${r.seed}">
        <span class="scan-score" title="Drama score">${r.score}</span>
        <span class="scan-main">
          <span><span class="scan-story" style="--story:${STORY_COLORS[r.story] || "#94a3b8"}">${escapeHtml(r.story || "STEADY")}</span>
          <strong style="color:${safeColor(r.winnerColor)}">${escapeHtml(r.winnerName)}</strong> wins in ${formatTime(r.time)}</span>
          <small>${r.tags.length ? r.tags.join(" • ") : "Steady win"}</small>
        </span>
        <span class="scan-seed">#${r.seed}</span>
      </button>`).join("");
  }

  function syncSeedUi() {
    if (HEADLESS) return;
    const locked = state.lockedSeed !== null;
    if (ui.seedPill) {
      const inLeague = state.mode === "league" && state.leagueEp !== null;
      ui.seedPill.textContent = `${locked ? "🔒" : "🎲"} #${state.seed}`;
      ui.seedPill.classList.toggle("is-locked", locked);
      ui.seedPill.disabled = !scanAllowed();
      ui.seedPill.title = inLeague
        ? "League episodes always play their own fixed seed."
        : !scanAllowed()
          ? "Tournament rounds each get a fresh seed."
          : locked
          ? "Seed locked: Reset, Rematch and REC replay this exact duel. Click to unlock."
          : "This match's seed. Click to lock it and replay this exact duel.";
    }
    renderScanPanel();
  }

  // ---------------------------------------------------------------------------
  // AURA LEAGUE
  // A season is a round robin (every core meets every other core once: 15
  // episodes), then semifinals 1v4 and 2v3, then the final. Each episode plays a
  // fixed seed derived from season + episode number and only its first result
  // counts, so the table is honest and an episode re-records identically.
  // ---------------------------------------------------------------------------
  const LEAGUE_KEY = "aura_clash_league_v1";

  function roundRobinPairs(n) {
    const ids = Array.from({ length: n }, (_, i) => i);
    const pairs = [];
    for (let r = 0; r < n - 1; r++) {
      for (let i = 0; i < n / 2; i++) pairs.push([ids[i], ids[n - 1 - i]]);
      ids.splice(1, 0, ids.pop()); // circle method: rotate everyone but the first
    }
    return pairs;
  }

  // Season 1 keeps the original circle-method order: its seeds and results are fixed.
  // Later seasons get their own order (a fixed shuffle per season number) instead of
  // the same 15 matchups in the same order with new seeds. Each round still has every
  // core once, and no core plays two episodes in a row.
  function seasonPairs(season, n) {
    const pairs = roundRobinPairs(n);
    if (season <= 1) return pairs;
    let s = seedFromText(`AURA-S${season}-ORDER`);
    const rand = () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const shuffle = (arr) => {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    };
    const perm = shuffle(Array.from({ length: n }, (_, i) => i));
    const per = n / 2;
    const rounds = [];
    for (let r = 0; r < pairs.length; r += per) rounds.push(pairs.slice(r, r + per).map(([a, b]) => [perm[a], perm[b]]));
    const out = [];
    for (const round of shuffle(rounds)) {
      shuffle(round);
      const last = out[out.length - 1];
      if (last) {
        const k = round.findIndex(([a, b]) => !last.includes(a) && !last.includes(b));
        if (k > 0) round.unshift(...round.splice(k, 1));
      }
      out.push(...round);
    }
    return out;
  }

  // The six cores of a new season: the latest past season's table (its cores, in
  // core order), or the launch six. Season 1 is always the launch six.
  function rosterForSeason(season, archive) {
    const launch = Array.from({ length: LEAGUE_CORES }, (_, i) => i);
    if (season <= 1) return launch;
    const prev = (archive || []).filter((x) => x.season < season).pop();
    const cores = prev ? [...new Set(prev.table.map((r) => r[0]))].sort((a, b) => a - b) : [];
    return cores.length === LEAGUE_CORES ? cores : launch;
  }

  // The season's relegation match, when a challenger is due and last season's round
  // robin finished (its last place is only meaningful then).
  function relegationFor(season, archive, roster) {
    const id = LEAGUE_CHALLENGERS[season];
    const challenger = id ? ARCHETYPES.findIndex((k) => k.id === id) : -1;
    if (challenger < 0 || roster.includes(challenger)) return null;
    const prev = (archive || []).find((x) => x.season === season - 1);
    if (!prev || prev.table.length !== LEAGUE_CORES) return null;
    if (prev.eps.filter((e) => e[0] === "RR").length < roundRobinPairs(LEAGUE_CORES).length) return null;
    const incumbent = prev.table[prev.table.length - 1][0];
    return roster.includes(incumbent) ? { incumbent, challenger } : null;
  }

  function newSeason(season, archive = []) {
    const roster = rosterForSeason(season, archive);
    const rel = relegationFor(season, archive, roster);
    const pre = rel ? 1 : 0; // the relegation match is episode 1
    const episodes = [];
    if (rel) episodes.push({ ep: 1, stage: "REL", a: rel.incumbent, b: rel.challenger, seed: seedFromText(`AURA-S${season}-EP1`), result: null });
    const p1Count = new Map();
    const p1 = (k) => p1Count.get(k) || 0;
    // Pairs are by roster slot; until the relegation match is decided its slot holds
    // the incumbent, and the winner takes over every one of its episodes.
    seasonPairs(season, LEAGUE_CORES).forEach(([sa, sb], i) => {
      let [x, y] = [roster[sa], roster[sb]];
      if (p1(x) > p1(y)) [x, y] = [y, x]; // share the P1 side evenly
      p1Count.set(x, p1(x) + 1);
      const ep = pre + i + 1;
      episodes.push({ ep, stage: "RR", a: x, b: y, seed: seedFromText(`AURA-S${season}-EP${ep}`), result: null });
    });
    return { v: 1, season, rules: rulesForSeason(season), episodes, archive };
  }

  const relegationEpisode = (lg) => (lg && lg.episodes[0] && lg.episodes[0].stage === "REL" ? lg.episodes[0] : null);
  const isPlayoffStage = (stage) => stage === "SF1" || stage === "SF2" || stage === "FINAL";
  // 18 episodes, 19 with a relegation match.
  const leagueEpisodeTotal = (lg) => 18 + (relegationEpisode(lg) ? 1 : 0);

  // The league spot of the relegation match goes to its winner (the incumbent while it
  // is undecided): every round-robin episode of the other core is handed over. Nothing
  // after the relegation match can be played before it, so no result is affected.
  function applyRelegationResult(lg) {
    const e = relegationEpisode(lg);
    if (!e) return;
    const holder = e.result ? e.result.w : e.a;
    const other = holder === e.a ? e.b : e.a;
    for (const x of lg.episodes) {
      if (x.stage !== "RR") continue;
      if (x.a === other) x.a = holder;
      if (x.b === other) x.b = holder;
    }
  }

  // The season's six cores: everyone with a round-robin episode.
  function leagueRoster(lg = league) {
    const set = new Set();
    for (const e of lg.episodes) if (e.stage === "RR") { set.add(e.a); set.add(e.b); }
    return [...set].sort((a, b) => a - b);
  }

  const LEAGUE_STAGES = ["REL", "RR", "SF1", "SF2", "FINAL"];
  const kitIndexOk = (k) => Number.isInteger(k) && k >= 0 && k < ARCHETYPES.length;

  // Saved seasons are read back into HTML, so every field is type-checked.
  function validLeague(raw) {
    if (!raw || raw.v !== 1 || !Array.isArray(raw.episodes) || raw.episodes.length < 15 || raw.episodes.length > 19) return false;
    const resultOk = (r) => r === null || (r && kitIndexOk(r.w) && kitIndexOk(r.l) && Number.isFinite(r.margin) && Number.isFinite(r.time));
    return raw.episodes.every((e, i) => e && e.ep === i + 1 && LEAGUE_STAGES.includes(e.stage) && (e.stage !== "REL" || i === 0)
      && kitIndexOk(e.a) && kitIndexOk(e.b) && e.a !== e.b && Number.isInteger(e.seed) && resultOk(e.result));
  }

  function leaguePlayedCount(lg) {
    return lg && Array.isArray(lg.episodes) ? lg.episodes.filter((e) => e && e.result).length : 0;
  }

  // Past seasons ("archive"): one summary per season number, oldest first. A broken
  // entry is dropped on its own; it never costs the current season.
  //   { season, rules, complete, champion, runnerUp, table: [[core, w, l, net]...],
  //     eps: [[stage, a, b, winner, margin, time, finish]...] }
  function sanitizeArchive(list) {
    if (!Array.isArray(list)) return [];
    const bySeason = new Map();
    for (const s of list.slice(-500)) {
      if (!s || typeof s !== "object" || !Number.isInteger(s.season) || s.season < 1 || s.season > 9999) continue;
      const eps = (Array.isArray(s.eps) ? s.eps : [])
        .filter((e) => Array.isArray(e) && LEAGUE_STAGES.includes(e[0]) && kitIndexOk(e[1]) && kitIndexOk(e[2]) && e[1] !== e[2]
          && (e[3] === e[1] || e[3] === e[2]) && Number.isFinite(e[4]) && Number.isFinite(e[5]))
        .slice(0, 19)
        .map((e) => [e[0], e[1], e[2], e[3], Math.round(e[4]), Math.round(e[5]), typeof e[6] === "string" && /^[a-z_]{1,24}$/.test(e[6]) ? e[6] : null]);
      const table = (Array.isArray(s.table) ? s.table : [])
        .filter((r) => Array.isArray(r) && kitIndexOk(r[0]) && Number.isInteger(r[1]) && Number.isInteger(r[2]) && Number.isFinite(r[3]))
        .slice(0, ARCHETYPES.length)
        .map((r) => [r[0], r[1], r[2], Math.round(r[3])]);
      bySeason.set(s.season, {
        season: s.season,
        rules: Number.isInteger(s.rules) ? s.rules : 1,
        complete: s.complete === true && kitIndexOk(s.champion),
        champion: kitIndexOk(s.champion) ? s.champion : null,
        runnerUp: kitIndexOk(s.runnerUp) ? s.runnerUp : null,
        table,
        eps,
      });
    }
    return [...bySeason.values()].sort((a, b) => a.season - b.season);
  }

  function seasonSummary(lg) {
    const final = lg.episodes.find((e) => e.stage === "FINAL" && e.result);
    return {
      season: lg.season,
      rules: lg.rules,
      complete: Boolean(final),
      champion: final ? final.result.w : null,
      runnerUp: final ? final.result.l : null,
      table: leagueTable(lg).map((r) => [r.i, r.w, r.l, r.net]),
      eps: lg.episodes.filter((e) => e.result).map((e) => [e.stage, e.a, e.b, e.result.w, e.result.margin, e.result.time, e.result.finish || null]),
    };
  }

  // The archive with `lg` filed in (replacing an older copy of the same season).
  function archiveWithSeason(lg) {
    const rest = (lg.archive || []).filter((s) => s.season !== lg.season);
    if (!leaguePlayedCount(lg)) return rest;
    return sanitizeArchive([...rest, seasonSummary(lg)]);
  }

  // Titles a core has won in past seasons, and whether it won the season just before.
  function championHistory(kitIdx) {
    const past = (league && league.archive) || [];
    const titles = past.filter((s) => s.complete && s.champion === kitIdx);
    const prev = past.find((s) => s.season === league.season - 1);
    return { titles: titles.length, defending: Boolean(prev && prev.complete && prev.champion === kitIdx), lastTitle: titles.length ? titles[titles.length - 1].season : null };
  }

  // Short on-card label: "DEFENDING CHAMP", "S1 CHAMP", "2X CHAMP" or "".
  function championLabel(kitIdx) {
    const h = championHistory(kitIdx);
    if (h.defending) return h.titles > 1 ? `DEFENDING CHAMP • ${h.titles}X` : "DEFENDING CHAMP";
    if (h.titles > 1) return `${h.titles}X CHAMP`;
    if (h.titles === 1) return `S${h.lastTitle} CHAMP`;
    return "";
  }

  function parseLeaguePayload(raw) {
    if (!validLeague(raw)) return null;
    raw.season = boundedInt(raw.season, 1, 9999, 1);
    // Saves from before rulesets were played on ruleset 1. A ruleset this build does not
    // know (a save from a newer version) falls back to the newest one it has.
    raw.rules = Number.isInteger(raw.rules) ? (knownRules(raw.rules) ? raw.rules : LATEST_RULES) : 1;
    // Nothing played yet: the season moves up to the newest ruleset for its number
    // (e.g. Season 2 created just before the Season 2 patch arrived).
    if (leaguePlayedCount(raw) === 0) raw.rules = Math.max(raw.rules, rulesForSeason(raw.season));
    raw.archive = sanitizeArchive(raw.archive).filter((s) => s.season < raw.season);
    applyRelegationResult(raw);
    return raw;
  }

  // The ruleset of the match being set up: a league episode plays on its season's
  // ruleset, everything else on the newest one (or on the one AC_DEBUG.forceRules picked,
  // so tools/check-determinism.mjs can replay the saved duels of every ruleset).
  let forcedRules = null;
  function activeRulesId() {
    // A Preview tab duel plays the ruleset picked there; a sandbox season (also a
    // `league`) plays its season's ruleset like the real one would.
    if (previewDuelOn()) return preview.rules;
    if (state.mode === "league" && state.leagueEp !== null && league) return league.rules || 1;
    return forcedRules || LATEST_RULES;
  }

  function loadLeague() {
    try {
      const parsed = parseLeaguePayload(JSON.parse(localStorage.getItem(LEAGUE_KEY) || "null"));
      if (parsed) return parsed;
    } catch {}
    return newSeason(1);
  }

  function saveLeague(syncDisk = true, useBeacon = false) {
    // Preview tab: `league` is the throwaway sandbox and the real save stays as it was.
    if (preview.on) return;
    if (syncDisk) localSaveDirty = true;
    try {
      localStorage.setItem(LEAGUE_KEY, JSON.stringify(league));
    } catch {}
    if (syncDisk) syncSaveToDisk({ league }, useBeacon);
  }

  let league = loadLeague();

  function importLeagueBackup(payload) {
    exitPreview(); // an import replaces the real league, never the sandbox
    const candidate = payload && payload.league ? payload.league : payload;
    const parsed = parseLeaguePayload(candidate);
    if (!parsed) return { ok: false };
    league = parsed;
    if (payload && payload.stats && typeof payload.stats === "object") {
      persistentStats = normalizeStats(payload.stats);
      saveStats(persistentStats, true);
    }
    if (payload && payload.custom && payload.custom.p1 && payload.custom.p2) {
      state.custom = normalizeCustomConfig(payload.custom);
      try { localStorage.setItem(PRESET_KEY, JSON.stringify(state.custom)); } catch {}
      syncSaveToDisk({ custom: state.custom });
      syncCustomEditorFields();
    }
    saveLeague(true);
    if (state.mode === "league" || state.setupTab === "league") enterLeagueMode(true);
    else renderLeaguePanel();
    if (state.setupTab === "history") renderHistoryPanel();
    updateHud();
    return { ok: true, season: league.season, played: leaguePlayedCount(league) };
  }

  function enterLeagueMode(force = false) {
    if (!force && state.mode === "league" && currentLeagueEpisode()) return false;
    const cur = currentLeagueEpisode();
    const next = nextLeagueIndex();
    const idx = cur && !cur.result ? state.leagueEp : next >= 0 ? next : league.episodes.length - 1;
    loadLeagueEpisode(idx);
    return true;
  }

  function restartLeagueEpisode(index = state.leagueEp, { autoStart = false } = {}) {
    if (state.scanning) return false;
    const idx = Number.isInteger(index) ? index : state.leagueEp;
    const e = idx !== null && idx >= 0 ? league.episodes[idx] : null;
    if (!e) return false;
    if (recorderState.active) stopRecording();
    const label = leagueStageLabel(e);
    if (e.result && e.stage === "REL" && league.episodes.some((x) => x !== e && x.result)) {
      setLeagueSaveStatus("The relegation match is final once Episode 2 is played", true, 5000);
      return false;
    }
    if (e.result) {
      e.result = null;
      if (e.stage === "REL") applyRelegationResult(league);
      // Clear unplayed downstream playoff brackets so ensurePlayoffs() rebuilds them cleanly if standings change.
      if (e.stage === "RR") {
        // Only while no playoff has been played: dropping just the unplayed ones left
        // SF1 without SF2 (ensurePlayoffs never re-added SF2, the season stalled) or SF2
        // at index 15 (numbering broken, the league failed validation on the next load
        // and was silently replaced by a new season).
        if (!league.episodes.some((x) => isPlayoffStage(x.stage) && x.result)) {
          league.episodes = league.episodes.filter((x) => !isPlayoffStage(x.stage));
        }
      } else if (e.stage === "SF1" || e.stage === "SF2") {
        league.episodes = league.episodes.filter((x) => x.stage !== "FINAL" || x.result !== null);
      }
      saveLeague(true);
    }
    loadLeagueEpisode(idx);
    if (autoStart) resetMatch(true);
    setLeagueSaveStatus(`Cleared ${label} score — ready to replay & save`, false, 5000);
    triggerAlertBanner(`${label} SCORE RESET`);
    return true;
  }

  function leagueTable(lg = league) {
    const rows = leagueRoster(lg).map((i) => ({ i, w: 0, l: 0, net: 0 }));
    const row = (k) => rows.find((r) => r.i === k);
    const rr = lg.episodes.filter((e) => e.stage === "RR" && e.result);
    for (const e of rr) {
      const rw = row(e.result.w);
      const rl = row(e.result.l);
      if (!rw || !rl) continue;
      rw.w += 1;
      rl.l += 1;
      rw.net += e.result.margin;
      rl.net -= e.result.margin;
    }
    // Ties on wins: wins against the other tied cores (head-to-head, for two or more),
    // then net HP, then core order. Each key is a number per core, so the order is
    // total. Pairwise head-to-head inside a three-way tie can be a cycle (A beat B,
    // B beat C, C beat A); Chrome then sorted the same table differently from call to
    // call, and a season could get different semifinals on a replay.
    const tiedWins = new Map(rows.map((r) => [r.i, 0]));
    for (const e of rr) {
      const rw = row(e.result.w);
      const rl = row(e.result.l);
      if (rw && rl && rw.w === rl.w) tiedWins.set(rw.i, tiedWins.get(rw.i) + 1);
    }
    return rows.sort((x, y) => y.w - x.w || tiedWins.get(y.i) - tiedWins.get(x.i) || y.net - x.net || x.i - y.i);
  }

  // Adds the semifinals once the round robin is done and the final once both
  // semifinals are decided.
  function ensurePlayoffs() {
    const eps = league.episodes;
    const s = league.season;
    const rr = eps.filter((e) => e.stage === "RR");
    const rrDone = rr.length > 0 && rr.every((e) => e.result) && (!relegationEpisode(league) || relegationEpisode(league).result);
    if (rrDone && !eps.some((e) => isPlayoffStage(e.stage))) {
      const t = leagueTable();
      const n = eps.length;
      eps.push({ ep: n + 1, stage: "SF1", a: t[0].i, b: t[3].i, seed: seedFromText(`AURA-S${s}-EP${n + 1}`), result: null });
      eps.push({ ep: n + 2, stage: "SF2", a: t[1].i, b: t[2].i, seed: seedFromText(`AURA-S${s}-EP${n + 2}`), result: null });
    }
    const sf1 = eps.find((e) => e.stage === "SF1");
    const sf2 = eps.find((e) => e.stage === "SF2");
    if (sf1 && sf2 && sf1.result && sf2.result && !eps.some((e) => e.stage === "FINAL")) {
      const n = eps.length;
      eps.push({ ep: n + 1, stage: "FINAL", a: sf1.result.w, b: sf2.result.w, seed: seedFromText(`AURA-S${s}-EP${n + 1}`), result: null });
    }
    // A sandbox season never plays a real season's seeds (Preview tab).
    if (sandboxSalt.has(league)) reseedSandbox(league);
  }

  function nextLeagueIndex() {
    return league.episodes.findIndex((e) => !e.result);
  }

  // A season moves forward: starting again (FIGHT, Space, REC, Rematch) after a
  // decided episode loads the next unplayed one instead of replaying it.
  function advanceLeagueAfterResult() {
    const e = currentLeagueEpisode();
    if (!e || !e.result) return false;
    const next = nextLeagueIndex();
    if (next < 0 || next === state.leagueEp) return false;
    loadLeagueEpisode(next);
    return true;
  }

  function leagueStageLabel(e) {
    if (!e) return "";
    if (e.stage === "SF1") return "SEMIFINAL 1";
    if (e.stage === "SF2") return "SEMIFINAL 2";
    if (e.stage === "FINAL") return "GRAND FINAL";
    if (e.stage === "REL") return "RELEGATION MATCH";
    return `EP ${e.ep}/${leagueEpisodeTotal(league)}`;
  }

  function leagueRecord(kitIdx) {
    const row = leagueTable().find((r) => r.i === kitIdx);
    return row ? `${row.w}-${row.l}` : "0-0";
  }

  function currentLeagueEpisode() {
    if (state.mode !== "league" || state.leagueEp === null) return null;
    return league.episodes[state.leagueEp] || null;
  }

  function syncRuleToggles() {
    ui.mapGroup?.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.map === state.map));
    setToggleVisual(ui.modOrbs, state.mods.orbs);
    setToggleVisual(ui.modShrink, state.mods.shrink);
    setToggleVisual(ui.modSecrets, state.mods.secrets);
  }

  function loadLeagueEpisode(index) {
    const e = league.episodes[index];
    if (!e) return;
    state.mode = "league";
    state.leagueEp = index;
    state.duelPair = [e.a, e.b];
    // Fixed league rules, so an episode always replays the same way.
    state.map = "sanctum";
    state.mods.orbs = true;
    state.mods.shrink = true;
    state.mods.secrets = true;
    syncRuleToggles();
    syncModeButtons();
    lockSeed(e.seed);
    resetMatch(false);
    buildMatchupUI();
    renderLeaguePanel();
  }

  // Called from finalizeVictory. Only an untouched episode counts: same pair,
  // same seed, standard league rules, and only its first result.
  function recordLeagueResult(champ, loser, useBeacon = false) {
    const e = currentLeagueEpisode();
    if (!e || e.result) return false;
    const rulesOk = state.map === "sanctum" && state.mods.orbs && state.mods.shrink && state.mods.secrets;
    if (!rulesOk || state.seed !== e.seed || state.duelPair[0] !== e.a || state.duelPair[1] !== e.b) return false;
    const w = ARCHETYPES.indexOf(champ.kit);
    const l = ARCHETYPES.indexOf(loser.kit);
    if (w < 0 || l < 0) return false;
    e.result = {
      w,
      l,
      margin: Math.round((remainingHp(champ) / totalHpFor(champ)) * 100),
      time: Math.round(state.elapsed),
      finish: state.lastHitSource,
    };
    if (e.stage === "REL") applyRelegationResult(league);
    ensurePlayoffs();
    saveLeague(true, useBeacon);
    renderLeaguePanel();
    return true;
  }

  function renderLeaguePanel() {
    if (!ui.leagueTable) return;
    const table = leagueTable();
    const final = league.episodes.find((e) => e.stage === "FINAL");
    const champIdx = final && final.result ? final.result.w : null;
    const rulesName = RULESETS.length > 1 ? (RULESETS.find((r) => r.id === league.rules) || RULESETS[0]).name : "";
    if (ui.leagueTitle) ui.leagueTitle.textContent = `Aura League • Season ${league.season}${rulesName ? ` • ${rulesName}` : ""}`;
    if (ui.btnLeagueReset) ui.btnLeagueReset.textContent = `Season ${league.season + 1} ▶`;
    ui.leagueTable.innerHTML = `
      <div class="lg-row lg-head"><span>#</span><span>Core</span><span>W-L</span><span>Net HP</span></div>
      ${table.map((r, pos) => {
        const k = ARCHETYPES[r.i];
        const past = championLabel(r.i);
        return `<div class="lg-row ${champIdx === r.i ? "is-champ" : ""}">
          <span>${pos + 1}</span>
          <span><strong style="color:${k.color}">${k.name}</strong>${champIdx === r.i ? " 🏆" : ""}${past ? ` <small class="lg-past">${past}</small>` : ""}</span>
          <span>${r.w}-${r.l}</span>
          <span>${r.net > 0 ? "+" : ""}${r.net}</span>
        </div>`;
      }).join("")}`;

    const nextIdx = nextLeagueIndex();
    const next = nextIdx >= 0 ? league.episodes[nextIdx] : null;
    const cur = currentLeagueEpisode();
    if (ui.leagueNext) {
      if (champIdx !== null) {
        const k = ARCHETYPES[champIdx];
        ui.leagueNext.innerHTML = `<strong style="color:${k.color}">${k.name}</strong> won Season ${league.season}. <b>Season ${league.season + 1} ▶</b> files it under Past Seasons and starts the next one.`;
      } else if (next) {
        const ka = ARCHETYPES[next.a];
        const kb = ARCHETYPES[next.b];
        const story = episodeStory(next);
        const hook = story && story.kind !== "plain" ? ` • <em>${escapeHtml(story.hook)}</em>` : "";
        ui.leagueNext.innerHTML = `Next: <b>${leagueStageLabel(next)}</b> • <strong style="color:${ka.color}">${ka.name}</strong> vs <strong style="color:${kb.color}">${kb.name}</strong>${hook}`;
      } else {
        ui.leagueNext.textContent = "";
      }
    }
    if (ui.btnLeaguePlay) {
      ui.btnLeaguePlay.disabled = !next;
      ui.btnLeaguePlay.textContent = next ? `▶ PLAY ${leagueStageLabel(next)}` : "SEASON COMPLETE";
    }
    if (ui.btnLeagueRec) {
      ui.btnLeagueRec.disabled = !next;
      ui.btnLeagueRec.textContent = next ? `● REC ${leagueStageLabel(next)}` : "● REC";
    }
    if (ui.leaguePatchBar) {
      // Shown while the next season's patch (or an earlier one) has notes.
      const prs = patchNotesRules();
      ui.leaguePatchBar.classList.toggle("hidden", !prs);
      if (prs && ui.leaguePatchInfo) {
        const n = prs.notes.length;
        ui.leaguePatchInfo.textContent = `${prs.name} • ${n} change${n === 1 ? "" : "s"}${prs.teaser ? " + teaser" : ""} • 9:16 video`;
      }
    }
    if (ui.btnLeagueRedoEp) {
      const canRedo = Boolean(cur && cur.result);
      ui.btnLeagueRedoEp.disabled = !canRedo;
      ui.btnLeagueRedoEp.textContent = canRedo ? `↻ Redo ${leagueStageLabel(cur)}` : "↻ Redo EP";
    }
    if (ui.leagueEpisodes) {
      ui.leagueEpisodes.innerHTML = league.episodes.map((e, idx) => {
        const ka = ARCHETYPES[e.a];
        const kb = ARCHETYPES[e.b];
        const res = e.result ? `<b style="color:${ARCHETYPES[e.result.w].color}">${ARCHETYPES[e.result.w].name}</b> +${e.result.margin}` : idx === nextIdx ? "NEXT" : "";
        return `<button type="button" class="lg-ep ${e.result ? "is-done" : ""} ${cur === e ? "is-current" : ""}" data-ep="${idx}">
          <span>${e.stage === "RR" ? `EP ${e.ep}` : e.stage === "REL" ? "REL" : e.stage}</span>
          <span>${ka.name} vs ${kb.name}</span>
          <span>${res}</span>
        </button>`;
      }).join("");
    }
    if (ui.leagueArchive) {
      const past = (league.archive || []).slice().reverse();
      ui.leagueArchive.classList.toggle("hidden", past.length === 0);
      ui.leagueArchive.innerHTML = past.length ? `<div class="lg-archive-head">Past Seasons</div>${past.map((s) => {
        const champ = s.champion !== null ? ARCHETYPES[s.champion] : null;
        const runner = s.runnerUp !== null ? ARCHETYPES[s.runnerUp] : null;
        const row = champ ? s.table.find((r) => r[0] === s.champion) : null;
        const main = s.complete && champ
          ? `🏆 <strong style="color:${champ.color}">${champ.name}</strong>${row ? ` <small>${row[1]}-${row[2]}</small>` : ""}`
          : `<em>Unfinished • ${s.eps.length}/${s.eps.some((e) => e[0] === "REL") ? 19 : 18} played</em>`;
        const second = s.complete && runner ? `beat <b style="color:${runner.color}">${runner.name}</b> in the final` : "";
        return `<div class="lg-archive-row"><span>S${s.season}</span><span>${main}</span><span>${second}</span></div>`;
      }).join("")}` : "";
    }
    if (performance.now() >= leagueStatusHoldUntil) setLeagueSaveStatus(defaultLeagueSaveText());
  }

  // ---------------------------------------------------------------------------
  // PREVIEW LAB (setup tab "Preview")
  // Checks a coming season's features without starting that season in the real league
  // (starting one there is a one-way step):
  //  - ruleset duels: any ruleset of RULESETS, arena look and two cores, played in the
  //    normal Clip/REC flow;
  //  - a sandbox season: a throwaway league on top of a made-up previous season whose
  //    champion and last place the owner picks, for the relegation match, the champion
  //    badge and head-to-head plate, the episode story hooks and the Grand Final outro.
  // Safety: entering parks the real `league` object as it is and puts the sandbox in
  // `league`; saveLeague() writes nothing while preview is on (no localStorage, no disk
  // sync) and leaving puts the very same object back. Nothing of the real league is read
  // into the sandbox, sandbox and preview-duel seeds sit above every league seed (see
  // PREVIEW_SEED_BASE), and preview matches stay out of the stats and history. With
  // preview off none of this runs, so every other mode plays exactly as before.
  // ---------------------------------------------------------------------------
  const pv = {
    view: document.getElementById("introPreviewView"),
    rules: document.getElementById("pvRules"),
    skin: document.getElementById("pvSkin"),
    p1: document.getElementById("pvP1"),
    p2: document.getElementById("pvP2"),
    pairRandom: document.getElementById("pvPairRandom"),
    tag: document.getElementById("pvTag"),
    duelPlay: document.getElementById("pvDuelPlay"),
    duelEnd: document.getElementById("pvDuelEnd"),
    duelRec: document.getElementById("pvDuelRec"),
    season: document.getElementById("pvSeason"),
    champ: document.getElementById("pvChamp"),
    champLabel: document.getElementById("pvChampLabel"),
    last: document.getElementById("pvLast"),
    lastLabel: document.getElementById("pvLastLabel"),
    pickRandom: document.getElementById("pvPickRandom"),
    scene: document.getElementById("pvScene"),
    scenePlay: document.getElementById("pvScenePlay"),
    sceneEnd: document.getElementById("pvSceneEnd"),
    sceneRec: document.getElementById("pvSceneRec"),
    status: document.getElementById("pvStatus"),
    exit: document.getElementById("pvExit"),
  };
  const pvRand = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));

  // Runs `fn` with `lg` as the league (sandbox bookkeeping reuses the league functions,
  // which read the global). Synchronous, and nothing in it saves.
  function withLeague(lg, fn) {
    const keep = league;
    league = lg;
    try {
      return fn();
    } finally {
      league = keep;
    }
  }

  // Seasons a sandbox can stand in for: 2 up to the last season a ruleset or a
  // challenger is planned for, so a new patch shows up here by itself.
  function previewSeasons() {
    const top = Math.max(2, ...RULESETS.map((r) => r.fromSeason), ...Object.keys(LEAGUE_CHALLENGERS).map(Number));
    return Array.from({ length: top - 1 }, (_, i) => i + 2);
  }

  // A made-up finished season `season` (the launch six) for the sandbox's archive:
  // `champ` wins everything, `last` loses everything, the rest are shuffled between.
  // Results come from Math.random only, never from the real league.
  function previewPastSeason(season, champ, last) {
    const cores = Array.from({ length: LEAGUE_CORES }, (_, i) => i);
    const middle = cores.filter((k) => k !== champ && k !== last);
    for (let i = middle.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [middle[i], middle[j]] = [middle[j], middle[i]];
    }
    const order = [champ, ...middle, last]; // final table, best first
    const rank = new Map(order.map((k, i) => [k, i]));
    const rows = new Map(cores.map((k) => [k, [k, 0, 0, 0]]));
    const eps = [];
    const play = (stage, a, b) => {
      const [w, l] = rank.get(a) < rank.get(b) ? [a, b] : [b, a];
      const margin = pvRand(6, 72);
      eps.push([stage, a, b, w, margin, pvRand(36, 82), null]);
      if (stage !== "RR") return;
      rows.get(w)[1] += 1;
      rows.get(w)[3] += margin;
      rows.get(l)[2] += 1;
      rows.get(l)[3] -= margin;
    };
    for (const [a, b] of roundRobinPairs(LEAGUE_CORES)) play("RR", a, b);
    play("SF1", order[0], order[3]);
    play("SF2", order[1], order[2]);
    play("FINAL", order[0], order[1]);
    const table = order.map((k) => rows.get(k));
    return sanitizeArchive([{ season, rules: rulesForSeason(season), complete: true, champion: champ, runnerUp: order[1], table, eps }])[0] || null;
  }

  // Sandbox seeds: PREVIEW_SEED_BASE + a hash of the sandbox's own salt, so no sandbox
  // episode can ever be a real league episode (those are 1..999999).
  function reseedSandbox(lg) {
    const salt = sandboxSalt.get(lg);
    for (const e of lg.episodes) e.seed = PREVIEW_SEED_BASE + seedFromText(`AURA-LAB-${salt}-S${lg.season}-EP${e.ep}`);
  }

  // Puts the sandbox back to its season start and fills the episodes before `idx` with
  // the sandbox's made-up results (playoffs are drawn as they get decided), so a scene
  // opens with the table and story it would have at that point of a season.
  function fillSandboxTo(lg, idx) {
    withLeague(lg, () => {
      lg.episodes = lg.episodes.filter((e) => !isPlayoffStage(e.stage));
      for (const e of lg.episodes) e.result = null;
      applyRelegationResult(lg);
      for (let i = 0; i < idx; i++) {
        const e = lg.episodes[i];
        if (!e) break;
        const s = preview.script[i] || { aWins: true, margin: 30, time: 60 };
        const w = s.aWins ? e.a : e.b;
        e.result = { w, l: w === e.a ? e.b : e.a, margin: s.margin, time: s.time, finish: "melee" };
        if (e.stage === "REL") applyRelegationResult(lg);
        ensurePlayoffs();
      }
    });
  }

  // A new sandbox season for the current picks (throwaway: never saved).
  function buildPreviewSandbox() {
    const seasons = previewSeasons();
    if (!seasons.includes(preview.season)) preview.season = seasons[0];
    const cores = Array.from({ length: LEAGUE_CORES }, (_, i) => i);
    if (!cores.includes(preview.champ) || !cores.includes(preview.last) || preview.champ === preview.last) previewRandomPicks();
    const s = preview.season;
    const prev = previewPastSeason(s - 1, preview.champ, preview.last);
    const lg = newSeason(s, prev ? [prev] : []);
    sandboxSalt.set(lg, pvRand(1, 999999)); // a new sandbox plays new duels
    reseedSandbox(lg);
    preview.script = Array.from({ length: 24 }, () => ({ aWins: Math.random() < 0.5, margin: pvRand(6, 72), time: pvRand(36, 82) }));
    preview.sandbox = lg;
    // Every episode with the story it opens on (each story reads only the episodes
    // before it, so the full made-up season gives the right one for every scene).
    fillSandboxTo(lg, Infinity);
    const stories = withLeague(lg, () => leagueStories(lg));
    preview.scenes = withLeague(lg, () => lg.episodes.map((e, i) => ({
      idx: i,
      stage: e.stage,
      a: e.a,
      b: e.b,
      label: leagueStageLabel(e),
      hook: stories[i] ? stories[i].hook : "",
    })));
    fillSandboxTo(lg, 0);
  }

  function previewRandomPicks() {
    preview.champ = pvRand(0, LEAGUE_CORES - 1);
    preview.last = (preview.champ + pvRand(1, LEAGUE_CORES - 1)) % LEAGUE_CORES;
  }

  function enterPreview() {
    if (preview.on) return;
    if (!preview.sandbox) buildPreviewSandbox();
    preview.saved = {
      league,
      mode: state.mode,
      leagueEp: state.leagueEp,
      duelPair: [...state.duelPair],
      map: state.map,
      mods: { orbs: state.mods.orbs, shrink: state.mods.shrink, secrets: state.mods.secrets },
      lockedSeed: state.lockedSeed,
      lockKey: state.lockKey,
    };
    preview.on = true;
    league = preview.sandbox;
  }

  // Ends the preview: the real league object and the setup from before come back, and
  // the ruleset pick is cleared (it only ever applies to preview duels).
  function exitPreview() {
    if (!preview.on) return;
    if (recorderState.active) stopRecording(); // saves the clip as a PREVIEW file first
    const s = preview.saved;
    preview.on = false;
    preview.kind = null;
    preview.saved = null;
    preview.rules = LATEST_RULES;
    league = s.league;
    state.map = s.map;
    Object.assign(state.mods, s.mods);
    state.duelPair = s.duelPair;
    state.mode = s.mode;
    state.leagueEp = null;
    state.lockedSeed = s.lockedSeed;
    state.lockKey = s.lockKey;
    syncRuleToggles();
    syncModeButtons();
    if (s.mode === "league" && s.leagueEp !== null && league.episodes[s.leagueEp]) {
      loadLeagueEpisode(s.leagueEp);
    } else {
      if (state.mode === "league") state.mode = "standard";
      resetMatch(false);
      buildMatchupUI();
      renderLeaguePanel();
    }
    renderPreviewPanel();
  }

  // League rules for preview matches too, so a preview looks like an episode would.
  function previewLeagueRules() {
    state.map = "sanctum";
    state.mods.orbs = true;
    state.mods.shrink = true;
    state.mods.secrets = true;
    syncRuleToggles();
  }

  function startPreviewDuel(how) {
    if (state.scanning || recorderState.active) return;
    enterPreview();
    preview.kind = "duel";
    state.mode = "standard";
    state.leagueEp = null;
    state.duelPair = [...preview.pair];
    previewLeagueRules();
    unlockSeed(false);
    syncModeButtons();
    resetMatch(false);
    buildMatchupUI();
    previewGo(how);
  }

  function previewSceneIndex() {
    const m = /^[ke]:(\d+)$/.exec(pv.scene ? pv.scene.value : "");
    return m ? Number(m[1]) : -1;
  }

  function startPreviewScene(how) {
    if (state.scanning || recorderState.active) return;
    const idx = previewSceneIndex();
    if (idx < 0 || !preview.scenes || !preview.scenes[idx]) return;
    enterPreview();
    // The newest sandbox (the picks may have changed since the last scene).
    const lg = preview.sandbox;
    preview.kind = "league";
    league = lg;
    fillSandboxTo(lg, idx);
    loadLeagueEpisode(Math.min(idx, lg.episodes.length - 1));
    previewGo(how);
  }

  // "play" and "end" open the Clip frame and start; "end" then jumps near the KO.
  function previewGo(how) {
    sound.ensure(true);
    if (how === "rec") toggleRecording();
    else {
      if (!state.clipMode) toggleClipMode(true);
      startFight();
      if (how === "end") previewSkipToEnd();
    }
    renderPreviewPanel();
  }

  // Jumps the running preview match to 3 s before its KO, so the KO, the result card
  // and the outro can be checked without watching the whole duel. It runs the same
  // fixed ticks the live loop would, off-screen like the scanner (no sound or effects),
  // so the match ends exactly as it would have. Needs the Clip forecast (KO time).
  function previewSkipToEnd() {
    const fc = state.forecast;
    if (!preview.on || !state.running || state.finished || state.koPending || recorderState.active) return false;
    if (!fc || !fc.live || !Number.isFinite(fc.time)) return false;
    const stopAt = fc.time - 3;
    if (state.elapsed >= stopAt) return false;
    const wasHeadless = HEADLESS;
    const soundWas = sound.enabled;
    HEADLESS = true;
    sound.enabled = false;
    try {
      state.preroll.active = false;
      while (state.elapsed < stopAt && !state.koPending && !state.finished) simTick();
    } finally {
      HEADLESS = wasHeadless;
      sound.enabled = soundWas;
    }
    state.stepAcc = 0;
    resetReelFx();
    updateHud();
    return true;
  }

  // Small PREVIEW pill above the series strip of the 9:16 frame, so a preview recording
  // is never mistaken for a real episode. Sandbox scenes always carry it (they look like
  // episodes); a plain ruleset duel can drop it with the Preview tab checkbox.
  function drawPreviewMark(g) {
    if (!preview.on) return;
    const scene = Boolean(currentLeagueEpisode());
    if (!scene && !preview.tag) return;
    const rs = previewDuelOn() ? RULESETS.find((r) => r.id === appliedRules) : null;
    const text = scene ? "PREVIEW  •  SANDBOX SEASON" : rs ? `PREVIEW  •  ${rs.name.toUpperCase()}` : "PREVIEW";
    const size = 26;
    g.save();
    g.font = `900 ${size}px ${REEL_FONT}`;
    const w = g.measureText(text).width + 48;
    const cy = 160;
    reelRoundRect(g, REEL_W / 2 - w / 2, cy - 23, w, 46, 23);
    g.fillStyle = "rgba(2, 6, 23, 0.88)";
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = "#f59e0b";
    g.stroke();
    reelText(g, text, REEL_W / 2, cy + 1, size, "#fbbf24");
    g.restore();
  }

  function showPreviewTab(show) {
    if (!pv.view) return;
    pv.view.classList.toggle("hidden", !show);
    if (show) renderPreviewPanel();
  }

  const pvOptions = (list) => list.map(([v, t]) => `<option value="${escapeHtml(v)}">${escapeHtml(t)}</option>`).join("");

  function renderPreviewScenes() {
    if (!pv.scene) return;
    const list = preview.scenes || [];
    const nm = (k) => (ARCHETYPES[k] ? ARCHETYPES[k].name : "?");
    const rel = list.find((x) => x.stage === "REL");
    const champ = list.find((x) => x.stage === "RR" && (x.a === preview.champ || x.b === preview.champ));
    const fin = list.find((x) => x.stage === "FINAL");
    const key = [];
    if (rel) key.push([`k:${rel.idx}`, `Relegation match • ${rel.hook}`]);
    if (champ) key.push([`k:${champ.idx}`, `Champion intro • ${champ.label} • ${champ.hook}`]);
    if (fin) key.push([`k:${fin.idx}`, "Grand Final • season outro at the end"]);
    const all = list.map((x) => [`e:${x.idx}`, `${x.label} • ${nm(x.a)} vs ${nm(x.b)} • ${x.hook}`]);
    const keep = pv.scene.value;
    pv.scene.innerHTML = `<optgroup label="Key scenes">${pvOptions(key)}</optgroup><optgroup label="Every episode (opening hook)">${pvOptions(all)}</optgroup>`;
    if ([...key, ...all].some(([v]) => v === keep)) pv.scene.value = keep;
  }

  function renderPreviewPanel() {
    if (!pv.view) return;
    if (!preview.sandbox) buildPreviewSandbox();
    if (pv.rules && !pv.rules.options.length) {
      pv.rules.innerHTML = pvOptions(RULESETS.map((r) => [r.id, `${r.name}${r.fromSeason > 1 ? ` (S${r.fromSeason}+)` : " (S1)"}`]));
      const cores = ARCHETYPES.map((k, i) => [i, k.name]);
      pv.p1.innerHTML = pvOptions(cores);
      pv.p2.innerHTML = pvOptions(cores);
      const launch = cores.slice(0, LEAGUE_CORES);
      pv.champ.innerHTML = pvOptions(launch);
      pv.last.innerHTML = pvOptions(launch);
      pv.season.innerHTML = pvOptions(previewSeasons().map((s) => {
        const rs = RULESETS.find((r) => r.id === rulesForSeason(s)) || RULESETS[0];
        const ch = LEAGUE_CHALLENGERS[s] ? ARCHETYPES.find((k) => k.id === LEAGUE_CHALLENGERS[s]) : null;
        return [s, `Season ${s} • ${rs.name}${ch ? ` • ${ch.name} challenger` : ""}`];
      }));
    }
    if (pv.rules) pv.rules.value = String(preview.rules);
    if (pv.skin) pv.skin.value = preview.skin;
    if (pv.p1) pv.p1.value = String(preview.pair[0]);
    if (pv.p2) pv.p2.value = String(preview.pair[1]);
    if (pv.tag) pv.tag.checked = preview.tag;
    if (pv.season) pv.season.value = String(preview.season);
    if (pv.champ) pv.champ.value = String(preview.champ);
    if (pv.last) pv.last.value = String(preview.last);
    if (pv.champLabel) pv.champLabel.textContent = `Pretend S${preview.season - 1} champion`;
    if (pv.lastLabel) pv.lastLabel.textContent = `Pretend S${preview.season - 1} last place`;
    renderPreviewScenes();
    const noScene = !(preview.scenes && preview.scenes.length);
    [pv.scenePlay, pv.sceneEnd, pv.sceneRec].forEach((b) => { if (b) b.disabled = noScene; });
    if (pv.exit) pv.exit.disabled = !preview.on;
    if (pv.status) {
      const ep = currentLeagueEpisode();
      const rs = RULESETS.find((r) => r.id === appliedRules);
      pv.status.textContent = !preview.on
        ? "Preview off. Your league is not touched here."
        : ep
          ? `PREVIEW ON • sandbox S${league.season} ${leagueStageLabel(ep)} • nothing is saved`
          : `PREVIEW ON • ${rs ? rs.name : "ruleset"} duel • nothing is saved`;
      pv.status.classList.toggle("is-on", preview.on);
    }
  }

  const pvClick = (el, fn) => el?.addEventListener("click", () => {
    if (state.scanning) return;
    sound.playUiClick();
    fn();
  });
  pv.rules?.addEventListener("change", () => {
    const id = Number(pv.rules.value);
    if (knownRules(id)) preview.rules = id; // used from the next Play
  });
  pv.skin?.addEventListener("change", () => {
    preview.skin = pv.skin.value === "classic" ? "classic" : "s2"; // presentation: applies at once
  });
  pv.p1?.addEventListener("change", () => { preview.pair[0] = boundedInt(pv.p1.value, 0, ARCHETYPES.length - 1, 0); });
  pv.p2?.addEventListener("change", () => { preview.pair[1] = boundedInt(pv.p2.value, 0, ARCHETYPES.length - 1, 1); });
  pv.tag?.addEventListener("change", () => { preview.tag = pv.tag.checked; });
  pvClick(pv.pairRandom, () => {
    const a = pvRand(0, ARCHETYPES.length - 1);
    preview.pair = [a, (a + pvRand(1, ARCHETYPES.length - 1)) % ARCHETYPES.length];
    renderPreviewPanel();
  });
  const pvRebuild = () => {
    buildPreviewSandbox();
    renderPreviewPanel();
  };
  pv.season?.addEventListener("change", () => {
    preview.season = boundedInt(pv.season.value, 2, 9999, 2);
    pvRebuild();
  });
  pv.champ?.addEventListener("change", () => {
    preview.champ = boundedInt(pv.champ.value, 0, LEAGUE_CORES - 1, 0);
    if (preview.last === preview.champ) preview.last = (preview.champ + 1) % LEAGUE_CORES;
    pvRebuild();
  });
  pv.last?.addEventListener("change", () => {
    preview.last = boundedInt(pv.last.value, 0, LEAGUE_CORES - 1, 1);
    if (preview.champ === preview.last) preview.champ = (preview.last + 1) % LEAGUE_CORES;
    pvRebuild();
  });
  pvClick(pv.pickRandom, () => {
    previewRandomPicks();
    pvRebuild();
  });
  pvClick(pv.duelPlay, () => startPreviewDuel("play"));
  pvClick(pv.duelEnd, () => startPreviewDuel("end"));
  pvClick(pv.duelRec, () => startPreviewDuel("rec"));
  pvClick(pv.scenePlay, () => startPreviewScene("play"));
  pvClick(pv.sceneEnd, () => startPreviewScene("end"));
  pvClick(pv.sceneRec, () => startPreviewScene("rec"));
  pvClick(pv.exit, () => exitPreview());

  // Read-only Inspection Hook for Verification / QA
  window.AC_DEBUG = {
    getState: () => ({
      mode: state.mode,
      map: state.map,
      elapsed: state.elapsed,
      running: state.running,
      finished: state.finished,
      koPending: state.koPending,
      parries: state.parries,
      clashes: state.clashes,
      blackFlashes: state.blackFlashes,
      clashActive: state.clash.active,
      intro: { active: state.intro.active, timer: state.intro.timer, rivalry: state.intro.rivalry ? state.intro.rivalry.tag : null },
      domain: { active: state.domain.active, clash: state.domain.clash, timer: state.domain.timer, p1Id: state.domain.p1Id, p2Id: state.domain.p2Id },
      crystal: state.crystal ? { active: state.crystal.active, hp: state.crystal.hp, respawnTimer: state.crystal.respawnTimer } : null,
      tourney: state.tourney ? { kind: state.tourney.kind, round: state.tourney.round, winners: state.tourney.winners ? [...state.tourney.winners] : null } : null,
      lastHitSource: state.lastHitSource,
      recorderActive: recorderState.active,
      projectilesCount: state.projectiles.length,
      hitStop: state.hitStop,
      fighters: state.fighters.map((f) => ({
        name: f.name,
        color: f.color,
        id: f.id,
        trait: f.trait,
        relic: f.relic ? f.relic.kind : null,
        comboCount: f.comboCount,
        tension: f.tension,
        x: f.x,
        y: f.y,
        hp: f.hp,
        maxHp: f.maxHp,
        phasesLeft: f.phasesLeft,
        totalPhases: f.totalPhases,
        phaseStage: f.phaseStage,
        phaseHealsUsed: f.phaseHealsUsed,
        healedTotal: f.healedTotal,
        damageDealt: f.damageDealt,
        overdriveTimer: f.overdriveTimer,
        condCount: f.condCount,
        alive: f.alive,
      })),
    }),
    setSpeed: (s) => { state.simSpeed = s; },
    // Advances the match by whole fixed ticks (sim tools, QA). Skips the skill intro.
    stepFixed: (sec) => {
      state.preroll.active = false;
      const steps = Math.max(1, Math.round(sec / FIXED_DT));
      for (let i = 0; i < steps; i++) {
        if (state.koPending || state.finished) break;
        simTick();
        updateVisuals(FIXED_DT, FIXED_DT);
      }
      if (state.koPending) finalizeVictory();
      updateHud();
    },
    // Jumps the skill intro to `t` seconds (QA screenshots).
    prerollTo: (t) => {
      if (!state.preroll.used) return false;
      state.preroll.t = t;
      state.preroll.active = t < state.preroll.dur;
      return true;
    },
    // Runs one real-time frame of `rawDt` seconds through the live driver (no drawing),
    // used to check that any frame pacing replays a seed exactly.
    frameStep: (rawDt) => advanceFrame(rawDt),
    simulateDuel: (seed) => simulateDuel(seed),
    // Season 3 ultimates (QA): the one in play and every core's ULT meter.
    ult: () => {
      const u = state.ult;
      return {
        active: u.active, stage: u.stage, t: u.t, locked: u.locked, spent: u.spent, hits: u.hits, count: u.count, die: u.die,
        name: u.def ? u.def.name : null, owner: u.owner ? u.owner.slot : -1, target: u.target ? u.target.slot : -1,
        fighters: state.fighters.map((f) => ({ id: f.id, charge: f.ultCharge, ready: f.ultReady, casting: f.ultCasting, count: f.ultCount, hits: f.ultHits })),
      };
    },
    scanDuels: (count) => scanDuels(count),
    // Reels director: the forecast of the current match and the live tempo.
    getForecast: () => (state.forecast ? JSON.parse(JSON.stringify(state.forecast)) : null),
    getTempo: () => state.tempo.mul,
    tempoCfg: (patch) => Object.assign(TEMPO, patch || {}),
    matchOdds: () => {
      const o = matchOdds();
      resetMatch(false);
      return o;
    },
    lockSeed: (seed) => { lockSeed(seed); resetMatch(false); },
    unlockSeed: () => unlockSeed(true),
    getSeed: () => ({ seed: state.seed, locked: state.lockedSeed, scan: state.scan ? state.scan.results.slice(0, 5) : null }),
    league: () => (league ? JSON.parse(JSON.stringify(league)) : null),
    // Episode stories of the current season ({ kind, hook, line, prompt } per episode).
    stories: () => (league ? leagueStories(league).map((x) => ({ ...x })) : null),
    // Rulesets: the newest id, the one the current setup plays on, and the list.
    rules: () => ({ latest: LATEST_RULES, active: activeRulesId(), applied: appliedRules, forced: forcedRules, list: RULESETS.map((r) => ({ id: r.id, fromSeason: r.fromSeason, name: r.name })) }),
    // Preview tab: on/kind, the picks, and whether `league` is the sandbox right now.
    preview: () => ({
      on: preview.on, kind: preview.kind, rules: preview.rules, skin: preview.skin, arena: arenaSkin(), season: preview.season,
      champ: preview.champ, last: preview.last, leagueIsSandbox: sandboxSalt.has(league), parked: Boolean(preview.saved),
      scenes: preview.scenes ? preview.scenes.map((x) => ({ ...x })) : null,
      sandboxSeeds: preview.sandbox ? preview.sandbox.episodes.map((e) => e.seed) : null,
    }),
    // Plays every non-league setup on ruleset `id` until called with null (determinism
    // check and pacing tools). League episodes keep their season's ruleset. Returns the
    // ruleset the current setup now uses.
    forceRules: (id) => {
      forcedRules = knownRules(id) ? id : null;
      return activeRulesId();
    },
    // Starts league season `n` from scratch (tools/check-determinism.mjs replays saved seasons).
    startSeason: (n) => {
      switchLeague(newSeason(boundedInt(n, 1, 9999, 1), league.archive || []));
      return league.season;
    },
    // Draws one frame (arena + Reels frame in Clip/REC) and reports whether drawing
    // consumed the match RNG, which would make results depend on the frame rate.
    drawFrame: () => {
      const before = rngState;
      withInterpolation(() => {
        render();
        if (state.clipMode || recorderState.active) renderReel();
      });
      return rngState !== before;
    },
    // Duel HUD band (QA): lead callouts shown this match, the momentum split and the
    // Sudden Overdrive readouts. hudTick(ms) runs the band's per-frame step on a given
    // render clock without drawing (callout counts over many seeds).
    hudBand: () => {
      const m = bandHud;
      if (!m.a || m.a !== state.fighters[0]) return null;
      return { calls: m.calls, log: m.log.map((x) => ({ ...x })), shown: m.shown, sign: m.sign, label: m.label ? m.label.kind : null, queued: m.queued ? m.queued.kind : null, odLeft: overdriveCountdownLeft(), dmgMul: overdriveDmgMul() };
    },
    hudTick: (ms) => Boolean(stepBandHud(ms)),
    // Reels frame effects currently alive (QA of the presentation layer).
    fx: () => ({
      stamp: reelFx.stamp ? reelFx.stamp.text : null,
      stampAge: reelFx.stamp ? (animNow() - reelFx.stamp.at) / 1000 : null,
      flashes: reelFx.flashes.length,
      shards: reelFx.shards.length,
      confetti: reelFx.confetti.length,
      embers: reelFx.embers.length,
      shake: +(reelFx.shake.mag * fxLeft(reelFx.shake, animNow())).toFixed(2),
      announcer: sound.announcer,
      bgm: {
        enabled: Boolean(sound.bgmEnabled),
        source: sound.bgmSource || "synth",
        stage: sound.bgmActiveStage || 0,
        customName: sound.customBgm ? sound.customBgm.name : null,
      },
      preroll: state.preroll.active ? state.preroll.t : null,
      lastPhaseBreakAt: state.lastPhaseBreak ? state.lastPhaseBreak.at : null,
      skillSince: state.fighters.map((f) => state.elapsed - f.skillFiredAt),
      clashT: state.clash.active ? state.clash.timer : null,
      tension: {
        level: +tensionFx.level.toFixed(3),
        heart: +tensionFx.heart.toFixed(3),
        beatAge: (animNow() - tensionFx.beatAt) / 1000,
        lethal: [...tensionFx.lethalSeen],
        lastHit: tensionFx.lastHitShown,
        koFreeze: +tensionFx.koFreeze.toFixed(3),
        bed: sound.bed ? +sound.bed.level.toFixed(3) : null,
        dramaSlow: +state.dramaSlow.timer.toFixed(3),
      },
      impact: Object.fromEntries(["debris", "dust", "skids", "glows", "cracks", "rings", "bursts"].map((k) => [k, impactFx[k].length])),
      skin: arenaSkin(),
      koLook: [reelFx.koLook, arenaFx.koLook].filter(Boolean).map((k) => ({ kind: k.kind, age: (animNow() - k.at) / 1000, reel: k.W === REEL_W }))[0] || null,
      // Core indicators and CLOSE CALL (what each core shows now, near-misses seen and shown).
      core: {
        indicator: state.fighters.map((f) => coreIndicator(f)),
        label: coreFx.label ? coreFx.label.text : null,
        guardBroken: coreFx.gbSlot,
        closeCalls: coreFx.close.shown,
        nearMisses: coreFx.close.near,
        closeCands: coreFx.close.cands,
        closeGaps: [...coreFx.close.gaps],
      },
    }),
    advanceTourneyRound,
    toggleRecording,
    // Patch Notes (QA): `at(t)` starts the sequence if needed and holds it at `t` s
    // (no sound cues); `at(null)` lets it run on the wall clock again; `stop()` ends it.
    patchNotes: {
      at: (t) => {
        if (!patchNotes.active && !startPatchNotes(false)) return null;
        if (t === null) {
          patchNotes.start = performance.now() - (patchNotes.hold || 0) * 1000;
          patchNotes.hold = null;
        } else {
          patchNotes.hold = Math.max(0, Number(t) || 0);
        }
        renderReel();
        return { t: patchNotesTime(), dur: patchNotes.dur };
      },
      info: () => ({ active: patchNotes.active, rec: patchNotes.rec, ended: patchNotes.ended, t: patchNotes.active ? patchNotesTime() : null, dur: patchNotes.dur, kind: recorderState.kind }),
      stop: () => stopPatchNotes(),
      record: () => recordPatchNotes(),
    },
  };

  // One fixed 1/120 s step. Everything that can change the result of a match
  // happens in here, so a seed plays out the same live (any frame rate or speed)
  // as it does off-screen in the scanner.
  function simTick() {
    for (const f of state.fighters) {
      f.prevX = f.x;
      f.prevY = f.y;
      f.prevAngles = f.weaponAngles.slice();
    }
    state.elapsed += FIXED_DT;
    stepPhysics(FIXED_DT);
    if (state.blackFlashCooldown > 0) state.blackFlashCooldown = Math.max(0, state.blackFlashCooldown - FIXED_DT);
  }

  // Draws fighters between the last two ticks so motion stays smooth whatever the
  // refresh rate (ticks are 120 Hz, screens 60-165 Hz). Render only: the real
  // positions are put back right after drawing.
  function withInterpolation(draw) {
    const live = state.running && !state.paused && !state.finished && !state.koPending;
    const alpha = clamp(state.stepAcc / FIXED_DT, 0, 1);
    if (!live || alpha >= 0.999) {
      draw();
      return;
    }
    const saved = [];
    for (const f of state.fighters) {
      if (f.prevX === undefined) continue;
      const dx = f.x - f.prevX;
      const dy = f.y - f.prevY;
      if (dx * dx + dy * dy > 80 * 80) continue; // warp blink: draw the new spot, no smear
      saved.push([f, f.x, f.y, f.weaponAngles]);
      f.x = f.prevX + dx * alpha;
      f.y = f.prevY + dy * alpha;
      const pa = f.prevAngles;
      if (pa && pa.length === f.weaponAngles.length) {
        f.weaponAngles = f.weaponAngles.map((a, i) => pa[i] + (a - pa[i]) * alpha);
      }
    }
    try {
      draw();
    } finally {
      for (const [f, x, y, angles] of saved) {
        f.x = x;
        f.y = y;
        f.weaponAngles = angles;
      }
    }
  }

  let hudTimer = 0;
  // Real-time driver: turns wall-clock frame time into fixed ticks. Hit-stop and
  // the post-KO slow motion only delay ticks or move the already-decided fighters,
  // so they never change the outcome.
  function advanceFrame(rawDt) {
    const aliveFs = state.fighters.filter((f) => f && f.alive);
    const anyPhase2Plus = aliveFs.some((f) => f.phaseStage >= 2);
    const anyHighTension = aliveFs.some((f) => f.tension >= 75);
    const anyCritPhase = aliveFs.some((f) => f.phasesLeft === 1);
    const pulseIntensity = (state.running && !state.paused && !state.finished && !state.koPending && !state.intro.active)
      ? (state.finalShowdownTriggered || state.elapsed >= TUNE.overdriveStart || state.domain.active || anyCritPhase ? 2 : (anyPhase2Plus || anyHighTension ? 1 : 0))
      : 0;
    stepTension(rawDt);
    // Phonk BGM plays across intro (filtered build-up), main duel, and phase 2+/showdown climax;
    // drops dead on KO, yields to pause/mute, and replaces the simpler stepPulse beat when active.
    const bgmStage = (!HEADLESS && state.running && !state.paused && !state.finished && !state.koPending && sound.enabled && sound.bgmEnabled)
      ? ((state.preroll.active || state.intro.active) ? 1 : (anyPhase2Plus || state.domain.active || state.finalShowdownTriggered || state.elapsed >= TUNE.overdriveStart || tensionFx.heart > 0) ? 3 : 2)
      : 0;
    if (sound.stepBgm) sound.stepBgm(bgmStage);
    // On the last legs the heartbeat replaces the Pulse rhythm.
    const bgmActive = Boolean(sound.isBgmPlaying && sound.isBgmPlaying());
    sound.stepPulse(rawDt, (tensionFx.heart > 0 || bgmActive) ? 0 : pulseIntensity);

    if (state.running && !state.paused && !state.finished) {
      if (state.preroll.active) {
        // Skill intro on wall-clock time (readable at any speed setting); the
        // simulation waits, so the match itself is identical with or without it.
        const p0 = state.preroll.t;
        state.preroll.t += rawDt;
        playPrerollCues(p0, state.preroll.t);
        if (state.preroll.t >= state.preroll.dur) state.preroll.active = false;
      } else if (state.koPending && tensionFx.koFreeze > 0) {
        // KO hold: the decisive frame stays up for a beat (shake, flash and stamp keep
        // playing on the render clock), then the slow motion starts.
        tensionFx.koFreeze = Math.max(0, tensionFx.koFreeze - rawDt);
      } else if (state.koPending) {
        state.tempo.mul = 1;
        state.koTimer -= rawDt;
        const prog = 1 - clamp(state.koTimer / (state.koDuration || 2.0), 0, 1);
        const slowDt = rawDt * state.simSpeed * (0.16 + 0.44 * prog * prog);
        for (const f of state.fighters) {
          if (!f.alive) continue;
          f.x = clamp(f.x + f.vx * slowDt, WALL_PAD + f.radius, ARENA_SIZE - WALL_PAD - f.radius);
          f.y = clamp(f.y + f.vy * slowDt, WALL_PAD + f.radius, ARENA_SIZE - WALL_PAD - f.radius);
        }
        updateVisuals(slowDt, rawDt);
        if (state.wonSplash) {
          state.wonSplash.elapsed += rawDt;
          if (state.wonSplash.elapsed >= state.wonSplash.delay && !state.wonSplash.burstDone) {
            state.wonSplash.burstDone = true;
            sound.playVictory();
            const surv = state.fighters.find((f) => f.alive);
            if (surv) {
              spawnParticles(surv.x, surv.y, "#fde047", 24, 340, true);
              state.shockwaves.push({ x: surv.x, y: surv.y, r: surv.radius, maxR: 165, color: "#fde047", life: 0.48, maxLife: 0.48 });
              fxMoment("victory", { champ: surv });
            }
          }
        }
        if (state.koTimer <= 0) finalizeVictory();
      } else {
        if (state.dramaSlow.timer > 0) state.dramaSlow.timer = Math.max(0, state.dramaSlow.timer - rawDt);
        const slowFrac = state.dramaSlow.timer > 0 ? clamp(1 - state.dramaSlow.timer / Math.max(0.01, state.dramaSlow.dur), 0, 1) : 1;
        const slowMul = state.dramaSlow.timer > 0 ? lerp(state.dramaSlow.minScale, 1.0, slowFrac * slowFrac) : 1.0;
        // Auto tempo (Clip/REC) only feeds the fixed-step accumulator faster.
        const tempo = stepReelTempo(rawDt);
        const dt = rawDt * state.simSpeed * slowMul * tempo;
        if (state.hitStop > 0) {
          state.hitStop = Math.max(0, state.hitStop - rawDt * tempo);
        } else {
          state.stepAcc += dt;
          let ticks = 0;
          while (state.stepAcc >= FIXED_DT && ticks < MAX_TICKS_PER_FRAME) {
            state.stepAcc -= FIXED_DT;
            simTick();
            ticks += 1;
            if (state.koPending || state.finished || state.hitStop > 0) break;
          }
          if (ticks >= MAX_TICKS_PER_FRAME) state.stepAcc = 0; // tab was frozen: drop the backlog
          if (ui.matchTimer) ui.matchTimer.textContent = formatTime(state.elapsed);
        }
        updateVisuals(dt, rawDt);
      }

      hudTimer += rawDt;
      if ((state.hudDirty && hudTimer >= 0.04) || hudTimer >= 0.1) {
        hudTimer = 0;
        state.hudDirty = false;
        updateHud();
      }
    }
  }

  function loop(now) {
    const rawDt = Math.min(0.05, (now - state.lastFrame) / 1000);
    state.lastFrame = now;
    // The scanner borrows the match state between its chunks; leave it alone.
    if (state.scanning) {
      requestAnimationFrame(loop);
      return;
    }
    if (!(state.running && state.paused)) state.animClock = now;
    // Patch Notes holds the match (no ticks at all) while it owns the Reels frame.
    if (patchNotes.active) stepPatchNotes();
    else advanceFrame(rawDt);

    // While recording, paint on a steady REC_FPS (60 fps) grid: on a 60 Hz screen that is
    // every frame, on 90/120/144/165 Hz screens still 60 paints a second. The previous
    // "at least 12.5 ms apart" check gave 45, 60, 72 or 55 fps depending on the screen.
    let draw = true;
    if (recorderState.active) {
      if (now >= recorderState.nextDrawAt - 4) {
        const late = now - recorderState.nextDrawAt > REC_FRAME_MS;
        recorderState.nextDrawAt = late ? now + REC_FRAME_MS : recorderState.nextDrawAt + REC_FRAME_MS;
      } else {
        draw = false;
      }
    }
    if (patchNotes.active) {
      if (draw) renderReel();
    } else if (draw) {
      withInterpolation(() => {
        render();
        flushThumbPeak();
        if (state.clipMode || recorderState.active) renderReel();
      });
    }
    // Auto-stop a Reels recording shortly after the winner card appears.
    if (recorderState.active && recorderState.autoStop && state.finished) {
      if (!recorderState.stopAt) recorderState.stopAt = now + (state.leagueOutro ? LEAGUE_OUTRO_MS : REEL_OUTRO_MS);
      else if (now >= recorderState.stopAt) stopRecording();
    }
    requestAnimationFrame(loop);
  }

  async function hydrateLocalSave() {
    if (!HAS_LOCAL_SAVE) return;
    let hadLocalLeague = false;
    let hadLocalStats = false;
    let hadLocalPreset = false;
    try {
      hadLocalLeague = Boolean(localStorage.getItem(LEAGUE_KEY));
      hadLocalStats = Boolean(localStorage.getItem(STATS_KEY));
      hadLocalPreset = Boolean(localStorage.getItem(PRESET_KEY));
    } catch {}
    try {
      const res = await fetch("/api/save", { cache: "no-store" });
      if (!res.ok) return;
      const body = await res.json();
      // The disk save may replace the real league: give it back first if the Preview
      // tab parked it while this request was on its way.
      exitPreview();
      diskSaveReached = true;
      const data = body && body.data && typeof body.data === "object" ? body.data : null;
      const localPlayed = leaguePlayedCount(league);

      if (!data) {
        const seedPatch = {};
        if (localPlayed > 0 || league.season > 1) seedPatch.league = league;
        if (persistentStats.totalMatches > 0) seedPatch.stats = persistentStats;
        if (hadLocalPreset) seedPatch.custom = state.custom;
        if (Object.keys(seedPatch).length > 0) syncSaveToDisk(seedPatch);
        if (performance.now() >= leagueStatusHoldUntil) setLeagueSaveStatus(defaultLeagueSaveText());
        return;
      }

      if (!localSaveDirty) {
        const pushBack = {};
        const serverLeague = data.league ? parseLeaguePayload(data.league) : null;
        if (serverLeague) {
          const serverPlayed = leaguePlayedCount(serverLeague);
          const serverAhead = !hadLocalLeague
            || serverLeague.season > league.season
            || (serverLeague.season === league.season && serverPlayed > localPlayed);
          if (serverAhead) {
            league = serverLeague;
            saveLeague(false);
            if (state.mode === "league" && !state.running) enterLeagueMode(true);
            else renderLeaguePanel();
          } else if (league.season > serverLeague.season || (league.season === serverLeague.season && localPlayed > serverPlayed)) {
            pushBack.league = league;
          }
        } else if (localPlayed > 0 || league.season > 1) {
          pushBack.league = league;
        }

        if (data.stats && typeof data.stats === "object") {
          const serverStats = normalizeStats(data.stats);
          if (!hadLocalStats || serverStats.totalMatches > persistentStats.totalMatches) {
            persistentStats = serverStats;
            saveStats(persistentStats, false);
            renderHistoryPanel();
            updateHud();
          } else if (persistentStats.totalMatches > serverStats.totalMatches) {
            pushBack.stats = persistentStats;
          }
        } else if (persistentStats.totalMatches > 0) {
          pushBack.stats = persistentStats;
        }

        if (!hadLocalPreset && data.custom && data.custom.p1 && data.custom.p2) {
          state.custom = normalizeCustomConfig(data.custom);
          try { localStorage.setItem(PRESET_KEY, JSON.stringify(state.custom)); } catch {}
          syncCustomEditorFields();
        }

        if (Object.keys(pushBack).length > 0) syncSaveToDisk(pushBack);
      }

      if (performance.now() >= leagueStatusHoldUntil) setLeagueSaveStatus(defaultLeagueSaveText());
    } catch {}
  }

  if (typeof window !== "undefined") {
    // A hidden tab stops requestAnimationFrame, so nothing steps the audio: a loaded BGM
    // track (a looping buffer) and the tension drone kept playing over a frozen match.
    // Both come back on their own on the next frame once the tab is visible again.
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) return;
      sound.stopBgm(false);
      sound.stopTensionBed(false);
    });
    window.addEventListener("pagehide", () => {
      if (state.koPending && !state.finished && currentLeagueEpisode()) {
        const champ = state.fighters.find((f) => f.alive) || state.fighters[0];
        const loser = state.fighters.find((f) => f !== champ) || state.fighters[1];
        if (champ && loser) recordLeagueResult(champ, loser, true);
      }
    });
  }

  buildMatchupUI();
  syncCustomEditorFields();
  resetMatch(false);
  hydrateLocalSave();
  requestAnimationFrame(loop);
})();
