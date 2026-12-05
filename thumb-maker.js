(() => {
  const { drawCoreFighter } = window.AC || {};

  const STYLE_THEMES = {
    cyber: {
      id: "cyber",
      label: "Cyber Neon",
      bg0: "#030712",
      bg1: "#0c1428",
      lightBg: false,
      accent: "#fde047",
      subBg: "rgba(6, 10, 24, 0.92)",
      textTop: "#ffffff",
      textBot: "#e2e8f0",
      stroke: "#020617",
      rayAlpha: 0.16,
      gridAlpha: 0.10,
    },
    inferno: {
      id: "inferno",
      label: "Inferno",
      bg0: "#09040a",
      bg1: "#210a12",
      lightBg: false,
      accent: "#fb923c",
      subBg: "rgba(18, 6, 12, 0.92)",
      textTop: "#fef08a",
      textBot: "#fdba74",
      stroke: "#09040a",
      rayAlpha: 0.22,
      gridAlpha: 0.08,
    },
    manga: {
      id: "manga",
      label: "Dark Manga",
      bg0: "#020205",
      bg1: "#0f1016",
      lightBg: false,
      accent: "#ef4444",
      subBg: "rgba(2, 2, 6, 0.96)",
      textTop: "#ffffff",
      textBot: "#fca5a5",
      stroke: "#000000",
      rayAlpha: 0.26,
      gridAlpha: 0.05,
    },
    studio: {
      id: "studio",
      label: "Studio Clean",
      bg0: "#ffffff",
      bg1: "#e2e8f0",
      lightBg: true,
      accent: "#0f172a",
      subBg: "rgba(15, 23, 42, 0.94)",
      textTop: "#0f172a",
      textBot: "#334155",
      stroke: "#ffffff",
      rayAlpha: 0.12,
      gridAlpha: 0.12,
    },
  };

  const HOOKS_1V1 = [
    "WHO BREAKS FIRST?",
    "INSANE BLADE CLASH!",
    "999 IQ COMEBACK?!",
    "ONE HIT DECIDES ALL!",
    "IMPOSSIBLE FINAL PHASE!",
    "THE ULTIMATE SHOWDOWN",
  ];

  const HOOKS_ROYALE = [
    "LAST CORE STANDING!",
    "PURE ARENA CHAOS!",
    "ONLY ONE SURVIVES!",
    "WHO WINS THIS BRAWL?",
    "NO MERCY BATTLE ROYALE",
  ];

  function hexRgb(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").trim());
    if (!m) return [56, 189, 248];
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function roundRect(g, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + rr, y);
    g.lineTo(x + w - rr, y);
    g.quadraticCurveTo(x + w, y, x + w, y + rr);
    g.lineTo(x + w, y + h - rr);
    g.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    g.lineTo(x + rr, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - rr);
    g.lineTo(x, y + rr);
    g.quadraticCurveTo(x, y, x + rr, y);
    g.closePath();
  }

  function fitFont(g, text, maxW, maxSize, minSize = 24, weight = 900, italic = true) {
    for (let s = maxSize; s >= minSize; s -= 2) {
      g.font = `${italic ? "italic " : ""}${weight} ${s}px 'Segoe UI', system-ui, sans-serif`;
      if (g.measureText(text).width <= maxW) return s;
    }
    return minSize;
  }

  // Build smart auto-filled title/hook/eyebrow from the live match telemetry.
  function buildAutoPreset(info) {
    const fs = info.fighters || [];
    const n = fs.length;
    const f1 = fs[0] || { name: "AETHER", color: "#38bdf8" };
    const f2 = fs[1] || { name: "CRIMSON", color: "#f43f5e" };
    const isRoyale = n > 2 || info.mode === "royale";
    const peak = info.peakMomentTag || "";

    let eyebrow = isRoyale ? `${n}-CORE BATTLE ROYALE` : `${String(info.modeLabel || "AURA CLASH").toUpperCase()}`;
    if (peak && !isRoyale) eyebrow = `${eyebrow} • ${peak}`;
    else if (info.seed) eyebrow = `${eyebrow} • #${info.seed}`;

    let headline = isRoyale
      ? `${n} CORES • 1 WINNER`
      : `${f1.name} VS ${f2.name}`;

    let subhook = HOOKS_1V1[0];
    if (info.finished && info.winnerName) {
      if (isRoyale) subhook = `${info.winnerName} CONQUERED ALL ${n}!`;
      else if (info.finishTag) subhook = `${info.winnerName} WINS BY ${info.finishTag}!`;
      else subhook = `${info.winnerName} CLAIMS VICTORY!`;
    } else if (info.story) {
      // League episode: its pre-match story ("WIN OR GO HOME", "#1 vs #2"...).
      subhook = info.story;
    } else if (peak === "BLACK FLASH") {
      subhook = "BLACK FLASH IMPACT!!";
    } else if (peak === "GUARD BREAK") {
      subhook = "SHATTERING GUARD BREAK!";
    } else if (peak === "CLASH") {
      subhook = "MAX POWER BLADE CLASH!";
    } else if (isRoyale) {
      subhook = `${n}P CHAOS • WHO SURVIVES?`;
    } else if ((info.clashes || 0) >= 2) {
      subhook = `${info.clashes} CLASHES • PURE CHAOS!`;
    }

    return {
      eyebrow,
      headline,
      subhook,
      source: info.hasPeak ? "peak" : info.hasLive ? "live" : "poster",
    };
  }

  function nextHook(info, curIdx = 0) {
    const list = (info.fighters || []).length > 2 ? HOOKS_ROYALE : HOOKS_1V1;
    const idx = (curIdx + 1) % list.length;
    return { hook: list[idx], index: idx };
  }

  function drawHeroCore(g, fighter, x, y, scale, lookAng, lightBg) {
    if (!drawCoreFighter || !fighter) return;
    const count = fighter.weaponCount || (fighter.kit && fighter.kit.weaponCount) || 2;
    const clone = {
      ...fighter,
      x: 0,
      y: 0,
      radius: fighter.baseRadius || fighter.radius || 22,
      weaponReach: fighter.baseReach || fighter.weaponReach || 42,
      phaseStage: Math.max(2, fighter.phaseStage || 3), // Poster hero shows evolved silhouette
      phasesLeft: 1,
      hp: 100,
      maxHp: 100,
      shield: fighter.id === "aether" || fighter.id === "aegis" ? 18 : 0,
      overdriveTimer: fighter.overdriveTimer || 0,
      flashTimer: 0,
      squashAt: 0,
      // Clear the live, moment-to-moment drawing state: opened mid-match, a poster hero
      // could come out squashed, shaken off-centre, or with a dash chevron and aim line
      // scaled up ~4x, plus burn/bleed rings and a CRIT x2 tag.
      scaleX: 1,
      scaleY: 1,
      renderOffsetX: 0,
      renderOffsetY: 0,
      moveState: "stalk",
      dashAngle: undefined,
      relic: null,
      critChain: 0,
      bleedTimer: 0,
      burnTimer: 0,
      galeCritTimer: 0,
      critBuffTimer: 0,
      knockbackResistTimer: 0,
      warpReady: false,
      auraSpin: 0.8,
      lookAng,
      weaponAngles: fighter.weaponAngles && fighter.weaponAngles.length
        ? fighter.weaponAngles
        : Array.from({ length: count }, (_, i) => (i * Math.PI * 2) / count + 0.35),
      rgb: Array.isArray(fighter.rgb) ? fighter.rgb : hexRgb(fighter.color),
    };
    g.save();
    g.translate(x, y);
    g.scale(scale, scale);
    drawCoreFighter(g, clone, lightBg);
    g.restore();
  }

  function drawSpeedRays(g, cx, cy, outerR, color, alpha, count = 48) {
    g.save();
    g.fillStyle = color;
    let seed = 42197;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rnd() * 0.08;
      const rIn = outerR * (0.18 + rnd() * 0.18);
      const w = 3 + rnd() * 14;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      g.globalAlpha = alpha * (0.35 + rnd() * 0.65);
      g.beginPath();
      g.moveTo(cx + ca * rIn, cy + sa * rIn);
      g.lineTo(cx + ca * outerR - sa * w, cy + sa * outerR + ca * w);
      g.lineTo(cx + ca * outerR + sa * w, cy + sa * outerR - ca * w);
      g.closePath();
      g.fill();
    }
    g.restore();
  }

  function drawLightningSlash(g, x1, y1, x2, y2, col, accent) {
    g.save();
    g.lineCap = "round";
    g.lineJoin = "miter";
    const segs = 9;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const drawPath = () => {
      g.beginPath();
      g.moveTo(x1, y1);
      for (let i = 1; i < segs; i++) {
        const f = i / segs;
        const offset = (i % 2 === 0 ? 1 : -1) * (10 + ((i * 7) % 16));
        g.lineTo(x1 + dx * f + nx * offset, y1 + dy * f + ny * offset);
      }
      g.lineTo(x2, y2);
    };
    g.globalCompositeOperation = "lighter";
    g.globalAlpha = 0.45;
    g.strokeStyle = col;
    g.lineWidth = 22;
    drawPath();
    g.stroke();

    g.globalAlpha = 0.92;
    g.strokeStyle = accent;
    g.lineWidth = 8;
    drawPath();
    g.stroke();

    g.globalAlpha = 1;
    g.strokeStyle = "#ffffff";
    g.lineWidth = 3;
    drawPath();
    g.stroke();
    g.restore();
  }

  function drawOutlineTitle(g, text, x, y, size, maxW, gradTop, gradBot, strokeCol, strokeW = 14) {
    const fitted = fitFont(g, text, maxW, size, 24, 900, true);
    g.save();
    g.font = `italic 900 ${fitted}px 'Segoe UI', system-ui, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.lineCap = "round";

    // Crisp drop offset for pop on busy arena backdrops
    g.save();
    g.translate(4, 6);
    g.globalAlpha = 0.72;
    g.strokeStyle = "#020617";
    g.lineWidth = strokeW + 4;
    g.strokeText(text, x, y);
    g.fillStyle = "#020617";
    g.fillText(text, x, y);
    g.restore();

    g.strokeStyle = strokeCol;
    g.lineWidth = strokeW;
    g.strokeText(text, x, y);

    const grad = g.createLinearGradient(0, y - fitted * 0.55, 0, y + fitted * 0.55);
    grad.addColorStop(0, gradTop);
    grad.addColorStop(1, gradBot);
    g.fillStyle = grad;
    g.fillText(text, x, y);
    g.restore();
    return fitted;
  }

  function drawPill(g, text, x, y, bg, borderCol, textCol, fontSize = 24, padX = 24, padY = 10) {
    if (!text) return;
    g.save();
    g.font = `900 ${fontSize}px 'Segoe UI', system-ui, sans-serif`;
    const tw = g.measureText(text).width;
    const w = tw + padX * 2;
    const h = fontSize + padY * 2;
    roundRect(g, x - w / 2, y - h / 2, w, h, 10);
    g.fillStyle = bg;
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = borderCol;
    g.stroke();
    g.fillStyle = textCol;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, x, y + 1);
    g.restore();
  }

  function renderThumbnail(targetCanvas, opts = {}) {
    if (!targetCanvas) return;
    const isVert = opts.ratio === "9:16";
    const W = isVert ? 1080 : 1280;
    const H = isVert ? 1920 : 720;
    targetCanvas.width = W;
    targetCanvas.height = H;
    const g = targetCanvas.getContext("2d");
    if (!g) return;

    const theme = STYLE_THEMES[opts.style] || STYLE_THEMES.cyber;
    const fs = opts.fighters || [];
    const f1 = fs[0] || { name: "AETHER", color: "#38bdf8", rgb: [56, 189, 248], id: "aether", phaseStage: 3 };
    const f2 = fs[1] || { name: "CRIMSON", color: "#f43f5e", rgb: [244, 63, 94], id: "crimson", phaseStage: 3 };
    const isRoyale = fs.length > 2;
    const rgb1 = (Array.isArray(f1.rgb) ? f1.rgb : hexRgb(f1.color)).join(",");
    const rgb2 = (Array.isArray(f2.rgb) ? f2.rgb : hexRgb(f2.color)).join(",");

    // 1. Base Gradient Background
    const bg = g.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, theme.bg0);
    bg.addColorStop(0.5, theme.bg1);
    bg.addColorStop(1, theme.bg0);
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);

    // 2. Subtle Grid Backdrop
    g.save();
    g.fillStyle = theme.lightBg ? `rgba(15, 23, 42, ${theme.gridAlpha})` : `rgba(148, 163, 184, ${theme.gridAlpha})`;
    const step = isVert ? 48 : 40;
    for (let x = step; x < W; x += step) {
      for (let y = step; y < H; y += step) g.fillRect(x - 1, y - 1, 2.5, 2.5);
    }
    g.restore();

    // 3. Action Frame Backdrop (if Peak/Live frame selected & available)
    const srcCanvas = opts.source === "peak" ? opts.peakCanvas : opts.source === "live" ? opts.liveCanvas : null;
    // 9:16 covers get cropped to the middle 3:4 (y 240..1680) on the TikTok and Instagram
    // profile grids, so everything that matters stays inside that band; the strips above
    // and below only carry background.
    if (srcCanvas) {
      g.save();
      if (isVert) {
        const aw = 810;
        const ax = (W - aw) / 2;
        const ay = 575;
        roundRect(g, ax, ay, aw, aw, 28);
        g.save();
        g.clip();
        g.globalAlpha = opts.source === "poster" ? 0 : theme.lightBg ? 0.85 : 0.92;
        g.drawImage(srcCanvas, ax, ay, aw, aw);
        // Subtle vignette so text pops
        const vig = g.createRadialGradient(W / 2, ay + aw / 2, aw * 0.25, W / 2, ay + aw / 2, aw * 0.68);
        vig.addColorStop(0, "rgba(0,0,0,0)");
        vig.addColorStop(1, theme.lightBg ? "rgba(255,255,255,0.45)" : "rgba(2,6,23,0.72)");
        g.fillStyle = vig;
        g.fillRect(ax, ay, aw, aw);
        g.restore();
        roundRect(g, ax, ay, aw, aw, 28);
        g.lineWidth = 6;
        g.strokeStyle = theme.accent;
        g.stroke();
      } else {
        // 16:9 covers full backdrop centered square/cover with radial vignette
        const scale = Math.max(W / srcCanvas.width, H / srcCanvas.height) * 0.92;
        const dw = srcCanvas.width * scale;
        const dh = srcCanvas.height * scale;
        g.globalAlpha = theme.lightBg ? 0.42 : 0.48;
        g.drawImage(srcCanvas, (W - dw) / 2, (H - dh) / 2, dw, dh);
        const vig = g.createRadialGradient(W / 2, H / 2, W * 0.16, W / 2, H / 2, W * 0.64);
        vig.addColorStop(0, "rgba(2, 6, 23, 0.15)");
        vig.addColorStop(1, theme.lightBg ? "rgba(241, 245, 249, 0.92)" : "rgba(2, 6, 23, 0.92)");
        g.globalAlpha = 1;
        g.fillStyle = vig;
        g.fillRect(0, 0, W, H);
      }
      g.restore();
    }

    // 4. Dual/Multi Energy Auras + Diagonal Clash Beam
    g.save();
    if (!theme.lightBg) g.globalCompositeOperation = "lighter";
    const g1 = g.createRadialGradient(isVert ? W * 0.28 : W * 0.22, isVert ? H * 0.36 : H * 0.52, 20, isVert ? W * 0.28 : W * 0.22, isVert ? H * 0.36 : H * 0.52, isVert ? 540 : 480);
    g1.addColorStop(0, `rgba(${rgb1}, ${theme.lightBg ? 0.24 : 0.38})`);
    g1.addColorStop(1, `rgba(${rgb1}, 0)`);
    g.fillStyle = g1;
    g.fillRect(0, 0, W, H);

    const g2 = g.createRadialGradient(isVert ? W * 0.72 : W * 0.78, isVert ? H * 0.64 : H * 0.52, 20, isVert ? W * 0.72 : W * 0.78, isVert ? H * 0.64 : H * 0.52, isVert ? 540 : 480);
    g2.addColorStop(0, `rgba(${rgb2}, ${theme.lightBg ? 0.24 : 0.38})`);
    g2.addColorStop(1, `rgba(${rgb2}, 0)`);
    g.fillStyle = g2;
    g.fillRect(0, 0, W, H);
    g.restore();

    // Speed lines radiating from center
    const centerY = isVert ? H * 0.49 : H * 0.52;
    drawSpeedRays(g, W / 2, centerY, isVert ? 980 : 820, theme.lightBg ? "#0f172a" : theme.accent, theme.rayAlpha, 52);

    // Lightning Clash Seam (subtle on screenshot mode, full power on poster)
    if (!isRoyale || !srcCanvas) {
      if (isVert) drawLightningSlash(g, 140, 1180, W - 140, 720, f1.color, theme.accent);
      else drawLightningSlash(g, W * 0.52, 60, W * 0.48, H - 60, f1.color, theme.accent);
    }

    // 5. Mega High-Res Vector Fighter Portraits
    if (opts.showPortraits !== false && fs.length > 0) {
      if (!isRoyale) {
        if (isVert) {
          const heroScale = srcCanvas ? 2.45 : 4.4;
          const p1x = srcCanvas ? 230 : 290;
          const p1y = srcCanvas ? 1490 : 880;
          const p2x = srcCanvas ? W - 230 : W - 290;
          const p2y = srcCanvas ? 1490 : 1040;
          drawHeroCore(g, f1, p1x, p1y, heroScale, Math.atan2(p2y - p1y, p2x - p1x), theme.lightBg);
          drawHeroCore(g, f2, p2x, p2y, heroScale, Math.atan2(p1y - p2y, p1x - p2x), theme.lightBg);
        } else {
          const heroScale = srcCanvas ? 3.4 : 4.2;
          const p1x = W * 0.20;
          const p1y = H * 0.56;
          const p2x = W * 0.80;
          const p2y = H * 0.56;
          drawHeroCore(g, f1, p1x, p1y, heroScale, 0, theme.lightBg);
          drawHeroCore(g, f2, p2x, p2y, heroScale, Math.PI, theme.lightBg);
        }
      } else {
        // Multi-Fighter Royale Cluster (up to 8 visible hero cores cleanly arrayed)
        const shown = fs.slice(0, Math.min(8, fs.length));
        const scale = shown.length >= 7 ? (isVert ? (srcCanvas ? 1.65 : 2.1) : 1.95) : (isVert ? (srcCanvas ? 1.85 : 2.5) : 2.35);
        shown.forEach((f, idx) => {
          const frac = shown.length === 1 ? 0.5 : idx / (shown.length - 1);
          if (isVert) {
            const row = Math.floor(idx / 4);
            const col = idx % 4;
            const colsInRow = Math.min(4, shown.length - row * 4);
            const hx = W * 0.5 + (col - (colsInRow - 1) / 2) * 230;
            const hy = (srcCanvas ? 1450 : 840) + row * (srcCanvas ? 135 : 210);
            drawHeroCore(g, f, hx, hy, scale, -Math.PI * 0.5, theme.lightBg);
          } else {
            const arcAngle = Math.PI * 0.16 + frac * (Math.PI * 0.68);
            const rx = W * 0.40;
            const ry = H * 0.25;
            const hx = W * 0.5 - Math.cos(arcAngle) * rx;
            const hy = H * 0.62 + Math.sin(arcAngle) * ry * (idx % 2 === 0 ? -0.35 : 0.45);
            drawHeroCore(g, f, hx, hy, scale, Math.atan2(H * 0.52 - hy, W * 0.5 - hx), theme.lightBg);
          }
        });
      }
    }

    // 6. Center VS / ROYALE Emblem (poster mode or 1v1 showcase)
    if (!isRoyale && (!srcCanvas || isVert)) {
      const vx = W / 2;
      const vy = isVert ? (srcCanvas ? 1490 : 960) : H * 0.56;
      const vr = isVert ? (srcCanvas ? 58 : 68) : 56;
      g.save();
      g.beginPath();
      g.arc(vx, vy, vr, 0, Math.PI * 2);
      g.fillStyle = theme.subBg;
      g.fill();
      g.lineWidth = 5;
      g.strokeStyle = theme.accent;
      g.stroke();
      g.restore();
      drawOutlineTitle(g, "VS", vx, vy + 3, isVert ? 58 : 48, vr * 1.8, "#ffffff", theme.accent, theme.stroke, 9);
    }

    // 7. Headline, Eyebrow Tag, Fighter Nameplates & Sub-Hook
    const eyebrow = String(opts.eyebrow || "").trim().toUpperCase();
    const headline = String(opts.headline || (isRoyale ? `${fs.length}P ROYALE` : `${f1.name} VS ${f2.name}`)).trim().toUpperCase();
    const subhook = String(opts.subhook || "").trim().toUpperCase();

    if (isVert) {
      drawPill(g, eyebrow, W / 2, 300, theme.subBg, theme.accent, theme.lightBg ? "#ffffff" : theme.accent, 26, 26, 12);
      drawOutlineTitle(g, headline, W / 2, 410, 96, W - 90, theme.textTop, theme.textBot, theme.stroke, 16);
      if (subhook) {
        drawPill(g, subhook, W / 2, 522, theme.accent, theme.stroke, "#020617", 34, 32, 14);
      }
      // Footer tag: outside the 3:4 grid crop on purpose (only seen on the full 9:16 cover).
      const statStr = `${fs.length} FIGHTERS  •  AURA CLASH`;
      drawPill(g, statStr, W / 2, 1795, theme.subBg, f1.color, "#ffffff", 26, 28, 12);
    } else {
      drawPill(g, eyebrow, W / 2, 76, theme.subBg, theme.accent, theme.lightBg ? "#ffffff" : theme.accent, 22, 22, 9);
      drawOutlineTitle(g, headline, W / 2, 162, 84, W - 120, theme.textTop, theme.textBot, theme.stroke, 15);
      if (!isRoyale) {
        drawPill(g, f1.name, W * 0.20, H - 115, theme.subBg, f1.color, f1.color, 26, 24, 9);
        drawPill(g, f2.name, W * 0.80, H - 115, theme.subBg, f2.color, f2.color, 26, 24, 9);
      }
      if (subhook) {
        drawPill(g, subhook, W / 2, H - 64, theme.accent, theme.stroke, "#020617", 30, 30, 12);
      }
    }

    // Outer subtle cinema border
    g.save();
    g.strokeStyle = theme.accent;
    g.globalAlpha = 0.55;
    g.lineWidth = 6;
    g.strokeRect(3, 3, W - 6, H - 6);
    g.restore();
  }

  window.AC_THUMB = {
    STYLE_THEMES,
    buildAutoPreset,
    nextHook,
    renderThumbnail,
  };
})();
