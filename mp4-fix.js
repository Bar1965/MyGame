// Chrome's MediaRecorder writes MP4 as fragments (moof + mdat pairs) and leaves the
// duration in the header at 0, so phones and Google Drive read a 70-second recording as
// about 2 seconds (the first fragment). remuxFragmentedMp4() rebuilds it as a plain MP4:
// one moov in front with the full sample tables, then a single mdat. Nothing is
// re-encoded; the media bytes are Blob slices of the original, so a 300 MB recording is
// never copied into JS memory. Anything unexpected throws, and the caller keeps the
// original file. Runs in the browser and, for tests, in Node (global Blob).
(function (root) {
  "use strict";

  const u32 = (b, o) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
  const u64 = (b, o) => u32(b, o) * 4294967296 + u32(b, o + 4);
  const fourcc = (b, o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);

  async function readBytes(blob, start, end) {
    return new Uint8Array(await blob.slice(start, end).arrayBuffer());
  }

  // Boxes inside [start, end) of a byte array: { type, start, size, hdr }.
  function children(b, start, end) {
    const out = [];
    let o = start;
    while (o + 8 <= end) {
      let size = u32(b, o);
      let hdr = 8;
      const type = fourcc(b, o + 4);
      if (size === 1) {
        size = u64(b, o + 8);
        hdr = 16;
      } else if (size === 0) {
        size = end - o;
      }
      if (size < hdr || o + size > end) throw new Error(`mp4: bad box ${type}`);
      out.push({ type, start: o, size, hdr });
      o += size;
    }
    return out;
  }
  const kids = (b, box) => children(b, box.start + box.hdr, box.start + box.size);
  const find = (list, type) => list.find((x) => x.type === type) || null;
  const need = (box, what) => {
    if (!box) throw new Error(`mp4: missing ${what}`);
    return box;
  };
  const bytesOf = (b, box) => b.subarray(box.start, box.start + box.size);

  // Top-level boxes of the whole file, reading only their headers.
  async function topBoxes(blob) {
    const out = [];
    let o = 0;
    while (o + 8 <= blob.size) {
      const h = await readBytes(blob, o, Math.min(blob.size, o + 16));
      let size = u32(h, 0);
      let hdr = 8;
      const type = fourcc(h, 4);
      if (size === 1) {
        size = u64(h, 8);
        hdr = 16;
      } else if (size === 0) {
        size = blob.size - o;
      }
      if (size < hdr || o + size > blob.size) throw new Error(`mp4: truncated ${type}`);
      out.push({ type, start: o, size, hdr });
      o += size;
    }
    return out;
  }

  function makeBox(type, parts) {
    let len = 8;
    for (const p of parts) len += p.length;
    const out = new Uint8Array(len);
    new DataView(out.buffer).setUint32(0, len);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    let o = 8;
    for (const p of parts) {
      out.set(p, o);
      o += p.length;
    }
    return out;
  }
  function makeFullBox(type, version, flags, body) {
    const head = new Uint8Array([version, (flags >> 16) & 255, (flags >> 8) & 255, flags & 255]);
    return makeBox(type, [head, body]);
  }
  function u32s(values) {
    const out = new Uint8Array(values.length * 4);
    const dv = new DataView(out.buffer);
    for (let i = 0; i < values.length; i++) dv.setUint32(i * 4, values[i] >>> 0);
    return out;
  }
  function setU64(b, o, v) {
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    dv.setUint32(o, Math.floor(v / 4294967296));
    dv.setUint32(o + 4, v >>> 0);
  }
  // Copy of an mvhd / tkhd / mdhd with its duration replaced (version 0 or 1 layout).
  function withDuration(b, box, v1Offset, v0Offset, duration) {
    const copy = bytesOf(b, box).slice();
    const p = box.hdr;
    if (copy[p] === 1) setU64(copy, p + v1Offset, duration);
    else new DataView(copy.buffer).setUint32(p + v0Offset, Math.min(0xffffffff, duration));
    return copy;
  }
  // Run-length pairs [count, value] of an array.
  function runs(values) {
    const out = [];
    for (const v of values) {
      const last = out[out.length - 1];
      if (last && last[1] === v) last[0] += 1;
      else out.push([1, v]);
    }
    return out;
  }

  async function remuxFragmentedMp4(blob) {
    const top = await topBoxes(blob);
    const ftypBox = need(find(top, "ftyp"), "ftyp");
    const moovBox = need(find(top, "moov"), "moov");
    if (!top.some((x) => x.type === "moof")) return blob; // already a plain MP4

    const ftyp = await readBytes(blob, ftypBox.start, ftypBox.start + ftypBox.size);
    const moov = await readBytes(blob, moovBox.start, moovBox.start + moovBox.size);
    const moovKids = children(moov, moovBox.hdr, moovBox.size);
    const mvhd = need(find(moovKids, "mvhd"), "mvhd");
    const movieScale = moov[mvhd.start + mvhd.hdr] === 1 ? u32(moov, mvhd.start + mvhd.hdr + 20) : u32(moov, mvhd.start + mvhd.hdr + 12);
    if (!movieScale) throw new Error("mp4: no movie timescale");

    // Per-track defaults from mvex/trex.
    const trex = new Map();
    const mvex = find(moovKids, "mvex");
    if (mvex) {
      for (const t of kids(moov, mvex)) {
        if (t.type !== "trex") continue;
        const p = t.start + t.hdr;
        trex.set(u32(moov, p + 4), { dur: u32(moov, p + 12), size: u32(moov, p + 16), flags: u32(moov, p + 20) });
      }
    }

    const tracks = new Map();
    for (const trak of moovKids.filter((x) => x.type === "trak")) {
      const trakKids = kids(moov, trak);
      const tkhd = need(find(trakKids, "tkhd"), "tkhd");
      const tp = tkhd.start + tkhd.hdr;
      const id = moov[tp] === 1 ? u32(moov, tp + 20) : u32(moov, tp + 12);
      const mdia = need(find(trakKids, "mdia"), "mdia");
      const mdiaKids = kids(moov, mdia);
      const mdhd = need(find(mdiaKids, "mdhd"), "mdhd");
      const mp = mdhd.start + mdhd.hdr;
      const scale = moov[mp] === 1 ? u32(moov, mp + 20) : u32(moov, mp + 12);
      const hdlr = need(find(mdiaKids, "hdlr"), "hdlr");
      const handler = fourcc(moov, hdlr.start + hdlr.hdr + 8);
      const minf = need(find(mdiaKids, "minf"), "minf");
      const minfKids = kids(moov, minf);
      const stbl = need(find(minfKids, "stbl"), "stbl");
      const stsd = need(find(kids(moov, stbl), "stsd"), "stsd");
      if (!scale) throw new Error("mp4: no media timescale");
      tracks.set(id, {
        id, trak, trakKids, tkhd, mdia, mdiaKids, mdhd, minf, minfKids, stsd, scale,
        isVideo: handler === "vide",
        sizes: [], durs: [], dts: [], sync: [], cto: [], chunks: [], nextDts: 0,
      });
    }
    if (!tracks.size) throw new Error("mp4: no tracks");

    // Walk every fragment and collect its samples into the tracks.
    for (const moofBox of top.filter((x) => x.type === "moof")) {
      const moof = await readBytes(blob, moofBox.start, moofBox.start + moofBox.size);
      let prevDataEnd = moofBox.start;
      for (const traf of children(moof, moofBox.hdr, moofBox.size).filter((x) => x.type === "traf")) {
        const trafKids = kids(moof, traf);
        const tfhd = need(find(trafKids, "tfhd"), "tfhd");
        let p = tfhd.start + tfhd.hdr;
        const tfFlags = u32(moof, p) & 0xffffff;
        const track = tracks.get(u32(moof, p + 4));
        if (!track) throw new Error("mp4: fragment for an unknown track");
        const def = trex.get(track.id) || { dur: 0, size: 0, flags: 0 };
        p += 8;
        let base = tfFlags & 0x20000 ? moofBox.start : prevDataEnd;
        if (tfFlags & 0x1) {
          base = u64(moof, p);
          p += 8;
        }
        if (tfFlags & 0x2) p += 4;
        let dDur = def.dur;
        let dSize = def.size;
        let dFlags = def.flags;
        if (tfFlags & 0x8) { dDur = u32(moof, p); p += 4; }
        if (tfFlags & 0x10) { dSize = u32(moof, p); p += 4; }
        if (tfFlags & 0x20) { dFlags = u32(moof, p); p += 4; }

        const tfdt = find(trafKids, "tfdt");
        if (tfdt) {
          const q = tfdt.start + tfdt.hdr;
          track.nextDts = moof[q] === 1 ? u64(moof, q + 4) : u32(moof, q + 4);
        }

        let dataPos = base;
        for (const trun of trafKids.filter((x) => x.type === "trun")) {
          let q = trun.start + trun.hdr;
          const version = moof[q];
          const trFlags = u32(moof, q) & 0xffffff;
          const count = u32(moof, q + 4);
          q += 8;
          if (trFlags & 0x1) {
            dataPos = base + (u32(moof, q) | 0);
            q += 4;
          }
          let firstFlags = null;
          if (trFlags & 0x4) {
            firstFlags = u32(moof, q);
            q += 4;
          }
          const chunkStart = dataPos;
          for (let i = 0; i < count; i++) {
            let dur = dDur;
            let size = dSize;
            let flags = i === 0 && firstFlags !== null ? firstFlags : dFlags;
            let cto = 0;
            if (trFlags & 0x100) { dur = u32(moof, q); q += 4; }
            if (trFlags & 0x200) { size = u32(moof, q); q += 4; }
            if (trFlags & 0x400) {
              const f = u32(moof, q);
              q += 4;
              if (!(i === 0 && firstFlags !== null)) flags = f;
            }
            if (trFlags & 0x800) {
              cto = version === 0 ? u32(moof, q) : u32(moof, q) | 0;
              q += 4;
            }
            if (q > trun.start + trun.size) throw new Error("mp4: trun overrun");
            track.sizes.push(size);
            track.durs.push(dur);
            track.dts.push(track.nextDts);
            track.sync.push(!(flags & 0x10000));
            track.cto.push(cto);
            track.nextDts += dur;
            dataPos += size;
          }
          if (count) {
            if (dataPos > blob.size) throw new Error("mp4: sample data past the end of the file");
            track.chunks.push({ track, src: chunkStart, size: dataPos - chunkStart, n: count, out: 0 });
          }
        }
        prevDataEnd = dataPos;
      }
    }

    // Sample tables per track (decode deltas from the fragment times, so a gap between
    // fragments stays a gap instead of shifting everything after it).
    let movieDuration = 0;
    for (const t of tracks.values()) {
      const n = t.sizes.length;
      if (!n) throw new Error("mp4: empty track");
      const deltas = new Array(n);
      for (let i = 0; i < n - 1; i++) {
        deltas[i] = t.dts[i + 1] - t.dts[i];
        if (deltas[i] < 0) throw new Error("mp4: decode time goes backwards");
      }
      deltas[n - 1] = t.durs[n - 1];
      t.mediaDuration = t.dts[n - 1] + t.durs[n - 1] - t.dts[0];
      t.startDelay = Math.round((t.dts[0] * movieScale) / t.scale); // in movie timescale
      t.trackDuration = Math.round((t.mediaDuration * movieScale) / t.scale) + t.startDelay;
      movieDuration = Math.max(movieDuration, t.trackDuration);

      const stts = runs(deltas);
      t.sttsBox = makeFullBox("stts", 0, 0, u32s([stts.length, ...stts.flat()]));
      t.cttsBox = null;
      if (t.cto.some((c) => c !== 0)) {
        const ct = runs(t.cto);
        const signed = t.cto.some((c) => c < 0);
        t.cttsBox = makeFullBox("ctts", signed ? 1 : 0, 0, u32s([ct.length, ...ct.flat()]));
      }
      t.stssBox = null;
      if (t.isVideo && t.sync.some((s) => !s)) {
        const idx = [];
        t.sync.forEach((s, i) => s && idx.push(i + 1));
        t.stssBox = makeFullBox("stss", 0, 0, u32s([idx.length, ...idx]));
      }
      const stsc = [];
      t.chunks.forEach((c, i) => {
        const last = stsc[stsc.length - 1];
        if (!last || last[1] !== c.n) stsc.push([i + 1, c.n, 1]);
      });
      t.stscBox = makeFullBox("stsc", 0, 0, u32s([stsc.length, ...stsc.flat()]));
      t.stszBox = makeFullBox("stsz", 0, 0, u32s([0, n, ...t.sizes]));
    }

    // Media order in the new mdat: the original file order (keeps audio/video interleaved).
    const chunks = [];
    for (const t of tracks.values()) chunks.push(...t.chunks);
    chunks.sort((a, b) => a.src - b.src);
    const payload = chunks.reduce((s, c) => s + c.size, 0);
    const big = ftyp.length + moov.length + payload + 1024 * 1024 > 0xffffffff;
    const mdatHdr = new Uint8Array(big ? 16 : 8);
    const mdv = new DataView(mdatHdr.buffer);
    if (big) {
      mdv.setUint32(0, 1);
      setU64(mdatHdr, 8, payload + 16);
    } else {
      mdv.setUint32(0, payload + 8);
    }
    mdatHdr.set([0x6d, 0x64, 0x61, 0x74], 4); // "mdat"

    function buildMoov() {
      const traks = [];
      for (const t of tracks.values()) {
        const offsets = t.chunks.map((c) => c.out);
        let co;
        if (big) {
          const body = new Uint8Array(4 + offsets.length * 8);
          new DataView(body.buffer).setUint32(0, offsets.length);
          offsets.forEach((o, i) => setU64(body, 4 + i * 8, o));
          co = makeFullBox("co64", 0, 0, body);
        } else {
          co = makeFullBox("stco", 0, 0, u32s([offsets.length, ...offsets]));
        }
        const stbl = makeBox("stbl", [bytesOf(moov, t.stsd), t.sttsBox, t.cttsBox, t.stssBox, t.stscBox, t.stszBox, co].filter(Boolean));
        const minf = makeBox("minf", [...t.minfKids.filter((x) => x.type !== "stbl").map((x) => bytesOf(moov, x)), stbl]);
        const mdia = makeBox("mdia", [
          ...t.mdiaKids.map((x) => (x.type === "mdhd" ? withDuration(moov, x, 24, 16, t.mediaDuration) : x.type === "minf" ? minf : bytesOf(moov, x))),
        ]);
        let edts = null;
        if (t.startDelay > 0) {
          // An empty edit keeps a track that starts late in sync with the other one.
          const body = new Uint8Array(4 + 2 * 12);
          const dv = new DataView(body.buffer);
          dv.setUint32(0, 2);
          dv.setUint32(4, t.startDelay);
          dv.setInt32(8, -1);
          dv.setUint32(12, 0x00010000);
          dv.setUint32(16, t.trackDuration - t.startDelay);
          dv.setInt32(20, 0);
          dv.setUint32(24, 0x00010000);
          edts = makeBox("edts", [makeFullBox("elst", 0, 0, body)]);
        }
        const rest = t.trakKids.filter((x) => x.type !== "tkhd" && x.type !== "mdia" && x.type !== "edts").map((x) => bytesOf(moov, x));
        traks.push(makeBox("trak", [withDuration(moov, t.tkhd, 28, 20, t.trackDuration), edts, mdia, ...rest].filter(Boolean)));
      }
      const others = moovKids.filter((x) => x.type !== "mvhd" && x.type !== "trak" && x.type !== "mvex").map((x) => bytesOf(moov, x));
      return makeBox("moov", [withDuration(moov, mvhd, 24, 16, movieDuration), ...traks, ...others]);
    }

    // The moov size does not depend on the offset values, so measure it, then place.
    const moovSize = buildMoov().length;
    let pos = ftyp.length + moovSize + mdatHdr.length;
    for (const c of chunks) {
      c.out = pos;
      pos += c.size;
    }
    const newMoov = buildMoov();
    if (newMoov.length !== moovSize) throw new Error("mp4: moov size changed");

    // Neighbouring chunks are usually back to back in the original; slice them together.
    const parts = [ftyp, newMoov, mdatHdr];
    let runStart = -1;
    let runEnd = -1;
    for (const c of chunks) {
      if (c.src === runEnd) {
        runEnd += c.size;
        continue;
      }
      if (runStart >= 0) parts.push(blob.slice(runStart, runEnd));
      runStart = c.src;
      runEnd = c.src + c.size;
    }
    if (runStart >= 0) parts.push(blob.slice(runStart, runEnd));
    return new Blob(parts, { type: "video/mp4" });
  }

  const api = { remuxFragmentedMp4 };
  root.AuraMp4 = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
