(function () {
  const BASE_PATH = "assets/sfx/";

  /**
   * Curated CC0 1.0 audio manifest (Kenney, Wyzowl SFX Kit, OpenGameArt CC0 uploads).
   * `trim: true` strips leading digital silence at decode time for 0ms impact sync.
   * Sources and original file names: assets/sfx/CREDITS.md.
   */
  const CATALOG = {
    // Announcer (Kenney "Voiceover Pack: Fighter")
    voReady: { files: ["vo_ready.ogg"], trim: true },
    voFight: { files: ["vo_fight.ogg"], trim: true },
    voFinalRound: { files: ["vo_final_round.ogg"], trim: true },
    voComboBreaker: { files: ["vo_combo_breaker.ogg"], trim: true },
    voSuddenDeath: { files: ["vo_sudden_death.ogg"], trim: true },
    voFlawless: { files: ["vo_flawless_victory.ogg"], trim: true },
    voWinner: { files: ["vo_winner.ogg"], trim: true },
    // Impacts, glass, bell and crowd
    punch: { files: ["punch_heavy_01.ogg", "punch_heavy_02.ogg", "punch_heavy_03.ogg"], trim: true },
    glassShatter: { files: ["glass_shatter.ogg"], trim: true },
    bell: { files: ["bell_ring.ogg"], trim: true },
    crowd: { files: ["crowd_cheer.ogg"], trim: false },
    // Broadcast UI (Kenney "Interface Sounds", "Music Jingles")
    tick: { files: ["ui_tick_01.ogg", "ui_tick_02.ogg"], trim: true },
    drop: { files: ["ui_drop.ogg"], trim: true },
    rise: { files: ["ui_rise.ogg"], trim: true },
    success: { files: ["ui_success.ogg"], trim: true },
    jingleNext: { files: ["jingle_up_next.ogg"], trim: true },

    parry: { files: ["parry_metal_01.ogg", "parry_metal_02.ogg", "parry_metal_03.ogg"], trim: true },
    draw: { files: ["blade_draw.ogg"], trim: true },
    slice: { files: ["blade_slice_01.ogg", "blade_slice_02.ogg"], trim: true },
    swish: { files: ["swish_sharp.wav"], trim: true },
    dash: { files: ["whoosh_dash.wav"], trim: true },
    telegraph: { files: ["telegraph_windup.wav"], trim: false },
    hitLight: { files: ["hit_light.wav"], trim: true },
    hitMed: { files: ["hit_medium.wav"], trim: true },
    hitHeavy: { files: ["hit_heavy.wav"], trim: true },
    slam: { files: ["slam_deep.wav"], trim: true },
    subDrop: { files: ["sub_drop.wav"], trim: true },
    clashMetal: { files: ["clash_metal_big.wav"], trim: true },
    koSlam: { files: ["cinematic_slam.wav"], trim: true },
    crunch: { files: ["explosion_crunch.ogg"], trim: true },
    lowBoom: { files: ["explosion_low.ogg"], trim: true },
    shield: { files: ["shield_block.ogg"], trim: true },
    laser: { files: ["laser_beam.ogg"], trim: true },
    warp: { files: ["warp_blink.mp3"], trim: true },
    powerUp: { files: ["power_up.wav"], trim: true },
    heal: { files: ["heal_chime.wav"], trim: false },
    victory: { files: ["victory_fanfare.wav"], trim: true },
    click: { files: ["ui_click.wav"], trim: true },
  };

  const bankByCtx = new WeakMap();

  function detectOnset(audioBuf, shouldTrim) {
    if (!shouldTrim || !audioBuf || audioBuf.length === 0) return 0;
    const ch = audioBuf.getChannelData(0);
    const maxScan = Math.min(ch.length, Math.round(audioBuf.sampleRate * 0.25));
    for (let i = 0; i < maxScan; i++) {
      if (Math.abs(ch[i]) >= 0.022) {
        return Math.max(0, i / audioBuf.sampleRate - 0.004);
      }
    }
    return 0;
  }

  function getStore(ctx) {
    let st = bankByCtx.get(ctx);
    if (!st) {
      st = { entries: new Map(), lastVariant: new Map(), noiseBuf: null, started: false };
      bankByCtx.set(ctx, st);
    }
    return st;
  }

  const rawByteCache = new Map();
  let rawPrefetchStarted = false;

  function fetchRawFile(file) {
    if (typeof fetch !== "function") return Promise.resolve(null);
    if (typeof location !== "undefined" && location.protocol === "file:") return Promise.resolve(null);
    if (rawByteCache.has(file)) return rawByteCache.get(file);
    const p = fetch(BASE_PATH + file)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .catch(() => null);
    rawByteCache.set(file, p);
    return p;
  }

  function prefetchBytes() {
    if (rawPrefetchStarted || typeof fetch !== "function") return;
    if (typeof location !== "undefined" && location.protocol === "file:") return;
    rawPrefetchStarted = true;
    for (const spec of Object.values(CATALOG)) {
      for (const file of spec.files) fetchRawFile(file);
    }
  }
  if (typeof window !== "undefined") setTimeout(prefetchBytes, 450);

  /** Preload and decode all CC0 SFX assets in small chunks so recording startup stays smooth. */
  function preload(ctx) {
    if (!ctx || typeof fetch !== "function") return;
    if (typeof location !== "undefined" && location.protocol === "file:") return;
    const st = getStore(ctx);
    if (st.started) return;
    st.started = true;

    const queue = [];
    for (const spec of Object.values(CATALOG)) {
      for (const file of spec.files) {
        if (st.entries.has(file)) continue;
        st.entries.set(file, null);
        queue.push([file, spec.trim]);
      }
    }

    (async () => {
      for (let i = 0; i < queue.length; i += 4) {
        const batch = queue.slice(i, i + 4);
        await Promise.allSettled(
          batch.map(async ([file, trim]) => {
            try {
              const ab = await fetchRawFile(file);
              if (!ab) return;
              const decoded = await ctx.decodeAudioData(ab.slice(0));
              if (decoded) st.entries.set(file, { buffer: decoded, onset: detectOnset(decoded, trim) });
            } catch {}
          })
        );
        if (i + 4 < queue.length) await new Promise((r) => setTimeout(r, 0));
      }
    })();
  }

  /**
   * Play a decoded SFX buffer with optional pitch rate, jitter, delay, stereo pan and
   * fade-capped duration. Returns the playing time in seconds, or false when nothing
   * played (sample not decoded yet, audio suspended).
   */
  function play(ctx, destNode, key, opts = {}) {
    if (!ctx || !destNode || ctx.state !== "running") return false;
    const spec = CATALOG[key];
    if (!spec || !spec.files.length) return false;

    const st = getStore(ctx);
    if (!st.started) preload(ctx);

    const ready = [];
    for (const f of spec.files) {
      const e = st.entries.get(f);
      if (e && e.buffer) ready.push({ file: f, ...e });
    }
    if (!ready.length) return false;

    let chosen = ready[0];
    if (ready.length > 1) {
      const prev = st.lastVariant.get(key);
      const pool = ready.filter((r) => r.file !== prev);
      const list = pool.length ? pool : ready;
      chosen = list[Math.floor(Math.random() * list.length)];
    }
    st.lastVariant.set(key, chosen.file);

    const t0 = ctx.currentTime + (opts.delay || 0);
    const src = ctx.createBufferSource();
    src.buffer = chosen.buffer;

    const baseRate = opts.rate || 1.0;
    const jitter = opts.jitter ? (Math.random() - 0.5) * opts.jitter : 0;
    const rate = Math.max(0.4, baseRate + jitter);
    src.playbackRate.setValueAtTime(rate, t0);

    const g = ctx.createGain();
    const vol = opts.vol !== undefined ? opts.vol : 0.45;
    g.gain.setValueAtTime(vol, t0);

    const avail = Math.max(0.03, chosen.buffer.duration - chosen.onset);
    const maxDur = opts.maxDur ? Math.min(avail, opts.maxDur) : avail;
    if (opts.maxDur && avail > opts.maxDur) {
      const fadeStart = t0 + Math.max(0.02, maxDur - 0.035);
      g.gain.setValueAtTime(vol, fadeStart);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + maxDur);
    }

    src.connect(g);
    if (typeof opts.pan === "number" && opts.pan !== 0 && typeof ctx.createStereoPanner === "function") {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, opts.pan));
      g.connect(p);
      p.connect(destNode);
    } else {
      g.connect(destNode);
    }
    src.start(t0, chosen.onset, maxDur + 0.01);
    return Math.max(0.01, maxDur / rate);
  }

  /** Synthesize a filtered white-noise air whoosh fallback when samples aren't decoded yet. */
  function playNoiseWhoosh(ctx, destNode, dur = 0.16, f0 = 900, f1 = 220, vol = 0.09) {
    if (!ctx || !destNode || ctx.state !== "running") return;
    const st = getStore(ctx);
    if (!st.noiseBuf) {
      const len = Math.round(ctx.sampleRate * 0.4);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      st.noiseBuf = buf;
    }
    const t0 = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = st.noiseBuf;
    const flt = ctx.createBiquadFilter();
    flt.type = "bandpass";
    flt.Q.value = 1.6;
    flt.frequency.setValueAtTime(f0, t0);
    flt.frequency.exponentialRampToValueAtTime(Math.max(60, f1), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + dur * 0.18);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(destNode);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  /** Create a standardized master gain + DynamicsCompressorNode chain to prevent sample clipping. */
  function createOutput(ctx, gainVal = 0.72) {
    const master = ctx.createGain();
    master.gain.value = gainVal;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 22;
    comp.ratio.value = 10;
    comp.attack.value = 0.003;
    comp.release.value = 0.2;
    master.connect(comp);
    comp.connect(ctx.destination);
    return { master, comp };
  }

  window.SfxBank = {
    CATALOG,
    createOutput,
    preload,
    play,
    playNoiseWhoosh,
  };
})();
