# MyGame — Arena Physics Battle Suite

Three vanilla HTML5 Canvas physics battle arenas built for desktop play and vertical `9:16` short-form video capture (`Clip` & `Clean HUD` modes) with zero frameworks or build step.

## Arenas

1. **COLISEUM OVERDRIVE (`index.html`) — Weapon Ball Arena**
   - 6 weapon fighters (`FROST`, `INFERNO`, `TESLA`, `PLAGUE`, `VALKYRIE`, `AEGIS`)
   - Modes: `FFA`, `1v1`, `Cup`, `Boss`, `Sandbox`
   - Arena layouts, Studio White/Dark surfaces, Chaos Loot, Gravity, Turbo Spin, Safe Ring
2. **CURSOR WAR (`cursor.html`) — Desktop Pointer Arena**
   - 6 OS pointer archetypes (`ARROW`, `CROSS`, `HAND`, `MARQUEE`, `WAIT`, `PEN`)
   - Modes: `FFA`, `1v1`, `Voronoi` (78% territory domination), `Swarm` (16/24 cursors), `Mouse Play`
   - Directional strike telegraphs, parry sparks, `Drag & Slam`, `Selection Trap`, `HP Drain`, and `Ink Reflect`
3. **AURA CLASH (`duel.html`) — Multi-Phase Force Duel**
   - 6 Aura Core fighters (`AETHER`, `CRIMSON`, `TEMPEST`, `ABYSS`, `SOLAR`, `AEGIS`)
   - `Duel 3P`, `Boss 5P`, `Hyper`, and **Custom Match & Fighter Editor** (names, colors, 1–5 phases, stats, `localStorage` presets, Share Code JSON/Base64)
   - 120Hz combat physics with Multi-Phase Shatter, Center `Force Clash` beam struggle, Dark Impact Frame `Black Flash`, Conditional Threshold Skills, and Secret Triggers (`3x Crit Overdrive`, `Last Stand Miracle`)

## Capture & Keyboard Shortcuts

- `Space`: Start / Pause battle (after a finished duel: rematch)
- `R`: Reset match
- `1` / `2` / `3`: Speed (`1×` / `1.5×` / `2×`)
- `C`: Toggle `9:16 Clip` framing
- `H`: Toggle `Clean HUD` (hide UI controls for recording)
- `M`: Mute / Unmute Web Audio synth
- `K` / `L` (in `duel.html`): Trigger Secret Overdrive for P1 / P2
- `V` (in `duel.html`): Record a Reels clip

### Aura Clash Reels clips (`duel.html`)

In `9:16 Clip` mode the arena is shown inside a 1080×1920 broadcast frame: names, per-phase HP bars and timer sit inside Instagram's safe zone (top 14% and bottom 35% are kept free for the Reels header and caption), with one big callout at a time and a winner card at the end.

`REC` (or `V`) records exactly that frame with game audio. When no duel is running it starts a fresh one so the clip opens on the face-off hook, then stops by itself ~2.5 s after the winner card. Chrome/Edge save an `.mp4` (H.264/AAC, ready for Instagram); other browsers fall back to `.webm`. Keep the tab in front while recording, because browsers pause hidden tabs.

## Run Locally

Serve the repository over any static HTTP server (for example port `8080`):

```bash
python -m http.server 8080
```

Then open:
- `http://localhost:8080/index.html`
- `http://localhost:8080/cursor.html`
- `http://localhost:8080/duel.html`
