(function () {
  const ARCHETYPES = [
    {
      id: "aether",
      name: "AETHER",
      title: "Limitless Core",
      skillName: "Reverse Pulse",
      skillShort: "4 Blocks: 10% Heal + Repel Orbs",
      skillDesc: "Every 4 Repel Barrier blocks: heals 10% HP (max 2x/phase) & fires Convergence + Divergence Orbs.",
      awakeDesc: "Phase 3: Blue & Red orbs collide into a Void blast, and Infinity Domain slows enemy projectiles -35%.",
      secretShort: "Phase 3: orbs fuse into a Void blast & Domain slows enemy shots.",
      color: "#38bdf8",
      secondary: "#f43f5e",
      iconSvg: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M5 12h2M17 12h2"/></svg>`,
      radius: 28,
      speed: 375,
      damage: 13.5,
      knockback: 185,
      weaponCount: 2,
      weaponReach: 47,
      weaponSpin: 4.8,
      reverseOnParry: true,
      speedOnParry: false,
      threshold: 4,
    },
    {
      id: "crimson",
      name: "CRIMSON",
      title: "Cleave Core",
      skillName: "Cross Cleave",
      skillShort: "4 Strikes: Cross Cleave + Pierce",
      skillDesc: "Every 4 hits (even blocked): slashes Cross Cleave & permanently gains +8% Barrier Pierce (max 64%).",
      awakeDesc: "Phase 3: Cleaves pierce 100% of shields & inflict Bleed, and Blood Domain slices the arena every 1.8s.",
      secretShort: "Phase 3: cleaves pierce all shields, bleed & slash the arena.",
      color: "#f43f5e",
      secondary: "#fda4af",
      iconSvg: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 4l16 16M20 4L4 20"/></svg>`,
      radius: 28,
      speed: 390,
      damage: 14.5,
      knockback: 195,
      weaponCount: 2,
      weaponReach: 51,
      weaponSpin: 5.4,
      reverseOnParry: true,
      speedOnParry: false,
      threshold: 4,
    },
    {
      id: "tempest",
      name: "TEMPEST",
      title: "Gale Parry Core",
      skillName: "Gale Tempo",
      skillShort: "2+ Parries: Wind Slash & +5% Crit (4s CD)",
      skillDesc: "On 2+ Parry Streak: releases Wind Shock Slashes & +5% Crit Chance for 3.5s, at most once every 4s (accelerates on Parry).",
      awakeDesc: "Phase 3: Evolves 4 Gale Blades to trigger 3x Crit Overdrive (+35% DMG), and Gale Domain boosts speed +15%.",
      secretShort: "Phase 3: gains 4 blades for +15% speed & 3x Crit Overdrive.",
      // Lime, not cyan: cyan sat right next to AETHER's sky blue in every HUD element.
      color: "#a3e635",
      secondary: "#fde047",
      iconSvg: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M3 8h13a3 3 0 1 0-3-3M3 16h9a3 3 0 1 1-3 3M3 12h17"/></svg>`,
      radius: 27,
      speed: 405,
      damage: 10,
      knockback: 175,
      weaponCount: 3,
      weaponReach: 44,
      weaponSpin: 6.0,
      reverseOnParry: true,
      speedOnParry: true,
      threshold: 2,
    },
    {
      id: "abyss",
      name: "ABYSS",
      title: "Void Well Core",
      skillName: "Void Well",
      skillShort: "3 Hits Taken: Void Well + 40% Drain",
      skillDesc: "Every 3 hits taken: drops a pulling Void Well & empowers next Warp Strike with 40% Lifesteal.",
      awakeDesc: "Phase 3: Void Well devours enemy projectiles before exploding, and Eclipse Domain pulls rivals inward.",
      secretShort: "Phase 3: void well eats enemy shots & pulls rivals inward.",
      color: "#a855f7",
      secondary: "#e879f9",
      iconSvg: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="8" stroke-dasharray="3 2"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>`,
      radius: 29,
      speed: 385,
      damage: 15,
      knockback: 180,
      weaponCount: 2,
      weaponReach: 49,
      weaponSpin: 4.6,
      reverseOnParry: true,
      speedOnParry: false,
      threshold: 3,
    },
    {
      id: "solar",
      name: "SOLAR",
      title: "Nova Beam Core",
      skillName: "Thermal Release",
      skillShort: "6 Heat: Flares + Plasma Beam (4s CD)",
      skillDesc: "Every 6 hits, parries or body clashes: fires ricochet Solar Flares & sweeps a Heavy Plasma Beam (recharges for 4s after firing).",
      awakeDesc: "Phase 3: Thermal charges 2x faster, Beams inflict Burn, and Flare Domain ignites enemy wall bounces.",
      secretShort: "Phase 3: 2x heat gain, burning beams & scorching wall bounces.",
      color: "#eab308",
      secondary: "#fb923c",
      iconSvg: `<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor"><path d="M13 2 4 14h7l-1 8 10-12h-7Z"/></svg>`,
      radius: 28,
      speed: 385,
      damage: 13,
      knockback: 190,
      weaponCount: 2,
      weaponReach: 48,
      weaponSpin: 5.1,
      reverseOnParry: true,
      speedOnParry: false,
      threshold: 6,
    },
    {
      id: "aegis",
      name: "AEGIS",
      title: "Bastion Counter",
      skillName: "Bastion Nova",
      skillShort: "38 Blocked DMG: Bastion Nova + 12% Heal",
      skillDesc: "Heavy non-reversing core. After blocking 38 DMG: erupts Bastion Nova + heals 12% HP (max 2x/phase).",
      awakeDesc: "Phase 3: Shields widen, resist light knockback, and Hex Domain negates Wall Slam while granting +6 shield.",
      secretShort: "Phase 3: wider shields, wall-slam immunity & +6 shield.",
      color: "#fb923c",
      secondary: "#fed7aa",
      iconSvg: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 3 5 6v6c0 4.5 3 7.8 7 9 4-1.2 7-4.5 7-9V6l-7-3Z"/></svg>`,
      radius: 30,
      speed: 358,
      damage: 13.5,
      knockback: 215,
      weaponCount: 2,
      weaponReach: 46,
      weaponSpin: 4.1,
      reverseOnParry: false,
      speedOnParry: false,
      threshold: 38,
    },
  ];

  const RIVALRIES = [
    { pair: ["aether", "crimson"], tag: "RIVALRY // INFINITY vs SEVERANCE", color: "#38bdf8" },
    { pair: ["solar", "abyss"], tag: "RIVALRY // ECLIPSE DUEL", color: "#eab308" },
    { pair: ["tempest", "aegis"], tag: "RIVALRY // GALE vs FORTRESS", color: "#a3e635" },
  ];

  function findRivalry(idA, idB) {
    if (!idA || !idB || idA === idB) return null;
    return RIVALRIES.find((r) => (r.pair[0] === idA && r.pair[1] === idB) || (r.pair[1] === idA && r.pair[0] === idB)) || null;
  }

  const TRAITS = [
    { id: "none", name: "None (Standard)", desc: "Pure archetype kit without extra mutator." },
    { id: "berserker", name: "Berserker (+40% Spd Low HP)", desc: "Speed & weapon spin scale up to +40% as HP drops." },
    { id: "glass_cannon", name: "Glass Cannon (+35% DMG / -25% HP)", desc: "+35% all damage dealt, -25% Max HP per phase." },
    { id: "vampiric", name: "Vampiric (12% Melee Lifesteal)", desc: "Heals 12% of melee damage dealt (respects 45s+ cap)." },
    { id: "juggernaut", name: "Juggernaut (+4px / Wall Slam Immune)", desc: "+4px Core radius, +30% Knockback, immune to Wall Slam bonus DMG." },
    { id: "thorns", name: "Thorns (18% Melee Reflect)", desc: "Reflects 18% of incoming melee damage back at attacker." },
  ];

  const WEAPON_ASSET_PATHS = {
    aether: "assets/duel/orbital.svg",
    crimson: "assets/duel/katana.svg",
    tempest: "assets/duel/wind-shuriken.svg",
    abyss: "assets/duel/void-scythe.svg",
    solar: "assets/duel/solar-trident.svg",
    aegis: "assets/duel/energy-shield.svg",
  };
  const WEAPON_ASSETS = {};
  if (typeof Image !== "undefined") {
    Object.entries(WEAPON_ASSET_PATHS).forEach(([key, src]) => {
      const img = new Image();
      const entry = { el: img, ready: false };
      img.onload = () => {
        entry.ready = true;
      };
      img.src = src;
      WEAPON_ASSETS[key] = entry;
    });
  }

  const SPRITE_CACHE = new Map();

  function getWeaponSprite(id, col, strokeCol, lightBg, ghost, boldRim = false) {
    const asset = WEAPON_ASSETS[id];
    if (!asset || !asset.ready || typeof document === "undefined") return null;
    const cacheKey = `${id}|${col}|${strokeCol}|${lightBg ? 1 : 0}|${ghost ? 1 : 0}|${boldRim ? 1 : 0}`;
    if (SPRITE_CACHE.has(cacheKey)) return SPRITE_CACHE.get(cacheKey);

    const sz = 192;
    const pad = 18;
    const drawSz = sz - pad * 2;

    const fillCan = document.createElement("canvas");
    fillCan.width = sz;
    fillCan.height = sz;
    const fctx = fillCan.getContext("2d");
    if (!fctx) return null;

    fctx.drawImage(asset.el, pad, pad, drawSz, drawSz);
    fctx.globalCompositeOperation = "source-in";
    if (ghost) {
      fctx.fillStyle = col;
    } else {
      const g = fctx.createLinearGradient(0, sz, sz, 0);
      g.addColorStop(0, col);
      g.addColorStop(0.62, col);
      g.addColorStop(1, lightBg || col === "#ffffff" ? col : "#ffffff");
      fctx.fillStyle = g;
    }
    fctx.fillRect(0, 0, sz, sz);

    if (ghost) {
      if (SPRITE_CACHE.size >= 96) SPRITE_CACHE.clear();
      SPRITE_CACHE.set(cacheKey, fillCan);
      return fillCan;
    }

    const rimCan = document.createElement("canvas");
    rimCan.width = sz;
    rimCan.height = sz;
    const rctx = rimCan.getContext("2d");
    rctx.drawImage(asset.el, pad, pad, drawSz, drawSz);
    rctx.globalCompositeOperation = "source-in";
    rctx.fillStyle = col === "#ffffff" ? "#38bdf8" : strokeCol;
    rctx.fillRect(0, 0, sz, sz);

    const outCan = document.createElement("canvas");
    outCan.width = sz;
    outCan.height = sz;
    const octx = outCan.getContext("2d");
    const dil = lightBg ? (boldRim ? 2.4 : 2.0) : (boldRim ? 1.7 : 1.6);
    for (let a = 0; a < 8; a++) {
      const ra = (a * Math.PI) / 4;
      octx.drawImage(rimCan, Math.cos(ra) * dil, Math.sin(ra) * dil);
    }
    if (!lightBg) {
      octx.shadowColor = col;
      octx.shadowBlur = 10;
    }
    octx.drawImage(fillCan, 0, 0);
    octx.shadowBlur = 0;
    octx.drawImage(fillCan, 0, 0);

    if (SPRITE_CACHE.size >= 96) SPRITE_CACHE.clear();
    SPRITE_CACHE.set(cacheKey, outCan);
    return outCan;
  }

  /** Draw a single archetype weapon at angle `ang` (shared between live cores and dash afterimages). */
  function drawFighterWeapon(ctx, f, ang, opts = {}) {
    const lightBg = Boolean(opts.lightBg);
    const strokeCol = opts.strokeCol || "#ffffff";
    const col = opts.col || f.color;
    const ghost = Boolean(opts.ghost);
    const r = f.radius;
    const relicKind = f.relic ? f.relic.kind : f.relicKind;
    const relicReachMul = relicKind === "giant_blade" ? 1.40 : 1.0;
    const reach = (f.weaponReach || 48) * relicReachMul;
    const isAwakeBlades = (f.phaseStage || 1) >= 3;
    const isDashing = f.moveState === "dash";
    const sweepDir = f.spinDir || 1;
    const flash = !ghost && (f.flashTimer || 0) > 0;
    const weaponCol = flash ? "#ffffff" : (f.overdriveTimer || 0) > 0 && !ghost ? "#fde047" : col;

    ctx.save();
    ctx.rotate(ang);

    if (!ghost) {
      // Motion slash arc behind orbiting weapons (outer glow + crisp sweep edge)
      const arcCol = (f.overdriveTimer || 0) > 0 ? "#fde047" : col;
      const arcR = r + reach * 0.72;
      const arcSpan = isDashing ? 0.78 : isAwakeBlades ? 0.54 : 0.36;
      ctx.strokeStyle = arcCol;
      ctx.globalAlpha = isDashing ? 0.30 : isAwakeBlades ? 0.22 : 0.14;
      ctx.lineWidth = isDashing ? 13 : isAwakeBlades ? 10 : 7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(0, 0, arcR, -sweepDir * arcSpan, 0, sweepDir < 0);
      ctx.stroke();

      ctx.globalAlpha = isDashing ? 0.65 : isAwakeBlades ? 0.48 : 0.28;
      ctx.lineWidth = isDashing ? 5.2 : isAwakeBlades ? 3.8 : 2.5;
      ctx.strokeStyle = isDashing ? "#ffffff" : arcCol;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    if (f.id === "aether") {
      const slot0Col = flash ? "#ffffff" : (f.overdriveTimer || 0) > 0 && !ghost ? "#fde047" : col;
      const orbCol = ghost ? col : (opts.weaponIdx || 0) % 2 === 0 ? slot0Col : "#f43f5e";
      const orbDist = r + reach * 0.72;
      const orbSize = 36 * (reach / 47);
      const sp = getWeaponSprite("aether", orbCol, strokeCol, lightBg, ghost, false);
      if (!ghost) {
        ctx.beginPath();
        ctx.moveTo(r + 2, 0);
        ctx.lineTo(orbDist - orbSize * 0.32, 0);
        ctx.strokeStyle = strokeCol;
        ctx.globalAlpha = 0.62;
        ctx.lineWidth = 2.0;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(r + 4, 0);
        ctx.lineTo(orbDist - orbSize * 0.34, 0);
        ctx.strokeStyle = orbCol;
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (sp) {
        const orbSpin = ghost ? 0 : performance.now() * 0.003 * sweepDir;
        ctx.save();
        ctx.translate(orbDist, 0);
        ctx.rotate(orbSpin);
        ctx.drawImage(sp, -orbSize * 0.5, -orbSize * 0.5, orbSize, orbSize);
        ctx.restore();
        if (!ghost) {
          ctx.beginPath();
          ctx.arc(orbDist, 0, 5.4 * (reach / 47), 0, Math.PI * 2);
          ctx.fillStyle = "#ffffff";
          ctx.fill();
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = orbCol;
          ctx.stroke();
        }
      } else {
        const orbR = 9.5;
        ctx.beginPath();
        ctx.arc(orbDist, 0, orbR, 0, Math.PI * 2);
        ctx.fillStyle = orbCol;
        ctx.fill();
        if (!ghost) {
          ctx.lineWidth = 2;
          ctx.strokeStyle = strokeCol;
          ctx.stroke();
        }
      }
    } else if (f.id === "crimson") {
      const sp = getWeaponSprite("crimson", weaponCol, strokeCol, lightBg, ghost, true);
      if (sp) {
        const span = reach + 20;
        const sz = span / Math.SQRT2;
        ctx.save();
        ctx.scale(1, sweepDir);
        ctx.translate(r - 9, 0);
        ctx.rotate(Math.PI / 4);
        ctx.drawImage(sp, -sz * 0.04, -sz * 1.04, sz * 1.08, sz * 1.08);
        ctx.restore();
        if (!ghost) {
          ctx.beginPath();
          ctx.moveTo(r + 14, 0);
          ctx.lineTo(r + reach, 0);
          ctx.strokeStyle = isAwakeBlades ? "#fef08a" : "#ffffff";
          ctx.globalAlpha = 0.48;
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      } else {
        const tipX = r + reach;
        const baseX = r;
        ctx.beginPath();
        ctx.moveTo(baseX, -3);
        ctx.quadraticCurveTo(baseX + reach * 0.55, -13, tipX, -2);
        ctx.quadraticCurveTo(baseX + reach * 0.62, -1.5, baseX + 4, 3);
        ctx.closePath();
        ctx.fillStyle = weaponCol;
        ctx.fill();
        if (!ghost) {
          ctx.lineWidth = 2;
          ctx.strokeStyle = strokeCol;
          ctx.stroke();
        }
      }
    } else if (f.id === "tempest") {
      const bloom = Math.min(7, (f.parryLocalStreak || 0) * 2.2);
      const sp = getWeaponSprite("tempest", weaponCol, strokeCol, lightBg, ghost, true);
      if (sp) {
        const len = reach + 15 + bloom;
        const h = 44 * (reach / 44);
        ctx.save();
        ctx.scale(1, sweepDir);
        ctx.translate(r - 4, 0);
        ctx.rotate(-0.22);
        ctx.drawImage(sp, -3, -h * 0.52, len, h);
        ctx.restore();
      } else {
        const cx = r + reach * 0.62 + bloom;
        ctx.beginPath();
        ctx.arc(cx, 0, 12, -1.35, 1.35);
        ctx.quadraticCurveTo(cx + 2, 0, cx + Math.cos(1.35) * 12, Math.sin(1.35) * 12);
        ctx.closePath();
        ctx.fillStyle = weaponCol;
        ctx.fill();
        if (!ghost) {
          ctx.lineWidth = 1.9;
          ctx.strokeStyle = strokeCol;
          ctx.stroke();
        }
      }
    } else if (f.id === "abyss") {
      const abyssCol = flash ? "#ffffff" : f.warpReady && !ghost ? "#e879f9" : weaponCol;
      const sp = getWeaponSprite("abyss", abyssCol, strokeCol, lightBg, ghost, true);
      if (sp) {
        const sc = reach / 49;
        const sz = 72 * sc;
        ctx.save();
        ctx.scale(1, sweepDir);
        ctx.translate(r + reach * 0.40, 0);
        ctx.rotate(Math.PI * 0.62);
        ctx.drawImage(sp, -sz * 0.48, -sz * 0.51, sz, sz);
        ctx.restore();
      } else {
        const tipX = r + reach;
        const baseX = r - 1;
        ctx.beginPath();
        ctx.moveTo(baseX, -5);
        ctx.lineTo(baseX + reach * 0.35, -8.5);
        ctx.lineTo(baseX + reach * 0.45, -3.5);
        ctx.lineTo(baseX + reach * 0.72, -6.5);
        ctx.lineTo(tipX, 0);
        ctx.lineTo(baseX + reach * 0.68, 5.5);
        ctx.lineTo(baseX + reach * 0.40, 3);
        ctx.lineTo(baseX + reach * 0.25, 7);
        ctx.lineTo(baseX, 3);
        ctx.closePath();
        ctx.fillStyle = flash ? "#ffffff" : ghost ? col : "#4c1d95";
        ctx.fill();
        if (!ghost) {
          ctx.lineWidth = 2.1;
          ctx.strokeStyle = f.warpReady ? "#e879f9" : col;
          ctx.stroke();
        }
      }
    } else if (f.id === "solar") {
      const sp = getWeaponSprite("solar", weaponCol, strokeCol, lightBg, ghost, true);
      if (sp) {
        const span = reach + 20;
        const sz = span / Math.SQRT2;
        ctx.save();
        ctx.translate(r - 9, 0);
        ctx.rotate(Math.PI / 4);
        ctx.drawImage(sp, 0, -sz, sz, sz);
        ctx.restore();
        if (!ghost && (f.condCount || 0) > 0) {
          const heatPct = Math.min(1, f.condCount / 6);
          ctx.beginPath();
          ctx.arc(r + reach * 0.44, 0, 3.2 + heatPct * 2.4, 0, Math.PI * 2);
          ctx.fillStyle = "#fef08a";
          ctx.globalAlpha = 0.55 + heatPct * 0.45;
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      } else {
        const tipX = r + reach + 4;
        const baseX = r - 2;
        ctx.beginPath();
        ctx.moveTo(baseX, -3);
        ctx.lineTo(baseX + reach * 0.58, -3);
        ctx.lineTo(baseX + reach * 0.66, -7);
        ctx.lineTo(tipX, 0);
        ctx.lineTo(baseX + reach * 0.66, 7);
        ctx.lineTo(baseX + reach * 0.58, 3);
        ctx.lineTo(baseX, 3);
        ctx.closePath();
        ctx.fillStyle = weaponCol;
        ctx.fill();
        if (!ghost) {
          ctx.lineWidth = 2;
          ctx.strokeStyle = strokeCol;
          ctx.stroke();
        }
      }
    } else {
      const wid = isAwakeBlades ? 0.62 : 0.44;
      const chargePct = Math.min(1, (f.condCount || 0) / 38);
      const shieldCol = flash ? "#ffffff" : chargePct > 0.65 && !ghost ? "#fde047" : weaponCol;
      const arcR = r + reach * 0.52;
      ctx.beginPath();
      ctx.arc(0, 0, arcR, -wid, wid);
      if (ghost) {
        ctx.strokeStyle = col;
        ctx.lineWidth = 7.2;
        ctx.lineCap = "round";
        ctx.stroke();
      } else {
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 9.5;
        ctx.lineCap = "round";
        ctx.stroke();
        ctx.strokeStyle = shieldCol;
        ctx.lineWidth = 5.4;
        ctx.stroke();
      }
      const sp = getWeaponSprite("aegis", shieldCol, strokeCol, lightBg, ghost, false);
      if (sp) {
        const sc = reach / 46;
        const w = 40 * sc;
        const h = 30 * sc;
        ctx.save();
        ctx.translate(arcR + 1, 0);
        ctx.rotate(-Math.PI / 2);
        ctx.drawImage(sp, -w * 0.5, -h * 0.5, w, h);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  /** Render translucent core + blade silhouette for dash / Phantom Echo afterimages. */
  function drawAfterimageGhost(ctx, ag, lightBg = false) {
    const lr = Math.max(0, Math.min(1, ag.life / (ag.maxLife || 0.15)));
    const strokeCol = lightBg ? "#0f172a" : "#ffffff";
    ctx.save();
    ctx.globalAlpha = ag.alpha * lr * lr;
    ctx.translate(ag.x, ag.y);
    ctx.scale(ag.scaleX || 1, ag.scaleY || 1);

    const angles = ag.weaponAngles || [];
    for (let w = 0; w < angles.length; w++) {
      drawFighterWeapon(ctx, ag, angles[w], { strokeCol, col: ag.color, ghost: true, weaponIdx: w });
    }

    ctx.beginPath();
    ctx.arc(0, 0, ag.radius * 0.94, 0, Math.PI * 2);
    ctx.fillStyle = ag.color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = strokeCol;
    ctx.globalAlpha *= 0.65;
    ctx.stroke();
    ctx.restore();
  }

  function drawCoreFighter(ctx, f, lightBg = false) {
    const strokeCol = lightBg ? "#0f172a" : "#ffffff";
    const col = f.flashTimer > 0 ? "#ffffff" : f.color;
    const isAwake = f.phaseStage >= 3 || f.overdriveTimer > 0;
    const isCritHp = f.phasesLeft === 1 || f.hp < f.maxHp * 0.35;
    const r = f.radius;
    const now = performance.now();

    ctx.save();
    ctx.translate(f.x + (f.renderOffsetX || 0), f.y + (f.renderOffsetY || 0));

    // Soft outer ambient aura on dark canvas (lightweight radial gradient, zero shadowBlur cost)
    if (!lightBg) {
      const auraR = r * (isAwake ? 2.15 : 1.75);
      const auraGrad = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, auraR);
      const rgb = Array.isArray(f.rgb) ? f.rgb.join(",") : "148,163,184";
      auraGrad.addColorStop(0, `rgba(${rgb}, ${f.overdriveTimer > 0 ? 0.34 : isAwake ? 0.25 : 0.16})`);
      auraGrad.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(0, 0, auraR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Overclock Relic: Phantom Echo Ghost Shadow directly behind movement vector
    if (f.relic && f.relic.kind === "phantom_echo") {
      const sp = Math.hypot(f.vx || 0, f.vy || 0) || 1;
      const ex = -((f.vx || 0) / sp) * 20;
      const ey = -((f.vy || 0) / sp) * 20;
      ctx.save();
      ctx.translate(ex, ey);
      ctx.globalAlpha = 0.38;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
      ctx.fillStyle = f.color;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#fde047";
      ctx.stroke();
      ctx.restore();
    }

    // Dash Telegraph Aim Flash & Direction Chevron (drawn un-scaled around core toward target)
    if (f.moveState === "telegraph" && f.dashAngle !== undefined) {
      ctx.save();
      ctx.rotate(f.dashAngle);
      ctx.strokeStyle = "#ffffff";
      ctx.globalAlpha = 0.90;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(r + 12, -9);
      ctx.lineTo(r + 26, 0);
      ctx.lineTo(r + 12, 9);
      ctx.stroke();
      ctx.strokeStyle = f.color;
      ctx.lineWidth = 2.0;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(r + 24, 0);
      ctx.lineTo(r + 74, 0);
      ctx.stroke();
      ctx.restore();
    }

    ctx.scale(f.scaleX || 1, f.scaleY || 1);

    // Awakened / Overdrive Aura Halo (+ crackling lightning spokes during 3x Crit Overdrive)
    if (isAwake || f.overcharged) {
      ctx.save();
      const pulse = 1 + 0.08 * Math.sin(now * 0.014);
      ctx.strokeStyle = f.overdriveTimer > 0 ? "#fde047" : f.phaseStage >= 3 && f.id === "aether" ? "#a855f7" : f.color;
      ctx.globalAlpha = f.overdriveTimer > 0 ? 0.72 : 0.45;
      ctx.lineWidth = f.overdriveTimer > 0 ? 4 : 2.6;
      ctx.setLineDash([7, 5]);
      ctx.rotate((f.auraSpin || 0) * 0.7);
      ctx.beginPath();
      ctx.arc(0, 0, (r + 16) * pulse, 0, Math.PI * 2);
      ctx.stroke();
      if ((f.overdriveTimer || 0) > 0) {
        ctx.setLineDash([]);
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = "#fef08a";
        ctx.globalAlpha = 0.85;
        for (let k = 0; k < 6; k++) {
          const sa = (k / 6) * Math.PI * 2 + now * 0.008;
          const r0 = r + 10;
          const r1 = r + 24 + 5 * Math.sin(now * 0.03 + k * 2.1);
          ctx.beginPath();
          ctx.moveTo(Math.cos(sa) * r0, Math.sin(sa) * r0);
          ctx.lineTo(Math.cos(sa + 0.14) * ((r0 + r1) * 0.5), Math.sin(sa + 0.14) * ((r0 + r1) * 0.5));
          ctx.lineTo(Math.cos(sa - 0.06) * r1, Math.sin(sa - 0.06) * r1);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Concentric Remaining Phase Armor Rings (1 ring per remaining life bar)
    const rings = Math.max(0, f.phasesLeft || 1);
    for (let i = 0; i < rings; i++) {
      ctx.save();
      const rr = r + 5 + i * 4.5;
      ctx.rotate((f.auraSpin || 0) * (i % 2 === 0 ? 0.55 : -0.45));
      ctx.strokeStyle = i === rings - 1 ? col : strokeCol;
      ctx.globalAlpha = i === rings - 1 ? 0.85 : 0.35;
      ctx.lineWidth = i === rings - 1 ? 2.4 : 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, rr, 0.22, Math.PI - 0.22);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, rr, Math.PI + 0.22, Math.PI * 2 - 0.22);
      ctx.stroke();
      ctx.restore();
    }

    // Active Repel / Energy Shield Arc + ABYSS Warp Siphon Ready Ring
    if (f.shield > 0) {
      ctx.save();
      ctx.strokeStyle = f.id === "aegis" ? "#fb923c" : "#38bdf8";
      ctx.lineWidth = 3.5;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(0, 0, r + 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (f.warpReady) {
      ctx.save();
      ctx.strokeStyle = "#e879f9";
      ctx.lineWidth = 2.6;
      ctx.setLineDash([5, 4]);
      ctx.rotate(-(f.auraSpin || 0) * 1.4);
      ctx.beginPath();
      ctx.arc(0, 0, r + 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (f.relic && f.relic.kind === "berserk_magnet") {
      ctx.save();
      ctx.strokeStyle = "#e879f9";
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 2.4;
      ctx.setLineDash([4, 5]);
      ctx.rotate((f.auraSpin || 0) * 1.8);
      ctx.beginPath();
      ctx.arc(0, 0, r + 19, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Active Status Visuals: Crit Tempo, Knockback Resist, Bleed & Burn
    if ((f.galeCritTimer || 0) > 0 || (f.critBuffTimer || 0) > 0) {
      ctx.save();
      ctx.rotate(now * 0.0085);
      ctx.strokeStyle = (f.critBuffTimer || 0) > 0 ? "#fde047" : "#a3e635";
      ctx.lineWidth = 2.2;
      ctx.globalAlpha = 0.72;
      for (let k = 0; k < 2; k++) {
        const a0 = k * Math.PI;
        ctx.beginPath();
        ctx.arc(0, 0, r + 14.5, a0, a0 + 0.95);
        ctx.stroke();
      }
      ctx.restore();
    }
    if ((f.knockbackResistTimer || 0) > 0) {
      ctx.save();
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 2.6;
      ctx.globalAlpha = 0.75;
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.arc(0, 0, r + 11.5, a - 0.18, a + 0.18);
        ctx.stroke();
      }
      ctx.restore();
    }
    if ((f.bleedTimer || 0) > 0) {
      ctx.save();
      const pulse = 0.55 + 0.35 * Math.sin(now * 0.018);
      ctx.strokeStyle = "#f43f5e";
      ctx.globalAlpha = pulse;
      ctx.lineWidth = 2.2;
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2 + now * 0.0025;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (r + 2), Math.sin(a) * (r + 2));
        ctx.lineTo(Math.cos(a + 0.12) * (r + 11), Math.sin(a + 0.12) * (r + 11));
        ctx.stroke();
      }
      ctx.restore();
    }
    if ((f.burnTimer || 0) > 0) {
      ctx.save();
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + now * 0.004;
        const flick = ((now * 0.014 + k * 0.7) % 1);
        const fx = Math.cos(a) * (r + 3);
        const fy = Math.sin(a) * (r + 3) - flick * 11;
        ctx.globalAlpha = (1 - flick) * 0.85;
        ctx.fillStyle = k % 2 === 0 ? "#fb923c" : "#fde047";
        ctx.beginPath();
        ctx.arc(fx, fy, 3.6 * (1 - flick * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // SOLAR Thermal Corona Gauge Ring around Core
    if (f.id === "solar" && f.condCount > 0) {
      const heatPct = Math.min(1, f.condCount / 6);
      ctx.save();
      ctx.strokeStyle = "#fde047";
      ctx.globalAlpha = 0.35 + heatPct * 0.6;
      ctx.lineWidth = 2.2 + heatPct * 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, r + 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * heatPct);
      ctx.stroke();
      ctx.restore();
    }

    // Orbiting Energy Weapons — 6 Distinct Weapon Silhouettes! (Giant Blade scales +40%)
    const angles = f.weaponAngles || [f.spinAngle || 0];
    for (let w = 0; w < angles.length; w++) {
      drawFighterWeapon(ctx, f, angles[w], { strokeCol, col, lightBg, weaponIdx: w });
    }

    // Core Sphere Silhouette (Final Phase / Critical HP Tremor Flicker)
    const coreJitter = isCritHp ? Math.sin(now * 0.085) * 0.9 : 0;
    ctx.beginPath();
    ctx.arc(0, 0, r + coreJitter, 0, Math.PI * 2);
    ctx.fillStyle = lightBg ? "#ffffff" : "#0f172a";
    ctx.fill();
    ctx.lineWidth = isCritHp ? 3.6 : 3.2;
    ctx.globalAlpha = isCritHp ? 0.72 + 0.28 * Math.sin(now * 0.05) : 1;
    ctx.strokeStyle = f.relic && f.relic.kind === "giant_blade" ? "#fde047" : col;
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Inner glowing nucleus
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.64, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = strokeCol;
    ctx.stroke();

    // Battle-Worn Core Cracks (Phase 2+: 2-3 persistent glowing surface fracture lines)
    if (f.phaseStage >= 2) {
      const crackCount = f.phaseStage >= 3 ? 3 : 2;
      const seedOff = f.slot === 0 ? 0.35 : 1.95;
      ctx.save();
      ctx.strokeStyle = f.phaseStage >= 3 ? "#fef08a" : "#ffffff";
      ctx.globalAlpha = f.phaseStage >= 3 ? 0.92 : 0.72;
      ctx.lineWidth = f.phaseStage >= 3 ? 2.0 : 1.5;
      ctx.lineCap = "round";
      for (let c = 0; c < crackCount; c++) {
        const ca = seedOff + c * 2.08;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ca) * (r * 0.25), Math.sin(ca) * (r * 0.25));
        ctx.lineTo(Math.cos(ca + 0.16) * (r * 0.55), Math.sin(ca + 0.16) * (r * 0.55));
        ctx.lineTo(Math.cos(ca - 0.12) * (r * 0.88), Math.sin(ca - 0.12) * (r * 0.88));
        ctx.stroke();
      }
      ctx.restore();
    }

    // Specular eye / core diamond highlight (flares brighter at < 35% HP / Final Phase)
    if (isCritHp) {
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.38, 0, Math.PI * 2);
      ctx.fillStyle = "#fde047";
      ctx.globalAlpha = 0.32 + 0.22 * Math.sin(now * 0.045);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.beginPath();
    ctx.arc(0, 0, isCritHp ? r * 0.28 : r * 0.24, 0, Math.PI * 2);
    ctx.fillStyle = f.overdriveTimer > 0 || isCritHp ? "#fde047" : "#ffffff";
    ctx.fill();

    // Crit x2 indicator crown above core (when chain crit momentum is primed)
    if (f.critChain === 2) {
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(-24, -r - 22, 48, 15);
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-24, -r - 22, 48, 15);
      ctx.fillStyle = "#fde047";
      ctx.font = "900 9.5px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("CRIT x2", 0, -r - 14.5);
    } else if (f.overdriveTimer > 0) {
      ctx.fillStyle = "#78350f";
      ctx.fillRect(-33, -r - 22, 66, 15);
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-33, -r - 22, 66, 15);
      ctx.fillStyle = "#fef08a";
      ctx.font = "900 9px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("OVERDRIVE", 0, -r - 14.5);
    }

    ctx.restore();
  }

  /** Hybrid CC0 Sample + Web Audio API Synth routed through DynamicsCompressorNode */
  class DuelSoundEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.comp = null;
      this.streamDest = null;
      this.pulseGain = null;
      this.pulseEnabled = true;
      this.pulseTimer = 0;
      this.pulseStep = 0;
      this.enabled = true;
      this.announcer = true; // announcer voice lines (Mods > Announcer)
      this.voiceUntil = 0; // audio-clock time the current announcer line ends
      this.last = {};
    }

    allow(key, ms) {
      if (!this.enabled) return false;
      const now = performance.now();
      if (this.last[key] && now - this.last[key] < ms) return false;
      this.last[key] = now;
      return true;
    }

    ensure(forceInit = false) {
      if (!this.enabled && !forceInit) return null;
      if (!this.ctx && typeof window !== "undefined") {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        if (window.SfxBank && window.SfxBank.createOutput) {
          const out = window.SfxBank.createOutput(this.ctx, 0.72);
          this.master = out.master;
          this.comp = out.comp;
        } else {
          this.master = this.ctx.createGain();
          this.master.gain.value = 0.72;
          this.master.connect(this.ctx.destination);
        }
        this.pulseGain = this.ctx.createGain();
        this.pulseGain.gain.value = 0.30;
        this.pulseGain.connect(this.master);
        if (typeof this.ctx.createMediaStreamDestination === "function") {
          try {
            this.streamDest = this.ctx.createMediaStreamDestination();
            (this.comp || this.master).connect(this.streamDest);
          } catch {}
        }
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      if (this.ctx && typeof window !== "undefined" && window.SfxBank) {
        window.SfxBank.preload(this.ctx);
      }
      return this.ctx;
    }

    getAudioStream() {
      this.ensure(true);
      return this.streamDest ? this.streamDest.stream : null;
    }

    duckPulse(dur = 0.10) {
      if (!this.ctx || !this.pulseGain) return;
      const now = this.ctx.currentTime;
      this.pulseGain.gain.cancelScheduledValues(now);
      this.pulseGain.gain.setValueAtTime(Math.max(0.001, this.pulseGain.gain.value), now);
      this.pulseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.015);
      this.pulseGain.gain.setValueAtTime(0.001, now + dur);
      this.pulseGain.gain.linearRampToValueAtTime(0.30, now + dur + 0.08);
    }

    stepPulse(rawDt, intensity = 0) {
      if (!this.enabled || !this.pulseEnabled || intensity <= 0) {
        this.pulseTimer = 0;
        return;
      }
      const ctx = this.ctx;
      if (!ctx || !this.pulseGain || ctx.state !== "running") return;
      const bpm = intensity >= 2 ? 138 : 112;
      const stepDur = 60 / (bpm * 2); // eighth-note sub-pulse
      this.pulseTimer -= rawDt;
      if (this.pulseTimer > 0) return;
      this.pulseTimer = stepDur;
      this.pulseStep = (this.pulseStep + 1) % 2;

      const t0 = ctx.currentTime;
      if (this.pulseStep === 0) {
        // Soft procedural sub-kick heartbeat
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(intensity >= 2 ? 84 : 68, t0);
        osc.frequency.exponentialRampToValueAtTime(34, t0 + 0.09);
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(intensity >= 2 ? 0.24 : 0.16, t0 + 0.006);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.11);
        osc.connect(g);
        g.connect(this.pulseGain);
        osc.start(t0);
        osc.stop(t0 + 0.12);
      } else {
        // Crisp light high-hat tick on offbeat
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(intensity >= 2 ? 3200 : 2400, t0);
        osc.frequency.exponentialRampToValueAtTime(880, t0 + 0.03);
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(intensity >= 2 ? 0.06 : 0.035, t0 + 0.003);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.035);
        osc.connect(g);
        g.connect(this.pulseGain);
        osc.start(t0);
        osc.stop(t0 + 0.045);
      }
    }

    sfx(key, opts) {
      const ctx = this.ensure();
      if (!ctx || !this.master || typeof window === "undefined" || !window.SfxBank) return false;
      return window.SfxBank.play(ctx, this.master, key, opts);
    }

    tone(freq0, freq1, dur, type = "sine", vol = 0.14, delay = 0) {
      const ctx = this.ensure();
      if (!ctx || !this.master) return;
      const t0 = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq0, t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq1), t0 + dur);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    }

    // Reels face-off cues: a tick per HP segment, a whoosh panned to each fighter's
    // side as its skill card flies out, a lock when the cards land, and the "fight" hit.
    playIntroCue(kind, pan = 0) {
      const ctx = this.ensure();
      if (!ctx || !this.master || ctx.state !== "running") return;
      let dest = this.master;
      if (typeof ctx.createStereoPanner === "function") {
        const p = ctx.createStereoPanner();
        p.pan.value = Math.max(-1, Math.min(1, pan));
        p.connect(this.master);
        dest = p;
      }
      const t0 = ctx.currentTime;
      const blip = (f0, f1, dur, type, vol, delay = 0) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(f0, t0 + delay);
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + delay + dur);
        g.gain.setValueAtTime(0.001, t0 + delay);
        g.gain.linearRampToValueAtTime(vol, t0 + delay + 0.006);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + delay + dur);
        osc.connect(g);
        g.connect(dest);
        osc.start(t0 + delay);
        osc.stop(t0 + delay + dur + 0.02);
      };
      if (kind === "tick") {
        if (!this.sfx("tick", { vol: 0.32, jitter: 0.08, pan })) blip(1650, 1250, 0.045, "triangle", 0.06);
      } else if (kind === "whoosh") {
        if (window.SfxBank) window.SfxBank.playNoiseWhoosh(ctx, dest, 0.24, 2400, 520, 0.09);
      } else if (kind === "lock") {
        this.sfx("drop", { vol: 0.34, pan });
        blip(880, 620, 0.09, "square", 0.05);
        blip(1320, 1100, 0.14, "sine", 0.07, 0.02);
      } else if (kind === "fight") {
        blip(240, 92, 0.42, "sine", 0.16);
        blip(720, 380, 0.22, "triangle", 0.06);
      }
    }

    playParry(streak = 1) {
      if (!this.allow("parry", 42)) return;
      const pitch = 0.96 + Math.min(8, streak) * 0.055;
      const ok = this.sfx("parry", { rate: pitch, jitter: 0.06, vol: 0.44, maxDur: 0.42 });
      this.sfx("slice", { rate: pitch * 1.08, jitter: 0.08, vol: 0.24 });
      if (!ok) {
        const mul = 1 + Math.min(8, streak) * 0.09;
        this.tone(720 * mul, 1340 * mul, 0.09, "triangle", 0.16);
        this.tone(1180 * mul, 1950 * mul, 0.07, "sine", 0.1, 0.02);
      }
    }

    playSlash(heavy = false) {
      if (!this.allow("slash", 40)) return;
      if (heavy) {
        const ok = this.sfx("hitHeavy", { rate: 1.0, jitter: 0.08, vol: 0.48 });
        this.sfx("slice", { rate: 0.94, jitter: 0.08, vol: 0.30 });
        if (!ok) this.tone(185, 58, 0.14, "sawtooth", 0.17);
      } else {
        const ok = this.sfx("hitMed", { rate: 1.04, jitter: 0.10, vol: 0.36 });
        this.sfx("swish", { rate: 1.08, jitter: 0.10, vol: 0.22 });
        if (!ok) this.tone(260, 58, 0.08, "triangle", 0.12);
      }
    }

    playDash() {
      if (!this.allow("dash", 160)) return;
      if (!this.sfx("dash", { rate: 1.05, jitter: 0.12, vol: 0.28, maxDur: 0.26 })) {
        const ctx = this.ensure();
        if (ctx && this.master && window.SfxBank) window.SfxBank.playNoiseWhoosh(ctx, this.master, 0.16, 1100, 260, 0.08);
      }
    }

    playTelegraph() {
      if (!this.allow("telegraph", 260)) return;
      this.sfx("telegraph", { rate: 1.35, vol: 0.16, maxDur: 0.22 });
    }

    playWallSlam() {
      if (!this.allow("wallSlam", 140)) return;
      const ok = this.sfx("slam", { rate: 0.96, vol: 0.56, maxDur: 0.48 });
      this.sfx("lowBoom", { rate: 0.92, vol: 0.42 });
      this.tone(110, 34, 0.22, "triangle", ok ? 0.10 : 0.22);
    }

    playWarp() {
      if (!this.allow("warp", 180)) return;
      if (!this.sfx("warp", { rate: 1.12, vol: 0.38 })) {
        this.tone(360, 1240, 0.14, "sine", 0.14);
      }
      this.sfx("swish", { rate: 1.25, vol: 0.22 });
    }

    playBeam() {
      if (!this.allow("beam", 120)) return;
      if (!this.sfx("laser", { rate: 1.04, jitter: 0.06, vol: 0.36 })) {
        this.tone(920, 180, 0.18, "sawtooth", 0.15);
      }
      this.sfx("slice", { rate: 1.15, vol: 0.22 });
    }

    playShieldBlock() {
      if (!this.allow("block", 75)) return;
      this.sfx("shield", { rate: 1.32, jitter: 0.08, vol: 0.24, maxDur: 0.22 });
    }

    playBlackFlash() {
      if (!this.allow("blackFlash", 180)) return;
      this.duckPulse(0.10);
      const ok = this.sfx("subDrop", { rate: 0.96, vol: 0.62, maxDur: 0.65 });
      this.sfx("crunch", { rate: 1.05, vol: 0.46 });
      this.sfx("punch", { rate: 0.78, vol: 0.5 });
      this.tone(120, 32, 0.26, "sawtooth", ok ? 0.12 : 0.26);
      this.tone(880, 190, 0.16, "square", ok ? 0.07 : 0.14, 0.01);
    }

    // A phase is a shell of the core breaking: crunch + real glass on top.
    playPhaseBreak() {
      const ok = this.sfx("crunch", { rate: 0.95, vol: 0.52 });
      this.sfx("shield", { rate: 1.25, vol: 0.36 });
      this.sfx("glassShatter", { rate: 1.08, jitter: 0.08, vol: 0.4, maxDur: 0.75 });
      this.tone(420, 880, 0.18, "triangle", ok ? 0.09 : 0.18);
      this.tone(150, 42, 0.34, "sawtooth", ok ? 0.11 : 0.22);
    }

    playHeal() {
      if (!this.allow("heal", 160)) return;
      if (!this.sfx("heal", { rate: 1.08, vol: 0.34, maxDur: 0.48 })) {
        this.tone(523, 659, 0.11, "sine", 0.11, 0);
        this.tone(659, 784, 0.12, "sine", 0.11, 0.06);
        this.tone(784, 1046, 0.16, "sine", 0.12, 0.12);
      }
    }

    playSecret() {
      const ok = this.sfx("powerUp", { rate: 1.05, vol: 0.46 });
      this.sfx("subDrop", { rate: 1.02, vol: 0.42, maxDur: 0.6 });
      if (!ok) {
        this.tone(82, 110, 0.42, "sawtooth", 0.22);
        this.tone(660, 1480, 0.32, "sine", 0.13, 0.04);
      }
    }

    playClashTick() {
      if (!this.allow("clashTick", 65)) return;
      const rate = 1.18 + Math.random() * 0.26;
      if (!this.sfx("parry", { rate, vol: 0.26, maxDur: 0.18 })) {
        this.tone(240 + Math.random() * 140, 120, 0.05, "sawtooth", 0.07);
      }
      this.sfx("slice", { rate: rate * 1.1, vol: 0.16, maxDur: 0.15 });
    }

    playClashBurst() {
      this.duckPulse(0.10);
      const ok = this.sfx("clashMetal", { rate: 1.0, vol: 0.60, maxDur: 1.35 });
      this.sfx("lowBoom", { rate: 0.94, vol: 0.44 });
      if (!ok) {
        this.tone(190, 36, 0.36, "sawtooth", 0.24);
        this.tone(520, 110, 0.28, "triangle", 0.16);
      }
    }

    playComboBreaker() {
      if (!this.allow("comboBreaker", 160)) return;
      this.duckPulse(0.08);
      const ok = this.sfx("subDrop", { rate: 1.15, vol: 0.46, maxDur: 0.45 });
      this.sfx("draw", { rate: 1.18, vol: 0.38 });
      if (!ok) {
        this.tone(480, 140, 0.18, "sawtooth", 0.18);
        this.tone(1120, 1680, 0.14, "triangle", 0.12, 0.03);
      }
    }

    playCrystalBreak() {
      if (!this.allow("crystal", 180)) return;
      this.sfx("crunch", { rate: 1.12, vol: 0.50 });
      this.sfx("shield", { rate: 1.45, vol: 0.36 });
      this.tone(860, 190, 0.22, "triangle", 0.14);
    }

    playBounce() {
      if (!this.allow("bounce", 45)) return;
      if (!this.sfx("hitLight", { rate: 1.05, jitter: 0.14, vol: 0.22 })) {
        this.tone(190, 110, 0.04, "sine", 0.05);
      }
    }

    playKO() {
      const ok = this.sfx("koSlam", { rate: 0.96, vol: 0.66, maxDur: 1.45 });
      this.sfx("lowBoom", { rate: 0.88, vol: 0.46 });
      this.sfx("glassShatter", { rate: 0.86, vol: 0.58 });
      this.sfx("punch", { rate: 0.82, vol: 0.5 });
      if (!ok) {
        this.tone(240, 38, 0.45, "sawtooth", 0.24);
        this.tone(760, 190, 0.28, "triangle", 0.15);
      }
    }

    playVictory() {
      if (!this.sfx("victory", { rate: 1.0, vol: 0.42 })) {
        [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
          this.tone(f, f * 1.03, 0.24, "triangle", 0.13, idx * 0.08);
        });
      }
    }

    playUiClick() {
      if (!this.allow("ui", 35)) return;
      if (!this.sfx("click", { rate: 1.0, jitter: 0.06, vol: 0.22 })) {
        this.tone(980, 420, 0.03, "triangle", 0.05);
      }
    }

    // Announcer lines (Kenney "Voiceover Pack: Fighter"). One line at a time: a new
    // line is dropped while another is still speaking, unless it is forced (FIGHT,
    // WINNER), so two big moments never talk over each other.
    announce(key, force = false) {
      if (!this.announcer || !this.enabled) return false;
      const ctx = this.ensure();
      if (!ctx || !this.master || ctx.state !== "running") return false;
      const now = ctx.currentTime;
      if (!force && now < this.voiceUntil) return false;
      const dur = this.sfx(key, { vol: 0.82 });
      if (!dur) return false;
      this.voiceUntil = now + dur;
      this.duckPulse(Math.min(1.4, dur));
      return true;
    }

    playCrit() {
      if (!this.allow("crit", 90)) return;
      this.sfx("punch", { rate: 1.06, jitter: 0.12, vol: 0.34 });
    }

    // Boxing bell: once when the fight starts, three times when it is over.
    playBell(times = 1) {
      const ctx = this.ensure();
      if (!ctx || !this.master) return;
      for (let i = 0; i < times; i++) {
        const ok = this.sfx("bell", { delay: i * 0.21, vol: 0.4, maxDur: times > 1 ? 0.4 : 0.9 });
        if (!ok) {
          // Inharmonic partials of a small bell, used until the sample is decoded.
          [[1180, 0.09], [2950, 0.05], [5070, 0.025]].forEach(([f, v]) => this.tone(f, f * 0.995, 0.55, "sine", v, i * 0.21));
        }
      }
    }

    playCrowd(vol = 0.45, maxDur = 4.5) {
      if (!this.allow("crowd", 1500)) return;
      this.sfx("crowd", { vol, maxDur });
    }

    // A skill firing: a short rising chirp on that fighter's side of the stereo field.
    playSkillFire(pan = 0) {
      if (!this.allow(`skill${pan < 0 ? "L" : "R"}`, 120)) return;
      if (!this.sfx("rise", { vol: 0.3, jitter: 0.05, pan })) this.tone(620, 1480, 0.16, "triangle", 0.08);
    }

    playSuccess() {
      if (!this.sfx("success", { vol: 0.4 })) {
        this.tone(523, 1046, 0.18, "triangle", 0.1);
      }
    }

    playUpNext() {
      this.sfx("jingleNext", { vol: 0.46 });
    }
  }

  window.AC = {
    ARCHETYPES,
    RIVALRIES,
    TRAITS,
    findRivalry,
    drawCoreFighter,
    drawAfterimageGhost,
    DuelSoundEngine,
  };
})();
