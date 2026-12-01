(function () {
  const { FIGHTERS, sound } = window.VW;

  const canvas = document.getElementById("boardCanvas");
  const ctx = canvas.getContext("2d");

  const ARENA_SIZE = 580;
  const DPR = Math.min(2.5, (typeof window !== "undefined" && window.devicePixelRatio) || 1);
  if (canvas.width !== ARENA_SIZE * DPR) {
    canvas.width = ARENA_SIZE * DPR;
    canvas.height = ARENA_SIZE * DPR;
  }

  const STORAGE_KEY = "vw_coliseum_stats_v1";
  const ARENA_MODES = [
    { id: "bumpers", label: "⬡ Bumpers" },
    { id: "spinner", label: "✦ Spinner" },
    { id: "pillars", label: "◆ Pillars" },
    { id: "crusher", label: "▣ Crusher" },
    { id: "open", label: "◻ Open" },
  ];

  const ui = {
    liveDot: document.getElementById("liveDot"),
    matchTimer: document.getElementById("matchTimer"),
    parryPill: document.getElementById("parryPill"),
    predictPill: document.getElementById("predictPill"),
    modeGroup: document.getElementById("modeGroup"),
    speedGroup: document.getElementById("speedGroup"),
    btnArena: document.getElementById("btnArena"),
    btnMods: document.getElementById("btnMods"),
    btnClip: document.getElementById("btnClip"),
    btnClean: document.getElementById("btnClean"),
    btnShowUi: document.getElementById("btnShowUi"),
    btnIntro: document.getElementById("btnIntro"),
    btnStart: document.getElementById("btnStart"),
    btnPause: document.getElementById("btnPause"),
    btnReset: document.getElementById("btnReset"),
    btnSound: document.getElementById("btnSound"),
    modsBar: document.getElementById("modsBar"),
    ffaSizeGroup: document.getElementById("ffaSizeGroup"),
    modStudio: document.getElementById("modStudio"),
    modGravity: document.getElementById("modGravity"),
    modChaos: document.getElementById("modChaos"),
    modTurbo: document.getElementById("modTurbo"),
    modSafe: document.getElementById("modSafe"),
    btnShuffleLineup: document.getElementById("btnShuffleLineup"),
    cupBracketBar: document.getElementById("cupBracketBar"),
    fighterCards: document.getElementById("fighterCards"),
    tugLabel: document.getElementById("tugLabel"),
    hpTugBar: document.getElementById("hpTugBar"),
    momentumPill: document.getElementById("momentumPill"),
    zoneBanner: document.getElementById("zoneBanner"),
    hitVignette: document.getElementById("hitVignette"),
    duelAlertBanner: document.getElementById("duelAlertBanner"),
    killFeed: document.getElementById("killFeed"),
    slowMoBadge: document.getElementById("slowMoBadge"),
    readyOverlay: document.getElementById("readyOverlay"),
    introTabGroup: document.getElementById("introTabGroup"),
    introRosterView: document.getElementById("introRosterView"),
    introHistoryView: document.getElementById("introHistoryView"),
    readyTitle: document.getElementById("readyTitle"),
    duelPickerBar: document.getElementById("duelPickerBar"),
    duelP1Pills: document.getElementById("duelP1Pills"),
    duelP2Pills: document.getElementById("duelP2Pills"),
    bossPickerBar: document.getElementById("bossPickerBar"),
    bossPills: document.getElementById("bossPills"),
    sandboxBar: document.getElementById("sandboxBar"),
    sbPreset2v2: document.getElementById("sbPreset2v2"),
    sbPreset3v3: document.getElementById("sbPreset3v3"),
    sbPreset8Ffa: document.getElementById("sbPreset8Ffa"),
    btnPositionBalls: document.getElementById("btnPositionBalls"),
    sbAddPills: document.getElementById("sbAddPills"),
    sbSlots: document.getElementById("sbSlots"),
    sbHpRange: document.getElementById("sbHpRange"),
    sbHpVal: document.getElementById("sbHpVal"),
    sbSpdRange: document.getElementById("sbSpdRange"),
    sbSpdVal: document.getElementById("sbSpdVal"),
    sbDmgRange: document.getElementById("sbDmgRange"),
    sbDmgVal: document.getElementById("sbDmgVal"),
    predictHint: document.getElementById("predictHint"),
    readyRoster: document.getElementById("readyRoster"),
    introVsBadge: document.getElementById("introVsBadge"),
    btnOverlayStart: document.getElementById("btnOverlayStart"),
    historySummary: document.getElementById("historySummary"),
    historyList: document.getElementById("historyList"),
    btnClearStats: document.getElementById("btnClearStats"),
    btnBackRoster: document.getElementById("btnBackRoster"),
    winnerOverlay: document.getElementById("winnerOverlay"),
    winBadge: document.getElementById("winBadge"),
    winnerCard: document.getElementById("winnerCard"),
    winnerAvatar: document.getElementById("winnerAvatar"),
    winnerTitle: document.getElementById("winnerTitle"),
    winnerSub: document.getElementById("winnerSub"),
    winnerPredictBanner: document.getElementById("winnerPredictBanner"),
    winnerStatsGrid: document.getElementById("winnerStatsGrid"),
    winnerBreakdown: document.getElementById("winnerBreakdown"),
    btnCupNext: document.getElementById("btnCupNext"),
    btnRematch: document.getElementById("btnRematch"),
    btnCloseWin: document.getElementById("btnCloseWin"),
  };

  const WALL_PAD = 12;
  const TWO_PI = Math.PI * 2;
  const FIGHTER_BY_ID = Object.fromEntries(FIGHTERS.map((f) => [f.id, f]));

  const LOOT_TYPES = [
    { id: "heal", label: "+25 HP", icon: "✚", color: "#4ade80", glow: "rgba(74, 222, 128, 0.7)" },
    { id: "shield", label: "+25 SHIELD", icon: "🛡", color: "#38bdf8", glow: "rgba(56, 189, 248, 0.7)" },
    { id: "overdrive", label: "OVERDRIVE", icon: "⚡", color: "#facc15", glow: "rgba(250, 204, 21, 0.75)" },
  ];

  const ASSET_PATHS = {
    glaive: "assets/glaive.svg",
    hammer: "assets/warhammer.svg",
    plasma: "assets/energy-sword.svg",
    scythe: "assets/scythe.svg",
    spear: "assets/spear.svg",
    bastion: "assets/bastion.svg",
    shard: "assets/shard-sword.svg",
    bee: "assets/bee.svg",
  };
  const ASSETS = {};
  Object.entries(ASSET_PATHS).forEach(([key, src]) => {
    const img = new Image();
    const entry = { el: img, ready: false };
    img.onload = () => {
      entry.ready = true;
    };
    img.src = src;
    ASSETS[key] = entry;
  });

  const state = {
    mode: "4ffa",
    ffaSize: 6,
    ffaLineup: FIGHTERS.map((_, i) => i),
    simSpeed: 1,
    arenaModeIdx: 0,
    duelPair: [0, 1],
    bossIdx: 1,
    pickedSlot: null,
    mods: { chaosLoot: false, turbo: false, noRing: false, studio: false, gravity: false },
    sandbox: {
      slots: [
        { fighterIdx: 0, team: "FFA" },
        { fighterIdx: 1, team: "FFA" },
        { fighterIdx: 2, team: "FFA" },
        { fighterIdx: 4, team: "FFA" },
      ],
      hpPct: 100,
      speedPct: 100,
      dmgPct: 100,
    },
    drag: { uid: null, ox: 0, oy: 0 },
    customPlaced: false,
    cup: { lineup: [0, 1, 2, 3], sf1Winner: null, sf2Winner: null, finalWinner: null, round: 0 },
    clipMode: false,
    cleanHud: false,
    running: false,
    paused: false,
    finished: false,
    koPending: false,
    koDuration: 2.05,
    koTimer: 0,
    koFocus: { x: ARENA_SIZE / 2, y: ARENA_SIZE / 2 },
    hudDirty: false,
    zoneTriggered: false,
    finalDuelTriggered: false,
    duelAlertTimer: 0,
    wonSplash: null,
    shatterCracks: [],
    wallInset: WALL_PAD,
    spinnerAngle: 0,
    spinnerFlash: 0,
    hpLeaderUid: null,
    momentumTimer: 0,
    elapsed: 0,
    parries: 0,
    hitStop: 0,
    shakeTime: 0,
    shakeIntensity: 0,
    wallFlash: 0,
    safeRadius: 410,
    lootTimer: 5.0,
    loots: [],
    bumpers: [],
    balls: [],
    hudNodes: {},
    tugNodes: [],
    killFeedItems: [],
    shatterShards: [],
    projectiles: [],
    wasps: [],
    arcs: [],
    shockwaves: [],
    particles: [],
    texts: [],
    lastFrame: performance.now(),
  };

  function createEmptyStats() {
    const fighters = {};
    FIGHTERS.forEach((f) => {
      fighters[f.id] = { matches: 0, wins: 0 };
    });
    return { totalMatches: 0, predictTotal: 0, predictWins: 0, streak: 0, bestStreak: 0, fighters, history: [] };
  }

  function loadStats() {
    try {
      const raw = typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
      if (!raw) return createEmptyStats();
      const parsed = JSON.parse(raw);
      const base = createEmptyStats();
      return {
        ...base,
        ...parsed,
        fighters: { ...base.fighters, ...(parsed.fighters || {}) },
        history: Array.isArray(parsed.history) ? parsed.history.slice(0, 10) : [],
      };
    } catch {
      return createEmptyStats();
    }
  }

  function saveStats(stats) {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
      }
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }

  let persistentStats = loadStats();

  function refreshPredictPill() {
    if (!ui.predictPill) return;
    if (persistentStats.predictTotal <= 0) {
      ui.predictPill.classList.add("hidden");
      return;
    }
    ui.predictPill.classList.remove("hidden");
    const streakTxt = persistentStats.streak >= 2 ? ` 🔥${persistentStats.streak}` : "";
    ui.predictPill.textContent = `🎯 ${persistentStats.predictWins}/${persistentStats.predictTotal}${streakTxt}`;
    ui.predictPill.classList.toggle("hot", persistentStats.streak >= 2);
  }

  function pushKillFeed(text, color = "#38bdf8") {
    if (!ui.killFeed || !ui.killFeed.appendChild) return;
    state.killFeedItems.push({ text, color, life: 3.4 });
    if (state.killFeedItems.length > 4) state.killFeedItems.shift();
    renderKillFeed();
  }

  function renderKillFeed() {
    if (!ui.killFeed || !ui.killFeed.appendChild) return;
    ui.killFeed.innerHTML = "";
    for (let i = state.killFeedItems.length - 1; i >= 0; i--) {
      const item = state.killFeedItems[i];
      const div = document.createElement("div");
      div.className = "kf-item";
      div.style.setProperty("--kf-color", item.color);
      div.textContent = item.text;
      ui.killFeed.appendChild(div);
    }
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function distPointToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
    const ccw = (p1x, p1y, p2x, p2y, p3x, p3y) =>
      (p3y - p1y) * (p2x - p1x) > (p2y - p1y) * (p3x - p1x);
    return (
      ccw(ax, ay, cx, cy, dx, dy) !== ccw(bx, by, cx, cy, dx, dy) &&
      ccw(ax, ay, bx, by, cx, cy) !== ccw(ax, ay, bx, by, dx, dy)
    );
  }

  function getWeaponSegments(b) {
    const segs = [];
    const angles = b.dual ? [b.angle, b.angle + Math.PI] : [b.angle];
    for (const ang of angles) {
      const sR = b.radius * 0.7;
      const eR = b.radius + b.reach;
      const x2 = b.x + Math.cos(ang) * eR;
      const y2 = b.y + Math.sin(ang) * eR;
      segs.push({
        x1: b.x + Math.cos(ang) * sR,
        y1: b.y + Math.sin(ang) * sR,
        x2,
        y2,
        mx: x2,
        my: y2,
      });
    }
    return segs;
  }

  // --- FX ---
  function spawnParticles(x, y, color, count = 10, speed = 280) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * TWO_PI;
      const spd = (0.35 + Math.random() * 0.9) * speed;
      state.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.28 + Math.random() * 0.24,
        maxLife: 0.52,
        size: 2.2 + Math.random() * 3.6,
        color,
      });
    }
  }

  function spawnText(x, y, text, color = "#fff", scale = 1) {
    state.texts.push({ x, y, vy: -58, text, color, scale, life: 0.85, maxLife: 0.85 });
  }

  function triggerShake(intensity = 6, duration = 0.14) {
    state.shakeIntensity = Math.max(state.shakeIntensity, intensity);
    state.shakeTime = Math.max(state.shakeTime, duration);
  }

  let vigTimer = null;
  function flashVignette(glowColor) {
    ui.hitVignette.style.boxShadow = `inset 0 0 65px ${glowColor}`;
    ui.hitVignette.style.opacity = "1";
    clearTimeout(vigTimer);
    vigTimer = setTimeout(() => {
      ui.hitVignette.style.opacity = "0";
    }, 150);
  }

  // --- Match Setup ---
  function shuffleIndices(n) {
    const arr = Array.from({ length: n }, (_, i) => i);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function createBall(def, x, y, slot, opts = {}) {
    const velAng = Math.random() * TWO_PI;
    const isBoss = Boolean(opts.isBoss);
    const hpMul = opts.hpMul || 1;
    const spdMul = opts.spdMul || 1;
    const dmgMul = opts.dmgMul || 1;
    const radiusMul = opts.radiusMul || 1;
    const maxHp = Math.max(10, Math.round((isBoss ? def.maxHp * 2.25 : def.maxHp) * hpMul));
    const baseSpeed = Math.max(120, Math.round(def.speed * spdMul));
    const radius = isBoss ? 42 : Math.round(def.radius * radiusMul);
    const reach = isBoss ? def.reach + 14 : Math.round(def.reach * radiusMul);
    const damage = Math.max(1, Math.round((isBoss ? def.damage * 1.2 : def.damage) * dmgMul));
    const knockback = isBoss ? Math.round(def.knockback * 1.15) : def.knockback;
    const sbBadge = opts.sbTeam === "A" ? " [A]" : opts.sbTeam === "B" ? " [B]" : "";
    return {
      uid: `${def.id}_${slot}`,
      slot,
      team: opts.team || `${def.id}_${slot}`,
      sbTeam: opts.sbTeam || null,
      isBoss,
      id: def.id,
      def,
      name: isBoss ? `👑 ${def.name}` : `${def.name}${sbBadge}`,
      color: def.color,
      glow: def.glow,
      x,
      y,
      vx: Math.cos(velAng) * baseSpeed,
      vy: Math.sin(velAng) * baseSpeed,
      baseSpeed,
      speedScale: 1.0,
      radius,
      hp: maxHp,
      maxHp,
      lowestHp: maxHp,
      shield: isBoss ? 15 : 0,
      powers: [def.id],
      weaponType: def.weaponType,
      reach,
      thickness: def.thickness,
      spin: def.spin * (Math.random() < 0.5 ? 1 : -1),
      damage,
      knockback,
      dual: def.dual,
      angle: Math.random() * TWO_PI,
      frostCount: 0,
      iceHitCooldown: 0,
      infernoBonusReach: 0,
      infernoBonusDmg: 0,
      waspBurst: 0,
      valkyrieStacks: 0,
      valkyrieBonusReach: 0,
      aegisShieldGain: 4,
      reflectCooldown: 0,
      weaponTrail: [],
      weaponTrail2: [],
      bodyTrail: [],
      hitCooldowns: {},
      parryCooldown: 0,
      dashCooldown: 1.4 + Math.random() * 0.9,
      flashTimer: 0,
      squash: 0,
      squashAng: 0,
      chillTimer: 0,
      poisonStacks: 0,
      poisonTimer: 0,
      poisonTick: 0,
      poisonOwner: null,
      overdriveTimer: 0,
      adrenalineTriggered: false,
      zoneBurnTick: 0,
      hitsLanded: 0,
      damageDealt: 0,
      weaponDmgDealt: 0,
      skillDmgDealt: 0,
      kills: 0,
      alive: true,
    };
  }

  function getActiveArenaMode() {
    return ARENA_MODES[state.arenaModeIdx] || ARENA_MODES[0];
  }

  function getMatchLineup() {
    if (state.mode === "1v1") {
      return [
        { def: FIGHTERS[state.duelPair[0]] || FIGHTERS[0] },
        { def: FIGHTERS[state.duelPair[1]] || FIGHTERS[1] },
      ];
    }
    if (state.mode === "cup") {
      const c = state.cup;
      let pair = [c.lineup[0], c.lineup[1]];
      if (c.round === 1) pair = [c.lineup[2], c.lineup[3]];
      else if (c.round === 2) pair = [c.sf1Winner ?? c.lineup[0], c.sf2Winner ?? c.lineup[2]];
      return pair.map((idx) => ({ def: FIGHTERS[idx] || FIGHTERS[0], fighterIdx: idx }));
    }
    if (state.mode === "boss") {
      const bossDef = FIGHTERS[state.bossIdx] || FIGHTERS[1];
      const challengers = state.ffaLineup
        .filter((i) => i !== state.bossIdx)
        .slice(0, 3)
        .map((idx) => FIGHTERS[idx] || FIGHTERS[0]);
      return [
        { def: bossDef, isBoss: true, team: "boss" },
        ...challengers.map((d) => ({ def: d, isBoss: false, team: "challengers" })),
      ];
    }
    if (state.mode === "sandbox") {
      const slots = state.sandbox.slots;
      const radiusMul = slots.length >= 8 ? 0.84 : 1;
      const hpMul = (state.sandbox.hpPct || 100) / 100;
      const spdMul = (state.sandbox.speedPct || 100) / 100;
      const dmgMul = (state.sandbox.dmgPct || 100) / 100;
      return slots.map((s, idx) => ({
        def: FIGHTERS[s.fighterIdx] || FIGHTERS[0],
        team: s.team === "A" ? "team_a" : s.team === "B" ? "team_b" : `sb_${idx}`,
        sbTeam: s.team === "A" || s.team === "B" ? s.team : null,
        hpMul,
        spdMul,
        dmgMul,
        radiusMul,
      }));
    }
    const size = Math.min(FIGHTERS.length, state.ffaSize || 4);
    return state.ffaLineup.slice(0, size).map((idx) => ({ def: FIGHTERS[idx] || FIGHTERS[0] }));
  }

  function resetMatch(autoStart = false, keepCup = false) {
    const W = ARENA_SIZE;
    const H = ARENA_SIZE;
    if (state.mode === "cup" && !keepCup) {
      state.cup.sf1Winner = null;
      state.cup.sf2Winner = null;
      state.cup.finalWinner = null;
      state.cup.round = 0;
    }

    const lineup = getMatchLineup();
    if (state.pickedSlot !== null && state.pickedSlot >= lineup.length) {
      state.pickedSlot = null;
    }
    const spots =
      lineup.length === 2
        ? [
            { x: W * 0.25, y: H * 0.5 },
            { x: W * 0.75, y: H * 0.5 },
          ]
        : lineup.length === 4
        ? [
            { x: W * 0.22, y: H * 0.22 },
            { x: W * 0.78, y: H * 0.22 },
            { x: W * 0.22, y: H * 0.78 },
            { x: W * 0.78, y: H * 0.78 },
          ]
        : lineup.length === 6
        ? [
            { x: W * 0.5, y: H * 0.16 },
            { x: W * 0.81, y: H * 0.33 },
            { x: W * 0.81, y: H * 0.67 },
            { x: W * 0.5, y: H * 0.84 },
            { x: W * 0.19, y: H * 0.67 },
            { x: W * 0.19, y: H * 0.33 },
          ]
        : Array.from({ length: lineup.length }, (_, i) => {
            const ang = -Math.PI / 2 + (i * TWO_PI) / lineup.length;
            const ringR = Math.min(205, 130 + lineup.length * 8);
            return { x: W * 0.5 + Math.cos(ang) * ringR, y: H * 0.5 + Math.sin(ang) * ringR };
          });

    state.balls = lineup.map((entry, idx) =>
      createBall(entry.def, spots[idx].x, spots[idx].y, idx, entry)
    );
    state.customPlaced = false;
    state.drag.uid = null;

    const arenaId = getActiveArenaMode().id;
    if (arenaId === "bumpers") {
      state.bumpers = [
        { x: W * 0.5, y: H * 0.21, r: 15, flash: 0 },
        { x: W * 0.5, y: H * 0.79, r: 15, flash: 0 },
        { x: W * 0.21, y: H * 0.5, r: 15, flash: 0 },
        { x: W * 0.79, y: H * 0.5, r: 15, flash: 0 },
      ];
    } else if (arenaId === "pillars") {
      state.bumpers = [
        { x: W * 0.32, y: H * 0.32, r: 19, flash: 0, pillar: true },
        { x: W * 0.68, y: H * 0.32, r: 19, flash: 0, pillar: true },
        { x: W * 0.32, y: H * 0.68, r: 19, flash: 0, pillar: true },
        { x: W * 0.68, y: H * 0.68, r: 19, flash: 0, pillar: true },
      ];
    } else {
      state.bumpers = [];
    }

    state.running = autoStart;
    state.paused = false;
    state.finished = false;
    state.koPending = false;
    state.koTimer = 0;
    state.koFocus = { x: W / 2, y: H / 2 };
    state.hudDirty = false;
    state.zoneTriggered = false;
    state.finalDuelTriggered = false;
    state.duelAlertTimer = 0;
    state.wonSplash = null;
    state.shatterCracks = [];
    state.wallInset = WALL_PAD;
    state.spinnerAngle = 0;
    state.spinnerFlash = 0;
    state.hpLeaderUid = null;
    state.momentumTimer = 0;
    state.elapsed = 0;
    state.parries = 0;
    state.hitStop = 0;
    state.shakeTime = 0;
    state.shakeIntensity = 0;
    state.wallFlash = 0;
    state.safeRadius = 415;
    state.lootTimer = state.mods.chaosLoot ? 2.8 : 5.0;
    state.loots = [];
    state.killFeedItems = [];
    state.shatterShards = [];
    state.projectiles = [];
    state.wasps = [];
    state.arcs = [];
    state.shockwaves = [];
    state.particles = [];
    state.texts = [];

    ui.matchTimer.textContent = "00:00";
    ui.parryPill.textContent = "⚔ 0 Parries";
    ui.zoneBanner.classList.add("hidden");
    if (ui.duelAlertBanner) {
      ui.duelAlertBanner.classList.remove("show", "critical");
    }
    if (ui.momentumPill) ui.momentumPill.classList.add("hidden");
    if (ui.slowMoBadge) ui.slowMoBadge.classList.add("hidden");
    if (ui.killFeed) ui.killFeed.innerHTML = "";
    if (ui.btnCupNext) ui.btnCupNext.classList.add("hidden");
    if (ui.btnRematch) ui.btnRematch.classList.remove("hidden");
    if (ui.btnOverlayStart) ui.btnOverlayStart.textContent = "▶ START BATTLE";
    ui.readyOverlay.classList.toggle("hidden", autoStart);
    ui.winnerOverlay.classList.add("hidden");

    refreshPredictPill();
    buildCupBracket();
    buildDuelPicker();
    buildBossPicker();
    buildSandboxBar();
    buildReadyRoster(lineup);
    buildFighterCards();
    renderHistoryPanel();
    updateHud();
    syncButtons();
  }

  function triggerDuelAlert(message, critical = false, duration = 2.6) {
    state.duelAlertTimer = duration;
    if (ui.duelAlertBanner) {
      ui.duelAlertBanner.textContent = message;
      ui.duelAlertBanner.classList.toggle("critical", critical);
      ui.duelAlertBanner.classList.add("show");
    }
    if (sound.playDuelAlert) sound.playDuelAlert();
    pushKillFeed(message, critical ? "#f43f5e" : "#fde047");
  }

  function syncButtons() {
    const live = state.running && !state.paused && !state.finished;
    ui.btnStart.disabled = live;
    ui.btnPause.disabled = !state.running || state.finished;
    ui.btnPause.textContent = state.paused ? "▶" : "⏸";
    ui.liveDot.classList.toggle("active", live);
    if (canvas && canvas.classList) {
      canvas.classList.toggle("can-drag", !state.running || state.paused);
    }
  }

  // --- Combat, Scaling & Adrenaline ---
  function isAdrenaline(b) {
    return b.alive && b.hp / b.maxHp <= 0.30;
  }

  function checkAdrenalineTrigger(target) {
    if (target.hp > 0 && target.hp / target.maxHp <= 0.30 && !target.adrenalineTriggered) {
      target.adrenalineTriggered = true;
      sound.playAdrenaline();
      triggerShake(8, 0.2);
      flashVignette("rgba(239, 68, 68, 0.75)");
      state.shockwaves.push({ x: target.x, y: target.y, r: target.radius, maxR: 115, color: "#ef4444", life: 0.3, maxLife: 0.3 });
      spawnText(target.x, target.y - target.radius - 20, "🔥 ADRENALINE! 1.75× DMG", "#ff4d6d", 1.25);
      pushKillFeed(`🔥 ${target.name} enters ADRENALINE!`, "#ff4d6d");
    }
  }

  function spawnBallShatter(b, heavy = false) {
    if (heavy && sound.playShatter) sound.playShatter();
    const wedgeCount = heavy ? 12 : 8;
    const baseRot = Math.random() * TWO_PI;
    // Glowing radial fracture cracks + broken shell crumble effect
    state.shatterCracks.push({
      x: b.x,
      y: b.y,
      r: b.radius,
      baseRot,
      count: wedgeCount,
      color: b.color,
      life: heavy ? 0.45 : 0.25,
      maxLife: heavy ? 0.45 : 0.25,
    });

    const slice = TWO_PI / wedgeCount;
    for (let i = 0; i < wedgeCount; i++) {
      const a0 = baseRot + i * slice;
      const a1 = a0 + slice * (0.85 + Math.random() * 0.25);
      const mid = (a0 + a1) * 0.5;
      const innerR = b.radius * (0.14 + Math.random() * 0.34);
      const outerR = b.radius * (0.9 + Math.random() * 0.2);
      const cxOff = ((innerR + outerR) * 0.5) * Math.cos(mid);
      const cyOff = ((innerR + outerR) * 0.5) * Math.sin(mid);
      const pts = [
        { x: Math.cos(a0) * innerR - cxOff, y: Math.sin(a0) * innerR - cyOff },
        { x: Math.cos(a0) * outerR - cxOff, y: Math.sin(a0) * outerR - cyOff },
        { x: Math.cos(mid) * (outerR * 1.06) - cxOff, y: Math.sin(mid) * (outerR * 1.06) - cyOff },
        { x: Math.cos(a1) * outerR - cxOff, y: Math.sin(a1) * outerR - cyOff },
        { x: Math.cos(a1) * innerR - cxOff, y: Math.sin(a1) * innerR - cyOff },
      ];
      const spd = heavy ? 175 + Math.random() * 235 : 130 + Math.random() * 175;
      state.shatterShards.push({
        x: b.x + cxOff,
        y: b.y + cyOff,
        vx: Math.cos(mid) * spd + b.vx * 0.25,
        vy: Math.sin(mid) * spd + b.vy * 0.25,
        rot: 0,
        vRot: (Math.random() < 0.5 ? -1 : 1) * (3.2 + Math.random() * 6.5),
        pts,
        color: i % 5 === 0 ? "#ffffff" : b.color,
        stroke: heavy ? "#fde047" : "#0f172a",
        life: heavy ? 2.05 : 1.0,
        maxLife: heavy ? 2.05 : 1.0,
      });
    }
  }

  function handleKO(attacker, target) {
    if (!target.alive) return;
    target.alive = false;
    state.koFocus = { x: target.x, y: target.y };
    const aliveAfter = state.balls.filter((b) => b.alive);
    const aliveTeamsAfter = new Set(aliveAfter.map((b) => b.team));
    const isFinalKO = aliveTeamsAfter.size <= 1;

    sound.playKO();
    spawnBallShatter(target, isFinalKO);
    triggerShake(isFinalKO ? 18 : 14, isFinalKO ? 0.36 : 0.3);
    flashVignette(target.glow);
    spawnParticles(target.x, target.y, target.color, isFinalKO ? 48 : 38, isFinalKO ? 420 : 380);
    spawnParticles(target.x, target.y, "#ffffff", isFinalKO ? 22 : 16, 260);
    spawnText(target.x, target.y, isFinalKO ? `${target.name} SHATTERED!` : `${target.name} KO!`, "#fb7185", isFinalKO ? 1.5 : 1.35);

    if (attacker && attacker.alive && attacker.team !== target.team) {
      attacker.kills += 1;
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + 30);
      if (!attacker.powers.includes(target.id)) {
        attacker.powers.push(target.id);
      }
      sound.playSteal();
      spawnText(attacker.x, attacker.y - attacker.radius - 26, `+30 HP & STOLE ${target.name}!`, "#fde047", 1.2);
      pushKillFeed(`💀 ${attacker.name} KO ${target.name} (+${target.name})`, attacker.color);
    } else {
      pushKillFeed(`💀 ${target.name} eliminated!`, target.color);
    }

    if (!isFinalKO && !state.finalDuelTriggered && state.balls.length >= 3 && aliveAfter.length === 2 && aliveTeamsAfter.size === 2) {
      state.finalDuelTriggered = true;
      flashVignette("rgba(250, 204, 21, 0.42)");
      aliveAfter.forEach((b) => {
        state.shockwaves.push({ x: b.x, y: b.y, r: b.radius, maxR: b.radius + 95, color: "#fde047", life: 0.45, maxLife: 0.45 });
      });
      triggerDuelAlert(`⚠ FINAL 2 • 1V1 SHOWDOWN! (${aliveAfter[0].name} VS ${aliveAfter[1].name})`, true, 2.7);
    }

    state.hudDirty = true;
    checkVictory();
  }

  function applyDamage(attacker, target, amount, hitX, hitY, kbDirX, kbDirY, isWeaponHit = false, customKb = null) {
    if (!target.alive) return;
    if (attacker && attacker.team === target.team && attacker !== target) return;

    let remaining = amount;
    if (target.shield > 0) {
      const absorbed = Math.min(target.shield, remaining);
      target.shield -= absorbed;
      remaining -= absorbed;
      if (absorbed > 0) {
        spawnText(hitX, hitY - 22, `BLOCK ${Math.round(absorbed)}`, "#38bdf8", 0.85);
        if (target.powers.includes("aegis") && attacker && attacker.alive && attacker.team !== target.team && target.reflectCooldown <= 0) {
          target.reflectCooldown = 0.25;
          const refDmg = Math.min(4.5, Math.max(2, absorbed * 0.5));
          if (sound.playShieldReflect) sound.playShieldReflect();
          state.shockwaves.push({
            x: target.x,
            y: target.y,
            r: target.radius,
            maxR: target.radius + 54,
            color: "#fb923c",
            life: 0.22,
            maxLife: 0.22,
          });
          applyDamage(target, attacker, refDmg, target.x, target.y, attacker.x - target.x, attacker.y - target.y, false, 65);
        }
      }
    }

    if (remaining > 0) {
      target.hp = Math.max(0, target.hp - remaining);
      target.lowestHp = Math.min(target.lowestHp, target.hp);
      target.flashTimer = 0.12;
    }

    if (attacker && attacker !== target) {
      attacker.damageDealt += amount;
      if (isWeaponHit) {
        attacker.weaponDmgDealt += amount;
        attacker.hitsLanded += 1;
      } else {
        attacker.skillDmgDealt += amount;
      }
    }

    // Trigger Adrenaline Rush on dropping <= 35 HP!
    checkAdrenalineTrigger(target);

    const kb = customKb !== null ? customKb : attacker ? attacker.knockback : 95;
    const len = Math.hypot(kbDirX, kbDirY) || 1;
    target.vx += (kbDirX / len) * kb;
    target.vy += (kbDirY / len) * kb;
    if (remaining >= 10) {
      target.squash = Math.max(target.squash, 0.28);
      target.squashAng = Math.atan2(kbDirY, kbDirX);
    }

    sound.playHit(remaining >= 14);
    spawnParticles(hitX, hitY, target.color, remaining >= 14 ? 16 : 9, 280);
    if (remaining > 0) {
      spawnText(hitX, hitY - 10, `-${Math.round(remaining)}`, "#ffffff", remaining >= 14 ? 1.28 : 1.0);
    }

    if (remaining >= 14) {
      state.hitStop = 0.045;
      triggerShake(8, 0.16);
      flashVignette(target.glow);
    } else {
      triggerShake(3.5, 0.08);
    }

    // Execute ALL powers owned by attacker (including stolen powers!)
    if (isWeaponHit && attacker && attacker.alive) {
      triggerAllPowers(attacker, target, hitX, hitY);
    }

    // KO & Power Steal!
    if (target.alive && target.hp <= 0) {
      handleKO(attacker, target);
    }
    state.hudDirty = true;
  }

  function triggerAllPowers(attacker, target, hitX, hitY) {
    for (const pid of attacker.powers) {
      if (pid === "frost") {
        target.chillTimer = 1.5;
        attacker.frostCount = Math.min(5, attacker.frostCount + 1);
        sound.playShard();
        const baseAng = Math.atan2(target.y - attacker.y, target.x - attacker.x);
        const count = attacker.frostCount;
        const spread = Math.min(1.65, 0.3 * (count - 1));
        for (let i = 0; i < count; i++) {
          const off = count === 1 ? 0 : -spread / 2 + (spread * i) / (count - 1);
          const ang = baseAng + off;
          state.projectiles.push({
            owner: attacker,
            x: attacker.x + Math.cos(ang) * (attacker.radius + 8),
            y: attacker.y + Math.sin(ang) * (attacker.radius + 8),
            vx: Math.cos(ang) * 470,
            vy: Math.sin(ang) * 470,
            color: "#38bdf8",
            damage: 4,
            bouncesLeft: 2,
            life: 2.0,
          });
        }
      } else if (pid === "inferno") {
        if (attacker.infernoBonusReach < 24) {
          const addR = Math.min(4, 24 - attacker.infernoBonusReach);
          attacker.infernoBonusReach += addR;
          attacker.reach += addR;
        }
        if (attacker.infernoBonusDmg < 4) {
          attacker.infernoBonusDmg += 1;
          attacker.damage += 1;
        }
        const blastR = 82;
        if (sound.playFlame) sound.playFlame();
        state.shockwaves.push({ x: hitX, y: hitY, r: 10, maxR: blastR, color: "#f43f5e", life: 0.28, maxLife: 0.28 });
        let hitOther = false;
        for (const other of state.balls) {
          if (!other.alive || other.team === attacker.team || other === target) continue;
          if (Math.hypot(other.x - hitX, other.y - hitY) <= blastR + other.radius) {
            hitOther = true;
            applyDamage(attacker, other, 2, other.x, other.y, other.x - hitX, other.y - hitY, false, 75);
          }
        }
        if (!hitOther && target.alive && target.hp > 0) {
          applyDamage(attacker, target, 3, hitX, hitY, target.x - attacker.x, target.y - attacker.y, false, 0);
        }
      } else if (pid === "tesla") {
        attacker.speedScale = Math.min(1.4, attacker.speedScale + 0.06);
        sound.playZap();
        let nearestOther = null;
        let nearestDist = 185;
        for (const other of state.balls) {
          if (!other.alive || other.team === attacker.team || other === target) continue;
          const d = Math.hypot(other.x - target.x, other.y - target.y);
          if (d <= nearestDist) {
            nearestDist = d;
            nearestOther = other;
          }
        }
        if (nearestOther) {
          state.arcs.push({ x1: target.x, y1: target.y, x2: nearestOther.x, y2: nearestOther.y, color: "#facc15", life: 0.24, maxLife: 0.24 });
          applyDamage(attacker, nearestOther, 3.5, nearestOther.x, nearestOther.y, nearestOther.x - target.x, nearestOther.y - target.y, false, 60);
        } else if (target.alive && target.hp > 0) {
          state.arcs.push({ x1: attacker.x, y1: attacker.y, x2: target.x, y2: target.y, color: "#facc15", life: 0.2, maxLife: 0.2 });
          applyDamage(attacker, target, 2.5, target.x, target.y, target.x - attacker.x, target.y - attacker.y, false, 0);
        }
      } else if (pid === "plague") {
        target.poisonStacks = Math.min(3, target.poisonStacks + 1);
        target.poisonTimer = 4.0;
        target.poisonOwner = attacker;
        if (sound.playVenom) sound.playVenom();
        const heal = 3;
        attacker.hp = Math.min(attacker.maxHp, attacker.hp + heal);
        attacker.waspBurst = Math.min(2, attacker.waspBurst + 1);
        const myWasps = state.wasps.filter((w) => w.owner === attacker).length;
        const canSpawn = Math.min(attacker.waspBurst, 9 - myWasps);
        for (let i = 0; i < canSpawn; i++) {
          const ang = Math.random() * TWO_PI;
          state.wasps.push({
            owner: attacker,
            x: attacker.x,
            y: attacker.y,
            vx: Math.cos(ang) * 425,
            vy: Math.sin(ang) * 425,
            color: "#4ade80",
            life: 8.5,
          });
        }
      } else if (pid === "valkyrie") {
        attacker.valkyrieStacks = Math.min(5, attacker.valkyrieStacks + 1);
        attacker.dashCooldown = Math.max(0.15, attacker.dashCooldown - 0.55);
        if (attacker.valkyrieBonusReach < 14) {
          const addR = Math.min(3, 14 - attacker.valkyrieBonusReach);
          attacker.valkyrieBonusReach += addR;
          attacker.reach += addR;
        }
        const sang = Math.atan2(target.y - attacker.y, target.x - attacker.x);
        attacker.vx += Math.cos(sang) * 35;
        attacker.vy += Math.sin(sang) * 35;
        if (sound.playLance) sound.playLance();
        state.arcs.push({ x1: attacker.x, y1: attacker.y, x2: target.x, y2: target.y, color: "#c084fc", life: 0.16, maxLife: 0.16 });
        const pierceDmg = attacker.valkyrieStacks * 1.2;
        if (pierceDmg > 0 && target.alive && target.hp > 0) {
          target.hp = Math.max(0, target.hp - pierceDmg);
          target.lowestHp = Math.min(target.lowestHp, target.hp);
          attacker.damageDealt += pierceDmg;
          attacker.skillDmgDealt += pierceDmg;
          checkAdrenalineTrigger(target);
          spawnText(target.x, target.y - 26, `-${Math.round(pierceDmg)} ⟫`, "#c084fc", 0.92);
        }
      } else if (pid === "aegis") {
        attacker.aegisShieldGain = Math.min(7, attacker.aegisShieldGain + 1);
        attacker.shield = Math.max(attacker.shield, Math.min(28, attacker.shield + attacker.aegisShieldGain));
        if (sound.playShieldReflect) sound.playShieldReflect();
        if (target.alive && target.hp > 0) {
          applyDamage(attacker, target, 1, hitX, hitY, target.x - attacker.x, target.y - attacker.y, false, 45);
        }
      }
    }
  }

  function checkVictory() {
    const alive = state.balls.filter((b) => b.alive);
    const aliveTeams = new Set(alive.map((b) => b.team));
    if (aliveTeams.size <= 1 && !state.finished && !state.koPending) {
      state.koPending = true;
      state.koDuration = 2.05;
      state.koTimer = state.koDuration;
      state.hitStop = 0;
      state.duelAlertTimer = 0;
      if (sound.playSlowMoKO) sound.playSlowMoKO();
      ui.zoneBanner.classList.add("hidden");
      if (ui.duelAlertBanner) ui.duelAlertBanner.classList.remove("show", "critical");
      if (ui.slowMoBadge) {
        ui.slowMoBadge.textContent = "💥 FINAL SHATTER • SLOW-MO";
        ui.slowMoBadge.classList.remove("hidden");
      }

      const isChallengers = state.mode === "boss" && aliveTeams.has("challengers");
      const isSbTeam = state.mode === "sandbox" && alive.length >= 2 && (aliveTeams.has("team_a") || aliveTeams.has("team_b"));
      const sbTeamName = aliveTeams.has("team_a") ? "TEAM A" : "TEAM B";
      const winnerObj = alive[0];
      const title = isChallengers
        ? "CHALLENGERS WON!"
        : isSbTeam
        ? `${sbTeamName} WON!`
        : winnerObj
        ? `${winnerObj.name} WON!`
        : "DOUBLE KO!";
      const color =
        isChallengers || (isSbTeam && aliveTeams.has("team_a"))
          ? "#38bdf8"
          : isSbTeam
          ? "#f43f5e"
          : winnerObj
          ? winnerObj.color
          : "#facc15";
      state.wonSplash = {
        title,
        eyebrow: winnerObj ? "🏆 VICTORY" : "⚔ DRAW",
        color,
        delay: 0.55,
        elapsed: 0,
        burstDone: false,
      };

      if (alive[0]) {
        state.shockwaves.push({
          x: state.koFocus.x,
          y: state.koFocus.y,
          r: 12,
          maxR: 185,
          color: alive[0].color,
          life: 0.65,
          maxLife: 0.65,
        });
      }
      syncButtons();
    }
  }

  function finalizeVictory() {
    if (state.finished) return;
    const alreadyPlayedVictory = Boolean(state.wonSplash && state.wonSplash.burstDone);
    state.koPending = false;
    state.wonSplash = null;
    state.finished = true;
    state.running = false;
    if (ui.slowMoBadge) {
      ui.slowMoBadge.classList.add("hidden");
      ui.slowMoBadge.textContent = "⚡ FINAL KO • SLOW-MO";
    }
    if (!alreadyPlayedVictory) sound.playVictory();
    ui.zoneBanner.classList.add("hidden");
    if (ui.duelAlertBanner) ui.duelAlertBanner.classList.remove("show", "critical");

    const alive = state.balls.filter((b) => b.alive);
    const aliveTeams = new Set(alive.map((b) => b.team));
    const isTeamChallengerWin = state.mode === "boss" && aliveTeams.has("challengers");
    const isSandboxTeamWin = state.mode === "sandbox" && alive.length >= 2 && (aliveTeams.has("team_a") || aliveTeams.has("team_b"));
    const winningTeamId = isSandboxTeamWin ? [...aliveTeams][0] : null;
    const winner = alive[0];

    // Record persistent match & prediction stats (keep custom Sandbox tuning separate from winrate balance)
    persistentStats.totalMatches += 1;
    if (state.mode !== "sandbox") {
      state.balls.forEach((b) => {
        const fStat = (persistentStats.fighters[b.id] ||= { matches: 0, wins: 0 });
        fStat.matches += 1;
        if (winner && (b === winner || (isTeamChallengerWin && b.team === "challengers"))) {
          fStat.wins += 1;
        }
      });
    }

    let predBannerHtml = "";
    let predWin = null;
    if (state.pickedSlot !== null && state.balls[state.pickedSlot]) {
      const pickedBall = state.balls[state.pickedSlot];
      persistentStats.predictTotal += 1;
      predWin = Boolean(
        winner &&
          (winner.slot === pickedBall.slot ||
            (isTeamChallengerWin && pickedBall.team === "challengers") ||
            (isSandboxTeamWin && pickedBall.team === winningTeamId))
      );
      if (predWin) {
        persistentStats.predictWins += 1;
        persistentStats.streak += 1;
        persistentStats.bestStreak = Math.max(persistentStats.bestStreak, persistentStats.streak);
        predBannerHtml = `🎯 NAILED IT! ${pickedBall.name} wins (${persistentStats.streak}🔥 Streak)`;
      } else {
        persistentStats.streak = 0;
        predBannerHtml = `💔 Your pick (${pickedBall.name}) fell this time`;
      }
    }

    // Record Match History
    persistentStats.history = persistentStats.history || [];
    const sbTeamName = winningTeamId === "team_a" ? "TEAM A" : "TEAM B";
    const histLabel = isTeamChallengerWin ? "CHALLENGERS" : isSandboxTeamWin ? sbTeamName : winner ? winner.name : "DRAW";
    const histColor = isTeamChallengerWin || winningTeamId === "team_a" ? "#38bdf8" : winningTeamId === "team_b" ? "#f43f5e" : winner ? winner.color : "#facc15";
    const modeLabel = state.mode === "4ffa" ? `${state.balls.length}FFA` : state.mode.toUpperCase();
    persistentStats.history.unshift({
      mode: modeLabel,
      arena: getActiveArenaMode().label,
      winner: histLabel,
      color: histColor,
      time: formatTime(state.elapsed),
      predWin,
    });
    if (persistentStats.history.length > 10) persistentStats.history.length = 10;

    saveStats(persistentStats);
    refreshPredictPill();
    renderHistoryPanel();

    if (ui.winnerPredictBanner) {
      if (predBannerHtml) {
        ui.winnerPredictBanner.textContent = predBannerHtml;
        ui.winnerPredictBanner.className = `predict-result ${predWin ? "win" : "lose"}`;
      } else {
        ui.winnerPredictBanner.className = "predict-result hidden";
      }
    }

    // Tournament Cup progression
    let cupAdvanceReady = false;
    if (state.mode === "cup") {
      const c = state.cup;
      const roundWinner =
        winner || [...state.balls].sort((a, b) => b.damageDealt - a.damageDealt)[0];
      const wIdx = FIGHTERS.findIndex((f) => f.id === roundWinner.id);
      if (c.round === 0) {
        c.sf1Winner = wIdx >= 0 ? wIdx : c.lineup[0];
        cupAdvanceReady = true;
      } else if (c.round === 1) {
        c.sf2Winner = wIdx >= 0 ? wIdx : c.lineup[2];
        cupAdvanceReady = true;
      } else {
        c.finalWinner = wIdx >= 0 ? wIdx : c.sf1Winner;
      }
      buildCupBracket();
    }

    if (ui.btnCupNext && ui.btnRematch) {
      ui.btnCupNext.classList.toggle("hidden", !cupAdvanceReady);
      ui.btnRematch.classList.toggle("hidden", cupAdvanceReady);
      if (cupAdvanceReady) {
        ui.btnCupNext.textContent = state.cup.round === 0 ? "▶ ADVANCE TO SF 2" : "▶ ADVANCE TO GRAND FINAL";
      }
    }

    if (isTeamChallengerWin || isSandboxTeamWin) {
      const winColor = isSandboxTeamWin && winningTeamId === "team_b" ? "#f43f5e" : "#38bdf8";
      const totalTeamSize = isTeamChallengerWin
        ? 3
        : state.balls.filter((b) => b.team === winningTeamId).length;
      const mvp = [...state.balls]
        .filter((b) => b.team === (isTeamChallengerWin ? "challengers" : winningTeamId))
        .sort((a, b) => b.damageDealt - a.damageDealt)[0] || winner;
      ui.winBadge.textContent = isTeamChallengerWin ? "⚔ BOSS RAID CLEARED!" : "⚔ TEAM VICTORY!";
      ui.winBadge.className = "modal-badge gold";
      ui.winnerCard.style.borderColor = winColor;
      ui.winnerAvatar.style.background = "#090f1d";
      ui.winnerAvatar.style.borderColor = mvp.color;
      ui.winnerAvatar.style.boxShadow = `0 0 28px ${mvp.glow}`;
      ui.winnerAvatar.innerHTML = `<img src="${mvp.def.asset}" class="weapon-thumb" alt="${mvp.def.weaponName}" />`;
      ui.winnerTitle.textContent = isTeamChallengerWin ? "CHALLENGERS WIN!" : `${sbTeamName} WINS!`;
      ui.winnerTitle.style.color = winColor;
      ui.winnerSub.textContent = isTeamChallengerWin
        ? `MVP: ${mvp.name} (${Math.round(mvp.damageDealt)} DMG) defeated the Giga Boss!`
        : `MVP: ${mvp.name} (${Math.round(mvp.damageDealt)} DMG) led ${sbTeamName} to victory!`;
      ui.winnerStatsGrid.innerHTML = `
        <div class="stat-box"><span>Time</span><strong>${formatTime(state.elapsed)}</strong></div>
        <div class="stat-box"><span>Survivors</span><strong>${alive.length} / ${totalTeamSize}</strong></div>
        <div class="stat-box"><span>MVP Damage</span><strong>${Math.round(mvp.damageDealt)}</strong></div>
        <div class="stat-box"><span>Parries</span><strong>${state.parries}</strong></div>
      `;
    } else if (winner) {
      const wasClutch = winner.lowestHp / winner.maxHp <= 0.30;
      const isCupFinal = state.mode === "cup" && state.cup.round === 2;
      ui.winBadge.textContent = isCupFinal
        ? "🏆 TOURNAMENT CHAMPION!"
        : winner.isBoss
        ? "👑 GIGA BOSS DOMINATES!"
        : wasClutch
        ? "🔥 CLUTCH COMEBACK!"
        : "🏆 CHAMPION";
      ui.winBadge.className = `modal-badge ${wasClutch ? "clutch" : "gold"}`;

      ui.winnerCard.style.borderColor = winner.color;
      ui.winnerAvatar.style.background = "#090f1d";
      ui.winnerAvatar.style.borderColor = winner.color;
      ui.winnerAvatar.style.boxShadow = `0 0 28px ${winner.glow}`;
      ui.winnerAvatar.innerHTML = `<img src="${winner.def.asset}" class="weapon-thumb" alt="${winner.def.weaponName}" />`;
      ui.winnerTitle.textContent = `${winner.name} WINS!`;
      ui.winnerTitle.style.color = winner.color;
      ui.winnerSub.textContent = isCupFinal
        ? `${winner.name} wins the Coliseum Cup!`
        : wasClutch
        ? `Survived at ${Math.ceil(winner.lowestHp)} HP & turned the tide!`
        : `${winner.def.weaponName} conquers the Coliseum!`;
      ui.winnerStatsGrid.innerHTML = `
        <div class="stat-box"><span>Time</span><strong>${formatTime(state.elapsed)}</strong></div>
        <div class="stat-box"><span>Lowest HP</span><strong>${Math.ceil(winner.lowestHp)} HP</strong></div>
        <div class="stat-box"><span>Damage Dealt</span><strong>${Math.round(winner.damageDealt)}</strong></div>
        <div class="stat-box"><span>KOs Scored</span><strong>${winner.kills}</strong></div>
      `;
    } else {
      ui.winBadge.textContent = "DOUBLE KO";
      ui.winBadge.className = "modal-badge gold";
      ui.winnerCard.style.borderColor = "#facc15";
      ui.winnerAvatar.style.background = "#090f1d";
      ui.winnerAvatar.style.borderColor = "#facc15";
      ui.winnerAvatar.style.boxShadow = "0 0 24px rgba(250, 204, 21, 0.45)";
      ui.winnerAvatar.innerHTML = "⚔";
      ui.winnerTitle.textContent = "DRAW!";
      ui.winnerTitle.style.color = "#facc15";
      ui.winnerSub.textContent = "All fighters fell simultaneously!";
      ui.winnerStatsGrid.innerHTML = `<div class="stat-box"><span>Time</span><strong>${formatTime(state.elapsed)}</strong></div><div class="stat-box"><span>Parries</span><strong>${state.parries}</strong></div>`;
    }

    if (ui.winnerBreakdown) {
      const sorted = [...state.balls].sort((a, b) => b.damageDealt - a.damageDealt);
      const maxDmg = Math.max(1, ...sorted.map((b) => b.damageDealt));
      const rows = sorted
        .map((b) => {
          const wPct = clamp((b.weaponDmgDealt / maxDmg) * 100, 0, 100);
          const sPct = clamp((b.skillDmgDealt / maxDmg) * 100, 0, 100 - wPct);
          return `
            <div class="bd-row">
              <span style="color:${b.color}">${b.name}</span>
              <div class="bd-bar-track" title="Weapon: ${Math.round(b.weaponDmgDealt)} | Skill: ${Math.round(b.skillDmgDealt)}">
                <div class="bd-bar-weapon" style="width:${wPct}%;background:${b.color}"></div>
                <div class="bd-bar-skill" style="width:${sPct}%;background:${b.color}"></div>
              </div>
              <span class="bd-val">${Math.round(b.damageDealt)}</span>
            </div>`;
        })
        .join("");

      const lb = FIGHTERS.map((f) => {
        const st = persistentStats.fighters[f.id] || { matches: 0, wins: 0 };
        const wr = st.matches > 0 ? Math.round((st.wins / st.matches) * 100) : 0;
        return `<span style="color:${f.color}">${f.name}: ${st.wins}W (${wr}%)</span>`;
      }).join("");

      ui.winnerBreakdown.innerHTML = `
        <div class="bd-title"><span>DAMAGE BREAKDOWN (WEAPON + SKILL)</span><span>${persistentStats.totalMatches} MATCHES</span></div>
        ${rows}
        <div class="lb-strip">${lb}</div>
      `;
    }

    ui.winnerOverlay.classList.remove("hidden");
    syncButtons();
  }

  function stepSlowMoGlide(dt) {
    for (const b of state.balls) {
      if (!b.alive) continue;
      if (b.squash > 0) b.squash = Math.max(0, b.squash - dt * 6.5);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += b.spin * b.speedScale * dt;
      b.x = clamp(b.x, WALL_PAD + b.radius, ARENA_SIZE - WALL_PAD - b.radius);
      b.y = clamp(b.y, WALL_PAD + b.radius, ARENA_SIZE - WALL_PAD - b.radius);
      b.bodyTrail.push({ x: b.x, y: b.y });
      if (b.bodyTrail.length > 7) b.bodyTrail.shift();
    }
  }

  // --- Physics Step ---
  function stepPhysics(dt) {
    const W = ARENA_SIZE;
    const H = ARENA_SIZE;
    const cx = W / 2;
    const cy = H / 2;
    const arenaId = getActiveArenaMode().id;

    if (arenaId === "spinner") {
      state.spinnerAngle += 1.35 * (state.mods.turbo ? 1.35 : 1) * dt;
    }

    // Danger Ring / Crusher Walls (unless Safe Ring modifier is active)
    if (!state.mods.noRing) {
      if (arenaId === "crusher" && state.elapsed >= 10) {
        if (!state.zoneTriggered) {
          state.zoneTriggered = true;
          if (sound.playAlarm) sound.playAlarm();
          pushKillFeed("▣ CRUSHER WALLS CLOSING IN!", "#fb923c");
        }
        ui.zoneBanner.textContent = "▣ CRUSHER WALLS CLOSING IN — ARENA SHRINKING!";
        ui.zoneBanner.classList.remove("hidden");
        state.wallInset = Math.min(96, state.wallInset + 7.5 * dt);
      } else if (arenaId !== "crusher" && state.elapsed >= 12) {
        if (!state.zoneTriggered) {
          state.zoneTriggered = true;
          if (sound.playAlarm) sound.playAlarm();
          pushKillFeed("⚠ DANGER RING SHRINKING!", "#f43f5e");
        }
        ui.zoneBanner.textContent = "🔥 DANGER RING SHRINKING — KNOCK ENEMIES OUT!";
        ui.zoneBanner.classList.remove("hidden");
        state.safeRadius = Math.max(125, state.safeRadius - 14 * dt);
      }
    }

    const minB = state.wallInset;
    const maxB = W - state.wallInset;

    // Loot Drops (keep existing loot pushed inside shrinking Crusher walls!)
    for (const lt of state.loots) {
      lt.x = clamp(lt.x, minB + 24, maxB - 24);
      lt.y = clamp(lt.y, minB + 24, maxB - 24);
    }
    state.lootTimer -= dt;
    if (state.lootTimer <= 0) {
      state.lootTimer = state.mods.chaosLoot ? 2.8 : 6.5;
      const maxLoot = state.mods.chaosLoot ? 3 : 2;
      if (state.loots.length < maxLoot) {
        const type = LOOT_TYPES[Math.floor(Math.random() * LOOT_TYPES.length)];
        const ang = Math.random() * TWO_PI;
        const maxSpawnR = Math.max(24, Math.min(110, (maxB - minB) * 0.34 - 24, state.safeRadius * 0.55));
        const r = Math.random() * maxSpawnR;
        state.loots.push({ ...type, x: cx + Math.cos(ang) * r, y: cy + Math.sin(ang) * r, pulse: 0 });
      }
    }

    for (let i = state.loots.length - 1; i >= 0; i--) {
      const lt = state.loots[i];
      lt.pulse += 5 * dt;
      for (const b of state.balls) {
        if (!b.alive) continue;
        if (Math.hypot(b.x - lt.x, b.y - lt.y) <= b.radius + 17) {
          sound.playPowerup();
          spawnParticles(lt.x, lt.y, lt.color, 22, 260);
          spawnText(b.x, b.y - b.radius - 16, lt.label, lt.color, 1.2);
          pushKillFeed(`${lt.icon} ${b.name} grabbed ${lt.label}`, lt.color);
          if (lt.id === "heal") b.hp = Math.min(b.maxHp, b.hp + 25);
          else if (lt.id === "shield") b.shield = Math.min(40, b.shield + 25);
          else if (lt.id === "overdrive") b.overdriveTimer = 5.0;
          state.loots.splice(i, 1);
          updateHud();
          break;
        }
      }
    }

    // Update Balls
    for (const b of state.balls) {
      if (!b.alive) continue;

      for (const k in b.hitCooldowns) {
        b.hitCooldowns[k] -= dt;
        if (b.hitCooldowns[k] <= 0) delete b.hitCooldowns[k];
      }
      if (b.parryCooldown > 0) b.parryCooldown -= dt;
      if (b.flashTimer > 0) b.flashTimer -= dt;
      if (b.squash > 0) b.squash = Math.max(0, b.squash - dt * 6.5);
      if (b.chillTimer > 0) b.chillTimer -= dt;
      if (b.overdriveTimer > 0) b.overdriveTimer -= dt;
      if (b.iceHitCooldown > 0) b.iceHitCooldown -= dt;
      if (b.reflectCooldown > 0) b.reflectCooldown -= dt;

      // Danger Zone Burn
      if (!state.mods.noRing && arenaId !== "crusher" && state.elapsed >= 12) {
        const distFromCenter = Math.hypot(b.x - cx, b.y - cy);
        if (distFromCenter > state.safeRadius) {
          b.zoneBurnTick += dt;
          if (b.zoneBurnTick >= 0.4) {
            b.zoneBurnTick = 0;
            applyDamage(null, b, 6, b.x, b.y, cx - b.x, cy - b.y, false);
            if (!b.alive) continue;
          }
        }
      }

      // Poison ticks
      if (b.poisonStacks > 0 && b.poisonTimer > 0) {
        b.poisonTimer -= dt;
        b.poisonTick += dt;
        if (b.poisonTick >= 0.7) {
          b.poisonTick = 0;
          const pDmg = b.poisonStacks * 1.1;
          b.hp = Math.max(0, b.hp - pDmg);
          b.lowestHp = Math.min(b.lowestHp, b.hp);
          if (b.poisonOwner && b.poisonOwner !== b) {
            b.poisonOwner.damageDealt += pDmg;
            b.poisonOwner.skillDmgDealt += pDmg;
          }
          checkAdrenalineTrigger(b);
          spawnText(b.x, b.y - b.radius, `-${Math.max(1, Math.round(pDmg))} ☠`, "#4ade80", 0.85);
          if (b.hp <= 0) {
            handleKO(b.poisonOwner, b);
            continue;
          }
        }
        if (b.poisonTimer <= 0) {
          b.poisonStacks = 0;
          b.poisonOwner = null;
        }
      }

      // Aggressive chasing & rapid Combat Dash!
      let nearest = null;
      let bestD = Infinity;
      for (const o of state.balls) {
        if (!o.alive || o.team === b.team) continue;
        const d = Math.hypot(o.x - b.x, o.y - b.y);
        if (d < bestD) {
          bestD = d;
          nearest = o;
        }
      }

      const adrenMul = isAdrenaline(b) ? 1.32 : 1.0;
      const chillMul = b.chillTimer > 0 ? 0.74 : 1.0;
      const odMul = b.overdriveTimer > 0 ? 1.35 : 1.0;
      const turboSpd = state.mods.turbo ? 1.22 : 1.0;
      const turboSpin = state.mods.turbo ? 1.4 : 1.0;
      const desiredSpd = b.baseSpeed * b.speedScale * adrenMul * chillMul * odMul * turboSpd;

      b.dashCooldown -= dt;
      if (state.mods.gravity) {
        // Earclacks-style downward gravity with high elastic bounce
        b.vy += 940 * (state.mods.turbo ? 1.2 : 1.0) * dt;
        if (nearest && b.dashCooldown <= 0 && bestD > 85) {
          b.dashCooldown = 1.6 + Math.random() * 0.8;
          b.vx += ((nearest.x - b.x) / bestD) * 200;
          b.vy = Math.min(b.vy, -240);
          spawnParticles(b.x, b.y, b.color, 7, 160);
        } else if (nearest && bestD > 65) {
          b.vx += ((nearest.x - b.x) / bestD) * 165 * dt;
        }
        const spdNow = Math.hypot(b.vx, b.vy);
        const capSpd = desiredSpd * 1.85;
        if (spdNow > capSpd) {
          b.vx = (b.vx / spdNow) * capSpd;
          b.vy = (b.vy / spdNow) * capSpd;
        }
      } else {
        if (nearest && b.dashCooldown <= 0 && bestD > 85) {
          b.dashCooldown = 1.6 + Math.random() * 0.8;
          b.vx += ((nearest.x - b.x) / bestD) * 260;
          b.vy += ((nearest.y - b.y) / bestD) * 260;
          spawnParticles(b.x, b.y, b.color, 7, 160);
        } else if (nearest && bestD > 65) {
          b.vx += ((nearest.x - b.x) / bestD) * 210 * dt;
          b.vy += ((nearest.y - b.y) / bestD) * 210 * dt;
        }
        const curSpd = Math.hypot(b.vx, b.vy) || 1;
        const blended = curSpd + (desiredSpd - curSpd) * Math.min(1, dt * 4.5);
        b.vx = (b.vx / curSpd) * blended;
        b.vy = (b.vy / curSpd) * blended;
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += b.spin * b.speedScale * adrenMul * odMul * chillMul * turboSpin * dt;

      b.bodyTrail.push({ x: b.x, y: b.y });
      if (b.bodyTrail.length > 7) b.bodyTrail.shift();

      const tipR = b.radius + b.reach * 0.88;
      b.weaponTrail.push({ x: b.x + Math.cos(b.angle) * tipR, y: b.y + Math.sin(b.angle) * tipR });
      if (b.weaponTrail.length > 8) b.weaponTrail.shift();
      if (b.dual) {
        const oppAng = b.angle + Math.PI;
        b.weaponTrail2.push({ x: b.x + Math.cos(oppAng) * tipR, y: b.y + Math.sin(oppAng) * tipR });
        if (b.weaponTrail2.length > 8) b.weaponTrail2.shift();
      }

      // Wall Bounce
      let hitWall = false;
      let wallAng = 0;
      if (b.x - b.radius < minB) {
        b.x = minB + b.radius;
        b.vx = Math.abs(b.vx);
        hitWall = true;
        wallAng = 0;
      } else if (b.x + b.radius > maxB) {
        b.x = maxB - b.radius;
        b.vx = -Math.abs(b.vx);
        hitWall = true;
        wallAng = Math.PI;
      }
      if (b.y - b.radius < minB) {
        b.y = minB + b.radius;
        b.vy = Math.abs(b.vy);
        hitWall = true;
        wallAng = Math.PI / 2;
      } else if (b.y + b.radius > maxB) {
        b.y = maxB - b.radius;
        if (state.mods.gravity) {
          const minRebound = desiredSpd * 1.26;
          b.vy = -Math.min(desiredSpd * 1.7, Math.max(Math.abs(b.vy), minRebound));
          if (Math.abs(b.vx) < 95) b.vx += (Math.random() < 0.5 ? -1 : 1) * 125;
        } else {
          b.vy = -Math.abs(b.vy);
        }
        hitWall = true;
        wallAng = -Math.PI / 2;
      }
      if (hitWall) {
        sound.playBounce();
        state.wallFlash = 0.65;
        b.squash = Math.max(b.squash, 0.22);
        b.squashAng = wallAng;
      }

      // Bumpers / Pillars
      if (state.bumpers.length > 0) {
        for (const bmp of state.bumpers) {
          const dx = b.x - bmp.x;
          const dy = b.y - bmp.y;
          const d = Math.hypot(dx, dy);
          const minD = b.radius + bmp.r;
          if (d < minD && d > 0.001) {
            const nx = dx / d;
            const ny = dy / d;
            b.x = bmp.x + nx * minD;
            b.y = bmp.y + ny * minD;
            const dot = b.vx * nx + b.vy * ny;
            if (dot < 0) {
              b.vx -= 2.2 * dot * nx;
              b.vy -= 2.2 * dot * ny;
            }
            b.vx += nx * 135;
            b.vy += ny * 135;
            b.squash = Math.max(b.squash, 0.25);
            b.squashAng = Math.atan2(ny, nx);
            bmp.flash = 1.0;
            sound.playBounce();
            spawnParticles(bmp.x + nx * bmp.r, bmp.y + ny * bmp.r, bmp.pillar ? "#facc15" : "#38bdf8", 8, 200);
          }
        }
      }

      // Rotating Center Spinner Cross-Bar
      if (arenaId === "spinner") {
        const armLen = 104;
        const barThick = 8;
        for (let k = 0; k < 2; k++) {
          const ang = state.spinnerAngle + (k * Math.PI) / 2;
          const ax = cx - Math.cos(ang) * armLen;
          const ay = cy - Math.sin(ang) * armLen;
          const bx = cx + Math.cos(ang) * armLen;
          const by = cy + Math.sin(ang) * armLen;
          const dx = bx - ax;
          const dy = by - ay;
          const lenSq = dx * dx + dy * dy;
          const t = clamp(((b.x - ax) * dx + (b.y - ay) * dy) / lenSq, 0, 1);
          const px = ax + t * dx;
          const py = ay + t * dy;
          const dist = Math.hypot(b.x - px, b.y - py);
          const minD = b.radius + barThick;
          if (dist < minD && dist > 0.001) {
            const nx = (b.x - px) / dist;
            const ny = (b.y - py) / dist;
            b.x = px + nx * minD;
            b.y = py + ny * minD;
            const dot = b.vx * nx + b.vy * ny;
            if (dot < 0) {
              b.vx -= 2.0 * dot * nx;
              b.vy -= 2.0 * dot * ny;
            }
            b.vx += nx * 115;
            b.vy += ny * 115;
            b.squash = Math.max(b.squash, 0.24);
            b.squashAng = Math.atan2(ny, nx);
            state.spinnerFlash = 1.0;
            sound.playBounce();
            spawnParticles(px, py, "#c084fc", 7, 190);
          }
        }
      }
    }

    // Ball-Ball Elastic Separation
    for (let i = 0; i < state.balls.length; i++) {
      const a = state.balls[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < state.balls.length; j++) {
        const b = state.balls[j];
        if (!b.alive) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const minD = a.radius + b.radius;
        if (d < minD && d > 0.001) {
          const nx = dx / d;
          const ny = dy / d;
          const ov = minD - d;
          a.x -= nx * ov * 0.5;
          a.y -= ny * ov * 0.5;
          b.x += nx * ov * 0.5;
          b.y += ny * ov * 0.5;
          const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (vn < 0) {
            a.vx += vn * nx;
            a.vy += vn * ny;
            b.vx -= vn * nx;
            b.vy -= vn * ny;
            sound.playBounce();
          }
        }
      }
    }

    // Weapon-vs-Weapon Parry Clashes
    for (let i = 0; i < state.balls.length; i++) {
      const a = state.balls[i];
      if (!a.alive || a.parryCooldown > 0) continue;
      const segsA = getWeaponSegments(a);
      for (let j = i + 1; j < state.balls.length; j++) {
        const b = state.balls[j];
        if (!b.alive || b.parryCooldown > 0 || a.team === b.team) continue;
        const segsB = getWeaponSegments(b);

        let clashed = false;
        let pcx = 0;
        let pcy = 0;
        for (const sa of segsA) {
          for (const sb of segsB) {
            if (segmentsIntersect(sa.x1, sa.y1, sa.x2, sa.y2, sb.x1, sb.y1, sb.x2, sb.y2)) {
              clashed = true;
              pcx = (sa.mx + sb.mx) / 2;
              pcy = (sa.my + sb.my) / 2;
              break;
            }
          }
          if (clashed) break;
        }
        if (clashed) {
          a.spin *= -1;
          b.spin *= -1;
          a.weaponTrail.length = 0;
          a.weaponTrail2.length = 0;
          b.weaponTrail.length = 0;
          b.weaponTrail2.length = 0;
          a.parryCooldown = 0.16;
          b.parryCooldown = 0.16;
          const cdx = b.x - a.x;
          const cdy = b.y - a.y;
          const cd = Math.hypot(cdx, cdy) || 1;
          a.vx -= (cdx / cd) * 85;
          a.vy -= (cdy / cd) * 85;
          b.vx += (cdx / cd) * 85;
          b.vy += (cdy / cd) * 85;
          state.hitStop = Math.max(state.hitStop, 0.025);
          state.parries += 1;
          ui.parryPill.textContent = `⚔ ${state.parries} Parries`;
          sound.playParry();
          state.shockwaves.push({ x: pcx, y: pcy, r: 4, maxR: 38, color: "#fde047", life: 0.15, maxLife: 0.15 });
          spawnParticles(pcx, pcy, "#fde047", 14, 300);
          spawnText(pcx, pcy - 10, "PARRY!", "#fde047", 1.0);
          triggerShake(4, 0.1);
        }
      }
    }

    // Weapon vs Enemy Body Hits
    for (const attacker of state.balls) {
      if (!attacker.alive) continue;
      const segs = getWeaponSegments(attacker);
      for (const target of state.balls) {
        if (!target.alive || target.team === attacker.team) continue;
        if (attacker.hitCooldowns[target.uid] > 0) continue;

        let hit = false;
        let hx = target.x;
        let hy = target.y;
        for (const s of segs) {
          const d = distPointToSegment(target.x, target.y, s.x1, s.y1, s.x2, s.y2);
          if (d <= target.radius + attacker.thickness * 0.45) {
            hit = true;
            hx = (target.x + s.mx) * 0.5;
            hy = (target.y + s.my) * 0.5;
            break;
          }
        }

        if (hit) {
          const hitRateMul = attacker.speedScale * (attacker.overdriveTimer > 0 ? 1.2 : 1.0) * (state.mods.turbo ? 1.15 : 1.0);
          attacker.hitCooldowns[target.uid] = Math.max(0.14, 0.27 / hitRateMul);
          const mult = (isAdrenaline(attacker) ? 1.75 : 1.0) * (attacker.overdriveTimer > 0 ? 1.35 : 1.0);
          const dmg = Math.round(attacker.damage * mult);
          applyDamage(attacker, target, dmg, hx, hy, target.x - attacker.x, target.y - attacker.y, true);
        }
      }
    }

    // Frost Wall-Bouncing Ice Blades
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      const p = state.projectiles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;

      let remove = p.life <= 0;
      if (!remove) {
        if (p.x < minB || p.x > maxB) {
          if (p.bouncesLeft > 0) {
            p.bouncesLeft--;
            p.vx *= -1;
            p.x = clamp(p.x, minB, maxB);
          } else remove = true;
        }
        if (!remove && (p.y < minB || p.y > maxB)) {
          if (p.bouncesLeft > 0) {
            p.bouncesLeft--;
            p.vy *= -1;
            p.y = clamp(p.y, minB, maxB);
          } else remove = true;
        }
      }

      if (!remove) {
        for (const target of state.balls) {
          if (!target.alive || target.team === p.owner.team) continue;
          if (target.iceHitCooldown > 0) continue;
          if (Math.hypot(target.x - p.x, target.y - p.y) <= target.radius + 7) {
            target.iceHitCooldown = 0.045;
            target.chillTimer = 1.0;
            applyDamage(p.owner, target, p.damage, p.x, p.y, p.vx, p.vy, false, 55);
            remove = true;
            break;
          }
        }
      }
      if (remove) state.projectiles.splice(i, 1);
    }

    // Plague Persistent Swarm Wasps
    for (let i = state.wasps.length - 1; i >= 0; i--) {
      const w = state.wasps[i];
      w.life -= dt;
      let nearest = null;
      let bestD = Infinity;
      for (const b of state.balls) {
        if (!b.alive || b.team === w.owner.team) continue;
        const d = Math.hypot(b.x - w.x, b.y - w.y);
        if (d < bestD) {
          bestD = d;
          nearest = b;
        }
      }
      if (nearest && bestD > 1) {
        w.vx += ((nearest.x - w.x) / bestD) * 840 * dt;
        w.vy += ((nearest.y - w.y) / bestD) * 840 * dt;
        const spd = Math.hypot(w.vx, w.vy) || 1;
        w.vx = (w.vx / spd) * 425;
        w.vy = (w.vy / spd) * 425;
      }
      w.x += w.vx * dt;
      w.y += w.vy * dt;

      let remove = w.life <= 0 || !w.owner.alive;
      if (!remove) {
        for (const target of state.balls) {
          if (!target.alive || target.team === w.owner.team) continue;
          if (Math.hypot(target.x - w.x, target.y - w.y) <= target.radius + 7) {
            applyDamage(w.owner, target, 4, w.x, w.y, w.vx, w.vy, false, 50);
            remove = true;
            break;
          }
        }
      }
      if (remove) state.wasps.splice(i, 1);
    }
  }

  function updateVisuals(dt, rawDt = dt) {
    if (state.wallFlash > 0) state.wallFlash = Math.max(0, state.wallFlash - dt * 2.8);
    if (state.spinnerFlash > 0) state.spinnerFlash = Math.max(0, state.spinnerFlash - dt * 3);
    for (const bmp of state.bumpers) {
      if (bmp.flash > 0) bmp.flash = Math.max(0, bmp.flash - dt * 3);
    }
    let kfChanged = false;
    for (let i = state.killFeedItems.length - 1; i >= 0; i--) {
      state.killFeedItems[i].life -= rawDt;
      if (state.killFeedItems[i].life <= 0) {
        state.killFeedItems.splice(i, 1);
        kfChanged = true;
      }
    }
    if (kfChanged) renderKillFeed();
    for (let i = state.arcs.length - 1; i >= 0; i--) {
      state.arcs[i].life -= dt;
      if (state.arcs[i].life <= 0) state.arcs.splice(i, 1);
    }
    for (let i = state.shockwaves.length - 1; i >= 0; i--) {
      const sw = state.shockwaves[i];
      sw.life -= dt;
      sw.r = 10 + (sw.maxR - 10) * (1 - sw.life / sw.maxLife);
      if (sw.life <= 0) state.shockwaves.splice(i, 1);
    }
    for (let i = state.shatterCracks.length - 1; i >= 0; i--) {
      state.shatterCracks[i].life -= dt;
      if (state.shatterCracks[i].life <= 0) state.shatterCracks.splice(i, 1);
    }
    const shardDrag = Math.pow(0.18, dt);
    for (let i = state.shatterShards.length - 1; i >= 0; i--) {
      const sh = state.shatterShards[i];
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.vx *= shardDrag;
      sh.vy *= shardDrag;
      sh.rot += sh.vRot * dt;
      const minW = state.wallInset + 4;
      const maxW = ARENA_SIZE - state.wallInset - 4;
      if (sh.x < minW) { sh.x = minW; sh.vx = Math.abs(sh.vx) * 0.78; }
      else if (sh.x > maxW) { sh.x = maxW; sh.vx = -Math.abs(sh.vx) * 0.78; }
      if (sh.y < minW) { sh.y = minW; sh.vy = Math.abs(sh.vy) * 0.78; }
      else if (sh.y > maxW) { sh.y = maxW; sh.vy = -Math.abs(sh.vy) * 0.78; }
      sh.life -= dt;
      if (sh.life <= 0) state.shatterShards.splice(i, 1);
    }
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.93;
      p.vy *= 0.93;
      p.life -= dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.texts.length - 1; i >= 0; i--) {
      const t = state.texts[i];
      t.y += t.vy * dt;
      t.life -= dt;
      if (t.life <= 0) state.texts.splice(i, 1);
    }
    if (state.duelAlertTimer > 0) {
      state.duelAlertTimer -= rawDt;
      if (state.duelAlertTimer <= 0 && ui.duelAlertBanner) {
        ui.duelAlertBanner.classList.remove("show", "critical");
      }
    }
    if (state.momentumTimer > 0) {
      state.momentumTimer -= rawDt;
      if (state.momentumTimer <= 0 && ui.momentumPill) ui.momentumPill.classList.add("hidden");
    }
    if (state.shakeTime > 0) {
      state.shakeTime -= dt;
      if (state.shakeTime <= 0) state.shakeIntensity = 0;
    }
  }

  // --- Rendering ---
  function drawWeapon(b) {
    const isStudio = Boolean(state.mods.studio);
    const trails = b.dual ? [b.weaponTrail, b.weaponTrail2] : [b.weaponTrail];
    for (const tr of trails) {
      if (tr && tr.length > 2) {
        ctx.save();
        ctx.strokeStyle = isAdrenaline(b) ? "#ff4d6d" : b.color;
        ctx.lineWidth = isStudio ? 6 : 5;
        ctx.lineCap = "round";
        ctx.globalAlpha = isStudio ? 0.42 : 0.28;
        ctx.beginPath();
        ctx.moveTo(tr[0].x, tr[0].y);
        for (let i = 1; i < tr.length; i++) ctx.lineTo(tr[i].x, tr[i].y);
        ctx.stroke();
        ctx.restore();
      }
    }

    const angles = b.dual ? [b.angle, b.angle + Math.PI] : [b.angle];
    const sprite = ASSETS[b.weaponType];
    const infernoHeatColor =
      b.infernoBonusDmg >= 3 ? "#fde047" : b.infernoBonusDmg >= 1 ? "#fb923c" : b.glow;
    for (const ang of angles) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(ang);
      ctx.shadowColor = isAdrenaline(b) ? "#ef4444" : b.id === "inferno" ? infernoHeatColor : b.glow;
      ctx.shadowBlur = isStudio
        ? 4
        : (isAdrenaline(b) || b.overdriveTimer > 0 ? 24 : 16) + (b.id === "inferno" ? b.infernoBonusDmg * 3 : 0);

      // Physical Valkyrie lance aura aligned 1:1 with actual hitbox reach
      if (b.weaponType === "spear" && b.valkyrieStacks >= 1) {
        ctx.save();
        ctx.strokeStyle = b.color;
        ctx.globalAlpha = 0.52;
        ctx.lineWidth = 2.6 + b.valkyrieStacks * 0.45;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(b.radius * 0.72, 0);
        ctx.lineTo(b.radius + b.reach, 0);
        ctx.stroke();
        ctx.restore();
      }

      if (sprite && sprite.ready) {
        const span = b.reach + 14;
        const size = span / Math.SQRT2;
        ctx.translate(b.radius - 7, 0);
        ctx.rotate(Math.PI / 4);
        ctx.drawImage(sprite.el, 0, -size, size, size);
      } else {
        ctx.fillStyle = b.color;
        ctx.fillRect(b.radius - 2, -4, b.reach, 8);
      }
      ctx.restore();
    }
  }

  function render() {
    const W = ARENA_SIZE;
    const H = ARENA_SIZE;
    const cx = W / 2;
    const cy = H / 2;
    const arenaId = getActiveArenaMode().id;
    const isStudio = Boolean(state.mods.studio);

    ctx.save();
    if (typeof ctx.setTransform === "function") {
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    }
    ctx.fillStyle = isStudio ? "#ffffff" : "#0b1120";
    ctx.fillRect(0, 0, W, H);

    // Smooth bell-curve slow-motion zoom focus during Final KO
    if (state.koPending) {
      const prog = 1 - clamp(state.koTimer / (state.koDuration || 2.05), 0, 1);
      const zoomCurve = Math.sin(prog * Math.PI);
      const zoom = 1 + 0.14 * zoomCurve;
      const fx = clamp(state.koFocus.x, W * 0.25, W * 0.75);
      const fy = clamp(state.koFocus.y, H * 0.25, H * 0.75);
      ctx.translate(cx, cy);
      ctx.scale(zoom, zoom);
      ctx.translate(-cx - (fx - cx) * 0.28 * zoomCurve, -cy - (fy - cy) * 0.28 * zoomCurve);
    }

    if (state.shakeTime > 0) {
      ctx.translate(
        (Math.random() - 0.5) * state.shakeIntensity * 2,
        (Math.random() - 0.5) * state.shakeIntensity * 2
      );
    }

    // Coliseum Floor
    if (isStudio) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(WALL_PAD, WALL_PAD, W - WALL_PAD * 2, H - WALL_PAD * 2);
    } else {
      const floorGrad = ctx.createRadialGradient(cx, cy, 35, cx, cy, W * 0.65);
      floorGrad.addColorStop(0, "#17243f");
      floorGrad.addColorStop(1, "#090f1d");
      ctx.fillStyle = floorGrad;
      ctx.fillRect(WALL_PAD, WALL_PAD, W - WALL_PAD * 2, H - WALL_PAD * 2);
    }

    ctx.strokeStyle = isStudio ? "rgba(15, 23, 42, 0.055)" : "rgba(148, 163, 184, 0.08)";
    ctx.lineWidth = 1;
    for (let x = WALL_PAD; x <= W - WALL_PAD; x += 44) {
      ctx.beginPath();
      ctx.moveTo(x, WALL_PAD);
      ctx.lineTo(x, H - WALL_PAD);
      ctx.stroke();
    }
    for (let y = WALL_PAD; y <= H - WALL_PAD; y += 44) {
      ctx.beginPath();
      ctx.moveTo(WALL_PAD, y);
      ctx.lineTo(W - WALL_PAD, y);
      ctx.stroke();
    }

    // Center Coliseum Markings
    ctx.strokeStyle = isStudio ? "rgba(15, 23, 42, 0.1)" : "rgba(56, 189, 248, 0.17)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 160, 0, TWO_PI);
    ctx.stroke();

    ctx.save();
    ctx.strokeStyle = isStudio ? "rgba(15, 23, 42, 0.12)" : "rgba(250, 204, 21, 0.24)";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 7]);
    ctx.beginPath();
    ctx.arc(cx, cy, 64, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();

    // Danger Ring / Crusher Hazard Overlay
    if (!state.mods.noRing && arenaId !== "crusher" && state.elapsed >= 12) {
      ctx.save();
      ctx.fillStyle = "rgba(244, 63, 94, 0.2)";
      ctx.beginPath();
      ctx.rect(WALL_PAD, WALL_PAD, W - WALL_PAD * 2, H - WALL_PAD * 2);
      ctx.arc(cx, cy, state.safeRadius, 0, TWO_PI, true);
      ctx.fill();

      ctx.strokeStyle = "#f43f5e";
      ctx.lineWidth = 3.5;
      ctx.shadowColor = "rgba(244, 63, 94, 0.8)";
      ctx.shadowBlur = isStudio ? 4 : 16;
      ctx.beginPath();
      ctx.arc(cx, cy, state.safeRadius, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    }

    if (arenaId === "crusher" && state.wallInset > WALL_PAD + 0.5) {
      ctx.save();
      ctx.fillStyle = "rgba(251, 146, 60, 0.18)";
      ctx.beginPath();
      ctx.rect(WALL_PAD, WALL_PAD, W - WALL_PAD * 2, H - WALL_PAD * 2);
      ctx.rect(state.wallInset, state.wallInset, W - state.wallInset * 2, H - state.wallInset * 2);
      ctx.fill("evenodd");
      ctx.restore();
    }

    // Bumpers / Pillars / Spinner
    for (const bmp of state.bumpers) {
      const accent = bmp.pillar ? "#eab308" : "#0284c7";
      ctx.save();
      ctx.beginPath();
      ctx.arc(bmp.x, bmp.y, bmp.r, 0, TWO_PI);
      ctx.fillStyle = bmp.flash > 0 ? "#fef9c3" : isStudio ? "#ffffff" : "#1e293b";
      ctx.shadowColor = accent;
      ctx.shadowBlur = isStudio ? 0 : bmp.flash > 0 ? 22 : 10;
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = bmp.flash > 0 ? (isStudio ? "#0f172a" : "#ffffff") : isStudio ? "#0f172a" : accent;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(bmp.x, bmp.y, bmp.r * 0.45, 0, TWO_PI);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.restore();
    }

    if (arenaId === "spinner") {
      const armLen = 104;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(state.spinnerAngle);
      ctx.strokeStyle = state.spinnerFlash > 0 ? (isStudio ? "#ef4444" : "#ffffff") : isStudio ? "#0f172a" : "#c084fc";
      ctx.shadowColor = "#c084fc";
      ctx.shadowBlur = isStudio ? 0 : state.spinnerFlash > 0 ? 24 : 12;
      ctx.lineWidth = 10;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-armLen, 0);
      ctx.lineTo(armLen, 0);
      ctx.moveTo(0, -armLen);
      ctx.lineTo(0, armLen);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, TWO_PI);
      ctx.fillStyle = isStudio ? "#ffffff" : "#0f172a";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = isStudio ? "#0f172a" : "#e9d5ff";
      ctx.stroke();
      ctx.restore();
    }

    // Loot Drops
    for (const lt of state.loots) {
      const r = 14 + Math.sin(lt.pulse) * 2;
      ctx.save();
      ctx.beginPath();
      ctx.arc(lt.x, lt.y, r, 0, TWO_PI);
      ctx.fillStyle = isStudio ? "#ffffff" : "#0f172a";
      ctx.shadowColor = lt.glow;
      ctx.shadowBlur = isStudio ? 4 : 18;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = lt.color;
      ctx.stroke();

      ctx.fillStyle = isStudio && lt.id === "overdrive" ? "#b45309" : lt.color;
      ctx.font = "900 13px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(lt.icon, lt.x, lt.y + 1);
      ctx.font = "800 9.5px 'Segoe UI', sans-serif";
      ctx.fillText(lt.label, lt.x, lt.y + r + 10);
      ctx.restore();
    }

    // Shockwaves & Arcs
    for (const sw of state.shockwaves) {
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = Math.max(0, sw.life / sw.maxLife);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, TWO_PI);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    for (const arc of state.arcs) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, arc.life / arc.maxLife);
      ctx.strokeStyle = "#fef08a";
      ctx.shadowColor = arc.color;
      ctx.shadowBlur = 14;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(arc.x1, arc.y1);
      ctx.lineTo((arc.x1 + arc.x2) * 0.5 + (Math.random() - 0.5) * 24, (arc.y1 + arc.y2) * 0.5 + (Math.random() - 0.5) * 24);
      ctx.lineTo(arc.x2, arc.y2);
      ctx.stroke();
      ctx.restore();
    }

    // Ice Blades & Wasps
    const shardAsset = ASSETS.shard;
    for (const p of state.projectiles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.vy, p.vx) + Math.PI / 4);
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 12;
      if (shardAsset && shardAsset.ready) {
        ctx.drawImage(shardAsset.el, -12, -12, 24, 24);
      } else {
        ctx.rotate(-Math.PI / 4);
        ctx.fillStyle = "#e0f2fe";
        ctx.beginPath();
        ctx.moveTo(11, 0);
        ctx.lineTo(-7, -4.5);
        ctx.lineTo(-4, 0);
        ctx.lineTo(-7, 4.5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    const beeAsset = ASSETS.bee;
    for (const w of state.wasps) {
      ctx.save();
      ctx.translate(w.x, w.y);
      ctx.rotate(Math.atan2(w.vy, w.vx));
      ctx.shadowColor = w.color;
      ctx.shadowBlur = 10;
      if (beeAsset && beeAsset.ready) {
        ctx.drawImage(beeAsset.el, -11, -11, 22, 22);
      } else {
        ctx.fillStyle = w.color;
        ctx.beginPath();
        ctx.moveTo(9, 0);
        ctx.lineTo(-5, -5);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-5, 5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Fighting Balls
    for (const b of state.balls) {
      if (!b.alive) continue;

      for (let i = 0; i < b.bodyTrail.length; i++) {
        const pt = b.bodyTrail[i];
        ctx.fillStyle = isAdrenaline(b) ? "#ff4d6d" : b.color;
        ctx.globalAlpha = ((i + 1) / b.bodyTrail.length) * 0.22;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, b.radius * ((i + 1) / b.bodyTrail.length) * 0.82, 0, TWO_PI);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (isAdrenaline(b)) {
        ctx.save();
        ctx.strokeStyle = "#ff4d6d";
        ctx.lineWidth = 3;
        ctx.globalAlpha = 0.65 + Math.sin(performance.now() * 0.025) * 0.3;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius + 11, 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }

      // Status effect auras: Overdrive, Chill, Poison
      if (b.overdriveTimer > 0) {
        ctx.save();
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 5]);
        ctx.lineDashOffset = -performance.now() * 0.04;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius + 13, 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }
      if (b.chillTimer > 0) {
        ctx.save();
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2.5;
        ctx.setLineDash([4, 6]);
        ctx.lineDashOffset = performance.now() * 0.02;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius + 9.5, 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }
      if (b.poisonStacks > 0) {
        ctx.save();
        const pAngBase = performance.now() * 0.004;
        for (let s = 0; s < b.poisonStacks; s++) {
          const ang = pAngBase + (s * TWO_PI) / b.poisonStacks;
          ctx.fillStyle = "#4ade80";
          ctx.shadowColor = "#4ade80";
          ctx.shadowBlur = 8;
          ctx.beginPath();
          ctx.arc(b.x + Math.cos(ang) * (b.radius + 10), b.y + Math.sin(ang) * (b.radius + 10), 3.3, 0, TWO_PI);
          ctx.fill();
        }
        ctx.restore();
      }

      // Physical scaling FX: Orbiting Frost crystal pips + Expanding Aegis barrier arc
      if (b.frostCount > 0) {
        ctx.save();
        const fAngBase = -performance.now() * 0.003;
        for (let s = 0; s < b.frostCount; s++) {
          const ang = fAngBase + (s * TWO_PI) / b.frostCount;
          const fx = b.x + Math.cos(ang) * (b.radius + 11.5);
          const fy = b.y + Math.sin(ang) * (b.radius + 11.5);
          ctx.fillStyle = isStudio ? "#0284c7" : "#bae6fd";
          ctx.beginPath();
          ctx.arc(fx, fy, 2.7, 0, TWO_PI);
          ctx.fill();
        }
        ctx.restore();
      }
      if (b.shield > 0) {
        const arcSpan = clamp(0.75 + (b.aegisShieldGain - 4) * 0.25 + b.shield * 0.032, 0.75, Math.PI * 1.45);
        ctx.save();
        ctx.strokeStyle = isStudio ? "#0284c7" : "#38bdf8";
        ctx.lineWidth = clamp(4 + (b.aegisShieldGain - 4) * 0.9, 4, 8);
        ctx.lineCap = "round";
        ctx.shadowColor = "rgba(56, 189, 248, 0.7)";
        ctx.shadowBlur = isStudio ? 4 : 14;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius + 9, b.angle - arcSpan / 2, b.angle + arcSpan / 2);
        ctx.stroke();
        ctx.restore();
      }
      if (state.drag.uid === b.uid) {
        ctx.save();
        ctx.strokeStyle = isStudio ? "#0f172a" : "#38bdf8";
        ctx.lineWidth = 2.2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius + 12, 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }

      drawWeapon(b);

      ctx.save();
      if (b.squash > 0.01) {
        ctx.translate(b.x, b.y);
        ctx.rotate(b.squashAng);
        ctx.scale(1 - b.squash * 0.35, 1 + b.squash * 0.35);
        ctx.rotate(-b.squashAng);
        ctx.translate(-b.x, -b.y);
      }
      const grad = ctx.createRadialGradient(
        b.x - b.radius * 0.32,
        b.y - b.radius * 0.32,
        b.radius * 0.12,
        b.x,
        b.y,
        b.radius
      );
      if (b.flashTimer > 0) {
        grad.addColorStop(0, "#ffffff");
        grad.addColorStop(1, "#f1f5f9");
      } else {
        grad.addColorStop(0, "#ffffff");
        grad.addColorStop(0.28, b.color);
        grad.addColorStop(1, b.color);
      }

      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, TWO_PI);
      ctx.fillStyle = isStudio && b.flashTimer <= 0 ? b.color : grad;
      ctx.shadowColor = isAdrenaline(b) ? "#ef4444" : b.glow;
      ctx.shadowBlur = isStudio ? 0 : isAdrenaline(b) || b.overdriveTimer > 0 ? 28 : 18;
      ctx.fill();
      ctx.lineWidth = isStudio ? 3.2 : 3;
      ctx.strokeStyle = isStudio
        ? isAdrenaline(b)
          ? "#ef4444"
          : "#0f172a"
        : b.shield > 0
        ? "#38bdf8"
        : isAdrenaline(b)
        ? "#fde047"
        : "#ffffff";
      ctx.stroke();

      // Inner armored core ring
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius * 0.7, 0, TWO_PI);
      ctx.strokeStyle = b.chillTimer > 0 ? "rgba(56, 189, 248, 0.55)" : isStudio ? "rgba(15, 23, 42, 0.25)" : "rgba(15, 23, 42, 0.32)";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      // Stolen skill pips along bottom rim
      if (b.powers.length > 1) {
        const stolen = b.powers.slice(1);
        const startX = b.x - ((stolen.length - 1) * 9) / 2;
        stolen.forEach((pid, idx) => {
          const def = FIGHTER_BY_ID[pid];
          if (!def) return;
          ctx.save();
          ctx.fillStyle = def.color;
          ctx.strokeStyle = "#060913";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(startX + idx * 9, b.y + b.radius - 2, 3.6, 0, TWO_PI);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        });
      }

      // Circular HP Arc
      const hpRatio = clamp(b.hp / b.maxHp, 0, 1);
      const arcR = b.radius + 6;
      ctx.strokeStyle = isStudio ? "rgba(15, 23, 42, 0.14)" : "rgba(15, 23, 42, 0.92)";
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(b.x, b.y, arcR, 0, TWO_PI);
      ctx.stroke();

      ctx.strokeStyle = hpRatio > 0.32 ? b.color : "#ef4444";
      ctx.lineWidth = 4.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(b.x, b.y, arcR, -Math.PI / 2, -Math.PI / 2 + hpRatio * TWO_PI);
      ctx.stroke();

      // Label above ball
      ctx.font = "800 11px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = isStudio
        ? isAdrenaline(b)
          ? "#dc2626"
          : "#0f172a"
        : isAdrenaline(b)
        ? "#fde047"
        : "rgba(248, 250, 252, 0.94)";
      const tag = isAdrenaline(b) ? `${b.name} 1.75×` : b.name;
      ctx.fillText(tag, b.x, b.y - b.radius - 13);

      // HUGE BOLD HP inside ball
      ctx.font = `900 ${b.radius <= 28 ? 15 : 18}px 'Segoe UI', sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 3.8;
      ctx.strokeStyle = "rgba(6, 9, 19, 0.92)";
      ctx.strokeText(Math.ceil(b.hp), b.x, b.y + 1);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(Math.ceil(b.hp), b.x, b.y + 1);
    }

    // Crumble Fracture Cracks & Shattered Ball Pie-Slice Shards
    for (const cr of state.shatterCracks) {
      const t = 1 - clamp(cr.life / cr.maxLife, 0, 1);
      const alpha = clamp(cr.life / cr.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = "#ffffff";
      ctx.shadowColor = cr.color;
      ctx.shadowBlur = isStudio ? 4 : 16;
      ctx.lineWidth = 3 * (1 - t * 0.5);
      ctx.beginPath();
      const spreadR = cr.r * (1 + t * 0.9);
      for (let i = 0; i < cr.count; i++) {
        const ang = cr.baseRot + (i * TWO_PI) / cr.count;
        ctx.moveTo(cr.x + Math.cos(ang) * (cr.r * 0.15), cr.y + Math.sin(ang) * (cr.r * 0.15));
        ctx.lineTo(cr.x + Math.cos(ang) * spreadR, cr.y + Math.sin(ang) * spreadR);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cr.x, cr.y, cr.r * (1 - t * 0.15), 0, TWO_PI);
      ctx.strokeStyle = cr.color;
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.restore();
    }

    for (const sh of state.shatterShards) {
      const lifeRatio = clamp(sh.life / sh.maxLife, 0, 1);
      const alpha = clamp(lifeRatio * 1.4, 0, 1);
      const scale = 0.45 + 0.55 * lifeRatio;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(sh.x, sh.y);
      ctx.rotate(sh.rot);
      ctx.scale(scale, scale);
      ctx.fillStyle = sh.color;
      ctx.strokeStyle = isStudio ? "#0f172a" : sh.stroke;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sh.pts[0].x, sh.pts[0].y);
      for (let k = 1; k < sh.pts.length; k++) ctx.lineTo(sh.pts[k].x, sh.pts[k].y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Particles & Floating Texts
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, TWO_PI);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const t of state.texts) {
      ctx.globalAlpha = Math.max(0, t.life / t.maxLife);
      ctx.font = `900 ${Math.round(14 * t.scale)}px 'Segoe UI', sans-serif`;
      ctx.textAlign = "center";
      ctx.lineWidth = 3.2;
      const isPlainWhite = t.color === "#ffffff";
      ctx.strokeStyle = isStudio && isPlainWhite ? "rgba(255, 255, 255, 0.95)" : "rgba(6, 9, 19, 0.92)";
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = isStudio && isPlainWhite ? "#0f172a" : t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;

    // Thick Glowing Outer Wall (reflects Crusher inset!) + Corner Brackets
    const pad = state.wallInset;
    if (isStudio) {
      ctx.strokeStyle =
        state.wallFlash > 0 ? "#0284c7" : arenaId === "crusher" && pad > WALL_PAD + 1 ? "#ef4444" : "#0f172a";
    } else {
      const wallGrad = ctx.createLinearGradient(0, 0, W, H);
      wallGrad.addColorStop(0, state.wallFlash > 0 ? "#ffffff" : arenaId === "crusher" && pad > WALL_PAD + 1 ? "#fb923c" : "#38bdf8");
      wallGrad.addColorStop(0.5, arenaId === "crusher" && pad > WALL_PAD + 1 ? "#f43f5e" : "#818cf8");
      wallGrad.addColorStop(1, state.wallFlash > 0 ? "#ffffff" : "#f43f5e");
      ctx.strokeStyle = wallGrad;
    }
    ctx.lineWidth = 5;
    ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);

    const cLen = 28;
    ctx.strokeStyle = isStudio ? "#0f172a" : "#ffffff";
    ctx.lineWidth = 3.5;
    const corners = [
      [pad, pad, 1, 1],
      [W - pad, pad, -1, 1],
      [pad, H - pad, 1, -1],
      [W - pad, H - pad, -1, -1],
    ];
    ctx.beginPath();
    corners.forEach(([x, y, dx, dy]) => {
      ctx.moveTo(x + dx * cLen, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + dy * cLen);
    });
    ctx.stroke();

    ctx.restore();

    // Smooth easeOutBack In-Arena WON! Celebration Slam (unscaled screen coordinates)
    if (state.koPending && state.wonSplash && state.wonSplash.elapsed >= state.wonSplash.delay) {
      const sp = state.wonSplash;
      const t = clamp((sp.elapsed - sp.delay) / 0.42, 0, 1);
      const c1 = 1.70158;
      const c3 = c1 + 1;
      const easeOutBack = t <= 0 ? 0 : t >= 1 ? 1 : 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
      const scale = 0.72 + 0.28 * easeOutBack;
      const fadeOut = clamp(state.koTimer / 0.24, 0, 1);
      const alpha = clamp(t * 2.6, 0, 1) * fadeOut;

      ctx.save();
      if (typeof ctx.setTransform === "function") {
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      }
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);

      const boxW = Math.min(440, W - 52);
      const boxH = 92;
      ctx.fillStyle = isStudio ? "rgba(15, 23, 42, 0.94)" : "rgba(6, 9, 19, 0.93)";
      ctx.shadowColor = sp.color;
      ctx.shadowBlur = 30;
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") {
        ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, 16);
      } else {
        ctx.rect(-boxW / 2, -boxH / 2, boxW, boxH);
      }
      ctx.fill();

      // Subtle animated metallic gleam sweep across banner
      const gleamProg = clamp((sp.elapsed - sp.delay) / 0.95, 0, 1);
      if (gleamProg > 0 && gleamProg < 1) {
        ctx.save();
        ctx.clip();
        const gx = -boxW * 0.65 + gleamProg * boxW * 1.3;
        const sheen = ctx.createLinearGradient(gx - 45, 0, gx + 45, 0);
        sheen.addColorStop(0, "rgba(255,255,255,0)");
        sheen.addColorStop(0.5, "rgba(255,255,255,0.2)");
        sheen.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = sheen;
        ctx.fillRect(-boxW / 2, -boxH / 2, boxW, boxH);
        ctx.restore();
      }

      ctx.lineWidth = 3;
      ctx.strokeStyle = sp.color;
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#fde047";
      ctx.font = "900 12px 'Segoe UI', sans-serif";
      ctx.fillText(sp.eyebrow, 0, -21);
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 28px 'Segoe UI', sans-serif";
      ctx.fillText(sp.title, 0, 11);
      ctx.restore();
    }
  }

  // --- HUD ---
  function buildCupBracket() {
    if (!ui.cupBracketBar) return;
    const isCup = state.mode === "cup";
    ui.cupBracketBar.classList.toggle("hidden", !isCup);
    if (!isCup) return;

    const c = state.cup;
    const f = (idx) => FIGHTERS[idx] || FIGHTERS[0];
    const sf1A = f(c.lineup[0]);
    const sf1B = f(c.lineup[1]);
    const sf2A = f(c.lineup[2]);
    const sf2B = f(c.lineup[3]);
    const finA = c.sf1Winner !== null ? f(c.sf1Winner).name : "?";
    const finB = c.sf2Winner !== null ? f(c.sf2Winner).name : "?";

    ui.cupBracketBar.innerHTML = `
      <div class="cup-match ${c.round === 0 ? "active" : c.sf1Winner !== null ? "done" : ""}">
        <small>SEMIFINAL 1 ${c.sf1Winner !== null ? `• ${f(c.sf1Winner).name} ✓` : ""}</small>
        <span>${sf1A.name} vs ${sf1B.name}</span>
      </div>
      <div class="cup-match ${c.round === 1 ? "active" : c.sf2Winner !== null ? "done" : ""}">
        <small>SEMIFINAL 2 ${c.sf2Winner !== null ? `• ${f(c.sf2Winner).name} ✓` : ""}</small>
        <span>${sf2A.name} vs ${sf2B.name}</span>
      </div>
      <div class="cup-match ${c.round === 2 ? "active" : c.finalWinner !== null ? "done" : ""}">
        <small>GRAND FINAL ${c.finalWinner !== null ? `• 🏆 ${f(c.finalWinner).name}` : ""}</small>
        <span>${finA} vs ${finB}</span>
      </div>
    `;
  }

  function buildDuelPicker() {
    if (!ui.duelPickerBar || !ui.duelP1Pills || !ui.duelP2Pills) return;
    const isDuel = state.mode === "1v1";
    ui.duelPickerBar.classList.toggle("hidden", !isDuel);
    if (!isDuel) return;

    const renderSlotPills = (container, slotIdx) => {
      container.innerHTML = "";
      FIGHTERS.forEach((f, fIdx) => {
        const btn = document.createElement("button");
        btn.className = `duel-pill ${state.duelPair[slotIdx] === fIdx ? "active" : ""}`;
        btn.style.setProperty("--p-color", f.color);
        btn.textContent = f.name;
        btn.addEventListener("click", () => {
          state.duelPair[slotIdx] = fIdx;
          resetMatch(false);
        });
        container.appendChild(btn);
      });
    };

    renderSlotPills(ui.duelP1Pills, 0);
    renderSlotPills(ui.duelP2Pills, 1);
  }

  function buildBossPicker() {
    if (!ui.bossPickerBar || !ui.bossPills) return;
    const isBoss = state.mode === "boss";
    ui.bossPickerBar.classList.toggle("hidden", !isBoss);
    if (!isBoss) return;

    ui.bossPills.innerHTML = "";
    FIGHTERS.forEach((f, fIdx) => {
      const btn = document.createElement("button");
      btn.className = `duel-pill ${state.bossIdx === fIdx ? "active" : ""}`;
      btn.style.setProperty("--p-color", f.color);
      btn.textContent = f.name;
      btn.addEventListener("click", () => {
        state.bossIdx = fIdx;
        resetMatch(false);
      });
      ui.bossPills.appendChild(btn);
    });
  }

  function buildSandboxBar() {
    if (!ui.sandboxBar) return;
    const isSb = state.mode === "sandbox";
    ui.sandboxBar.classList.toggle("hidden", !isSb);
    if (!isSb) return;

    if (ui.sbAddPills) {
      ui.sbAddPills.innerHTML = "";
      FIGHTERS.forEach((f, fIdx) => {
        const btn = document.createElement("button");
        btn.className = "duel-pill";
        btn.type = "button";
        btn.style.setProperty("--p-color", f.color);
        btn.style.color = f.color;
        btn.textContent = `+ ${f.name}`;
        btn.addEventListener("click", () => {
          if (state.sandbox.slots.length >= 10) return;
          state.sandbox.slots.push({ fighterIdx: fIdx, team: "FFA" });
          resetMatch(false);
        });
        ui.sbAddPills.appendChild(btn);
      });
    }

    if (ui.sbSlots) {
      ui.sbSlots.innerHTML = "";
      state.sandbox.slots.forEach((slotObj, idx) => {
        const f = FIGHTERS[slotObj.fighterIdx] || FIGHTERS[0];
        const chip = document.createElement("div");
        chip.className = "sb-slot-chip";
        chip.style.setProperty("--s-color", f.color);
        const nameSpan = document.createElement("span");
        nameSpan.textContent = f.name;
        const teamBtn = document.createElement("button");
        teamBtn.type = "button";
        teamBtn.className = `sb-team-btn ${slotObj.team === "A" ? "team-a" : slotObj.team === "B" ? "team-b" : ""}`;
        teamBtn.textContent = slotObj.team === "A" ? "TEAM A" : slotObj.team === "B" ? "TEAM B" : "FFA";
        teamBtn.title = "Click to cycle FFA / Team A / Team B";
        teamBtn.addEventListener("click", () => {
          slotObj.team = slotObj.team === "FFA" ? "A" : slotObj.team === "A" ? "B" : "FFA";
          resetMatch(false);
        });
        const remBtn = document.createElement("button");
        remBtn.type = "button";
        remBtn.className = "sb-rem-btn";
        remBtn.textContent = "×";
        remBtn.disabled = state.sandbox.slots.length <= 2;
        remBtn.addEventListener("click", () => {
          if (state.sandbox.slots.length <= 2) return;
          state.sandbox.slots.splice(idx, 1);
          resetMatch(false);
        });
        chip.appendChild(nameSpan);
        chip.appendChild(teamBtn);
        chip.appendChild(remBtn);
        ui.sbSlots.appendChild(chip);
      });
    }

    if (ui.sbHpVal) ui.sbHpVal.textContent = `${state.sandbox.hpPct}%`;
    if (ui.sbSpdVal) ui.sbSpdVal.textContent = `${state.sandbox.speedPct}%`;
    if (ui.sbDmgVal) ui.sbDmgVal.textContent = `${state.sandbox.dmgPct}%`;
    if (ui.sbHpRange) ui.sbHpRange.value = String(state.sandbox.hpPct);
    if (ui.sbSpdRange) ui.sbSpdRange.value = String(state.sandbox.speedPct);
    if (ui.sbDmgRange) ui.sbDmgRange.value = String(state.sandbox.dmgPct);
  }

  function buildReadyRoster(lineup) {
    ui.readyRoster.innerHTML = "";
    const isSix = lineup.length >= 5;
    ui.readyRoster.classList.toggle("six-roster", isSix);
    if (ui.introVsBadge) {
      ui.introVsBadge.classList.toggle("hidden", isSix || state.mode === "boss" || state.mode === "sandbox");
    }
    if (ui.readyTitle) {
      if (state.mode === "cup") {
        const rName = state.cup.round === 0 ? "Semifinal 1" : state.cup.round === 1 ? "Semifinal 2" : "Grand Final";
        ui.readyTitle.textContent = `Coliseum Cup • ${rName}`;
      } else if (state.mode === "boss") {
        ui.readyTitle.textContent = "Boss Raid • 1 Giga Boss vs 3 Challengers";
      } else if (state.mode === "sandbox") {
        ui.readyTitle.textContent = `Sandbox Studio • ${lineup.length} Fighters`;
      } else {
        ui.readyTitle.textContent = "Choose Arena & Your Pick";
      }
    }

    lineup.forEach((entry, idx) => {
      const d = entry.def;
      const isBoss = Boolean(entry.isBoss);
      const hpShow = Math.max(10, Math.round((isBoss ? d.maxHp * 2.25 : d.maxHp) * (entry.hpMul || 1)));
      const sbTag = entry.sbTeam === "A" ? " [A]" : entry.sbTeam === "B" ? " [B]" : "";
      const picked = state.pickedSlot === idx;
      const item = document.createElement("div");
      item.className = `roster-item ${picked ? "picked" : ""}`;
      item.style.setProperty("--r-color", d.color);
      item.style.setProperty("--r-glow", d.glow);
      item.innerHTML = `
        <div class="roster-head">
          <div class="roster-id">
            <div class="roster-item-icon" style="border-color:${d.color}"><img src="${d.asset}" class="weapon-thumb" alt="${d.weaponName}" /></div>
            <div>
              <strong style="color:${d.color}">${isBoss ? "👑 " : ""}${d.name}${sbTag}</strong>
              <small>${d.weaponName} • ${d.skillName}</small>
            </div>
          </div>
          <span class="roster-hp">${hpShow} HP</span>
        </div>
        <div class="roster-skill">${d.skillDesc}</div>
        <div class="roster-foot">
          <span class="roster-scale" style="background:${d.color}">${d.scaleRule}</span>
          <span class="roster-pick-tag">${picked ? "★ YOUR PICK" : "☆ Pick"}</span>
        </div>
      `;
      item.addEventListener("click", () => {
        state.pickedSlot = state.pickedSlot === idx ? null : idx;
        buildReadyRoster(lineup);
        updateHud();
      });
      ui.readyRoster.appendChild(item);
    });
  }

  function renderHistoryPanel() {
    if (!ui.historySummary || !ui.historyList) return;
    const acc =
      persistentStats.predictTotal > 0
        ? Math.round((persistentStats.predictWins / persistentStats.predictTotal) * 100)
        : 0;
    ui.historySummary.innerHTML = `
      <span>🏆 ${persistentStats.totalMatches} Matches</span>
      <span>🎯 Picks: ${persistentStats.predictWins}/${persistentStats.predictTotal} (${acc}%)</span>
      <span>🔥 Best Streak: ${persistentStats.bestStreak}</span>
    `;

    const hist = persistentStats.history || [];
    if (hist.length === 0) {
      ui.historyList.innerHTML = `<div class="hist-empty">No match history yet. Start your first battle!</div>`;
      return;
    }
    ui.historyList.innerHTML = hist
      .map((h) => {
        const predTag = h.predWin === true ? "🎯✓" : h.predWin === false ? "💔" : "";
        return `
          <div class="hist-row" style="--h-color:${h.color}">
            <span><strong style="color:${h.color}">${h.winner}</strong> <small style="color:#94a3b8">(${h.mode} · ${h.arena})</small></span>
            <span>${predTag} ${h.time}</span>
          </div>
        `;
      })
      .join("");
  }

  function getBallScaleText(b) {
    if (b.id === "frost") return `❄ ${Math.max(1, b.frostCount)}/5`;
    if (b.id === "inferno") return `🔥 +${b.infernoBonusDmg} DMG`;
    if (b.id === "tesla") return `⚡ ${b.speedScale.toFixed(2)}×`;
    if (b.id === "plague") return `☠ ${Math.max(1, b.waspBurst)}/2`;
    if (b.id === "valkyrie") return `⟫ ${b.valkyrieStacks}/5`;
    if (b.id === "aegis") return `🛡 +${b.aegisShieldGain}/hit`;
    return "";
  }

  function buildFighterCards() {
    ui.fighterCards.innerHTML = "";
    ui.fighterCards.classList.toggle("six-grid", state.balls.length === 5 || state.balls.length === 6);
    ui.fighterCards.classList.toggle("many-grid", state.balls.length >= 7);
    state.hudNodes = {};
    state.balls.forEach((b) => {
      const card = document.createElement("div");
      card.className = `f-card ${state.pickedSlot === b.slot ? "picked" : ""} ${b.isBoss ? "is-boss" : ""}`;
      card.style.setProperty("--f-color", b.color);
      card.innerHTML = `
        <div class="f-card-head">
          <div class="f-identity">
            <div class="f-emblem" style="border-color:${b.color}"><img src="${b.def.asset}" class="weapon-thumb" alt="${b.def.weaponName}" /></div>
            <div>
              <div class="f-name" style="color:${b.color}">${b.name}<span class="f-pick-badge"></span></div>
              <div class="f-weapon">${b.def.weaponName}</div>
            </div>
          </div>
          <div class="f-hp-readout">
            <div class="f-hp-big">${b.hp}</div>
            <div class="f-hp-max">/ ${b.maxHp} HP</div>
          </div>
        </div>
        <div class="f-hp-track">
          <div class="f-hp-trail" style="width:100%"></div>
          <div class="f-hp-fill" style="width:100%;background:${b.color}"></div>
        </div>
        <div class="f-card-foot">
          <div class="f-foot-left">
            <span class="f-dmg">⚔ DMG: 0</span>
            <span class="f-scale-mini">${getBallScaleText(b)}</span>
          </div>
          <span class="f-buff-pill">0 HITS</span>
        </div>
      `;
      ui.fighterCards.appendChild(card);
      state.hudNodes[b.uid] = {
        card,
        pickBadge: card.querySelector(".f-pick-badge"),
        weapon: card.querySelector(".f-weapon"),
        hpBig: card.querySelector(".f-hp-big"),
        trail: card.querySelector(".f-hp-trail"),
        fill: card.querySelector(".f-hp-fill"),
        dmg: card.querySelector(".f-dmg"),
        scaleMini: card.querySelector(".f-scale-mini"),
        buff: card.querySelector(".f-buff-pill"),
      };
    });

    // Pre-build persistent tug-of-war segments so CSS width transitions run smoothly without DOM thrashing
    ui.hpTugBar.innerHTML = "";
    state.tugNodes = [];
    const hasSbTeams =
      state.mode === "sandbox" &&
      state.balls.some((b) => b.team === "team_a") &&
      state.balls.some((b) => b.team === "team_b");
    const segDefs =
      state.mode === "boss"
        ? [
            { key: "boss", color: state.balls.find((b) => b.team === "boss")?.color || "#f43f5e", label: "BOSS" },
            { key: "challengers", color: "#38bdf8", label: "TEAM" },
          ]
        : hasSbTeams
        ? [
            { key: "team_a", color: "#38bdf8", label: "TEAM A" },
            { key: "ffa", color: "#a855f7", label: "FFA" },
            { key: "team_b", color: "#f43f5e", label: "TEAM B" },
          ]
        : state.balls.map((b) => ({ key: b.uid, color: b.color, label: "" }));

    segDefs.forEach((def) => {
      const seg = document.createElement("div");
      seg.className = "tug-seg";
      seg.style.background = def.color;
      ui.hpTugBar.appendChild(seg);
      state.tugNodes.push({ el: seg, key: def.key, label: def.label, mode: state.mode, hasSbTeams });
    });
  }

  function updateHud() {
    let totalAliveHp = 0;
    let topBall = null;
    state.balls.forEach((b) => {
      if (b.alive) {
        totalAliveHp += b.hp;
        if (!topBall || b.hp > topBall.hp) topBall = b;
      }
    });

    if (state.running && !state.koPending && state.elapsed >= 3.0 && topBall) {
      if (state.hpLeaderUid && state.hpLeaderUid !== topBall.uid) {
        state.momentumTimer = 2.0;
        if (ui.momentumPill) {
          ui.momentumPill.textContent = `⚡ LEAD: ${topBall.name}`;
          ui.momentumPill.classList.remove("hidden");
        }
      }
      state.hpLeaderUid = topBall.uid;
    }

    const hasSbTeams =
      state.mode === "sandbox" &&
      state.balls.some((b) => b.team === "team_a") &&
      state.balls.some((b) => b.team === "team_b");

    if (ui.tugLabel) {
      ui.tugLabel.textContent = state.mode === "boss" ? "BOSS VS TEAM" : hasSbTeams ? "TEAM A VS TEAM B" : "HP DOMINANCE";
    }

    const hpByKey = {};
    if (state.mode === "boss") {
      hpByKey.boss = state.balls.filter((b) => b.alive && b.team === "boss").reduce((s, b) => s + b.hp, 0);
      hpByKey.challengers = state.balls.filter((b) => b.alive && b.team === "challengers").reduce((s, b) => s + b.hp, 0);
    } else if (hasSbTeams) {
      hpByKey.team_a = state.balls.filter((b) => b.alive && b.team === "team_a").reduce((s, b) => s + b.hp, 0);
      hpByKey.ffa = state.balls.filter((b) => b.alive && b.team !== "team_a" && b.team !== "team_b").reduce((s, b) => s + b.hp, 0);
      hpByKey.team_b = state.balls.filter((b) => b.alive && b.team === "team_b").reduce((s, b) => s + b.hp, 0);
    } else {
      state.balls.forEach((b) => {
        hpByKey[b.uid] = b.alive ? b.hp : 0;
      });
    }

    for (const node of state.tugNodes) {
      const segHp = hpByKey[node.key] || 0;
      const share = totalAliveHp > 0 && segHp > 0 ? (segHp / totalAliveHp) * 100 : 0;
      node.el.classList.toggle("is-empty", share <= 0);
      node.el.style.width = `${share}%`;
      if (node.label) {
        node.el.textContent = share >= 12 ? `${node.label} ${Math.round(share)}%` : "";
      } else {
        node.el.textContent = share >= 11 ? `${Math.round(share)}%` : "";
      }
    }

    state.balls.forEach((b) => {
      const n = state.hudNodes[b.uid];
      const pct = clamp((b.hp / b.maxHp) * 100, 0, 100);
      const adren = isAdrenaline(b);
      const isPicked = state.pickedSlot === b.slot;
      if (n) {
        n.card.classList.toggle("dead", !b.alive);
        n.card.classList.toggle("adrenaline", adren);
        n.card.classList.toggle("picked", isPicked);
        if (n.pickBadge) n.pickBadge.textContent = isPicked ? " ★" : "";
        n.hpBig.textContent = b.alive ? Math.ceil(b.hp) : "KO";
        n.fill.style.width = `${pct}%`;
        n.trail.style.width = `${pct}%`;
        n.dmg.textContent = `⚔ DMG: ${Math.round(b.damageDealt)}`;
        if (n.scaleMini) n.scaleMini.textContent = getBallScaleText(b);
        n.weapon.textContent =
          b.powers.length > 1 ? b.powers.map((p) => p.toUpperCase()).join(" + ") : b.def.weaponName;

        n.buff.className = `f-buff-pill ${adren ? "rage" : ""}`;
        if (!b.alive) n.buff.textContent = "KO";
        else if (adren) n.buff.textContent = "🔥 1.75× RAGE";
        else if (b.overdriveTimer > 0) n.buff.textContent = "⚡ OVERDRIVE";
        else if (b.shield > 0) n.buff.textContent = `🛡 +${Math.ceil(b.shield)}`;
        else n.buff.textContent = `${b.hitsLanded} HITS`;
      }
    });
  }

  function formatTime(sec) {
    const s = Math.floor(sec);
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  }

  let hudTimer = 0;
  function loop(now) {
    const rawDt = Math.min(0.05, (now - state.lastFrame) / 1000);
    state.lastFrame = now;

    if (state.running && !state.paused && !state.finished) {
      if (state.koPending) {
        state.koTimer -= rawDt;
        const koProg = 1 - clamp(state.koTimer / (state.koDuration || 2.05), 0, 1);
        const slowScale = 0.16 + 0.44 * koProg * koProg;
        const slowDt = rawDt * state.simSpeed * slowScale;
        stepSlowMoGlide(slowDt);
        updateVisuals(slowDt, rawDt);
        if (state.wonSplash) {
          state.wonSplash.elapsed += rawDt;
          if (state.wonSplash.elapsed >= state.wonSplash.delay && !state.wonSplash.burstDone) {
            state.wonSplash.burstDone = true;
            sound.playVictory();
            const surv = state.balls.find((b) => b.alive);
            if (surv) {
              spawnParticles(surv.x, surv.y, "#fde047", 28, 320);
              spawnParticles(surv.x, surv.y, surv.color, 24, 280);
              state.shockwaves.push({
                x: surv.x,
                y: surv.y,
                r: surv.radius,
                maxR: 165,
                color: "#fde047",
                life: 0.55,
                maxLife: 0.55,
              });
            }
          }
        }
        if (state.koTimer <= 0) {
          finalizeVictory();
        }
      } else {
        const dt = rawDt * state.simSpeed;
        if (state.hitStop > 0) {
          state.hitStop -= rawDt;
        } else {
          state.elapsed += dt;
          ui.matchTimer.textContent = formatTime(state.elapsed);
          const substeps = 3;
          for (let s = 0; s < substeps; s++) {
            stepPhysics(dt / substeps);
            if (state.koPending || state.finished) break;
          }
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

    render();
    requestAnimationFrame(loop);
  }

  // --- Controls ---
  function startMatch() {
    sound.unlock();
    ui.readyOverlay.classList.add("hidden");
    if (!state.running && !state.finished && state.customPlaced) {
      state.running = true;
      state.paused = false;
      state.customPlaced = false;
      syncButtons();
    } else if (state.finished || !state.running) {
      resetMatch(true, state.mode === "cup" && state.cup.round > 0);
    } else {
      state.paused = false;
      syncButtons();
    }
  }

  function cycleArenaMode() {
    state.arenaModeIdx = (state.arenaModeIdx + 1) % ARENA_MODES.length;
    const mode = getActiveArenaMode();
    if (ui.btnArena) {
      ui.btnArena.textContent = mode.label;
      ui.btnArena.classList.toggle("active", mode.id !== "open");
    }
    if (!state.running && !state.finished) {
      resetMatch(false, state.mode === "cup");
    }
  }

  function toggleClipMode() {
    state.clipMode = !state.clipMode;
    if (typeof document !== "undefined" && document.body && document.body.classList) {
      document.body.classList.toggle("clip-mode", state.clipMode);
    }
    if (ui.btnClip) ui.btnClip.classList.toggle("active", state.clipMode);
  }

  function toggleCleanHud() {
    state.cleanHud = !state.cleanHud;
    if (typeof document !== "undefined" && document.body && document.body.classList) {
      document.body.classList.toggle("clean-hud", state.cleanHud);
    }
    if (ui.btnClean) ui.btnClean.classList.toggle("active", state.cleanHud);
    if (ui.btnShowUi) ui.btnShowUi.classList.toggle("hidden", !state.cleanHud);
  }

  function setStudioTheme(on) {
    state.mods.studio = Boolean(on);
    if (typeof document !== "undefined" && document.body && document.body.classList) {
      document.body.classList.toggle("studio-theme", state.mods.studio);
    }
    if (ui.modStudio) ui.modStudio.classList.toggle("active", state.mods.studio);
  }

  function switchIntroTab(tab) {
    if (!ui.introTabGroup || !ui.introRosterView || !ui.introHistoryView) return;
    ui.introTabGroup.querySelectorAll(".seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === tab);
    });
    const showHist = tab === "history";
    ui.introRosterView.classList.toggle("hidden", showHist);
    ui.introHistoryView.classList.toggle("hidden", !showHist);
    if (showHist) renderHistoryPanel();
  }

  function setSpeedByValue(val) {
    state.simSpeed = val;
    ui.speedGroup.querySelectorAll(".seg-btn").forEach((b) => {
      b.classList.toggle("active", parseFloat(b.dataset.speed) === val);
    });
  }

  ui.btnStart.addEventListener("click", startMatch);
  ui.btnOverlayStart.addEventListener("click", startMatch);
  ui.btnRematch.addEventListener("click", () => {
    sound.unlock();
    resetMatch(true, false);
  });
  if (ui.btnCupNext) {
    ui.btnCupNext.addEventListener("click", () => {
      sound.unlock();
      state.cup.round = Math.min(2, state.cup.round + 1);
      resetMatch(true, true);
    });
  }
  ui.btnCloseWin.addEventListener("click", () => ui.winnerOverlay.classList.add("hidden"));
  ui.btnPause.addEventListener("click", () => {
    state.paused = !state.paused;
    syncButtons();
  });
  ui.btnReset.addEventListener("click", () => resetMatch(false, false));

  if (ui.btnArena) {
    ui.btnArena.addEventListener("click", cycleArenaMode);
  }

  if (ui.btnMods && ui.modsBar) {
    ui.btnMods.addEventListener("click", () => {
      const open = ui.modsBar.classList.toggle("hidden");
      ui.btnMods.classList.toggle("active", !open);
    });
  }

  if (ui.btnClip) {
    ui.btnClip.addEventListener("click", toggleClipMode);
  }
  if (ui.btnClean) {
    ui.btnClean.addEventListener("click", toggleCleanHud);
  }
  if (ui.btnShowUi) {
    ui.btnShowUi.addEventListener("click", toggleCleanHud);
  }

  if (ui.ffaSizeGroup) {
    ui.ffaSizeGroup.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.ffaSizeGroup.querySelectorAll(".seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.ffaSize = parseInt(btn.dataset.size, 10) || 6;
        if (state.mode === "4ffa") resetMatch(false);
      });
    });
  }

  const bindModBtn = (btn, key, onToggle = null) => {
    if (!btn) return;
    btn.addEventListener("click", () => {
      state.mods[key] = !state.mods[key];
      btn.classList.toggle("active", state.mods[key]);
      if (onToggle) onToggle(state.mods[key]);
      else if (!state.running && !state.finished) resetMatch(false, state.mode === "cup");
    });
  };
  bindModBtn(ui.modStudio, "studio", setStudioTheme);
  bindModBtn(ui.modGravity, "gravity");
  bindModBtn(ui.modChaos, "chaosLoot");
  bindModBtn(ui.modTurbo, "turbo");
  bindModBtn(ui.modSafe, "noRing");

  if (ui.sbPreset2v2) {
    ui.sbPreset2v2.addEventListener("click", () => {
      state.sandbox.slots = [
        { fighterIdx: 0, team: "A" },
        { fighterIdx: 4, team: "A" },
        { fighterIdx: 1, team: "B" },
        { fighterIdx: 5, team: "B" },
      ];
      resetMatch(false);
    });
  }
  if (ui.sbPreset3v3) {
    ui.sbPreset3v3.addEventListener("click", () => {
      state.sandbox.slots = [
        { fighterIdx: 0, team: "A" },
        { fighterIdx: 2, team: "A" },
        { fighterIdx: 4, team: "A" },
        { fighterIdx: 1, team: "B" },
        { fighterIdx: 3, team: "B" },
        { fighterIdx: 5, team: "B" },
      ];
      resetMatch(false);
    });
  }
  if (ui.sbPreset8Ffa) {
    ui.sbPreset8Ffa.addEventListener("click", () => {
      state.sandbox.slots = [
        { fighterIdx: 0, team: "FFA" },
        { fighterIdx: 1, team: "FFA" },
        { fighterIdx: 2, team: "FFA" },
        { fighterIdx: 3, team: "FFA" },
        { fighterIdx: 4, team: "FFA" },
        { fighterIdx: 5, team: "FFA" },
        { fighterIdx: 0, team: "FFA" },
        { fighterIdx: 2, team: "FFA" },
      ];
      resetMatch(false);
    });
  }
  if (ui.btnPositionBalls) {
    ui.btnPositionBalls.addEventListener("click", () => {
      if (ui.readyOverlay) ui.readyOverlay.classList.add("hidden");
    });
  }
  const bindSandboxSlider = (el, key, valEl) => {
    if (!el) return;
    el.addEventListener("input", () => {
      state.sandbox[key] = parseInt(el.value, 10) || 100;
      if (valEl) valEl.textContent = `${state.sandbox[key]}%`;
      if (!state.running && !state.finished) resetMatch(false);
    });
  };
  bindSandboxSlider(ui.sbHpRange, "hpPct", ui.sbHpVal);
  bindSandboxSlider(ui.sbSpdRange, "speedPct", ui.sbSpdVal);
  bindSandboxSlider(ui.sbDmgRange, "dmgPct", ui.sbDmgVal);

  // Interactive Canvas Drag-and-Drop Repositioning when idle/paused
  if (canvas && canvas.addEventListener && typeof canvas.getBoundingClientRect === "function") {
    const getCanvasPos = (e) => {
      const rect = canvas.getBoundingClientRect();
      const sx = rect.width > 0 ? ARENA_SIZE / rect.width : 1;
      const sy = rect.height > 0 ? ARENA_SIZE / rect.height : 1;
      return { x: (e.clientX - rect.left) * sx, y: (e.clientY - rect.top) * sy };
    };
    canvas.addEventListener("pointerdown", (e) => {
      if (state.running && !state.paused) return;
      const p = getCanvasPos(e);
      for (let i = state.balls.length - 1; i >= 0; i--) {
        const b = state.balls[i];
        if (!b.alive) continue;
        if (Math.hypot(p.x - b.x, p.y - b.y) <= b.radius + 8) {
          state.drag = { uid: b.uid, ox: b.x - p.x, oy: b.y - p.y };
          if (typeof document !== "undefined" && document.body && document.body.classList) {
            document.body.classList.add("dragging-ball");
          }
          if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
          break;
        }
      }
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!state.drag.uid) return;
      const b = state.balls.find((item) => item.uid === state.drag.uid);
      if (!b) return;
      const p = getCanvasPos(e);
      const minB = state.wallInset + b.radius;
      const maxB = ARENA_SIZE - state.wallInset - b.radius;
      b.x = clamp(p.x + state.drag.ox, minB, maxB);
      b.y = clamp(p.y + state.drag.oy, minB, maxB);
      b.bodyTrail.length = 0;
      b.weaponTrail.length = 0;
      b.weaponTrail2.length = 0;
      state.customPlaced = true;
    });
    const endDrag = () => {
      if (!state.drag.uid) return;
      state.drag.uid = null;
      if (typeof document !== "undefined" && document.body && document.body.classList) {
        document.body.classList.remove("dragging-ball");
      }
    };
    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);
  }

  if (ui.btnShuffleLineup) {
    ui.btnShuffleLineup.addEventListener("click", () => {
      state.ffaLineup = shuffleIndices(FIGHTERS.length);
      state.cup.lineup = shuffleIndices(FIGHTERS.length).slice(0, 4);
      state.bossIdx = Math.floor(Math.random() * FIGHTERS.length);
      const p1 = Math.floor(Math.random() * FIGHTERS.length);
      let p2 = Math.floor(Math.random() * FIGHTERS.length);
      if (p2 === p1) p2 = (p1 + 1) % FIGHTERS.length;
      state.duelPair = [p1, p2];
      resetMatch(false, false);
    });
  }

  if (ui.introTabGroup) {
    ui.introTabGroup.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchIntroTab(btn.dataset.tab));
    });
  }
  if (ui.btnBackRoster) {
    ui.btnBackRoster.addEventListener("click", () => switchIntroTab("roster"));
  }
  if (ui.btnClearStats) {
    ui.btnClearStats.addEventListener("click", () => {
      persistentStats = createEmptyStats();
      saveStats(persistentStats);
      refreshPredictPill();
      renderHistoryPanel();
    });
  }

  ui.btnIntro.addEventListener("click", () => {
    const isHidden = ui.readyOverlay.classList.contains("hidden");
    if (isHidden) {
      ui.winnerOverlay.classList.add("hidden");
      if (state.running && !state.paused) {
        state.paused = true;
        syncButtons();
      }
      ui.btnOverlayStart.textContent = state.running && !state.finished ? "▶ RESUME MATCH" : "▶ START BATTLE";
      switchIntroTab("roster");
      ui.readyOverlay.classList.remove("hidden");
    } else {
      ui.readyOverlay.classList.add("hidden");
    }
  });

  ui.modeGroup.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      ui.modeGroup.querySelectorAll(".seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.mode = btn.dataset.mode;
      resetMatch(false, false);
    });
  });

  ui.speedGroup.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      setSpeedByValue(parseFloat(btn.dataset.speed) || 1);
    });
  });

  ui.btnSound.addEventListener("click", () => {
    const on = sound.toggle();
    ui.btnSound.textContent = on ? "🔊" : "🔇";
  });

  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("keydown", (e) => {
      if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
      if (e.code === "Space") {
        e.preventDefault();
        if (!state.running || state.finished) {
          startMatch();
        } else {
          state.paused = !state.paused;
          syncButtons();
        }
      } else if (e.key === "r" || e.key === "R") {
        sound.unlock();
        resetMatch(!ui.winnerOverlay.classList.contains("hidden"), false);
      } else if (e.key === "1") {
        setSpeedByValue(1);
      } else if (e.key === "2") {
        setSpeedByValue(1.5);
      } else if (e.key === "3") {
        setSpeedByValue(2);
      } else if (e.key === "a" || e.key === "A") {
        cycleArenaMode();
      } else if (e.key === "c" || e.key === "C") {
        toggleClipMode();
      } else if (e.key === "h" || e.key === "H") {
        toggleCleanHud();
      } else if (e.key === "m" || e.key === "M") {
        const on = sound.toggle();
        ui.btnSound.textContent = on ? "🔊" : "🔇";
      }
    });
  }

  resetMatch(false, false);
  requestAnimationFrame(loop);
})();
