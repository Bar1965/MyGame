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

- `Space`: Start / Pause battle
- `R`: Reset match
- `1` / `2` / `3`: Speed (`1×` / `1.5×` / `2×`)
- `C`: Toggle `9:16 Clip` framing
- `H`: Toggle `Clean HUD` (hide UI controls for recording)
- `M`: Mute / Unmute Web Audio synth
- `K` / `L` (in `duel.html`): Trigger Secret Overdrive for P1 / P2

## Run Locally

Serve the repository over any static HTTP server (for example port `3000`):

```bash
python -m http.server 3000
```

Then open:
- `http://localhost:3000/index.html`
- `http://localhost:3000/cursor.html`
- `http://localhost:3000/duel.html`
