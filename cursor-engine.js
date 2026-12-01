(function () {
  const { CURSORS, drawCursorGlyph, sound } = window.CW;

  const canvas = document.getElementById("cursorCanvas");
  const ctx = canvas.getContext("2d");

  const ARENA_SIZE = 580;
  const WALL_PAD = 12;
  const TWO_PI = Math.PI * 2;
  const DPR = Math.min(2.5, (typeof window !== "undefined" && window.devicePixelRatio) || 1);
  if (canvas.width !== ARENA_SIZE * DPR) {
    canvas.width = ARENA_SIZE * DPR;
    canvas.height = ARENA_SIZE * DPR;
  }

  const STORAGE_KEY = "vw_cursor_war_stats_v1";
  const ARENA_MODES = [
    { id: "desktop", label: "Arena: Desktop" },
    { id: "icons", label: "Arena: Icons" },
    { id: "shrink", label: "Arena: Shrink Box" },
  ];

  const LOOT_TYPES = [
    { id: "repair", label: "+25 HP", icon: "✚", color: "#10b981", glow: "rgba(16, 185, 129, 0.65)" },
    { id: "shield", label: "+25 SHIELD", icon: "🛡", color: "#0ea5e9", glow: "rgba(14, 165, 233, 0.65)" },
    { id: "dpi", label: "OVERCLOCK", icon: "⚡", color: "#eab308", glow: "rgba(234, 179, 8, 0.7)" },
  ];

  const SWARM_PALETTE = [
    "#0ea5e9", "#f43f5e", "#eab308", "#ec4899", "#10b981", "#f97316",
    "#0284c7", "#e11d48", "#84cc16", "#db2777", "#14b8a6", "#f59e0b",
    "#38bdf8", "#dc2626", "#65a30d", "#f472b6", "#059669", "#ea580c",
    "#06b6d4", "#fb7185", "#ca8a04", "#be185d", "#0d9488", "#fb923c",
  ];

  const SVG_PAUSE = `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>`;
  const SVG_PLAY = `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M6 4l14 8-14 8V4z"/></svg>`;
  const SVG_SOUND_ON = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>`;
  const SVG_SOUND_OFF = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;
  const SVG_SUN = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>`;
  const SVG_MOON = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;

  const ui = {
    liveDot: document.getElementById("liveDot"),
    matchTimer: document.getElementById("matchTimer"),
    clashPill: document.getElementById("clashPill"),
    alivePill: document.getElementById("alivePill"),
    predictPill: document.getElementById("predictPill"),
    voronoiHoldPill: document.getElementById("voronoiHoldPill"),
    modeGroup: document.getElementById("modeGroup"),
    speedGroup: document.getElementById("speedGroup"),
    btnArena: document.getElementById("btnArena"),
    btnMods: document.getElementById("btnMods"),
    btnTheme: document.getElementById("btnTheme"),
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
    swarmSizeGroup: document.getElementById("swarmSizeGroup"),
    modDrops: document.getElementById("modDrops"),
    modHyper: document.getElementById("modHyper"),
    modSafe: document.getElementById("modSafe"),
    btnShuffle: document.getElementById("btnShuffle"),
    zoneBanner: document.getElementById("zoneBanner"),
    hitVignette: document.getElementById("hitVignette"),
    duelAlertBanner: document.getElementById("duelAlertBanner"),
    killFeed: document.getElementById("killFeed"),
    slowMoBadge: document.getElementById("slowMoBadge"),
    playHintBadge: document.getElementById("playHintBadge"),
    btnTouchPulse: document.getElementById("btnTouchPulse"),
    tugLabel: document.getElementById("tugLabel"),
    hpTugBar: document.getElementById("hpTugBar"),
    cursorCards: document.getElementById("cursorCards"),
    readyOverlay: document.getElementById("readyOverlay"),
    btnCloseReady: document.getElementById("btnCloseReady"),
    introTabGroup: document.getElementById("introTabGroup"),
    introRosterView: document.getElementById("introRosterView"),
    introHistoryView: document.getElementById("introHistoryView"),
    readyTitle: document.getElementById("readyTitle"),
    duelPickerBar: document.getElementById("duelPickerBar"),
    duelP1Pills: document.getElementById("duelP1Pills"),
    duelP2Pills: document.getElementById("duelP2Pills"),
    playerPickerBar: document.getElementById("playerPickerBar"),
    playerHeroPills: document.getElementById("playerHeroPills"),
    predictHint: document.getElementById("predictHint"),
    readyRoster: document.getElementById("readyRoster"),
    btnOverlayStart: document.getElementById("btnOverlayStart"),
    historySummary: document.getElementById("historySummary"),
    historyList: document.getElementById("historyList"),
    btnClearStats: document.getElementById("btnClearStats"),
    btnBackRoster: document.getElementById("btnBackRoster"),
    winnerOverlay: document.getElementById("winnerOverlay"),
    btnCloseWinX: document.getElementById("btnCloseWinX"),
    winBadge: document.getElementById("winBadge"),
    winnerCard: document.getElementById("winnerCard"),
    winnerAvatar: document.getElementById("winnerAvatar"),
    winnerTitle: document.getElementById("winnerTitle"),
    winnerSub: document.getElementById("winnerSub"),
    winnerPredictBanner: document.getElementById("winnerPredictBanner"),
    winnerStatsGrid: document.getElementById("winnerStatsGrid"),
    winnerBreakdown: document.getElementById("winnerBreakdown"),
    btnRematch: document.getElementById("btnRematch"),
    btnWinnerSetup: document.getElementById("btnWinnerSetup"),
    btnCloseWin: document.getElementById("btnCloseWin"),
  };

  // Offscreen Voronoi buffer (fast 58x58 territory projection)
  const VOR_GRID = 58;
  const vorCanvas = typeof document !== "undefined" && document.createElement ? document.createElement("canvas") : null;
  if (vorCanvas) {
    vorCanvas.width = VOR_GRID;
    vorCanvas.height = VOR_GRID;
  }
  const vorCtx = vorCanvas && vorCanvas.getContext ? vorCanvas.getContext("2d") : null;
  const vorImgData = vorCtx && typeof vorCtx.createImageData === "function" ? vorCtx.createImageData(VOR_GRID, VOR_GRID) : null;

  const state = {
    mode: "ffa",
    ffaSize: 6,
    swarmSize: 16,
    lineup: CURSORS.map((_, i) => i),
    duelPair: [0, 2],
    playerHeroIdx: 0,
    pickedSlot: null,
    simSpeed: 1,
    arenaModeIdx: 0,
    lightTheme: true,
    clipMode: false,
    cleanHud: false,
    mods: { drops: true, hyper: false, noShrink: false },
    running: false,
    paused: false,
    finished: false,
    koPending: false,
    koDuration: 2.0,
    koTimer: 0,
    koFocus: { x: ARENA_SIZE / 2, y: ARENA_SIZE / 2 },
    hudDirty: false,
    zoneTriggered: false,
    finalDuelTriggered: false,
    duelAlertTimer: 0,
    wonSplash: null,
    wallInset: WALL_PAD,
    wallFlash: 0,
    lootTimer: 4.5,
    elapsed: 0,
    clicks: 0,
    hitStop: 0,
    shakeTime: 0,
    shakeIntensity: 0,
    voronoiShares: {},
    voronoiLeaderHold: 0,
    voronoiLeaderUid: null,
    cursors: [],
    hudNodes: {},
    tugNodes: [],
    loots: [],
    bumpers: [],
    bolts: [],
    traps: [],
    ripples: [],
    shockwaves: [],
    siphons: [],
    tethers: [],
    beams: [],
    slashes: [],
    impacts: [],
    afterimages: [],
    shatterCracks: [],
    shatterShards: [],
    particles: [],
    texts: [],
    killFeedItems: [],
    pointer: { x: ARENA_SIZE * 0.25, y: ARENA_SIZE * 0.5, prevX: ARENA_SIZE * 0.25, prevY: ARENA_SIZE * 0.5, speed: 0, active: false, down: false },
    drag: { uid: null, ox: 0, oy: 0 },
    customPlaced: false,
    touchInput: false,
    confirmClearTimer: null,
    lastFrame: performance.now(),
  };

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function lerpAngle(a, b, t) {
    let diff = b - a;
    while (diff > Math.PI) diff -= TWO_PI;
    while (diff < -Math.PI) diff += TWO_PI;
    return a + diff * Math.min(1, t);
  }

  function hexToRgb(hex) {
    const h = hex.replace("#", "");
    const n = parseInt(h.length === 3 ? h.replace(/(.)/g, "$1$1") : h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function getContrastTextColor(hex) {
    const [r, g, b] = hexToRgb(hex).map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return lum > 0.18 ? "#020617" : "#ffffff";
  }

  function setBtnLabel(btn, label) {
    if (!btn) return;
    const span = btn.querySelector(".btn-label");
    if (span) span.textContent = label;
    else btn.textContent = label;
  }

  function setSetupOpen(open) {
    if (ui.readyOverlay) ui.readyOverlay.classList.toggle("hidden", !open);
    if (typeof document !== "undefined" && document.body && document.body.classList) {
      document.body.classList.toggle("setup-open", open);
    }
    if (ui.btnIntro) {
      ui.btnIntro.classList.toggle("active", open);
      ui.btnIntro.setAttribute("aria-pressed", open ? "true" : "false");
    }
    if (ui.btnStart) {
      ui.btnStart.classList.toggle("is-secondary-cta", open);
    }
  }

  function createEmptyStats() {
    const cursors = {};
    CURSORS.forEach((c) => {
      cursors[c.id] = { matches: 0, wins: 0 };
    });
    return { totalMatches: 0, predictTotal: 0, predictWins: 0, streak: 0, bestStreak: 0, cursors, history: [] };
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
        cursors: { ...base.cursors, ...(parsed.cursors || {}) },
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
      // Ignore storage errors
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
    const stTxt = persistentStats.streak >= 2 ? ` 🔥${persistentStats.streak}` : "";
    ui.predictPill.textContent = `🎯 ${persistentStats.predictWins}/${persistentStats.predictTotal}${stTxt}`;
    ui.predictPill.classList.toggle("hot", persistentStats.streak >= 2);
  }

  function pushKillFeed(text, color = "#0284c7") {
    if (!ui.killFeed || !ui.killFeed.appendChild) return;
    state.killFeedItems.push({ text, color, life: 3.2 });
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

  function spawnParticles(x, y, color, count = 10, speed = 260, streak = true, dirAngle = null, spread = Math.PI) {
    for (let i = 0; i < count; i++) {
      const ang = dirAngle !== null ? dirAngle + (Math.random() - 0.5) * 2 * spread : Math.random() * TWO_PI;
      const spd = (0.45 + Math.random() * 0.9) * speed;
      const life = 0.18 + Math.random() * 0.22;
      state.particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life,
        maxLife: life,
        size: 1.8 + Math.random() * 2.5,
        streak,
        color,
      });
    }
    if (state.particles.length > 220) state.particles.splice(0, state.particles.length - 220);
  }

  function spawnImpact(x, y, color, radius = 32, rays = 7, dirAngle = null) {
    state.impacts.push({
      x, y,
      color,
      radius,
      rays,
      rot: dirAngle !== null ? dirAngle : Math.random() * TWO_PI,
      directional: dirAngle !== null,
      life: 0.15,
      maxLife: 0.15,
    });
    if (state.impacts.length > 24) state.impacts.shift();
  }

  function spawnAfterimage(c, alpha = 0.28) {
    if (!c || !c.alive) return;
    state.afterimages.push({
      x: c.x,
      y: c.y,
      angle: c.angle,
      scale: c.isSwarm ? 0.65 : 1.0,
      scaleX: c.scaleX || 1,
      scaleY: c.scaleY || 1,
      def: c.def,
      color: isOverclock(c) ? "#ef4444" : c.color,
      rgb: c.rgb,
      alpha,
      life: 0.16,
      maxLife: 0.16,
    });
    if (state.afterimages.length > 36) state.afterimages.shift();
  }

  function spawnText(x, y, text, color = "#ffffff", scale = 1) {
    let sx = clamp(x, WALL_PAD + 42, ARENA_SIZE - WALL_PAD - 42);
    let sy = clamp(y, WALL_PAD + 24, ARENA_SIZE - WALL_PAD - 16);
    for (let pass = 0; pass < 4; pass++) {
      const hit = state.texts.some(
        (t) => t.life > t.maxLife - 0.45 && Math.abs(t.x - sx) < 68 && Math.abs(t.y - sy) < 20
      );
      if (!hit) break;
      sy = Math.max(WALL_PAD + 22, sy - 21);
      sx = clamp(sx + (pass % 2 === 0 ? 12 : -12), WALL_PAD + 42, ARENA_SIZE - WALL_PAD - 42);
    }
    state.texts.push({ x: sx, y: sy, vy: -44, text, color, scale, life: 0.82, maxLife: 0.82 });
    if (state.texts.length > 16) state.texts.shift();
  }

  function spawnRipple(x, y, color, maxR = 46) {
    state.ripples.push({ x, y, r: 6, maxR, color, life: 0.28, maxLife: 0.28 });
  }

  function triggerShake(intensity = 5, duration = 0.12) {
    state.shakeIntensity = Math.max(state.shakeIntensity, intensity);
    state.shakeTime = Math.max(state.shakeTime, duration);
  }

  let vigTimer = null;
  function flashVignette(glowColor) {
    if (!ui.hitVignette) return;
    ui.hitVignette.style.boxShadow = `inset 0 0 60px ${glowColor}`;
    ui.hitVignette.style.opacity = "1";
    clearTimeout(vigTimer);
    vigTimer = setTimeout(() => {
      ui.hitVignette.style.opacity = "0";
    }, 150);
  }

  function getActiveArenaMode() {
    return ARENA_MODES[state.arenaModeIdx] || ARENA_MODES[0];
  }

  function shuffleIndices(n) {
    const arr = Array.from({ length: n }, (_, i) => i);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function createCursor(def, x, y, slot, opts = {}) {
    const velAng = Math.random() * TWO_PI;
    const isSwarm = Boolean(opts.isSwarm);
    const isPlayer = Boolean(opts.isPlayer);
    const maxHp = isSwarm ? 56 : def.maxHp;
    const radius = isSwarm ? 15 : def.radius;
    const damage = isSwarm ? 8 : def.damage;
    const speed = isSwarm ? def.speed * 1.05 : def.speed;
    const color = opts.color || def.color;
    return {
      uid: `${def.id}_${slot}`,
      slot,
      team: `${def.id}_${slot}`,
      id: def.id,
      def,
      name: isPlayer ? `🎮 YOU` : opts.label || def.name,
      color,
      rgb: hexToRgb(color),
      glow: def.glow,
      isPlayer,
      isSwarm,
      x,
      y,
      vx: isPlayer ? 0 : Math.cos(velAng) * speed,
      vy: isPlayer ? 0 : Math.sin(velAng) * speed,
      angle: velAng,
      baseSpeed: speed,
      speedScale: 1.0,
      radius,
      hp: maxHp,
      maxHp,
      lowestHp: maxHp,
      shield: 0,
      powers: [def.id],
      damage,
      knockback: isSwarm ? def.knockback * 0.85 : def.knockback,
      lungeStacks: 0,
      boltCount: 0,
      trapBonusR: 0,
      lagBurst: 1,
      penShieldGain: 4,
      handBonusDmg: 0,
      slamBy: null,
      slamTimer: 0,
      lastHitBy: null,
      lastHitTimer: 0,
      strafeSign: slot % 2 === 0 ? 1 : -1,
      recoilVx: 0,
      recoilVy: 0,
      scaleX: 1,
      scaleY: 1,
      ghostTimer: 0,
      clickAnim: 0,
      spinAngle: Math.random() * TWO_PI,
      trail: [],
      hitCooldowns: {},
      parryCooldown: 0,
      dashCooldown: 0.7 + Math.random() * 0.7,
      pulseCooldown: 0,
      lagTimer: 0,
      overclockTimer: 0,
      flashTimer: 0,
      reflectCooldown: 0,
      overclockTriggered: false,
      zoneBurnTick: 0,
      hitsLanded: 0,
      damageDealt: 0,
      kills: 0,
      alive: true,
    };
  }

  function getMatchLineup() {
    if (state.mode === "1v1") {
      const p1 = CURSORS[state.duelPair[0]] || CURSORS[0];
      const p2 = CURSORS[state.duelPair[1]] || CURSORS[1];
      const isMirror = p1.id === p2.id;
      const mirrorColors = {
        arrow: "#0369a1",
        cross: "#ca8a04",
        hand: "#be123c",
        marquee: "#be185d",
        wait: "#047857",
        pen: "#c2410c",
      };
      return [
        { def: p1, label: isMirror ? `${p1.name} P1` : p1.name },
        { def: p2, color: isMirror ? (mirrorColors[p2.id] || "#38bdf8") : p2.color, label: isMirror ? `${p2.name} P2` : p2.name },
      ];
    }
    if (state.mode === "voronoi") {
      return state.lineup.slice(0, 4).map((idx) => ({ def: CURSORS[idx] || CURSORS[0] }));
    }
    if (state.mode === "swarm") {
      const count = state.swarmSize || 16;
      return Array.from({ length: count }, (_, i) => {
        const def = CURSORS[i % CURSORS.length];
        const col = SWARM_PALETTE[i % SWARM_PALETTE.length];
        return { def, isSwarm: true, color: col, label: `P-${i + 1}` };
      });
    }
    if (state.mode === "play") {
      const heroDef = CURSORS[state.playerHeroIdx] || CURSORS[0];
      const bots = state.lineup.filter((i) => i !== state.playerHeroIdx).slice(0, 4);
      return [
        { def: heroDef, isPlayer: true },
        ...bots.map((idx) => ({ def: CURSORS[idx] || CURSORS[1] })),
      ];
    }
    const size = Math.min(CURSORS.length, state.ffaSize || 6);
    return state.lineup.slice(0, size).map((idx) => ({ def: CURSORS[idx] || CURSORS[0] }));
  }

  function resetMatch(autoStart = false, opts = {}) {
    const W = ARENA_SIZE;
    const H = ARENA_SIZE;
    const prevCustom = opts.preserveCustom && state.customPlaced ? state.cursors.map((c) => ({ x: c.x, y: c.y })) : null;
    const lineup = getMatchLineup();
    if (state.pickedSlot !== null && state.pickedSlot >= lineup.length) {
      state.pickedSlot = null;
    }

    const n = lineup.length;
    const spots =
      n === 2
        ? [{ x: W * 0.25, y: H * 0.5 }, { x: W * 0.75, y: H * 0.5 }]
        : n === 4
        ? [{ x: W * 0.23, y: H * 0.23 }, { x: W * 0.77, y: H * 0.23 }, { x: W * 0.23, y: H * 0.77 }, { x: W * 0.77, y: H * 0.77 }]
        : Array.from({ length: n }, (_, i) => {
            const ang = -Math.PI / 2 + (i * TWO_PI) / n;
            const ringR = n >= 10 ? 225 : 188;
            return { x: W * 0.5 + Math.cos(ang) * ringR, y: H * 0.5 + Math.sin(ang) * ringR };
          });

    state.cursors = lineup.map((entry, idx) => {
      const def = entry.def;
      let sx = spots[idx].x;
      let sy = spots[idx].y;
      if (prevCustom && prevCustom[idx]) {
        sx = clamp(prevCustom[idx].x, WALL_PAD + def.radius, W - WALL_PAD - def.radius);
        sy = clamp(prevCustom[idx].y, WALL_PAD + def.radius, H - WALL_PAD - def.radius);
      }
      return createCursor(def, sx, sy, idx, entry);
    });
    if (state.mode === "play" && state.cursors[0]) {
      state.pointer.x = state.cursors[0].x;
      state.pointer.y = state.cursors[0].y;
    }
    state.customPlaced = Boolean(prevCustom);
    state.drag.uid = null;

    const arenaId = getActiveArenaMode().id;
    state.bumpers =
      arenaId === "icons"
        ? [
            { x: W * 0.5, y: H * 0.23, r: 17, flash: 0, kind: "folder" },
            { x: W * 0.5, y: H * 0.77, r: 17, flash: 0, kind: "trash" },
            { x: W * 0.23, y: H * 0.5, r: 17, flash: 0, kind: "window" },
            { x: W * 0.77, y: H * 0.5, r: 17, flash: 0, kind: "terminal" },
          ]
        : [];

    state.running = autoStart;
    state.paused = false;
    state.finished = false;
    state.koPending = false;
    state.koDuration = 2.0;
    state.koTimer = 0;
    state.koFocus = { x: W / 2, y: H / 2 };
    state.hudDirty = false;
    state.zoneTriggered = false;
    state.finalDuelTriggered = false;
    state.duelAlertTimer = 0;
    state.wonSplash = null;
    state.wallInset = WALL_PAD;
    state.wallFlash = 0;
    state.lootTimer = 4.2;
    state.elapsed = 0;
    state.clicks = 0;
    state.hitStop = 0;
    state.shakeTime = 0;
    state.shakeIntensity = 0;
    state.voronoiShares = {};
    state.voronoiLeaderHold = 0;
    state.voronoiLeaderUid = null;
    state.loots = [];
    state.bolts = [];
    state.traps = [];
    state.ripples = [];
    state.shockwaves = [];
    state.siphons = [];
    state.tethers = [];
    state.beams = [];
    state.slashes = [];
    state.impacts = [];
    state.afterimages = [];
    state.shatterCracks = [];
    state.shatterShards = [];
    state.particles = [];
    state.texts = [];
    state.killFeedItems = [];

    if (state.mode === "voronoi") computeVoronoi(false);

    if (ui.matchTimer) ui.matchTimer.textContent = "00:00";
    if (ui.clashPill) ui.clashPill.textContent = "0 Clicks";
    if (ui.voronoiHoldPill) ui.voronoiHoldPill.classList.add("hidden");
    if (ui.zoneBanner) ui.zoneBanner.classList.add("hidden");
    if (ui.duelAlertBanner) ui.duelAlertBanner.classList.remove("show");
    if (ui.slowMoBadge) ui.slowMoBadge.classList.add("hidden");
    if (ui.killFeed) ui.killFeed.innerHTML = "";
    if (ui.playHintBadge) ui.playHintBadge.classList.toggle("hidden", state.mode !== "play");
    if (ui.btnOverlayStart) ui.btnOverlayStart.textContent = "▶ START CURSOR WAR";
    setSetupOpen(!autoStart);
    if (ui.winnerOverlay) ui.winnerOverlay.classList.add("hidden");

    refreshPredictPill();
    buildPickers();
    buildReadyRoster(lineup);
    buildCursorCards();
    renderHistoryPanel();
    updateHud();
    syncButtons();
  }

  function syncButtons() {
    const live = state.running && !state.paused && !state.finished;
    if (ui.btnStart) ui.btnStart.disabled = live;
    if (ui.btnPause) {
      ui.btnPause.disabled = !state.running || state.finished;
      ui.btnPause.innerHTML = state.paused ? SVG_PLAY : SVG_PAUSE;
      ui.btnPause.setAttribute("aria-label", state.paused ? "Resume battle" : "Pause battle");
    }
    if (ui.liveDot) ui.liveDot.classList.toggle("active", live);
    if (ui.btnTouchPulse) {
      ui.btnTouchPulse.classList.toggle("hidden", !(state.mode === "play" && live && state.touchInput));
    }
    if (canvas && canvas.classList) {
      const canDrag = (!state.running || state.paused) && state.mode !== "play";
      canvas.classList.toggle("can-drag", canDrag);
      canvas.classList.toggle("play-cursor", state.mode === "play" && live);
    }
  }

  function triggerDuelAlert(msg) {
    state.duelAlertTimer = 2.6;
    if (ui.duelAlertBanner) {
      ui.duelAlertBanner.textContent = msg;
      ui.duelAlertBanner.classList.add("show");
    }
    if (sound.playDuelAlert) sound.playDuelAlert();
    pushKillFeed(msg, "#f43f5e");
  }

  // --- Combat & Archetype Skills ---
  function isOverclock(c) {
    return c.alive && c.hp / c.maxHp <= 0.30;
  }

  function checkOverclockTrigger(target) {
    if (target.hp > 0 && target.hp / target.maxHp <= 0.30 && !target.overclockTriggered) {
      target.overclockTriggered = true;
      sound.playDuelAlert();
      state.shockwaves.push({ x: target.x, y: target.y, r: target.radius, maxR: 105, color: "#ef4444", life: 0.28, maxLife: 0.28 });
      spawnText(target.x, target.y - target.radius - 18, "⚡ OVERCLOCK! 1.7×", "#ef4444", 1.15);
      pushKillFeed(`⚡ ${target.name} entered OVERCLOCK!`, "#ef4444");
    }
  }

  function spawnCursorShatter(c, heavy = false) {
    if (heavy && sound.playShatter) sound.playShatter();
    const wedges = heavy ? 12 : 7;
    const baseRot = Math.random() * TWO_PI;
    state.shatterCracks.push({
      x: c.x, y: c.y, r: c.radius * 1.2,
      baseRot, count: wedges, color: c.color,
      life: heavy ? 0.44 : 0.24, maxLife: heavy ? 0.44 : 0.24,
    });
    const slice = TWO_PI / wedges;
    for (let i = 0; i < wedges; i++) {
      const a0 = baseRot + i * slice;
      const a1 = a0 + slice * (0.85 + Math.random() * 0.25);
      const mid = (a0 + a1) * 0.5;
      const rIn = c.radius * (0.16 + Math.random() * 0.3);
      const rOut = c.radius * (0.9 + Math.random() * 0.25);
      const ox = ((rIn + rOut) * 0.5) * Math.cos(mid);
      const oy = ((rIn + rOut) * 0.5) * Math.sin(mid);
      const pts = [
        { x: Math.cos(a0) * rIn - ox, y: Math.sin(a0) * rIn - oy },
        { x: Math.cos(a0) * rOut - ox, y: Math.sin(a0) * rOut - oy },
        { x: Math.cos(a1) * rOut - ox, y: Math.sin(a1) * rOut - oy },
        { x: Math.cos(a1) * rIn - ox, y: Math.sin(a1) * rIn - oy },
      ];
      const spd = heavy ? 175 + Math.random() * 235 : 130 + Math.random() * 170;
      state.shatterShards.push({
        x: c.x + ox, y: c.y + oy,
        vx: Math.cos(mid) * spd, vy: Math.sin(mid) * spd,
        rot: 0, vRot: (Math.random() < 0.5 ? -1 : 1) * (3 + Math.random() * 6.5),
        pts,
        color: i % 4 === 0 ? "#ffffff" : c.color,
        stroke: "#0f172a",
        life: heavy ? 2.0 : 0.9, maxLife: heavy ? 2.0 : 0.9,
      });
    }
  }

  function handleKO(attacker, target) {
    if (!target.alive) return;
    target.alive = false;
    state.koFocus = { x: target.x, y: target.y };
    const aliveAfter = state.cursors.filter((c) => c.alive);
    const isFinalKO = aliveAfter.length <= 1;

    sound.playKO();
    spawnCursorShatter(target, isFinalKO);
    spawnImpact(target.x, target.y, target.color, isFinalKO ? 74 : 52, 12);
    state.shockwaves.push({ x: target.x, y: target.y, r: target.radius, maxR: target.radius + (isFinalKO ? 120 : 84), color: target.color, life: 0.34, maxLife: 0.34 });
    state.hitStop = Math.max(state.hitStop, isFinalKO ? 0.045 : 0.03);
    triggerShake(isFinalKO ? 16 : 11, isFinalKO ? 0.34 : 0.24);
    flashVignette(target.glow);
    spawnParticles(target.x, target.y, target.color, isFinalKO ? 42 : 28, isFinalKO ? 420 : 350, true);
    spawnText(target.x, target.y, isFinalKO ? `${target.name} SHATTERED!` : `${target.name} KO!`, "#f43f5e", isFinalKO ? 1.45 : 1.25);

    if (attacker && attacker.alive && attacker !== target) {
      attacker.kills += 1;
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + 25);
      if (!attacker.powers.includes(target.id)) attacker.powers.push(target.id);
      spawnText(attacker.x, attacker.y - attacker.radius - 22, `+25 HP & STOLE ${target.id.toUpperCase()}!`, "#eab308", 1.1);
      pushKillFeed(`💀 ${attacker.name} deleted ${target.name}`, attacker.color);
    } else {
      pushKillFeed(`💀 ${target.name} crashed!`, target.color);
    }

    if (!isFinalKO && !state.finalDuelTriggered && state.cursors.length >= 3 && aliveAfter.length === 2) {
      state.finalDuelTriggered = true;
      flashVignette("rgba(239, 68, 68, 0.35)");
      aliveAfter.forEach((c) => {
        state.shockwaves.push({ x: c.x, y: c.y, r: c.radius, maxR: c.radius + 85, color: "#ef4444", life: 0.42, maxLife: 0.42 });
      });
      triggerDuelAlert(`⚠ FINAL 2 • 1V1 CURSORS! (${aliveAfter[0].name} VS ${aliveAfter[1].name})`);
    }

    state.hudDirty = true;
    checkVictory();
  }

  function applyDamage(attacker, target, amount, hitX, hitY, kbDirX, kbDirY, isClash = false, customKb = null) {
    if (!target.alive) return;
    let remaining = amount;

    if (target.shield > 0) {
      const hadShield = target.shield > 0;
      const absorbed = Math.min(target.shield, remaining);
      target.shield -= absorbed;
      remaining -= absorbed;
      if (absorbed > 0) {
        spawnText(hitX, hitY - 20, `BLOCK ${Math.round(absorbed)}`, "#0ea5e9", 0.85);
        spawnParticles(hitX, hitY, "#38bdf8", 7, 230, true, Math.atan2(hitY - target.y, hitX - target.x), 1.1);
        if (hadShield && target.shield <= 0) {
          spawnImpact(target.x, target.y, "#0ea5e9", 36, 8);
          state.shockwaves.push({ x: target.x, y: target.y, r: target.radius, maxR: target.radius + 52, color: "#0ea5e9", life: 0.22, maxLife: 0.22 });
        }
        if (target.powers.includes("pen") && attacker && attacker.alive && attacker !== target && target.reflectCooldown <= 0) {
          target.reflectCooldown = 0.35;
          const refDmg = Math.min(3.0, Math.max(1.5, absorbed * 0.4));
          state.shockwaves.push({ x: target.x, y: target.y, r: target.radius, maxR: target.radius + 48, color: "#f97316", life: 0.2, maxLife: 0.2 });
          state.beams.push({ x1: target.x, y1: target.y, x2: attacker.x, y2: attacker.y, life: 0.24, maxLife: 0.24, color: "#f97316", width: 3.6 });
          spawnImpact(target.x, target.y, "#f97316", 28, 6, Math.atan2(attacker.y - target.y, attacker.x - target.x));
          spawnText(target.x, target.y - target.radius - 14, "REFLECT!", "#f97316", 0.9);
          applyDamage(target, attacker, refDmg, target.x, target.y, attacker.x - target.x, attacker.y - target.y, false, 65);
        }
      }
    }

    if (remaining > 0) {
      target.hp = Math.max(0, target.hp - remaining);
      target.lowestHp = Math.min(target.lowestHp, target.hp);
      target.flashTimer = 0.11;
      target.scaleX = 0.78;
      target.scaleY = 1.24;
    }

    if (attacker && attacker !== target) {
      attacker.damageDealt += amount;
      attacker.clickAnim = 0.16;
      attacker.scaleX = 1.26;
      attacker.scaleY = 0.78;
      if (isClash) spawnAfterimage(attacker, 0.28);
      target.lastHitBy = attacker;
      target.lastHitTimer = 2.4;
      if (isClash) attacker.hitsLanded += 1;
    }

    checkOverclockTrigger(target);

    const kb = customKb !== null ? customKb : attacker ? attacker.knockback : 110;
    const len = Math.hypot(kbDirX, kbDirY) || 1;
    const kbAng = Math.atan2(kbDirY, kbDirX);
    if (!target.isPlayer) {
      target.vx += (kbDirX / len) * kb;
      target.vy += (kbDirY / len) * kb;
    } else {
      const pImp = Math.min(240, kb * 0.85);
      target.recoilVx = clamp(target.recoilVx + (kbDirX / len) * pImp, -320, 320);
      target.recoilVy = clamp(target.recoilVy + (kbDirY / len) * pImp, -320, 320);
    }

    sound.playClick(remaining >= 13);
    spawnRipple(hitX, hitY, attacker ? attacker.color : "#f43f5e", isClash ? 44 : 28);
    spawnImpact(hitX, hitY, attacker ? attacker.color : "#f43f5e", remaining >= 13 ? 40 : isClash ? 30 : 22, remaining >= 13 ? 8 : 6, kbAng);
    spawnParticles(hitX, hitY, attacker ? attacker.color : "#f43f5e", isClash ? 12 : 7, isClash ? 340 : 250, true, kbAng, 0.95);
    if (isClash) {
      state.slashes.push({
        x: hitX,
        y: hitY,
        ang: attacker ? attacker.angle : kbAng,
        color: attacker ? attacker.color : "#ffffff",
        life: 0.17,
        maxLife: 0.17,
        parry: false,
      });
    }
    if (remaining > 0) {
      spawnText(hitX, hitY - 10, `-${Math.round(remaining)}`, "#ffffff", remaining >= 13 ? 1.24 : 0.96);
    }

    if (remaining >= 13) {
      state.hitStop = Math.max(state.hitStop, 0.036);
      triggerShake(7.5, 0.14);
    } else if (isClash && remaining >= 8) {
      state.hitStop = Math.max(state.hitStop, 0.018);
      triggerShake(3.5, 0.08);
    }

    if (isClash && attacker && attacker.alive) {
      triggerCursorPowers(attacker, target, hitX, hitY);
    }

    if (target.alive && target.hp <= 0) {
      handleKO(attacker, target);
    }
    state.hudDirty = true;
  }

  function triggerCursorPowers(attacker, target, hitX, hitY) {
    for (const pid of attacker.powers) {
      if (pid === "arrow") {
        attacker.lungeStacks = Math.min(5, attacker.lungeStacks + 1);
        attacker.speedScale = Math.min(1.36, 1 + attacker.lungeStacks * 0.06);
        const pierce = attacker.lungeStacks * 0.7;
        state.beams.push({
          x1: attacker.x,
          y1: attacker.y,
          x2: target.x + Math.cos(attacker.angle) * 26,
          y2: target.y + Math.sin(attacker.angle) * 26,
          life: 0.2,
          maxLife: 0.2,
          color: attacker.color,
          width: 4,
        });
        if (pierce > 0 && target.alive) {
          target.hp = Math.max(0, target.hp - pierce);
          target.lowestHp = Math.min(target.lowestHp, target.hp);
          attacker.damageDealt += pierce;
          checkOverclockTrigger(target);
          spawnText(target.x, target.y - 24, `-${pierce.toFixed(1)} PIERCE`, "#0ea5e9", 0.85);
        }
      } else if (pid === "cross") {
        attacker.boltCount = Math.min(3, attacker.boltCount + 1);
        sound.playDoubleClick();
        const baseAng = Math.atan2(target.y - attacker.y, target.x - attacker.x) + (Math.random() - 0.5) * 0.25;
        const n = attacker.boltCount;
        spawnText(attacker.x, attacker.y - attacker.radius - 12, `${n}x PING!`, "#eab308", 0.88);
        const spread = n === 1 ? 0 : 0.42 * (n - 1);
        for (let i = 0; i < n; i++) {
          const off = n === 1 ? 0 : -spread / 2 + (spread * i) / (n - 1);
          const a = baseAng + off;
          state.bolts.push({
            owner: attacker,
            skipUid: target.uid,
            skipTimer: 0.14,
            x: attacker.x + Math.cos(a) * (attacker.radius + 8),
            y: attacker.y + Math.sin(a) * (attacker.radius + 8),
            vx: Math.cos(a) * 490,
            vy: Math.sin(a) * 490,
            color: attacker.color,
            damage: 4,
            bouncesLeft: 2,
            life: 1.9,
          });
        }
      } else if (pid === "hand") {
        attacker.handBonusDmg = Math.min(4, attacker.handBonusDmg + 1);
        target.slamBy = attacker;
        target.slamTimer = 1.0;
        state.tethers.push({
          fromUid: attacker.uid,
          toUid: target.uid,
          life: 0.45,
          maxLife: 0.45,
          color: "#f43f5e",
        });
        spawnText(hitX, hitY - 22, "GRAB!", "#f43f5e", 0.9);
        sound.playDragSlam();
      } else if (pid === "marquee") {
        attacker.trapBonusR = Math.min(36, attacker.trapBonusR + 9);
        if (state.traps.length >= 4) state.traps.shift();
        const boxR = 52 + attacker.trapBonusR;
        state.traps.push({
          owner: attacker,
          x: hitX,
          y: hitY,
          r: boxR,
          color: attacker.color,
          rgb: attacker.rgb,
          life: 1.9,
          maxLife: 1.9,
          tick: 0.2,
        });
        spawnText(hitX, hitY - boxR + 12, "TRAP!", "#ec4899", 0.85);
        if (target.alive) {
          applyDamage(attacker, target, 2.5, hitX, hitY, hitX - target.x, hitY - target.y, false, 35);
        }
      } else if (pid === "wait") {
        attacker.hp = Math.min(attacker.maxHp, attacker.hp + 4);
        const alreadyLagged = target.lagTimer > 0;
        target.lagTimer = 1.6;
        attacker.lagBurst = Math.min(3, attacker.lagBurst + 1);
        state.siphons.push({
          x1: target.x,
          y1: target.y,
          toUid: attacker.uid,
          life: 0.38,
          maxLife: 0.38,
          color: "#10b981",
        });
        spawnText(attacker.x, attacker.y - attacker.radius - 12, "+4 DRAIN", "#10b981", 0.86);
        if (!alreadyLagged && target.alive) {
          spawnText(target.x, target.y + target.radius + 14, "LAG!", "#10b981", 0.84);
        }
        if (target.alive) {
          const lagDmg = (alreadyLagged ? 2.5 : 1.2) + attacker.lagBurst * 0.6;
          applyDamage(attacker, target, lagDmg, hitX, hitY, target.x - attacker.x, target.y - attacker.y, false, 20);
        }
      } else if (pid === "pen") {
        attacker.penShieldGain = Math.min(6, attacker.penShieldGain + 1);
        attacker.shield = Math.max(attacker.shield, Math.min(22, attacker.shield + attacker.penShieldGain));
        spawnText(attacker.x, attacker.y - attacker.radius - 12, `+${attacker.penShieldGain} SHD`, "#f97316", 0.85);
      }
    }
  }

  function checkVictory(dominationWinner = null) {
    const alive = state.cursors.filter((c) => c.alive);
    if ((alive.length <= 1 || dominationWinner) && !state.finished && !state.koPending) {
      state.koPending = true;
      state.koDuration = 2.0;
      state.koTimer = state.koDuration;
      state.hitStop = 0;
      state.duelAlertTimer = 0;
      if (ui.duelAlertBanner) ui.duelAlertBanner.classList.remove("show");
      if (ui.zoneBanner) ui.zoneBanner.classList.add("hidden");
      if (ui.slowMoBadge) {
        ui.slowMoBadge.textContent = dominationWinner ? "🗺 TERRITORY CAPTURED!" : "💥 FINAL SHATTER • SLOW-MO";
        ui.slowMoBadge.classList.remove("hidden");
      }

      const w = dominationWinner || alive[0];
      state.wonSplash = {
        winnerUid: w ? w.uid : null,
        title: w ? `${w.name} WON!` : "DRAW!",
        eyebrow: dominationWinner ? "🗺 78% TERRITORY" : w ? "🏆 VICTORY" : "⚔ DOUBLE KO",
        color: w ? w.color : "#eab308",
        delay: 0.5,
        elapsed: 0,
        burstDone: false,
      };
      syncButtons();
    }
  }

  function finalizeVictory() {
    if (state.finished) return;
    const played = Boolean(state.wonSplash && state.wonSplash.burstDone);
    const wUid = state.wonSplash ? state.wonSplash.winnerUid : null;
    state.koPending = false;
    state.wonSplash = null;
    state.finished = true;
    state.running = false;
    if (ui.slowMoBadge) ui.slowMoBadge.classList.add("hidden");
    if (!played) sound.playVictory();
    if (ui.zoneBanner) ui.zoneBanner.classList.add("hidden");
    if (ui.duelAlertBanner) ui.duelAlertBanner.classList.remove("show");

    const alive = state.cursors.filter((c) => c.alive);
    const winner = (wUid && state.cursors.find((c) => c.uid === wUid)) || alive[0];

    persistentStats.totalMatches += 1;
    if (state.mode !== "swarm" && state.mode !== "play") {
      state.cursors.forEach((c) => {
        const st = (persistentStats.cursors[c.id] ||= { matches: 0, wins: 0 });
        st.matches += 1;
        if (winner && c === winner) st.wins += 1;
      });
    }

    let predBannerHtml = "";
    let predWin = null;
    if (state.pickedSlot !== null && state.cursors[state.pickedSlot]) {
      const pick = state.cursors[state.pickedSlot];
      persistentStats.predictTotal += 1;
      predWin = Boolean(winner && winner.slot === pick.slot);
      if (predWin) {
        persistentStats.predictWins += 1;
        persistentStats.streak += 1;
        persistentStats.bestStreak = Math.max(persistentStats.bestStreak, persistentStats.streak);
        predBannerHtml = `🎯 NAILED IT! ${pick.name} wins (${persistentStats.streak}🔥 Streak)`;
      } else {
        persistentStats.streak = 0;
        predBannerHtml = `💔 Your pick (${pick.name}) fell this time`;
      }
    }

    persistentStats.history = persistentStats.history || [];
    persistentStats.history.unshift({
      mode: state.mode.toUpperCase(),
      arena: getActiveArenaMode().label,
      winner: winner ? winner.name : "DRAW",
      color: winner ? winner.color : "#eab308",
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

    if (winner) {
      const wasClutch = winner.lowestHp / winner.maxHp <= 0.30;
      ui.winBadge.textContent = state.mode === "voronoi" && alive.length > 1
        ? "🗺 TERRITORY VICTORY!"
        : winner.isPlayer
        ? "🎮 PLAYER VICTORY!"
        : wasClutch
        ? "🔥 CLUTCH COMEBACK!"
        : "🏆 CURSOR CHAMPION";
      ui.winBadge.className = `modal-badge ${wasClutch ? "clutch" : "gold"}`;
      ui.winnerCard.style.borderColor = winner.color;
      ui.winnerAvatar.style.borderColor = winner.color;
      ui.winnerAvatar.style.boxShadow = "0 6px 16px rgba(0, 0, 0, 0.35)";
      ui.winnerAvatar.innerHTML = `<span style="color:${winner.color};display:grid;place-items:center">${winner.def.iconSvg}</span>`;
      ui.winnerTitle.textContent = `${winner.name} WINS!`;
      ui.winnerTitle.style.color = winner.color;
      ui.winnerSub.textContent = `${winner.def.roleName} (${winner.def.skillName}) claimed the desktop!`;
      ui.winnerStatsGrid.innerHTML = `
        <div class="stat-box"><span>Time</span><strong>${formatTime(state.elapsed)}</strong></div>
        <div class="stat-box"><span>Lowest HP</span><strong>${Math.ceil(winner.lowestHp)} HP</strong></div>
        <div class="stat-box"><span>Damage Dealt</span><strong>${Math.round(winner.damageDealt)}</strong></div>
        <div class="stat-box"><span>KOs Scored</span><strong>${winner.kills}</strong></div>
      `;
    } else {
      ui.winBadge.textContent = "DOUBLE CRASH";
      ui.winBadge.className = "modal-badge gold";
      ui.winnerTitle.textContent = "DRAW!";
      ui.winnerTitle.style.color = "#eab308";
      ui.winnerSub.textContent = "All pointers crashed simultaneously!";
      ui.winnerStatsGrid.innerHTML = `<div class="stat-box"><span>Time</span><strong>${formatTime(state.elapsed)}</strong></div><div class="stat-box"><span>Clicks</span><strong>${state.clicks}</strong></div>`;
    }

    if (ui.winnerBreakdown) {
      const topList = [...state.cursors].sort((a, b) => b.damageDealt - a.damageDealt).slice(0, 6);
      const maxD = Math.max(1, ...topList.map((c) => c.damageDealt));
      const rows = topList.map((c) => `
        <div class="bd-row">
          <span style="color:${c.color}">${c.name}</span>
          <div class="bd-bar-track"><div class="bd-bar-fill" style="width:${(c.damageDealt / maxD) * 100}%;background:${c.color}"></div></div>
          <span class="bd-val">${Math.round(c.damageDealt)}</span>
        </div>
      `).join("");
      ui.winnerBreakdown.innerHTML = `
        <div class="bd-title"><span>DAMAGE BREAKDOWN</span><span>${persistentStats.totalMatches} MATCHES</span></div>
        ${rows}
      `;
    }

    if (ui.winnerOverlay) ui.winnerOverlay.classList.remove("hidden");
    syncButtons();
  }

  // --- Voronoi Territory Calculation & Rendering ---
  function computeVoronoi(trackHold = true, dt = 0) {
    const alive = state.cursors.filter((c) => c.alive);
    if (alive.length === 0) return;

    const counts = new Int32Array(alive.length);
    const stepPx = ARENA_SIZE / VOR_GRID;
    const data = vorImgData ? vorImgData.data : null;
    const isLight = state.lightTheme;
    const ownerGrid = new Int16Array(VOR_GRID * VOR_GRID);

    for (let gy = 0; gy < VOR_GRID; gy++) {
      const wy = (gy + 0.5) * stepPx;
      for (let gx = 0; gx < VOR_GRID; gx++) {
        const wx = (gx + 0.5) * stepPx;
        let bestIdx = 0;
        let bestD = Infinity;
        for (let i = 0; i < alive.length; i++) {
          const c = alive[i];
          const d = (wx - c.x) * (wx - c.x) + (wy - c.y) * (wy - c.y);
          if (d < bestD) {
            bestD = d;
            bestIdx = i;
          }
        }
        ownerGrid[gy * VOR_GRID + gx] = bestIdx;
        counts[bestIdx]++;
      }
    }

    if (data) {
      for (let gy = 0; gy < VOR_GRID; gy++) {
        for (let gx = 0; gx < VOR_GRID; gx++) {
          const idx = gy * VOR_GRID + gx;
          const own = ownerGrid[idx];
          const isEdge =
            (gx > 0 && ownerGrid[idx - 1] !== own) ||
            (gy > 0 && ownerGrid[idx - VOR_GRID] !== own);
          const p = idx * 4;
          if (isEdge) {
            data[p] = isLight ? 15 : 248;
            data[p + 1] = isLight ? 23 : 250;
            data[p + 2] = isLight ? 42 : 252;
            data[p + 3] = isLight ? 75 : 85;
          } else {
            const [r, g, b] = alive[own].rgb;
            data[p] = r;
            data[p + 1] = g;
            data[p + 2] = b;
            data[p + 3] = isLight ? 52 : 66;
          }
        }
      }
      vorCtx.putImageData(vorImgData, 0, 0);
    }

    const totalCells = VOR_GRID * VOR_GRID;
    state.voronoiShares = {};
    let topShare = 0;
    let topCursor = null;
    for (let i = 0; i < alive.length; i++) {
      const share = (counts[i] / totalCells) * 100;
      state.voronoiShares[alive[i].uid] = share;
      if (share > topShare) {
        topShare = share;
        topCursor = alive[i];
      }
    }

    if (trackHold && topCursor && topShare >= 78 && alive.length >= 2) {
      if (state.voronoiLeaderUid === topCursor.uid) {
        state.voronoiLeaderHold += dt;
        if (state.voronoiLeaderHold >= 2.5) {
          checkVictory(topCursor);
        }
      } else {
        state.voronoiLeaderUid = topCursor.uid;
        state.voronoiLeaderHold = 0;
      }
    } else if (trackHold) {
      state.voronoiLeaderHold = 0;
      state.voronoiLeaderUid = null;
    }

    if (ui.voronoiHoldPill) {
      const showHold = state.mode === "voronoi" && topCursor && topShare >= 78 && alive.length >= 2 && !state.finished;
      ui.voronoiHoldPill.classList.toggle("hidden", !showHold);
      if (showHold) {
        ui.voronoiHoldPill.textContent = `${topCursor.name} ${Math.round(topShare)}% · ${state.voronoiLeaderHold.toFixed(1)}s / 2.5s`;
        ui.voronoiHoldPill.style.borderColor = topCursor.color;
      }
    }
  }

  // --- Physics Step ---
  function stepPhysics(dt) {
    const W = ARENA_SIZE;
    const H = ARENA_SIZE;
    const cx = W / 2;
    const cy = H / 2;
    const arenaId = getActiveArenaMode().id;

    if (!state.mods.noShrink && (arenaId === "shrink" || state.mode === "swarm") && state.elapsed >= 10) {
      if (!state.zoneTriggered) {
        state.zoneTriggered = true;
        sound.playDuelAlert();
        pushKillFeed("▣ DESKTOP BORDER SHRINKING!", "#f43f5e");
      }
      if (ui.zoneBanner) ui.zoneBanner.classList.remove("hidden");
      state.wallInset = Math.min(115, state.wallInset + 8.5 * dt);
    }

    const minB = state.wallInset;
    const maxB = W - state.wallInset;

    // Push loot inside shrinking border
    for (const lt of state.loots) {
      lt.x = clamp(lt.x, minB + 22, maxB - 22);
      lt.y = clamp(lt.y, minB + 22, maxB - 22);
    }

    if (state.mods.drops) {
      state.lootTimer -= dt;
      if (state.lootTimer <= 0) {
        state.lootTimer = state.mode === "swarm" ? 3.2 : 5.5;
        if (state.loots.length < 2) {
          const type = LOOT_TYPES[Math.floor(Math.random() * LOOT_TYPES.length)];
          const ang = Math.random() * TWO_PI;
          const r = Math.random() * Math.max(20, (maxB - minB) * 0.34 - 22);
          state.loots.push({ ...type, x: cx + Math.cos(ang) * r, y: cy + Math.sin(ang) * r, pulse: 0 });
        }
      }
    }

    for (let i = state.loots.length - 1; i >= 0; i--) {
      const lt = state.loots[i];
      lt.pulse += 5 * dt;
      for (const c of state.cursors) {
        if (!c.alive) continue;
        if (Math.hypot(c.x - lt.x, c.y - lt.y) <= c.radius + 15) {
          sound.playDoubleClick();
          spawnParticles(lt.x, lt.y, lt.color, 18, 220);
          spawnText(c.x, c.y - c.radius - 14, lt.label, lt.color, 1.1);
          pushKillFeed(`${lt.icon} ${c.name} clicked ${lt.label}`, lt.color);
          if (lt.id === "repair") c.hp = Math.min(c.maxHp, c.hp + 25);
          else if (lt.id === "shield") c.shield = Math.min(40, c.shield + 25);
          else if (lt.id === "dpi") c.overclockTimer = 4.5;
          state.loots.splice(i, 1);
          state.hudDirty = true;
          break;
        }
      }
    }

    // Marquee Selection Traps (pulls & zaps rivals inside dashed box)
    for (let i = state.traps.length - 1; i >= 0; i--) {
      const tr = state.traps[i];
      tr.life -= dt;
      for (const c of state.cursors) {
        if (!c.alive || c === tr.owner || c.isPlayer) continue;
        if (Math.abs(c.x - tr.x) <= tr.r && Math.abs(c.y - tr.y) <= tr.r) {
          c.vx += (tr.x - c.x) * 3.2 * dt;
          c.vy += (tr.y - c.y) * 3.2 * dt;
        }
      }
      tr.tick -= dt;
      if (tr.tick <= 0) {
        tr.tick = 0.34;
        for (const c of state.cursors) {
          if (!c.alive || c === tr.owner) continue;
          if (Math.abs(c.x - tr.x) <= tr.r && Math.abs(c.y - tr.y) <= tr.r) {
            c.lagTimer = Math.max(c.lagTimer, 0.65);
            applyDamage(tr.owner, c, 2.8, c.x, c.y, tr.x - c.x, tr.y - c.y, false, 55);
          }
        }
      }
      if (tr.life <= 0) state.traps.splice(i, 1);
    }

    // Move Cursors
    for (const c of state.cursors) {
      if (!c.alive) continue;
      for (const k in c.hitCooldowns) {
        c.hitCooldowns[k] -= dt;
        if (c.hitCooldowns[k] <= 0) delete c.hitCooldowns[k];
      }
      if (c.parryCooldown > 0) c.parryCooldown -= dt;
      if (c.flashTimer > 0) c.flashTimer -= dt;
      if (c.clickAnim > 0) c.clickAnim = Math.max(0, c.clickAnim - dt);
      if (c.lagTimer > 0) c.lagTimer -= dt;
      if (c.overclockTimer > 0) c.overclockTimer -= dt;
      if (c.reflectCooldown > 0) c.reflectCooldown -= dt;
      if (c.pulseCooldown > 0) c.pulseCooldown -= dt;
      if (c.zoneBurnTick > 0) c.zoneBurnTick -= dt;
      if (c.lastHitTimer > 0) {
        c.lastHitTimer -= dt;
        if (c.lastHitTimer <= 0) c.lastHitBy = null;
      }
      if (c.slamTimer > 0) {
        c.slamTimer -= dt;
        if (c.slamTimer <= 0) c.slamBy = null;
      }
      c.spinAngle += dt * (isOverclock(c) ? 8.5 : c.lagTimer > 0 ? 2.8 : 5.2);
      const sqBlend = Math.min(1, dt * 15);
      c.scaleX += (1 - (c.scaleX || 1)) * sqBlend;
      c.scaleY += (1 - (c.scaleY || 1)) * sqBlend;
      if (c.ghostTimer > 0) c.ghostTimer -= dt;

      if (c.isPlayer) {
        // Responsive pointer follow capped smoothly + genuine knockback recoil
        const tx = clamp(state.pointer.x, minB + c.radius, maxB - c.radius);
        const ty = clamp(state.pointer.y, minB + c.radius, maxB - c.radius);
        const dx = tx - c.x;
        const dy = ty - c.y;
        const dist = Math.hypot(dx, dy);
        const maxMove = 860 * dt;
        const stepLen = dist > 0.001 ? Math.min(dist, maxMove) : 0;
        const steerVx = dist > 0.5 ? (dx / dist) * (stepLen / Math.max(dt, 0.008)) : 0;
        const steerVy = dist > 0.5 ? (dy / dist) * (stepLen / Math.max(dt, 0.008)) : 0;

        const rDecay = Math.pow(0.015, dt);
        c.recoilVx *= rDecay;
        c.recoilVy *= rDecay;

        c.vx = steerVx + c.recoilVx;
        c.vy = steerVy + c.recoilVy;
        c.x = clamp(c.x + c.vx * dt, minB + c.radius, maxB - c.radius);
        c.y = clamp(c.y + c.vy * dt, minB + c.radius, maxB - c.radius);
        if (dist > 2) {
          c.angle = lerpAngle(c.angle, Math.atan2(dy, dx), dt * 20);
        }
        state.pointer.speed = Math.hypot(steerVx, steerVy);
      } else {
        let nearest = null;
        let bestD = Infinity;
        for (const o of state.cursors) {
          if (!o.alive || o === c) continue;
          const d = Math.hypot(o.x - c.x, o.y - c.y);
          if (d < bestD) {
            bestD = d;
            nearest = o;
          }
        }

        const ocMul = isOverclock(c) ? 1.28 : 1.0;
        const lagMul = c.lagTimer > 0 ? 0.68 : 1.0;
        const dpiMul = c.overclockTimer > 0 ? 1.3 : 1.0;
        const hyperMul = state.mods.hyper ? 1.24 : 1.0;
        const domMul = state.mode === "voronoi" && (state.voronoiShares[c.uid] || 0) >= 45 ? 1.15 : 1.0;
        const desiredSpd = c.baseSpeed * c.speedScale * ocMul * lagMul * dpiMul * hyperMul * domMul;

        // Opportunistic Click Drop grab when nearby or low HP
        let dropTarget = null;
        let dropDist = Infinity;
        for (const lt of state.loots) {
          const ld = Math.hypot(lt.x - c.x, lt.y - c.y);
          const wantRange = c.hp / c.maxHp < 0.65 && lt.id === "repair" ? 240 : 155;
          if (ld < wantRange && ld < dropDist) {
            dropDist = ld;
            dropTarget = lt;
          }
        }

        c.dashCooldown -= dt;
        if (dropTarget && dropDist > 12) {
          c.vx += ((dropTarget.x - c.x) / dropDist) * 360 * dt;
          c.vy += ((dropTarget.y - c.y) / dropDist) * 360 * dt;
        } else if (nearest && bestD > 0.001) {
          // Lead aiming & flank curve prevent repetitive head-on parry stalls
          const leadX = nearest.x + nearest.vx * (c.id === "arrow" ? 0.16 : 0.09);
          const leadY = nearest.y + nearest.vy * (c.id === "arrow" ? 0.16 : 0.09);
          const ldx = leadX - c.x;
          const ldy = leadY - c.y;
          const ld = Math.hypot(ldx, ldy) || 1;
          const dirX = ldx / ld;
          const dirY = ldy / ld;
          const perpX = -dirY * c.strafeSign;
          const perpY = dirX * c.strafeSign;

          if (c.dashCooldown <= 0 && bestD > 58) {
            c.dashCooldown = (c.id === "arrow" ? 0.66 : c.id === "hand" ? 0.78 : 0.88) + Math.random() * 0.45;
            const dashImp = c.id === "arrow" ? 335 : c.id === "hand" ? 310 : 280;
            const curveRatio = c.id === "cross" ? 0.42 : c.id === "pen" ? 0.34 : 0.24;
            c.vx += (dirX + perpX * curveRatio) * dashImp;
            c.vy += (dirY + perpY * curveRatio) * dashImp;
            c.scaleX = 1.24;
            c.scaleY = 0.8;
            spawnAfterimage(c, 0.28);
            if (c.id === "pen" && Math.random() < 0.5) c.strafeSign *= -1;
            spawnParticles(c.x, c.y, c.color, 6, 175, true, Math.atan2(-dirY, -dirX), 0.7);
          } else {
            // Archetype-specific spacing & orbiting behavior
            if (c.id === "cross" && bestD < 155) {
              c.vx += (perpX * 260 - dirX * 95) * dt;
              c.vy += (perpY * 260 - dirY * 95) * dt;
            } else {
              const orbitBias = c.id === "marquee" || c.id === "pen" ? 135 : 95;
              c.vx += (dirX * 255 + perpX * orbitBias) * dt;
              c.vy += (dirY * 255 + perpY * orbitBias) * dt;
            }
          }
        }

        const curSpd = Math.hypot(c.vx, c.vy) || 1;
        const blended = curSpd + (desiredSpd - curSpd) * Math.min(1, dt * 5.2);
        c.vx = (c.vx / curSpd) * blended;
        c.vy = (c.vy / curSpd) * blended;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.angle = lerpAngle(c.angle, Math.atan2(c.vy, c.vx), dt * 14);
        if ((blended > c.baseSpeed * 1.22 || isOverclock(c)) && c.ghostTimer <= 0) {
          c.ghostTimer = 0.055;
          spawnAfterimage(c, isOverclock(c) ? 0.24 : 0.16);
        }

        // Border Bounce + Hand Wall Slam + Active Shrink Zone Burn
        let hitWall = false;
        let inX = 0;
        let inY = 0;
        let wx = c.x;
        let wy = c.y;
        if (c.x - c.radius < minB) { c.x = minB + c.radius; c.vx = Math.abs(c.vx); hitWall = true; inX = 1; wx = minB; }
        else if (c.x + c.radius > maxB) { c.x = maxB - c.radius; c.vx = -Math.abs(c.vx); hitWall = true; inX = -1; wx = maxB; }
        if (c.y - c.radius < minB) { c.y = minB + c.radius; c.vy = Math.abs(c.vy); hitWall = true; inY = 1; wy = minB; }
        else if (c.y + c.radius > maxB) { c.y = maxB - c.radius; c.vy = -Math.abs(c.vy); hitWall = true; inY = -1; wy = maxB; }

        if (hitWall) {
          sound.playBounce();
          state.wallFlash = 0.5;
          const wallAng = Math.atan2(inY, inX);
          if (curSpd > 330) {
            c.scaleX = 0.82;
            c.scaleY = 1.2;
            spawnParticles(wx, wy, c.color, 6, 220, true, wallAng, 0.9);
          }
          if (Math.random() < 0.45) c.strafeSign *= -1;
          if (c.slamBy && c.slamBy.alive && c.slamTimer > 0) {
            const slammer = c.slamBy;
            c.slamBy = null;
            c.slamTimer = 0;
            const sDmg = 5 + (slammer.handBonusDmg || 0);
            state.shockwaves.push({ x: c.x, y: c.y, r: c.radius, maxR: c.radius + 78, color: "#f43f5e", life: 0.3, maxLife: 0.3 });
            spawnImpact(wx, wy, "#f43f5e", 46, 10, wallAng);
            spawnParticles(wx, wy, "#f43f5e", 16, 360, true, wallAng, 1.05);
            state.hitStop = Math.max(state.hitStop, 0.04);
            triggerShake(9.5, 0.18);
            spawnText(c.x, c.y - c.radius - 14, `💥 WALL SLAM! -${sDmg}`, "#f43f5e", 1.15);
            applyDamage(slammer, c, sDmg, c.x, c.y, cx - c.x, cy - c.y, false, 80);
            if (!c.alive) continue;
          }
        }

        const nearBorder =
          c.x - c.radius <= minB + 4 || c.x + c.radius >= maxB - 4 ||
          c.y - c.radius <= minB + 4 || c.y + c.radius >= maxB - 4;
        if (state.wallInset > WALL_PAD + 6 && nearBorder && c.zoneBurnTick <= 0) {
          c.zoneBurnTick = 0.48;
          const zoneAttr = c.lastHitBy && c.lastHitBy.alive ? c.lastHitBy : null;
          spawnText(c.x, c.y - c.radius - 14, "-4 ZONE", "#ef4444", 0.92);
          spawnParticles(c.x, c.y, "#ef4444", 6, 150);
          applyDamage(zoneAttr, c, 4, c.x, c.y, cx - c.x, cy - c.y, false, 95);
          if (!c.alive) continue;
        }
      }

      // Icons Obstacles
      for (const bmp of state.bumpers) {
        const dx = c.x - bmp.x;
        const dy = c.y - bmp.y;
        const d = Math.hypot(dx, dy);
        const minD = c.radius + bmp.r;
        if (d < minD && d > 0.001) {
          const nx = dx / d;
          const ny = dy / d;
          c.x = bmp.x + nx * minD;
          c.y = bmp.y + ny * minD;
          if (!c.isPlayer) {
            const dot = c.vx * nx + c.vy * ny;
            if (dot < 0) { c.vx -= 2 * dot * nx; c.vy -= 2 * dot * ny; }
            const tx = -ny * c.strafeSign;
            const ty = nx * c.strafeSign;
            c.vx += nx * 130 + tx * 65;
            c.vy += ny * 130 + ty * 65;
          }
          bmp.flash = 1.0;
          sound.playBounce();
        }
      }

      c.trail.push({ x: c.x, y: c.y });
      if (c.trail.length > 9) c.trail.shift();
    }

    // Cursor vs Cursor Elastic Clash & Parry / Combat
    for (let i = 0; i < state.cursors.length; i++) {
      const a = state.cursors[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < state.cursors.length; j++) {
        const b = state.cursors[j];
        if (!b.alive) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const minD = a.radius + b.radius;
        if (d < minD + 3 && d > 0.001) {
          const nx = dx / d;
          const ny = dy / d;
          if (d < minD) {
            const ov = minD - d;
            if (!a.isPlayer && !b.isPlayer) {
              a.x -= nx * ov * 0.5; a.y -= ny * ov * 0.5;
              b.x += nx * ov * 0.5; b.y += ny * ov * 0.5;
            } else if (a.isPlayer) {
              b.x += nx * ov; b.y += ny * ov;
            } else {
              a.x -= nx * ov; a.y -= ny * ov;
            }
          }
          if (!a.isPlayer && !b.isPlayer) {
            const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
            if (vn < 0) {
              a.vx += vn * nx; a.vy += vn * ny;
              b.vx -= vn * nx; b.vy -= vn * ny;
            }
          } else {
            const bot = a.isPlayer ? b : a;
            const pl = a.isPlayer ? a : b;
            const bnx = a.isPlayer ? nx : -nx;
            const bny = a.isPlayer ? ny : -ny;
            const relVn = (bot.vx - pl.vx) * bnx + (bot.vy - pl.vy) * bny;
            if (relVn < 0) {
              bot.vx -= 1.8 * relVn * bnx;
              bot.vy -= 1.8 * relVn * bny;
            }
          }

          // Strict tip-to-tip parry check so duels stay kinetic instead of stalling
          const spdA = Math.hypot(a.vx, a.vy);
          const spdB = Math.hypot(b.vx, b.vy);
          const dotA = ((b.x - a.x) * Math.cos(a.angle) + (b.y - a.y) * Math.sin(a.angle)) / Math.max(1, d);
          const dotB = ((a.x - b.x) * Math.cos(b.angle) + (a.y - b.y) * Math.sin(b.angle)) / Math.max(1, d);

          if (dotA > 0.86 && dotB > 0.86 && spdA > 180 && spdB > 180 && a.parryCooldown <= 0 && b.parryCooldown <= 0) {
            a.parryCooldown = 0.75;
            b.parryCooldown = 0.75;
            a.clickAnim = 0.16;
            b.clickAnim = 0.16;
            a.scaleX = 0.78;
            a.scaleY = 1.24;
            b.scaleX = 0.78;
            b.scaleY = 1.24;
            state.clicks += 1;
            if (ui.clashPill) ui.clashPill.textContent = `${state.clicks} Clicks`;
            sound.playParry();
            const px = (a.x + b.x) * 0.5;
            const py = (a.y + b.y) * 0.5;
            const perpAng = Math.atan2(ny, nx) + Math.PI / 2;
            spawnRipple(px, py, "#eab308", 46);
            spawnImpact(px, py, "#eab308", 44, 10);
            spawnParticles(px, py, "#eab308", 8, 350, true, perpAng, 0.45);
            spawnParticles(px, py, "#ffffff", 8, 350, true, perpAng + Math.PI, 0.45);
            state.slashes.push({ x: px, y: py, ang: 0, color: "#eab308", life: 0.24, maxLife: 0.24, parry: true });
            spawnText(px, py - 10, "PARRY!", "#eab308", 1.05);
            const perpX = -ny;
            const perpY = nx;
            if (!a.isPlayer) {
              a.vx -= nx * 135 + perpX * 95 * a.strafeSign;
              a.vy -= ny * 135 + perpY * 95 * a.strafeSign;
              a.strafeSign *= -1;
            }
            if (!b.isPlayer) {
              b.vx += nx * 135 - perpX * 95 * b.strafeSign;
              b.vy += ny * 135 - perpY * 95 * b.strafeSign;
            }
            state.hitStop = Math.max(state.hitStop, 0.042);
            triggerShake(6, 0.12);
          } else {
            // Attacker based on tip alignment + momentum
            const aReady = !(a.hitCooldowns[b.uid] > 0);
            const bReady = !(b.hitCooldowns[a.uid] > 0);
            const scoreA = dotA + spdA / 900;
            const scoreB = dotB + spdB / 900;
            if (aReady && (scoreA >= scoreB || !bReady)) {
              const rateMul = a.speedScale * (a.isPlayer ? clamp(spdA / 460, 0.85, 1.35) : 1);
              a.hitCooldowns[b.uid] = Math.max(0.18, 0.26 / rateMul);
              const velBonus = a.isPlayer ? clamp(spdA / 480, 0.85, 1.35) : 1.0;
              const dmg = Math.round(a.damage * velBonus * (isOverclock(a) ? 1.7 : 1) * (a.overclockTimer > 0 ? 1.3 : 1));
              state.clicks += 1;
              if (ui.clashPill) ui.clashPill.textContent = `${state.clicks} Clicks`;
              applyDamage(a, b, dmg, (a.x + b.x) * 0.5, (a.y + b.y) * 0.5, dx, dy, true);
              if (!a.isPlayer) { a.vx -= nx * 95; a.vy -= ny * 95; }
            } else if (bReady && b.alive) {
              const rateMul = b.speedScale;
              b.hitCooldowns[a.uid] = Math.max(0.18, 0.26 / rateMul);
              const dmg = Math.round(b.damage * (isOverclock(b) ? 1.7 : 1) * (b.overclockTimer > 0 ? 1.3 : 1));
              state.clicks += 1;
              if (ui.clashPill) ui.clashPill.textContent = `${state.clicks} Clicks`;
              applyDamage(b, a, dmg, (a.x + b.x) * 0.5, (a.y + b.y) * 0.5, -dx, -dy, true);
              if (!b.isPlayer) { b.vx += nx * 95; b.vy += ny * 95; }
            }
          }
        }
      }
    }

    // Ping Bolts (CROSS)
    for (let i = state.bolts.length - 1; i >= 0; i--) {
      const p = state.bolts[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.skipTimer > 0) p.skipTimer -= dt;
      let remove = p.life <= 0;
      if (!remove) {
        if (p.x < minB || p.x > maxB) {
          if (p.bouncesLeft > 0) { p.bouncesLeft--; p.vx *= -1; p.x = clamp(p.x, minB, maxB); p.skipTimer = 0; }
          else remove = true;
        }
        if (!remove && (p.y < minB || p.y > maxB)) {
          if (p.bouncesLeft > 0) { p.bouncesLeft--; p.vy *= -1; p.y = clamp(p.y, minB, maxB); p.skipTimer = 0; }
          else remove = true;
        }
      }
      if (!remove) {
        for (const t of state.cursors) {
          if (!t.alive || t === p.owner) continue;
          if (t.uid === p.skipUid && p.skipTimer > 0) continue;
          if (Math.hypot(t.x - p.x, t.y - p.y) <= t.radius + 7) {
            applyDamage(p.owner, t, p.damage, p.x, p.y, p.vx, p.vy, false, 65);
            remove = true;
            break;
          }
        }
      }
      if (remove) state.bolts.splice(i, 1);
    }

    if (state.mode === "voronoi") {
      computeVoronoi(true, dt);
    }
  }

  function updateVisuals(dt, rawDt = dt) {
    if (state.wallFlash > 0) state.wallFlash = Math.max(0, state.wallFlash - dt * 2.8);
    for (const bmp of state.bumpers) {
      if (bmp.flash > 0) bmp.flash = Math.max(0, bmp.flash - dt * 3);
    }
    let kfChanged = false;
    for (let i = state.killFeedItems.length - 1; i >= 0; i--) {
      state.killFeedItems[i].life -= rawDt;
      if (state.killFeedItems[i].life <= 0) { state.killFeedItems.splice(i, 1); kfChanged = true; }
    }
    if (kfChanged) renderKillFeed();
    for (let i = state.ripples.length - 1; i >= 0; i--) {
      const rp = state.ripples[i];
      rp.life -= dt;
      rp.r = 6 + (rp.maxR - 6) * (1 - rp.life / rp.maxLife);
      if (rp.life <= 0) state.ripples.splice(i, 1);
    }
    for (let i = state.shockwaves.length - 1; i >= 0; i--) {
      const sw = state.shockwaves[i];
      sw.life -= dt;
      sw.r = 10 + (sw.maxR - 10) * (1 - sw.life / sw.maxLife);
      if (sw.life <= 0) state.shockwaves.splice(i, 1);
    }
    for (let i = state.siphons.length - 1; i >= 0; i--) {
      state.siphons[i].life -= dt;
      if (state.siphons[i].life <= 0) state.siphons.splice(i, 1);
    }
    for (let i = state.tethers.length - 1; i >= 0; i--) {
      const th = state.tethers[i];
      th.life -= dt;
      const toC = state.cursors.find((c) => c.uid === th.toUid);
      if (th.life <= 0 || !toC || !toC.alive || toC.slamTimer <= 0) state.tethers.splice(i, 1);
    }
    for (let i = state.beams.length - 1; i >= 0; i--) {
      state.beams[i].life -= dt;
      if (state.beams[i].life <= 0) state.beams.splice(i, 1);
    }
    for (let i = state.slashes.length - 1; i >= 0; i--) {
      state.slashes[i].life -= dt;
      if (state.slashes[i].life <= 0) state.slashes.splice(i, 1);
    }
    for (let i = state.impacts.length - 1; i >= 0; i--) {
      state.impacts[i].life -= rawDt;
      if (state.impacts[i].life <= 0) state.impacts.splice(i, 1);
    }
    for (let i = state.afterimages.length - 1; i >= 0; i--) {
      state.afterimages[i].life -= dt;
      if (state.afterimages[i].life <= 0) state.afterimages.splice(i, 1);
    }
    for (let i = state.shatterCracks.length - 1; i >= 0; i--) {
      state.shatterCracks[i].life -= dt;
      if (state.shatterCracks[i].life <= 0) state.shatterCracks.splice(i, 1);
    }
    const drag = Math.pow(0.18, dt);
    for (let i = state.shatterShards.length - 1; i >= 0; i--) {
      const sh = state.shatterShards[i];
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.vx *= drag; sh.vy *= drag;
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
    if (state.duelAlertTimer > 0) {
      state.duelAlertTimer -= rawDt;
      if (state.duelAlertTimer <= 0 && ui.duelAlertBanner) {
        ui.duelAlertBanner.classList.remove("show");
      }
    }
    if (state.shakeTime > 0) {
      state.shakeTime -= rawDt;
      if (state.shakeTime <= 0) state.shakeIntensity = 0;
    }
  }

  // --- Render ---
  function render() {
    const W = ARENA_SIZE;
    const H = ARENA_SIZE;
    const cx = W / 2;
    const cy = H / 2;
    const isLight = state.lightTheme;

    ctx.save();
    if (typeof ctx.setTransform === "function") {
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    }
    ctx.fillStyle = isLight ? "#ffffff" : "#0b1120";
    ctx.fillRect(0, 0, W, H);

    if (state.koPending) {
      const prog = 1 - clamp(state.koTimer / (state.koDuration || 2.0), 0, 1);
      const zoomCurve = Math.sin(prog * Math.PI);
      const zoom = 1 + 0.14 * zoomCurve;
      const fx = clamp(state.koFocus.x, W * 0.25, W * 0.75);
      const fy = clamp(state.koFocus.y, H * 0.25, H * 0.75);
      ctx.translate(cx, cy);
      ctx.scale(zoom, zoom);
      ctx.translate(-cx - (fx - cx) * 0.28 * zoomCurve, -cy - (fy - cy) * 0.28 * zoomCurve);
    }

    if (state.shakeTime > 0) {
      ctx.translate((Math.random() - 0.5) * state.shakeIntensity * 2, (Math.random() - 0.5) * state.shakeIntensity * 2);
    }

    // Desktop Dot / Line Grid
    ctx.fillStyle = isLight ? "#ffffff" : "#090f1d";
    ctx.fillRect(WALL_PAD, WALL_PAD, W - WALL_PAD * 2, H - WALL_PAD * 2);

    if (state.mode === "voronoi" && vorCanvas && vorImgData) {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(vorCanvas, WALL_PAD, WALL_PAD, W - WALL_PAD * 2, H - WALL_PAD * 2);
      ctx.restore();
    }

    ctx.fillStyle = isLight ? "rgba(15, 23, 42, 0.13)" : "rgba(148, 163, 184, 0.14)";
    for (let x = 32; x <= W - 32; x += 28) {
      for (let y = 32; y <= H - 32; y += 28) {
        ctx.fillRect(x - 1, y - 1, 2, 2);
      }
    }

    // Selection Marquee Traps with OS Resize Handles
    for (const tr of state.traps) {
      const alpha = clamp(tr.life / tr.maxLife, 0, 1);
      const rgb = Array.isArray(tr.rgb) ? tr.rgb.join(", ") : "236, 72, 153";
      const x0 = tr.x - tr.r;
      const y0 = tr.y - tr.r;
      const size = tr.r * 2;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = `rgba(${rgb}, 0.14)`;
      ctx.fillRect(x0, y0, size, size);
      ctx.strokeStyle = tr.color;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 5]);
      ctx.lineDashOffset = -performance.now() * 0.03;
      ctx.strokeRect(x0, y0, size, size);
      ctx.setLineDash([]);
      ctx.fillStyle = "#ffffff";
      const corners = [[x0, y0], [x0 + size, y0], [x0, y0 + size], [x0 + size, y0 + size]];
      for (const [hx, hy] of corners) {
        ctx.fillRect(hx - 3, hy - 3, 6, 6);
        ctx.strokeRect(hx - 3, hy - 3, 6, 6);
      }

      // Animated inward pull chevrons so trap gravity is unmistakable
      const pullOff = ((performance.now() * 0.025) % 14);
      const chevs = [
        [tr.x, y0 + 10 + pullOff, 0, 1],
        [tr.x, y0 + size - 10 - pullOff, 0, -1],
        [x0 + 10 + pullOff, tr.y, 1, 0],
        [x0 + size - 10 - pullOff, tr.y, -1, 0],
      ];
      ctx.strokeStyle = tr.color;
      ctx.lineWidth = 2;
      for (const [cxp, cyp, dxp, dyp] of chevs) {
        const px = -dyp;
        const py = dxp;
        ctx.beginPath();
        ctx.moveTo(cxp - dxp * 4 + px * 5, cyp - dyp * 4 + py * 5);
        ctx.lineTo(cxp + dxp * 3, cyp + dyp * 3);
        ctx.lineTo(cxp - dxp * 4 - px * 5, cyp - dyp * 4 - py * 5);
        ctx.stroke();
      }

      // High-contrast label tag on top edge
      ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
      ctx.fillRect(x0 + 4, y0 + 4, 66, 15);
      ctx.fillStyle = "#fbcfe8";
      ctx.font = "800 9px 'Segoe UI', sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText("TRAP · SLOW", x0 + 8, y0 + 12);
      ctx.restore();
    }

    // Desktop Obstacles (Folder, Trash, Window, Terminal silhouettes)
    for (const bmp of state.bumpers) {
      ctx.save();
      ctx.translate(bmp.x, bmp.y);
      ctx.beginPath();
      ctx.arc(0, 0, bmp.r, 0, TWO_PI);
      ctx.fillStyle = bmp.flash > 0 ? "#fef9c3" : isLight ? "#f1f5f9" : "#1e293b";
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = isLight ? "#0f172a" : "#94a3b8";
      ctx.stroke();

      ctx.strokeStyle = bmp.flash > 0 ? "#b45309" : isLight ? "#0f172a" : "#e2e8f0";
      ctx.fillStyle = ctx.strokeStyle;
      ctx.lineWidth = 1.7;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      if (bmp.kind === "folder") {
        ctx.beginPath();
        ctx.moveTo(-8, -5); ctx.lineTo(-2, -5); ctx.lineTo(0, -3); ctx.lineTo(8, -3);
        ctx.lineTo(8, 6); ctx.lineTo(-8, 6); ctx.closePath();
        ctx.stroke();
      } else if (bmp.kind === "trash") {
        ctx.beginPath();
        ctx.moveTo(-7, -5); ctx.lineTo(7, -5);
        ctx.moveTo(-3, -7); ctx.lineTo(3, -7);
        ctx.strokeRect(-5, -5, 10, 11);
        ctx.moveTo(-2, -2); ctx.lineTo(-2, 3);
        ctx.moveTo(2, -2); ctx.lineTo(2, 3);
        ctx.stroke();
      } else if (bmp.kind === "terminal") {
        ctx.strokeRect(-8, -6, 16, 12);
        ctx.beginPath();
        ctx.moveTo(-5, -2); ctx.lineTo(-1, 0); ctx.lineTo(-5, 2);
        ctx.moveTo(1, 2); ctx.lineTo(5, 2);
        ctx.stroke();
      } else {
        ctx.strokeRect(-8, -6, 16, 12);
        ctx.beginPath();
        ctx.moveTo(-8, -2); ctx.lineTo(8, -2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Click Drops
    for (const lt of state.loots) {
      const r = 13 + Math.sin(lt.pulse) * 2;
      ctx.save();
      ctx.beginPath();
      ctx.arc(lt.x, lt.y, r, 0, TWO_PI);
      ctx.fillStyle = isLight ? "#ffffff" : "#0f172a";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = lt.color;
      ctx.stroke();
      ctx.fillStyle = lt.color;
      ctx.font = "900 12px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(lt.icon, lt.x, lt.y + 1);
      ctx.font = "800 9px 'Segoe UI', sans-serif";
      ctx.fillText(lt.label, lt.x, lt.y + r + 10);
      ctx.restore();
    }

    // Click Ripples & Shockwaves
    for (const rp of state.ripples) {
      ctx.save();
      ctx.globalAlpha = clamp(rp.life / rp.maxLife, 0, 1) * 0.85;
      ctx.strokeStyle = rp.color;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    }
    for (const sw of state.shockwaves) {
      ctx.save();
      ctx.globalAlpha = clamp(sw.life / sw.maxLife, 0, 1);
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
    }

    // HAND Drag & Slam Elastic Grab Tethers
    for (const th of state.tethers) {
      const fromC = state.cursors.find((c) => c.uid === th.fromUid);
      const toC = state.cursors.find((c) => c.uid === th.toUid);
      if (!fromC || !toC || !fromC.alive || !toC.alive) continue;
      ctx.save();
      ctx.globalAlpha = clamp(th.life / th.maxLife, 0, 1) * 0.85;
      ctx.strokeStyle = th.color;
      ctx.lineWidth = 2.6;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(fromC.x, fromC.y);
      ctx.lineTo(toC.x, toC.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = th.color;
      ctx.beginPath();
      ctx.arc(toC.x, toC.y, 4.5, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    // WAIT Emerald HP-Siphon Drain Beams & Orbs
    for (const sp of state.siphons) {
      const toC = state.cursors.find((c) => c.uid === sp.toUid);
      if (!toC || !toC.alive) continue;
      const t = 1 - clamp(sp.life / sp.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = clamp(sp.life / sp.maxLife, 0, 1) * 0.85;
      ctx.strokeStyle = sp.color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(sp.x1, sp.y1);
      ctx.lineTo(toC.x, toC.y);
      ctx.stroke();
      for (let k = 0; k < 3; k++) {
        const u = clamp(t * 1.15 - k * 0.16, 0, 1);
        const ox = sp.x1 + (toC.x - sp.x1) * u;
        const oy = sp.y1 + (toC.y - sp.y1) * u;
        ctx.fillStyle = "#a7f3d0";
        ctx.beginPath();
        ctx.arc(ox, oy, 4 - k * 0.7, 0, TWO_PI);
        ctx.fill();
      }
      ctx.restore();
    }

    // ARROW Pierce & PEN Reflect Counter-Beams
    for (const bm of state.beams) {
      const a = clamp(bm.life / bm.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a * 0.92;
      ctx.strokeStyle = bm.color;
      ctx.lineWidth = (bm.width || 3.5) * a + 1;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(bm.x1, bm.y1);
      ctx.lineTo(bm.x2, bm.y2);
      ctx.stroke();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }

    // Clash Slash Arcs & Crossed Parry X-Sparks
    for (const sl of state.slashes) {
      const a = clamp(sl.life / sl.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(sl.x, sl.y);
      if (sl.parry) {
        ctx.strokeStyle = sl.color;
        ctx.lineWidth = 3.2;
        ctx.lineCap = "round";
        const r = 13 + (1 - a) * 8;
        ctx.beginPath();
        ctx.moveTo(-r, -r); ctx.lineTo(r, r);
        ctx.moveTo(r, -r); ctx.lineTo(-r, r);
        ctx.stroke();
      } else {
        ctx.rotate(sl.ang);
        ctx.strokeStyle = sl.color;
        ctx.lineWidth = 3.4 * a + 1;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(-4, 0, 19, -0.78, 0.78);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Ping Bolts (CROSS) with punchy diamond bolts + motion trails
    for (const b of state.bolts) {
      const bLen = Math.hypot(b.vx, b.vy) || 1;
      const ux = b.vx / bLen;
      const uy = b.vy / bLen;
      ctx.save();
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 3.6;
      ctx.lineCap = "round";
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x - ux * 20, b.y - uy * 20);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = b.color;
      ctx.strokeStyle = isLight ? "#0f172a" : "#ffffff";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 5.8, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Dash Echo Afterimages
    for (const ag of state.afterimages) {
      const a = clamp(ag.life / ag.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = ag.alpha * a;
      ctx.translate(ag.x, ag.y);
      ctx.rotate(ag.angle);
      ctx.scale(ag.scaleX, ag.scaleY);
      drawCursorGlyph(ctx, { id: ag.def.id, color: ag.color, rgb: ag.rgb, spinAngle: 0, flashTimer: 0, clickAnim: 0 }, ag.scale, isLight);
      ctx.restore();
    }

    // Cursors & Tapered Ribbon Trails
    for (const c of state.cursors) {
      if (!c.alive) continue;

      if (c.trail.length > 1) {
        const oc = isOverclock(c);
        const trailRgb = oc ? "239, 68, 68" : (Array.isArray(c.rgb) ? c.rgb.join(", ") : "56, 189, 248");
        const baseW = c.isSwarm ? 4.2 : 6.8;
        ctx.save();
        ctx.lineCap = "round";
        for (let i = 1; i < c.trail.length; i++) {
          const frac = i / (c.trail.length - 1);
          ctx.strokeStyle = `rgba(${trailRgb}, ${((isLight ? 0.42 : 0.36) * frac * frac).toFixed(3)})`;
          ctx.lineWidth = 1.2 + baseW * frac;
          ctx.beginPath();
          ctx.moveTo(c.trail[i - 1].x, c.trail[i - 1].y);
          ctx.lineTo(c.trail[i].x, c.trail[i].y);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (c.shield > 0) {
        ctx.save();
        ctx.strokeStyle = "#0ea5e9";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.radius + 7, 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }

      if (c.lagTimer > 0) {
        ctx.save();
        ctx.strokeStyle = "#10b981";
        ctx.lineWidth = 2.4;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.radius + 5, 0, TWO_PI);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "rgba(6, 78, 59, 0.9)";
        ctx.fillRect(c.x - 16, c.y + c.radius + 3, 32, 13);
        ctx.fillStyle = "#ecfdf5";
        ctx.font = "800 8.5px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("LAG", c.x, c.y + c.radius + 10);
        ctx.restore();
      }

      if (c.slamTimer > 0 && c.slamBy) {
        ctx.save();
        ctx.strokeStyle = "#f43f5e";
        ctx.lineWidth = 2.4;
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.radius + 9, 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }

      if (c.isPlayer && state.running && !state.finished) {
        const ringR = c.radius + 11;
        if (c.pulseCooldown > 0) {
          const pct = clamp(1 - c.pulseCooldown / 1.05, 0, 1);
          ctx.save();
          ctx.strokeStyle = isLight ? "rgba(15, 23, 42, 0.2)" : "rgba(148, 163, 184, 0.25)";
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(c.x, c.y, ringR, 0, TWO_PI);
          ctx.stroke();
          ctx.strokeStyle = c.color;
          ctx.beginPath();
          ctx.arc(c.x, c.y, ringR, -Math.PI / 2, -Math.PI / 2 + TWO_PI * pct);
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.save();
          ctx.strokeStyle = isLight ? "rgba(2, 132, 199, 0.45)" : "rgba(56, 189, 248, 0.5)";
          ctx.lineWidth = 1.6;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.arc(c.x, c.y, ringR, 0, TWO_PI);
          ctx.stroke();
          ctx.restore();
        }
      }

      if (state.drag.uid === c.uid) {
        ctx.save();
        ctx.strokeStyle = isLight ? "#0f172a" : "#38bdf8";
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.radius + 10, 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.angle);
      ctx.scale(c.scaleX || 1, c.scaleY || 1);
      drawCursorGlyph(ctx, c, c.isSwarm ? 0.65 : 1.0, isLight);
      ctx.restore();

      // Label & HP readout above cursor (compact in Swarm!)
      ctx.font = c.isSwarm ? "800 9px 'Segoe UI', sans-serif" : "900 11px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = isLight ? (isOverclock(c) ? "#dc2626" : "#0f172a") : isOverclock(c) ? "#fde047" : "#f8fafc";
      const label = c.isSwarm ? `${Math.ceil(c.hp)}` : `${c.name} • ${Math.ceil(c.hp)}`;
      ctx.fillText(label, c.x, c.y - c.radius - 8);
    }

    // Shatter Cracks & Shards
    for (const cr of state.shatterCracks) {
      const t = 1 - clamp(cr.life / cr.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = clamp(cr.life / cr.maxLife, 0, 1);
      ctx.strokeStyle = cr.color;
      ctx.lineWidth = 2.8 * (1 - t * 0.5);
      ctx.beginPath();
      for (let i = 0; i < cr.count; i++) {
        const ang = cr.baseRot + (i * TWO_PI) / cr.count;
        ctx.moveTo(cr.x + Math.cos(ang) * 4, cr.y + Math.sin(ang) * 4);
        ctx.lineTo(cr.x + Math.cos(ang) * cr.r * (1 + t), cr.y + Math.sin(ang) * cr.r * (1 + t));
      }
      ctx.stroke();
      ctx.restore();
    }

    for (const sh of state.shatterShards) {
      const lifeRatio = clamp(sh.life / sh.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = clamp(lifeRatio * 1.4, 0, 1);
      ctx.translate(sh.x, sh.y);
      ctx.rotate(sh.rot);
      ctx.scale(0.45 + 0.55 * lifeRatio, 0.45 + 0.55 * lifeRatio);
      ctx.fillStyle = sh.color;
      ctx.strokeStyle = sh.stroke;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sh.pts[0].x, sh.pts[0].y);
      for (let k = 1; k < sh.pts.length; k++) ctx.lineTo(sh.pts[k].x, sh.pts[k].y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Geometric Impact Starbursts
    for (const im of state.impacts) {
      const lifeRatio = clamp(im.life / im.maxLife, 0, 1);
      const t = 1 - lifeRatio;
      const rOuter = im.radius * (0.45 + 0.72 * t);
      const rCore = Math.max(3, im.radius * 0.32 * lifeRatio);
      ctx.save();
      ctx.translate(im.x, im.y);
      ctx.globalAlpha = Math.min(1, lifeRatio * 1.45);
      // Crisp bright starburst rays
      for (let k = 0; k < im.rays; k++) {
        const ang = im.rot + (im.directional
          ? ((k / Math.max(1, im.rays - 1)) - 0.5) * 1.75
          : (k * TWO_PI) / im.rays);
        const rayLen = rOuter * (k % 2 === 0 ? 1.0 : 0.72);
        const w = 3.2 * lifeRatio;
        ctx.save();
        ctx.rotate(ang);
        ctx.fillStyle = k % 2 === 0 ? im.color : (isLight ? "#0f172a" : "#ffffff");
        ctx.beginPath();
        ctx.moveTo(rCore * 0.4, -w);
        ctx.lineTo(rayLen, 0);
        ctx.lineTo(rCore * 0.4, w);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      // White-hot flash core
      ctx.beginPath();
      ctx.arc(0, 0, rCore, 0, TWO_PI);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = im.color;
      ctx.stroke();
      ctx.restore();
    }

    // Streak Spark Needles & Particles
    for (const p of state.particles) {
      const a = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      if (p.streak) {
        const spd = Math.hypot(p.vx, p.vy);
        if (spd > 28) {
          const ux = p.vx / spd;
          const uy = p.vy / spd;
          const tail = Math.min(20, Math.max(6, spd * 0.048)) * a;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size * 0.95;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - ux * tail, p.y - uy * tail);
          ctx.stroke();
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = Math.max(1, p.size * 0.4);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - ux * tail * 0.45, p.y - uy * tail * 0.45);
          ctx.stroke();
          ctx.restore();
          continue;
        }
      }
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    // Pop-In Clean Combat Floating Texts
    for (const t of state.texts) {
      const elapsed = t.maxLife - t.life;
      const popIn = elapsed < 0.11 ? 0.65 + 0.45 * Math.sin((elapsed / 0.11) * (Math.PI * 0.5)) : 1.0;
      const alpha = t.life < 0.24 ? clamp(t.life / 0.24, 0, 1) : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(t.x, t.y);
      ctx.scale(popIn, popIn);
      ctx.font = `900 ${Math.round(13.5 * t.scale)}px 'Segoe UI', sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.lineWidth = 3.6;
      const isWhite = t.color === "#ffffff";
      ctx.strokeStyle = isLight && isWhite ? "rgba(255,255,255,0.98)" : "rgba(15,23,42,0.94)";
      ctx.strokeText(t.text, 0, 0);
      ctx.fillStyle = isLight && isWhite ? "#0f172a" : t.color;
      ctx.fillText(t.text, 0, 0);
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    // Outer Border Frame
    const pad = state.wallInset;
    ctx.strokeStyle = state.wallFlash > 0 ? "#0ea5e9" : pad > WALL_PAD + 1 ? "#ef4444" : isLight ? "#0f172a" : "#38bdf8";
    ctx.lineWidth = 4.5;
    ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);

    ctx.restore();

    // Smooth WON! Slam Banner
    if (state.koPending && state.wonSplash && state.wonSplash.elapsed >= state.wonSplash.delay) {
      const sp = state.wonSplash;
      const t = clamp((sp.elapsed - sp.delay) / 0.42, 0, 1);
      const c1 = 1.70158;
      const c3 = c1 + 1;
      const easeOutBack = t <= 0 ? 0 : t >= 1 ? 1 : 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
      const scale = 0.72 + 0.28 * easeOutBack;
      const fadeOut = clamp(state.koTimer / 0.24, 0, 1);

      ctx.save();
      if (typeof ctx.setTransform === "function") ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.globalAlpha = clamp(t * 2.5, 0, 1) * fadeOut;
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);

      const boxW = Math.min(430, W - 54);
      const boxH = 90;
      ctx.fillStyle = "rgba(15, 23, 42, 0.94)";
      ctx.shadowColor = sp.color;
      ctx.shadowBlur = 28;
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, 16);
      else ctx.rect(-boxW / 2, -boxH / 2, boxW, boxH);
      ctx.fill();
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

  // --- HUD & Modals ---
  function buildPickers() {
    if (ui.duelPickerBar) {
      const isDuel = state.mode === "1v1";
      ui.duelPickerBar.classList.toggle("hidden", !isDuel);
      if (isDuel && ui.duelP1Pills && ui.duelP2Pills) {
        const renderPills = (cont, slot) => {
          cont.innerHTML = "";
          CURSORS.forEach((c, idx) => {
            const btn = document.createElement("button");
            btn.className = `duel-pill ${state.duelPair[slot] === idx ? "active" : ""}`;
            btn.style.setProperty("--p-color", c.color);
            btn.textContent = c.name;
            btn.addEventListener("click", () => {
              state.duelPair[slot] = idx;
              resetMatch(false);
            });
            cont.appendChild(btn);
          });
        };
        renderPills(ui.duelP1Pills, 0);
        renderPills(ui.duelP2Pills, 1);
      }
    }

    if (ui.playerPickerBar) {
      const isPlay = state.mode === "play";
      ui.playerPickerBar.classList.toggle("hidden", !isPlay);
      if (isPlay && ui.playerHeroPills) {
        ui.playerHeroPills.innerHTML = "";
        CURSORS.forEach((c, idx) => {
          const btn = document.createElement("button");
          btn.className = `duel-pill ${state.playerHeroIdx === idx ? "active" : ""}`;
          btn.style.setProperty("--p-color", c.color);
          btn.textContent = c.name;
          btn.addEventListener("click", () => {
            state.playerHeroIdx = idx;
            resetMatch(false);
          });
          ui.playerHeroPills.appendChild(btn);
        });
      }
    }

    if (ui.ffaSizeGroup) ui.ffaSizeGroup.classList.toggle("hidden", state.mode !== "ffa");
    if (ui.swarmSizeGroup) ui.swarmSizeGroup.classList.toggle("hidden", state.mode !== "swarm");
  }

  function buildReadyRoster(lineup) {
    if (!ui.readyRoster) return;
    ui.readyRoster.innerHTML = "";
    if (ui.readyTitle) {
      ui.readyTitle.textContent =
        state.mode === "voronoi"
          ? "Voronoi War • Hold 78% Territory or Last Cursor Standing"
          : state.mode === "swarm"
          ? `Swarm Battle Royale • ${lineup.length} Cursors`
          : state.mode === "play"
          ? "Mouse Play • Steer Your Own Cursor vs AI"
          : "Choose Cursor & Mode";
    }
    if (ui.predictHint) {
      ui.predictHint.textContent =
        state.mode === "swarm"
          ? "Swarm Royale spawns all 6 cursor classes automatically — inspect stats below or start the battle."
          : state.mode === "play"
          ? "Pick your cursor above, then optionally click a rival card below to predict the top AI opponent."
          : state.mode === "voronoi"
          ? "Select a card to predict the winner. Hold 78% desktop territory for 2.5s (or knock rivals out) to win."
          : state.mode === "1v1"
          ? "Choose P1 vs P2 above, click a card to predict the winner, or drag both pointers on the desktop."
          : "Select a card to predict the winner. Drag cursors directly on the desktop arena to set starting spots.";
    }

    // In Swarm, display the 6 core archetypes in Intro instead of 24 cards
    const displayEntries =
      state.mode === "swarm"
        ? CURSORS.map((def) => ({ def, hidePick: true }))
        : lineup.map((e, i) => ({ ...e, slotIdx: i }));

    displayEntries.forEach((entry) => {
      const d = entry.def;
      const picked = !entry.hidePick && state.pickedSlot === entry.slotIdx;
      const badgeBg = entry.color || d.color;
      const badgeInk = getContrastTextColor(badgeBg);
      const item = document.createElement("button");
      item.type = "button";
      item.className = `roster-item ${picked ? "picked" : ""}`;
      item.style.setProperty("--r-color", badgeBg);
      if (entry.hidePick) {
        item.disabled = true;
      } else {
        item.setAttribute("aria-pressed", picked ? "true" : "false");
      }
      item.innerHTML = `
        <div class="roster-head">
          <div class="roster-id">
            <div class="roster-item-icon" style="border-color:${badgeBg};color:${badgeBg}">${d.iconSvg}</div>
            <div>
              <strong style="color:${badgeBg}">${entry.isPlayer ? "YOU: " : ""}${entry.label || d.name}</strong>
              <small>${d.roleName} • ${d.skillName}</small>
            </div>
          </div>
          <span class="roster-hp">${d.maxHp} HP</span>
        </div>
        <div class="roster-skill">${d.skillDesc}</div>
        <div class="roster-foot">
          <span class="roster-scale" style="background:${badgeBg};color:${badgeInk}">${d.scaleRule}</span>
          <span class="roster-pick-tag">${entry.hidePick ? "Swarm Class" : picked ? "★ YOUR PICK" : "☆ Pick"}</span>
        </div>
      `;
      if (!entry.hidePick) {
        item.addEventListener("click", () => {
          state.pickedSlot = state.pickedSlot === entry.slotIdx ? null : entry.slotIdx;
          buildReadyRoster(lineup);
          updateHud();
        });
      }
      ui.readyRoster.appendChild(item);
    });
  }

  function renderHistoryPanel() {
    if (!ui.historySummary || !ui.historyList) return;
    const acc = persistentStats.predictTotal > 0 ? Math.round((persistentStats.predictWins / persistentStats.predictTotal) * 100) : 0;
    ui.historySummary.innerHTML = `
      <span>Matches: ${persistentStats.totalMatches}</span>
      <span>Picks: ${persistentStats.predictWins}/${persistentStats.predictTotal} (${acc}%)</span>
      <span>Best Streak: ${persistentStats.bestStreak}</span>
    `;
    const hist = persistentStats.history || [];
    if (hist.length === 0) {
      ui.historyList.innerHTML = `<div class="hist-empty">No cursor war history yet. Start a battle!</div>`;
      return;
    }
    ui.historyList.innerHTML = hist.map((h) => `
      <div class="hist-row" style="--h-color:${h.color}">
        <span><strong style="color:${h.color}">${h.winner}</strong> <small style="color:#cbd5e1">(${h.mode} · ${h.arena})</small></span>
        <span>${h.predWin === true ? "Pick ✓" : h.predWin === false ? "Pick ✗" : ""} ${h.time}</span>
      </div>
    `).join("");
  }

  function formatCursorSkillStatus(c) {
    if (c.id === "arrow") return c.lungeStacks > 0 ? `Lv.${c.lungeStacks} Pierce` : c.def.skillName;
    if (c.id === "cross") {
      const n = Math.max(1, c.boltCount || 1);
      return `${n} Bolt${n > 1 ? "s" : ""}`;
    }
    if (c.id === "hand") return c.handBonusDmg > 0 ? `+${c.handBonusDmg} Slam` : c.def.skillName;
    if (c.id === "marquee") return `Box ${52 + (c.trapBonusR || 0)}px`;
    if (c.id === "wait") return c.lagBurst > 0 ? `Lag Lv.${c.lagBurst}` : c.def.skillName;
    if (c.id === "pen") return c.penShieldGain > 0 ? `+${c.penShieldGain} Shd/Hit` : c.def.skillName;
    return c.def.skillName;
  }

  function formatStolenPowers(c) {
    const extra = (c.powers || []).filter((p) => p !== c.id);
    if (extra.length === 0) return "";
    return extra.map((p) => `+${p.toUpperCase()}`).join(" ");
  }

  function buildCursorCards() {
    if (!ui.cursorCards || !ui.hpTugBar) return;
    ui.cursorCards.innerHTML = "";
    ui.cursorCards.classList.toggle("six-grid", state.cursors.length === 5 || state.cursors.length === 6);
    state.hudNodes = {};

    const cardCursors = state.mode === "swarm" ? state.cursors.slice(0, 6) : state.cursors;
    cardCursors.forEach((c) => {
      const card = document.createElement("div");
      card.className = `f-card ${state.pickedSlot === c.slot ? "picked" : ""}`;
      card.style.setProperty("--f-color", c.color);
      card.innerHTML = `
        <div class="f-card-head">
          <div class="f-identity">
            <div class="f-emblem" style="color:${c.color}">${c.def.iconSvg}</div>
            <div>
              <div class="f-name">${c.name}</div>
              <div class="f-role">${c.def.roleName}</div>
            </div>
          </div>
          <div class="f-hp-readout">
            <div class="f-hp-big">${c.hp}</div>
            <div class="f-hp-max">/ ${c.maxHp} HP</div>
          </div>
        </div>
        <div class="f-hp-track">
          <div class="f-hp-trail" style="width:100%"></div>
          <div class="f-hp-fill" style="width:100%;background:${c.color}"></div>
        </div>
        <div class="f-skill-line">${c.def.skillShort || c.def.skillName}</div>
        <div class="f-card-foot">
          <div class="f-foot-left">
            <span class="f-dmg">DMG: 0</span>
            <span class="f-scale-mini">${formatCursorSkillStatus(c)}</span>
            <span class="f-stolen-badge hidden"></span>
          </div>
          <span class="f-buff-pill">0 HITS</span>
        </div>
      `;
      ui.cursorCards.appendChild(card);
      state.hudNodes[c.uid] = {
        card,
        emblem: card.querySelector(".f-emblem"),
        nameEl: card.querySelector(".f-name"),
        weaponEl: card.querySelector(".f-role"),
        skillLine: card.querySelector(".f-skill-line"),
        hpBig: card.querySelector(".f-hp-big"),
        hpMax: card.querySelector(".f-hp-max"),
        trail: card.querySelector(".f-hp-trail"),
        fill: card.querySelector(".f-hp-fill"),
        dmg: card.querySelector(".f-dmg"),
        scaleMini: card.querySelector(".f-scale-mini"),
        stolenBadge: card.querySelector(".f-stolen-badge"),
        buff: card.querySelector(".f-buff-pill"),
      };
    });

    ui.hpTugBar.innerHTML = "";
    state.tugNodes = state.cursors.map((c) => {
      const seg = document.createElement("div");
      seg.className = "tug-seg";
      seg.style.background = c.color;
      seg.style.color = getContrastTextColor(c.color);
      ui.hpTugBar.appendChild(seg);
      return { el: seg, uid: c.uid, name: c.name };
    });
  }

  function updateHud() {
    const alive = state.cursors.filter((c) => c.alive);
    if (ui.alivePill) {
      ui.alivePill.classList.toggle("hidden", state.mode !== "swarm");
      ui.alivePill.textContent = `${alive.length}/${state.cursors.length} Alive`;
    }

    if (ui.tugLabel) {
      ui.tugLabel.textContent = state.mode === "voronoi" ? "TERRITORY %" : "HP DOMINANCE";
    }

    const totalHp = alive.reduce((s, c) => s + c.hp, 0);
    for (const node of state.tugNodes) {
      const c = state.cursors.find((item) => item.uid === node.uid);
      let share = 0;
      if (c && c.alive) {
        share = state.mode === "voronoi" ? (state.voronoiShares[c.uid] || 0) : totalHp > 0 ? (c.hp / totalHp) * 100 : 0;
      }
      node.el.classList.toggle("is-empty", share <= 0);
      node.el.style.width = `${share}%`;
      node.el.textContent = share >= 11 ? `${Math.round(share)}%` : "";
    }

    // In Swarm, dynamically reflect top 6 living cursors inside the 6 cards
    if (state.mode === "swarm") {
      const sorted = [...alive].sort((a, b) => b.damageDealt - a.damageDealt || b.hp - a.hp);
      const keys = Object.keys(state.hudNodes);
      keys.forEach((uid, idx) => {
        const n = state.hudNodes[uid];
        const targetC = sorted[idx];
        if (!targetC) {
          n.card.classList.add("dead");
          n.hpBig.textContent = "KO";
          n.fill.style.width = "0%";
          if (n.stolenBadge) n.stolenBadge.classList.add("hidden");
          return;
        }
        n.card.classList.remove("dead");
        n.card.style.setProperty("--f-color", targetC.color);
        if (n.emblem) { n.emblem.style.color = targetC.color; n.emblem.innerHTML = targetC.def.iconSvg; }
        if (n.nameEl) n.nameEl.textContent = targetC.name;
        if (n.weaponEl) n.weaponEl.textContent = targetC.def.roleName;
        if (n.skillLine) n.skillLine.textContent = targetC.def.skillShort || targetC.def.skillName;
        if (n.hpMax) n.hpMax.textContent = `/ ${targetC.maxHp} HP`;
        if (n.scaleMini) n.scaleMini.textContent = formatCursorSkillStatus(targetC);
        if (n.stolenBadge) {
          const stolenText = formatStolenPowers(targetC);
          n.stolenBadge.textContent = stolenText;
          n.stolenBadge.classList.toggle("hidden", !stolenText);
        }
        n.hpBig.textContent = Math.ceil(targetC.hp);
        const pct = clamp((targetC.hp / targetC.maxHp) * 100, 0, 100);
        n.fill.style.width = `${pct}%`;
        n.fill.style.background = targetC.color;
        n.trail.style.width = `${pct}%`;
        n.dmg.textContent = `DMG: ${Math.round(targetC.damageDealt)}`;
        n.buff.textContent = `${targetC.kills} KO`;
      });
      return;
    }

    state.cursors.forEach((c) => {
      const n = state.hudNodes[c.uid];
      if (!n) return;
      const pct = clamp((c.hp / c.maxHp) * 100, 0, 100);
      const oc = isOverclock(c);
      n.card.classList.toggle("dead", !c.alive);
      n.card.classList.toggle("adrenaline", oc);
      n.card.classList.toggle("picked", state.pickedSlot === c.slot);
      n.hpBig.textContent = c.alive ? Math.ceil(c.hp) : "KO";
      n.fill.style.width = `${pct}%`;
      n.trail.style.width = `${pct}%`;
      n.dmg.textContent = `DMG: ${Math.round(c.damageDealt)}`;
      if (n.scaleMini) {
        n.scaleMini.textContent = state.mode === "voronoi"
          ? `${Math.round(state.voronoiShares[c.uid] || 0)}% Area`
          : formatCursorSkillStatus(c);
      }
      if (n.stolenBadge) {
        const stolenText = formatStolenPowers(c);
        n.stolenBadge.textContent = stolenText;
        n.stolenBadge.classList.toggle("hidden", !stolenText);
      }
      n.buff.className = `f-buff-pill ${oc ? "rage" : ""}`;
      if (!c.alive) n.buff.textContent = "KO";
      else if (oc) n.buff.textContent = "1.7× OC";
      else if (c.shield > 0) n.buff.textContent = `+${Math.ceil(c.shield)} SHD`;
      else n.buff.textContent = `${c.hitsLanded} HITS`;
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
        const prog = 1 - clamp(state.koTimer / (state.koDuration || 2.0), 0, 1);
        const slowDt = rawDt * state.simSpeed * (0.16 + 0.44 * prog * prog);
        for (const c of state.cursors) {
          if (!c.alive || c.isPlayer) continue;
          c.x = clamp(c.x + c.vx * slowDt, WALL_PAD + c.radius, ARENA_SIZE - WALL_PAD - c.radius);
          c.y = clamp(c.y + c.vy * slowDt, WALL_PAD + c.radius, ARENA_SIZE - WALL_PAD - c.radius);
          c.angle = Math.atan2(c.vy, c.vx);
        }
        updateVisuals(slowDt, rawDt);
        if (state.wonSplash) {
          state.wonSplash.elapsed += rawDt;
          if (state.wonSplash.elapsed >= state.wonSplash.delay && !state.wonSplash.burstDone) {
            state.wonSplash.burstDone = true;
            sound.playVictory();
            const surv = state.cursors.find((c) => c.uid === state.wonSplash.winnerUid) || state.cursors.find((c) => c.alive);
            if (surv) {
              spawnParticles(surv.x, surv.y, "#eab308", 24, 300);
              state.shockwaves.push({ x: surv.x, y: surv.y, r: surv.radius, maxR: 155, color: "#eab308", life: 0.5, maxLife: 0.5 });
            }
          }
        }
        if (state.koTimer <= 0) finalizeVictory();
      } else {
        const dt = rawDt * state.simSpeed;
        if (state.hitStop > 0) {
          state.hitStop -= rawDt;
        } else {
          state.elapsed += dt;
          if (ui.matchTimer) ui.matchTimer.textContent = formatTime(state.elapsed);
          const substeps = 2;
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

  // --- Controls & Pointer Interactions ---
  function startMatch() {
    sound.unlock();
    setSetupOpen(false);
    if (!state.running && !state.finished && state.customPlaced) {
      state.running = true;
      state.paused = false;
      state.customPlaced = false;
      syncButtons();
    } else if (state.finished || !state.running) {
      resetMatch(true);
    } else {
      state.paused = false;
      syncButtons();
    }
  }

  function triggerPlayerPulse() {
    if (state.mode !== "play" || !state.running || state.paused || state.finished) return;
    const player = state.cursors.find((c) => c.isPlayer && c.alive);
    if (!player || player.pulseCooldown > 0) return;
    player.pulseCooldown = 1.05;
    player.clickAnim = 0.16;
    sound.playDoubleClick();
    state.shockwaves.push({ x: player.x, y: player.y, r: player.radius, maxR: 92, color: player.color, life: 0.25, maxLife: 0.25 });
    spawnRipple(player.x, player.y, player.color, 90);
    for (const enemy of state.cursors) {
      if (!enemy.alive || enemy === player) continue;
      if (Math.hypot(enemy.x - player.x, enemy.y - player.y) <= 92 + enemy.radius) {
        applyDamage(player, enemy, 6, enemy.x, enemy.y, enemy.x - player.x, enemy.y - player.y, false, 240);
      }
    }
    // Clear enemy bolts inside pulse radius
    for (let i = state.bolts.length - 1; i >= 0; i--) {
      if (state.bolts[i].owner !== player && Math.hypot(state.bolts[i].x - player.x, state.bolts[i].y - player.y) <= 92) {
        spawnParticles(state.bolts[i].x, state.bolts[i].y, "#eab308", 5, 140);
        state.bolts.splice(i, 1);
      }
    }
  }

  function cycleArenaMode() {
    state.arenaModeIdx = (state.arenaModeIdx + 1) % ARENA_MODES.length;
    const m = getActiveArenaMode();
    setBtnLabel(ui.btnArena, m.label);
    if (ui.btnArena) ui.btnArena.classList.toggle("active", state.arenaModeIdx !== 0);
    if (!state.running && !state.finished) resetMatch(false, { preserveCustom: true });
  }

  function toggleTheme() {
    state.lightTheme = !state.lightTheme;
    if (typeof document !== "undefined" && document.body && document.body.classList) {
      document.body.classList.toggle("dark-theme", !state.lightTheme);
    }
    if (ui.btnTheme) {
      ui.btnTheme.classList.toggle("active", !state.lightTheme);
      ui.btnTheme.setAttribute("aria-pressed", state.lightTheme ? "false" : "true");
      ui.btnTheme.innerHTML = `${state.lightTheme ? SVG_SUN : SVG_MOON}<span class="btn-label">${state.lightTheme ? "Light" : "Dark"}</span>`;
    }
    if (state.mode === "voronoi") computeVoronoi(false);
  }

  function toggleClipMode() {
    state.clipMode = !state.clipMode;
    if (typeof document !== "undefined" && document.body && document.body.classList) {
      document.body.classList.toggle("clip-mode", state.clipMode);
    }
    if (ui.btnClip) {
      ui.btnClip.classList.toggle("active", state.clipMode);
      ui.btnClip.setAttribute("aria-pressed", state.clipMode ? "true" : "false");
    }
  }

  function toggleCleanHud() {
    state.cleanHud = !state.cleanHud;
    if (typeof document !== "undefined" && document.body && document.body.classList) {
      document.body.classList.toggle("clean-hud", state.cleanHud);
    }
    if (ui.btnClean) {
      ui.btnClean.classList.toggle("active", state.cleanHud);
      ui.btnClean.setAttribute("aria-pressed", state.cleanHud ? "true" : "false");
    }
    if (ui.btnShowUi) ui.btnShowUi.classList.toggle("hidden", !state.cleanHud);
  }

  if (ui.btnStart) ui.btnStart.addEventListener("click", startMatch);
  if (ui.btnOverlayStart) ui.btnOverlayStart.addEventListener("click", startMatch);
  if (ui.btnRematch) ui.btnRematch.addEventListener("click", () => { sound.unlock(); resetMatch(true); });
  if (ui.btnCloseWin) ui.btnCloseWin.addEventListener("click", () => ui.winnerOverlay.classList.add("hidden"));
  if (ui.btnCloseWinX) ui.btnCloseWinX.addEventListener("click", () => ui.winnerOverlay.classList.add("hidden"));
  if (ui.btnWinnerSetup) {
    ui.btnWinnerSetup.addEventListener("click", () => {
      if (ui.winnerOverlay) ui.winnerOverlay.classList.add("hidden");
      switchTab("roster");
      setSetupOpen(true);
    });
  }
  if (ui.winnerOverlay) {
    ui.winnerOverlay.addEventListener("click", (e) => {
      if (e.target === ui.winnerOverlay) ui.winnerOverlay.classList.add("hidden");
    });
  }
  if (ui.btnCloseReady) ui.btnCloseReady.addEventListener("click", () => setSetupOpen(false));
  if (ui.readyOverlay) {
    ui.readyOverlay.addEventListener("click", (e) => {
      if (e.target === ui.readyOverlay) setSetupOpen(false);
    });
  }
  if (ui.btnPause) ui.btnPause.addEventListener("click", () => { state.paused = !state.paused; syncButtons(); });
  if (ui.btnReset) ui.btnReset.addEventListener("click", () => resetMatch(false));
  if (ui.btnArena) ui.btnArena.addEventListener("click", cycleArenaMode);
  if (ui.btnTheme) ui.btnTheme.addEventListener("click", toggleTheme);
  if (ui.btnClip) ui.btnClip.addEventListener("click", toggleClipMode);
  if (ui.btnClean) ui.btnClean.addEventListener("click", toggleCleanHud);
  if (ui.btnShowUi) ui.btnShowUi.addEventListener("click", toggleCleanHud);
  if (ui.btnTouchPulse) {
    ui.btnTouchPulse.addEventListener("click", (e) => {
      e.stopPropagation();
      sound.unlock();
      triggerPlayerPulse();
    });
  }

  if (ui.btnMods && ui.modsBar) {
    ui.btnMods.addEventListener("click", () => {
      const closed = ui.modsBar.classList.toggle("hidden");
      ui.btnMods.classList.toggle("active", !closed);
      ui.btnMods.setAttribute("aria-expanded", closed ? "false" : "true");
    });
  }

  const bindMod = (btn, key) => {
    if (!btn) return;
    btn.addEventListener("click", () => {
      state.mods[key] = !state.mods[key];
      btn.classList.toggle("active", state.mods[key]);
      btn.setAttribute("aria-pressed", state.mods[key] ? "true" : "false");
      if (!state.running && !state.finished) resetMatch(false, { preserveCustom: true });
    });
  };
  bindMod(ui.modDrops, "drops");
  bindMod(ui.modHyper, "hyper");
  bindMod(ui.modSafe, "noShrink");

  if (ui.btnShuffle) {
    ui.btnShuffle.addEventListener("click", () => {
      state.lineup = shuffleIndices(CURSORS.length);
      resetMatch(false);
    });
  }

  if (ui.ffaSizeGroup) {
    ui.ffaSizeGroup.querySelectorAll(".seg-btn").forEach((b) => {
      b.addEventListener("click", () => {
        ui.ffaSizeGroup.querySelectorAll(".seg-btn").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        state.ffaSize = parseInt(b.dataset.size, 10) || 6;
        if (state.mode === "ffa") resetMatch(false);
      });
    });
  }

  if (ui.swarmSizeGroup) {
    ui.swarmSizeGroup.querySelectorAll(".seg-btn").forEach((b) => {
      b.addEventListener("click", () => {
        ui.swarmSizeGroup.querySelectorAll(".seg-btn").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        state.swarmSize = parseInt(b.dataset.swarm, 10) || 16;
        if (state.mode === "swarm") resetMatch(false);
      });
    });
  }

  const switchTab = (tab) => {
    if (!ui.introTabGroup || !ui.introRosterView || !ui.introHistoryView) return;
    ui.introTabGroup.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
    const showH = tab === "history";
    ui.introRosterView.classList.toggle("hidden", showH);
    ui.introHistoryView.classList.toggle("hidden", !showH);
    if (showH) renderHistoryPanel();
  };

  if (ui.introTabGroup) {
    ui.introTabGroup.querySelectorAll(".seg-btn").forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.tab)));
  }
  if (ui.btnBackRoster) ui.btnBackRoster.addEventListener("click", () => switchTab("roster"));
  if (ui.btnClearStats) {
    ui.btnClearStats.addEventListener("click", () => {
      if (!ui.btnClearStats.classList.contains("confirm-danger")) {
        ui.btnClearStats.classList.add("confirm-danger");
        ui.btnClearStats.textContent = "Confirm Wipe Stats?";
        clearTimeout(state.confirmClearTimer);
        state.confirmClearTimer = setTimeout(() => {
          if (ui.btnClearStats) {
            ui.btnClearStats.classList.remove("confirm-danger");
            ui.btnClearStats.textContent = "Reset Stats";
          }
        }, 3200);
        return;
      }
      clearTimeout(state.confirmClearTimer);
      ui.btnClearStats.classList.remove("confirm-danger");
      ui.btnClearStats.textContent = "Reset Stats";
      persistentStats = createEmptyStats();
      saveStats(persistentStats);
      refreshPredictPill();
      renderHistoryPanel();
    });
  }

  if (ui.btnIntro) {
    ui.btnIntro.addEventListener("click", () => {
      const isHidden = ui.readyOverlay.classList.contains("hidden");
      if (isHidden) {
        ui.winnerOverlay.classList.add("hidden");
        if (state.running && !state.paused) {
          state.paused = true;
          syncButtons();
        }
        ui.btnOverlayStart.textContent = state.running && !state.finished ? "▶ RESUME WAR" : "▶ START CURSOR WAR";
        switchTab("roster");
        setSetupOpen(true);
      } else {
        setSetupOpen(false);
      }
    });
  }

  if (ui.modeGroup) {
    ui.modeGroup.querySelectorAll(".seg-btn").forEach((b) => {
      b.addEventListener("click", () => {
        ui.modeGroup.querySelectorAll(".seg-btn").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        state.mode = b.dataset.mode;
        resetMatch(false);
      });
    });
  }

  const setSpeedValue = (val) => {
    state.simSpeed = val;
    if (ui.speedGroup) {
      ui.speedGroup.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", parseFloat(b.dataset.speed) === val));
    }
  };

  if (ui.speedGroup) {
    ui.speedGroup.querySelectorAll(".seg-btn").forEach((b) => {
      b.addEventListener("click", () => setSpeedValue(parseFloat(b.dataset.speed) || 1));
    });
  }

  if (ui.btnSound) {
    ui.btnSound.addEventListener("click", () => {
      const on = sound.toggle();
      ui.btnSound.innerHTML = on ? SVG_SOUND_ON : SVG_SOUND_OFF;
      ui.btnSound.setAttribute("aria-pressed", on ? "true" : "false");
      ui.btnSound.setAttribute("aria-label", on ? "Mute audio" : "Unmute audio");
    });
  }

  if (canvas && canvas.addEventListener && typeof canvas.getBoundingClientRect === "function") {
    const getPos = (e) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - r.left) * (r.width > 0 ? ARENA_SIZE / r.width : 1),
        y: (e.clientY - r.top) * (r.height > 0 ? ARENA_SIZE / r.height : 1),
      };
    };

    canvas.addEventListener("pointerdown", (e) => {
      const p = getPos(e);
      state.pointer.x = p.x;
      state.pointer.y = p.y;
      state.pointer.down = true;
      state.pointer.active = true;

      if (e.pointerType === "touch") {
        state.touchInput = true;
        syncButtons();
      } else if (e.pointerType === "mouse") {
        state.touchInput = false;
      }

      if (state.mode === "play" && state.running && !state.paused && !state.finished) {
        sound.unlock();
        if (e.pointerType !== "touch") triggerPlayerPulse();
        return;
      }

      if (!state.running || state.paused) {
        for (let i = state.cursors.length - 1; i >= 0; i--) {
          const c = state.cursors[i];
          if (!c.alive) continue;
          if (Math.hypot(p.x - c.x, p.y - c.y) <= c.radius + 8) {
            state.drag = { uid: c.uid, ox: c.x - p.x, oy: c.y - p.y };
            if (typeof document !== "undefined" && document.body && document.body.classList) {
              document.body.classList.add("dragging-cursor");
            }
            if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
            break;
          }
        }
      }
    });

    canvas.addEventListener("pointermove", (e) => {
      const p = getPos(e);
      state.pointer.x = p.x;
      state.pointer.y = p.y;
      state.pointer.active = true;

      if (state.drag.uid) {
        const c = state.cursors.find((item) => item.uid === state.drag.uid);
        if (!c) return;
        const minB = state.wallInset + c.radius;
        const maxB = ARENA_SIZE - state.wallInset - c.radius;
        c.x = clamp(p.x + state.drag.ox, minB, maxB);
        c.y = clamp(p.y + state.drag.oy, minB, maxB);
        c.trail.length = 0;
        state.customPlaced = true;
      }
    });

    const endPtr = () => {
      state.pointer.down = false;
      if (state.drag.uid) {
        state.drag.uid = null;
        if (typeof document !== "undefined" && document.body && document.body.classList) {
          document.body.classList.remove("dragging-cursor");
        }
      }
    };
    canvas.addEventListener("pointerup", endPtr);
    canvas.addEventListener("pointercancel", endPtr);
    canvas.addEventListener("lostpointercapture", endPtr);
    if (typeof window !== "undefined") window.addEventListener("blur", endPtr);
  }

  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("keydown", (e) => {
      if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
      if (e.key === "Escape") {
        if (ui.winnerOverlay && !ui.winnerOverlay.classList.contains("hidden")) {
          ui.winnerOverlay.classList.add("hidden");
          return;
        }
        if (ui.readyOverlay && !ui.readyOverlay.classList.contains("hidden")) {
          setSetupOpen(false);
          return;
        }
        if (state.cleanHud) {
          toggleCleanHud();
        }
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        if (state.mode === "play" && state.running && !state.paused && !state.finished) {
          sound.unlock();
          triggerPlayerPulse();
          return;
        }
        if (!state.running || state.finished) startMatch();
        else { state.paused = !state.paused; syncButtons(); }
      } else if (e.key === "r" || e.key === "R") {
        sound.unlock();
        resetMatch(!ui.winnerOverlay.classList.contains("hidden"));
      } else if (e.key === "1") {
        setSpeedValue(1);
      } else if (e.key === "2") {
        setSpeedValue(1.5);
      } else if (e.key === "3") {
        setSpeedValue(2);
      } else if (e.key === "a" || e.key === "A") {
        cycleArenaMode();
      } else if (e.key === "c" || e.key === "C") {
        toggleClipMode();
      } else if (e.key === "h" || e.key === "H") {
        toggleCleanHud();
      } else if (e.key === "m" || e.key === "M") {
        const on = sound.toggle();
        if (ui.btnSound) {
          ui.btnSound.innerHTML = on ? SVG_SOUND_ON : SVG_SOUND_OFF;
          ui.btnSound.setAttribute("aria-pressed", on ? "true" : "false");
          ui.btnSound.setAttribute("aria-label", on ? "Mute audio" : "Unmute audio");
        }
      }
    });
  }

  resetMatch(false);
  requestAnimationFrame(loop);
})();
