(function () {
  /**
   * 6 balanced Desktop/UI Cursor archetypes for Page 2: CURSOR WAR.
   */
  const CURSORS = [
    {
      id: "arrow",
      name: "ARROW",
      roleName: "System Pointer",
      skillName: "Sprint Lunge",
      skillShort: "Hit: Pierce + speed stack",
      skillDesc: "High-speed dash stabs deal +0.7 to +3.5 bonus pierce damage and stack speed up to Lv.5.",
      scaleRule: "+6% LUNGE SPEED & +0.7 PIERCE (MAX 5)",
      color: "#0ea5e9",
      glow: "rgba(14, 165, 233, 0.55)",
      iconSvg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M5 3l14 9.5-6.2 1.8 3.1 6-2.4 1.2-3.1-6L6 19.5V3z"/></svg>`,
      maxHp: 112,
      radius: 23,
      speed: 390,
      damage: 10,
      knockback: 215,
    },
    {
      id: "cross",
      name: "CROSS",
      roleName: "Sniper Crosshair",
      skillName: "Double Click",
      skillShort: "Hit: Bouncing Ping Bolts",
      skillDesc: "Fires bouncing Ping Bolts across the arena on hit, stacking up to 3 bolts per clash.",
      scaleRule: "+1 PING BOLT / HIT (MAX 3)",
      color: "#eab308",
      glow: "rgba(234, 179, 8, 0.55)",
      iconSvg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="12" cy="12" r="7"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>`,
      maxHp: 108,
      radius: 23,
      speed: 375,
      damage: 9,
      knockback: 185,
    },
    {
      id: "hand",
      name: "HAND",
      roleName: "Grabber Pointer",
      skillName: "Drag & Slam",
      skillShort: "Hit: Fling to Wall Slam",
      skillDesc: "Heavy grab knockback flings targets toward borders; edge impact triggers bonus Wall Slam damage.",
      scaleRule: "+45 SLAM FORCE & +1 DMG (CAP)",
      color: "#f43f5e",
      glow: "rgba(244, 63, 94, 0.55)",
      iconSvg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M9 11V4.5a1.5 1.5 0 0 1 3 0V10h1V6.5a1.5 1.5 0 0 1 3 0V10h1V8a1.5 1.5 0 0 1 3 0v6.5c0 4-2.8 6.5-6.8 6.5H11c-2.6 0-4.7-1.6-5.8-4L3.5 13a1.5 1.5 0 0 1 2.5-1.5L9 14v-3z"/></svg>`,
      maxHp: 116,
      radius: 25,
      speed: 355,
      damage: 11,
      knockback: 265,
    },
    {
      id: "marquee",
      name: "MARQUEE",
      roleName: "Select Box",
      skillName: "Selection Trap",
      skillShort: "Hit: Pulling Select Trap",
      skillDesc: "Deploys dashed selection zones on hit that pull rivals inward, slow them, and tick damage.",
      scaleRule: "+8px BOX SIZE & PULL / HIT (MAX 4)",
      color: "#ec4899",
      glow: "rgba(236, 72, 153, 0.5)",
      iconSvg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-dasharray="3 2"><rect x="4" y="4" width="16" height="16" rx="2"/></svg>`,
      maxHp: 115,
      radius: 23,
      speed: 378,
      damage: 10,
      knockback: 185,
    },
    {
      id: "wait",
      name: "WAIT",
      roleName: "Lag Hourglass",
      skillName: "Frame Drop",
      skillShort: "Hit: +4 Drain HP & Lag",
      skillDesc: "Siphons +4 HP per hit while inflicting heavy Lag slow & bonus frame-drop shatter damage.",
      scaleRule: "+1 LAG STACK / HIT (MAX 3)",
      color: "#10b981",
      glow: "rgba(16, 185, 129, 0.55)",
      iconSvg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M6 3h12M6 21h12M8 3v4l4 5 4-5V3M8 21v-4l4-5 4 5v4"/></svg>`,
      maxHp: 116,
      radius: 23,
      speed: 375,
      damage: 10,
      knockback: 190,
    },
    {
      id: "pen",
      name: "PEN",
      roleName: "Vector Stylus",
      skillName: "Ink Barrier",
      skillShort: "Hit: Ink Shield & Reflect",
      skillDesc: "Builds Ink Shield on strike and fires Reflect beams back at reckless attackers.",
      scaleRule: "+1 SHIELD / HIT (MAX 6)",
      color: "#f97316",
      glow: "rgba(249, 115, 22, 0.55)",
      iconSvg: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><circle cx="11" cy="11" r="2"/></svg>`,
      maxHp: 109,
      radius: 24,
      speed: 365,
      damage: 8,
      knockback: 205,
    },
  ];

  /**
   * Draw vector cursor sprite onto 2D canvas centered near hot-spot with given heading angle.
   */
  function drawCursorGlyph(ctx, c, scale = 1, lightBg = true) {
    const type = c.id;
    const strokeCol = lightBg ? "#0f172a" : "#ffffff";
    const fillCol = c.flashTimer > 0 ? "#ffffff" : c.color;
    const clickPop = c.clickAnim > 0 ? 1 - 0.18 * Math.sin((c.clickAnim / 0.16) * Math.PI) : 1;
    const sc = scale * clickPop;

    ctx.save();
    ctx.scale(sc, sc);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    if (type === "arrow") {
      // Speed-stack aero chevrons behind tail when Sprint Lunge levels up
      const stacks = Math.min(5, c.lungeStacks || 0);
      if (stacks > 0) {
        ctx.save();
        ctx.strokeStyle = fillCol;
        ctx.lineWidth = 2.4;
        for (let i = 0; i < stacks; i++) {
          const ox = -26 - i * 4.5;
          ctx.globalAlpha = Math.max(0.4, 0.92 - i * 0.12);
          ctx.beginPath();
          ctx.moveTo(ox - 4.5, -6);
          ctx.lineTo(ox + 1.5, 0);
          ctx.lineTo(ox - 4.5, 6);
          ctx.stroke();
        }
        ctx.restore();
      }
      // Sleek sharp pointer arrow pointing along +X axis
      ctx.beginPath();
      ctx.moveTo(22, 0);
      ctx.lineTo(-14, -13);
      ctx.lineTo(-7, -3);
      ctx.lineTo(-20, -3);
      ctx.lineTo(-20, 3);
      ctx.lineTo(-7, 3);
      ctx.lineTo(-14, 13);
      ctx.closePath();
      ctx.fillStyle = fillCol;
      ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = strokeCol;
      ctx.stroke();
    } else if (type === "cross") {
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = 4.2;
      ctx.stroke();
      ctx.strokeStyle = fillCol;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-22, 0); ctx.lineTo(-9, 0);
      ctx.moveTo(9, 0); ctx.lineTo(22, 0);
      ctx.moveTo(0, -22); ctx.lineTo(0, -9);
      ctx.moveTo(0, 9); ctx.lineTo(0, 22);
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = 4.5;
      ctx.stroke();
      ctx.strokeStyle = fillCol;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = fillCol;
      ctx.fill();

      // Forward strike sight chevron so viewers always see aim direction
      ctx.beginPath();
      ctx.moveTo(29, 0);
      ctx.lineTo(21, -5.5);
      ctx.lineTo(23, 0);
      ctx.lineTo(21, 5.5);
      ctx.closePath();
      ctx.fillStyle = fillCol;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = strokeCol;
      ctx.stroke();

      // Orbiting Ping Bolt charge pips (1-3 bolts loaded)
      const bolts = Math.min(3, c.boltCount || 0);
      const orbitAng = c.spinAngle || 0;
      for (let i = 0; i < bolts; i++) {
        const a = orbitAng + (i * Math.PI * 2) / bolts;
        const bx = Math.cos(a) * 20;
        const by = Math.sin(a) * 20;
        ctx.beginPath();
        ctx.arc(bx, by, 3.4, 0, Math.PI * 2);
        ctx.fillStyle = fillCol;
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = strokeCol;
        ctx.stroke();
      }
    } else if (type === "hand") {
      // Stylized gloved cursor pointing/grabbing forward along +X
      ctx.beginPath();
      ctx.roundRect?.(-16, -11, 22, 22, 7) ?? ctx.rect(-16, -11, 22, 22);
      ctx.fillStyle = fillCol;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = strokeCol;
      ctx.stroke();

      // Index poke prong
      ctx.beginPath();
      ctx.roundRect?.(2, -4.5, 19, 9, 4.5) ?? ctx.rect(2, -4.5, 19, 9);
      ctx.fillStyle = fillCol;
      ctx.fill();
      ctx.stroke();

      // Knuckle lines
      ctx.beginPath();
      ctx.moveTo(-6, -5); ctx.lineTo(-6, 5);
      ctx.moveTo(-1, -5); ctx.lineTo(-1, 5);
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Slam force charge dots along wrist/palm
      const slamLvl = Math.min(4, c.handBonusDmg || 0);
      for (let i = 0; i < slamLvl; i++) {
        ctx.beginPath();
        ctx.arc(-11.5, -6.5 + i * 4.3, 1.7, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
      }
    } else if (type === "marquee") {
      // Mini selection rectangle + pointer tip (expands subtle corner ticks with stacks)
      const lvl = Math.min(4, Math.floor((c.trapBonusR || 0) / 9));
      const pad = lvl * 1.4;
      ctx.save();
      ctx.strokeStyle = fillCol;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 3]);
      ctx.strokeRect(-16 - pad, -14 - pad, 24 + pad * 2, 24 + pad * 2);
      const rgb = Array.isArray(c.rgb) ? c.rgb.join(", ") : "236, 72, 153";
      ctx.fillStyle = `rgba(${rgb}, ${lightBg ? 0.16 : 0.25})`;
      ctx.fillRect(-16 - pad, -14 - pad, 24 + pad * 2, 24 + pad * 2);
      ctx.restore();

      ctx.beginPath();
      ctx.moveTo(21, 0);
      ctx.lineTo(2, -9);
      ctx.lineTo(6, 0);
      ctx.lineTo(2, 9);
      ctx.closePath();
      ctx.fillStyle = fillCol;
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = strokeCol;
      ctx.stroke();
    } else if (type === "wait") {
      // Loading spinner arc (rotates continuously) + inner hourglass
      const spin = c.spinAngle || 0;
      ctx.beginPath();
      ctx.arc(0, 0, 17, spin, spin + Math.PI * 1.45);
      ctx.strokeStyle = fillCol;
      ctx.lineWidth = 4.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-7, -8); ctx.lineTo(7, -8); ctx.lineTo(0, 0);
      ctx.lineTo(7, 8); ctx.lineTo(-7, 8); ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fillStyle = fillCol;
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = strokeCol;
      ctx.stroke();

      // Forward strike pointer + Lag stack pips
      ctx.beginPath();
      ctx.moveTo(28, 0);
      ctx.lineTo(20, -5);
      ctx.lineTo(22, 0);
      ctx.lineTo(20, 5);
      ctx.closePath();
      ctx.fillStyle = fillCol;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = strokeCol;
      ctx.stroke();

      const lags = Math.min(3, c.lagBurst || 0);
      for (let i = 0; i < lags; i++) {
        const a = -spin * 0.8 + (i * Math.PI * 2) / lags;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 21, Math.sin(a) * 21, 2.7, 0, Math.PI * 2);
        ctx.fillStyle = fillCol;
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = strokeCol;
        ctx.stroke();
      }
    } else {
      // Pen / Vector Nib pointing forward +X
      ctx.beginPath();
      ctx.moveTo(23, 0);
      ctx.lineTo(-4, -12);
      ctx.lineTo(-17, -7);
      ctx.lineTo(-17, 7);
      ctx.lineTo(-4, 12);
      ctx.closePath();
      ctx.fillStyle = fillCol;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = strokeCol;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(23, 0);
      ctx.lineTo(3, 0);
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Front Ink Barrier shield curve when PEN builds barrier stacks
      if ((c.penShieldGain || 0) > 0 || (c.shield || 0) > 0) {
        ctx.beginPath();
        ctx.arc(2, 0, 24, -0.78, 0.78);
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 4.2;
        ctx.stroke();
        ctx.strokeStyle = "#f97316";
        ctx.lineWidth = 2.3;
        ctx.stroke();
      }
    }

    // Crisp click flash spark right at active front strike tip (+X)
    if ((c.clickAnim || 0) > 0) {
      const tipX = type === "pen" ? 24 : type === "arrow" || type === "hand" ? 23 : 25;
      ctx.beginPath();
      ctx.arc(tipX, 0, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = fillCol;
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Procedural Web Audio synthesizer tuned for desktop cursor clicks, grabs & shatters.
   */
  class CursorSoundEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.comp = null;
      this.enabled = true;
      this.last = {};
    }

    unlock() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
          if (window.SfxBank && window.SfxBank.createOutput) {
            const out = window.SfxBank.createOutput(this.ctx, 0.70);
            this.master = out.master;
            this.comp = out.comp;
          } else {
            this.master = this.ctx.destination;
          }
        }
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      if (this.ctx && typeof window !== "undefined" && window.SfxBank) {
        window.SfxBank.preload(this.ctx);
      }
    }

    sfx(key, opts) {
      if (!this.enabled || !this.ctx || typeof window === "undefined" || !window.SfxBank) return false;
      return window.SfxBank.play(this.ctx, this.master || this.ctx.destination, key, opts);
    }

    toggle() {
      this.enabled = !this.enabled;
      if (this.enabled) this.unlock();
      return this.enabled;
    }

    allow(key, ms) {
      if (!this.enabled || !this.ctx || this.ctx.state !== "running") return false;
      const now = performance.now();
      if (this.last[key] && now - this.last[key] < ms) return false;
      this.last[key] = now;
      return true;
    }

    tone(f1, f2, dur, type = "triangle", vol = 0.08) {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f1, t);
      if (f2 !== f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain);
      gain.connect(this.master || this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur);
    }

    playClick(heavy = false) {
      if (!this.allow("click", 28)) return;
      if (heavy) {
        if (!this.sfx("hitMed", { rate: 1.08, jitter: 0.08, vol: 0.34 })) {
          this.tone(1100, 190, 0.08, "sawtooth", 0.12);
          this.tone(180, 65, 0.12, "triangle", 0.1);
        }
      } else if (!this.sfx("click", { rate: 1.06, jitter: 0.12, vol: 0.28 })) {
        this.tone(1450 + Math.random() * 260, 420, 0.045, "triangle", 0.08);
      }
    }

    playDoubleClick() {
      if (!this.allow("dclick", 65)) return;
      if (!this.sfx("click", { rate: 1.15, vol: 0.25 }) || !this.sfx("click", { rate: 1.28, vol: 0.24, delay: 0.06 })) {
        this.tone(1600, 700, 0.04, "triangle", 0.08);
        setTimeout(() => {
          if (this.enabled && this.ctx && this.ctx.state === "running") {
            this.tone(1950, 900, 0.045, "sine", 0.07);
          }
        }, 48);
      }
    }

    playBounce() {
      if (!this.allow("bounce", 45)) return;
      if (!this.sfx("hitLight", { rate: 1.12, jitter: 0.1, vol: 0.18 })) {
        this.tone(440, 220, 0.04, "sine", 0.045);
      }
    }

    playParry() {
      if (!this.allow("parry", 50)) return;
      if (!this.sfx("parry", { rate: 1.08, jitter: 0.08, vol: 0.32, maxDur: 0.35 })) {
        this.tone(1320, 880, 0.07, "triangle", 0.095);
        this.tone(1980, 1180, 0.05, "sine", 0.05);
      }
      this.sfx("slice", { rate: 1.15, vol: 0.18 });
    }

    playDragSlam() {
      if (!this.allow("slam", 75)) return;
      if (!this.sfx("slam", { rate: 1.05, vol: 0.38, maxDur: 0.36 })) {
        this.tone(240, 60, 0.16, "sawtooth", 0.13);
      }
    }

    playDuelAlert() {
      if (!this.allow("duel", 1000)) return;
      if (!this.sfx("draw", { vol: 0.34 })) {
        this.tone(587.33, 880, 0.14, "triangle", 0.09);
      }
      this.sfx("powerUp", { rate: 1.15, vol: 0.25, maxDur: 0.6 });
    }

    playShatter() {
      if (!this.allow("shatter", 200)) return;
      if (!this.sfx("crunch", { vol: 0.42 })) {
        this.tone(460, 65, 0.26, "sawtooth", 0.15);
        this.tone(1650, 520, 0.18, "triangle", 0.1);
      }
    }

    playKO() {
      if (!this.allow("ko", 65)) return;
      if (!this.sfx("hitHeavy", { rate: 0.92, vol: 0.42 })) {
        this.tone(310, 48, 0.28, "sawtooth", 0.13);
      }
    }

    playVictory() {
      if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
      if (!this.sfx("victory", { vol: 0.36 })) {
        [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => {
          setTimeout(() => {
            if (this.enabled && this.ctx && this.ctx.state === "running") {
              this.tone(n, n * 1.01, 0.22, "triangle", 0.1);
            }
          }, i * 85);
        });
      }
    }
  }

  window.CW = window.CW || {};
  window.CW.CURSORS = CURSORS;
  window.CW.drawCursorGlyph = drawCursorGlyph;
  window.CW.sound = new CursorSoundEngine();
})();
