(function () {
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.last = {};
    }

    unlock() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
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

    tone(f1, f2, dur, type = "sine", vol = 0.08) {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f1, t);
      if (f2 !== f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur);
    }

    playBounce() {
      if (!this.allow("bounce", 40)) return;
      this.tone(230 + Math.random() * 55, 105, 0.05, "triangle", 0.06);
    }

    playParry() {
      if (!this.allow("parry", 40)) return;
      this.tone(1220 + Math.random() * 220, 760, 0.085, "triangle", 0.11);
      this.tone(1820, 990, 0.065, "sine", 0.06);
    }

    playHit(heavy = false) {
      if (!this.allow("hit", 35)) return;
      if (heavy) {
        this.tone(155, 36, 0.2, "sawtooth", 0.14);
        this.tone(95, 30, 0.21, "triangle", 0.13);
      } else {
        this.tone(330 + Math.random() * 80, 98, 0.09, "sawtooth", 0.1);
      }
    }

    playShard() {
      if (!this.allow("shard", 55)) return;
      this.tone(980, 440, 0.075, "sine", 0.055);
    }

    playZap() {
      if (!this.allow("zap", 60)) return;
      this.tone(880, 260, 0.1, "sawtooth", 0.065);
    }

    playFlame() {
      if (!this.allow("flame", 70)) return;
      this.tone(175, 52, 0.16, "sawtooth", 0.085);
      this.tone(120, 44, 0.18, "triangle", 0.075);
    }

    playVenom() {
      if (!this.allow("venom", 75)) return;
      this.tone(520, 290, 0.08, "triangle", 0.055);
      this.tone(660, 420, 0.06, "sine", 0.04);
    }

    playAlarm() {
      if (!this.allow("alarm", 1500)) return;
      this.tone(580, 440, 0.16, "sawtooth", 0.09);
      setTimeout(() => {
        if (this.enabled && this.ctx && this.ctx.state === "running") {
          this.tone(640, 480, 0.2, "sawtooth", 0.09);
        }
      }, 170);
    }

    playSlowMoKO() {
      if (!this.allow("slowko", 300)) return;
      this.tone(190, 34, 0.55, "sawtooth", 0.16);
      this.tone(110, 28, 0.6, "sine", 0.15);
    }

    playShatter() {
      if (!this.allow("shatter", 220)) return;
      this.tone(420, 62, 0.28, "sawtooth", 0.15);
      this.tone(1480, 520, 0.18, "triangle", 0.11);
      setTimeout(() => {
        if (this.enabled && this.ctx && this.ctx.state === "running") {
          this.tone(960, 290, 0.15, "triangle", 0.08);
        }
      }, 45);
    }

    playDuelAlert() {
      if (!this.allow("duel", 1000)) return;
      this.tone(520, 740, 0.14, "sawtooth", 0.09);
      setTimeout(() => {
        if (this.enabled && this.ctx && this.ctx.state === "running") {
          this.tone(784, 1046.5, 0.22, "triangle", 0.11);
        }
      }, 115);
    }

    playLance() {
      if (!this.allow("lance", 65)) return;
      this.tone(620, 1280, 0.08, "triangle", 0.065);
    }

    playShieldReflect() {
      if (!this.allow("reflect", 70)) return;
      this.tone(420, 720, 0.09, "sine", 0.075);
      this.tone(840, 620, 0.07, "triangle", 0.045);
    }

    playPowerup() {
      if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
      [440, 554.37, 659.25].forEach((n, i) => {
        setTimeout(() => {
          if (this.enabled && this.ctx && this.ctx.state === "running") {
            this.tone(n, n * 1.04, 0.12, "triangle", 0.085);
          }
        }, i * 45);
      });
    }

    playAdrenaline() {
      if (!this.allow("adren", 400)) return;
      this.tone(340, 680, 0.2, "sawtooth", 0.095);
    }

    playSteal() {
      if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
      [392, 523.25, 783.99].forEach((n, i) => {
        setTimeout(() => {
          if (this.enabled && this.ctx && this.ctx.state === "running") {
            this.tone(n, n * 1.05, 0.16, "sawtooth", 0.08);
          }
        }, i * 55);
      });
    }

    playKO() {
      if (!this.allow("ko", 75)) return;
      this.tone(240, 38, 0.36, "sawtooth", 0.16);
    }

    playVictory() {
      if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
      [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => {
        setTimeout(() => {
          if (this.enabled && this.ctx && this.ctx.state === "running") {
            this.tone(n, n * 1.01, 0.24, "triangle", 0.11);
          }
        }, i * 95);
      });
    }
  }

  window.VW = window.VW || {};
  window.VW.sound = new SoundEngine();
})();
