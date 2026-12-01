# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary user (confirmed):** Short-form video creators (TikTok, Reels, Shorts) capturing vertical `9:16` physics-arena duel simulations in a clean, distraction-free viewport.
- **Secondary users (inferred from interactive codebase controls, priority unconfirmed):** Casual browser players watching AI autobattles, predicting winners, or jumping directly into `Sandbox` and `Mouse Play` modes.

## Product Purpose

A two-page interactive HTML5 Canvas physics-brawl suite:
1. [index.html](index.html) — **COLISEUM OVERDRIVE** (`Escalating Weapon Brawl`): automated escalating weapon-ball duels.
2. [cursor.html](cursor.html) — **CURSOR WAR** (`Desktop Pointer Arena`): desktop cursor pointer battles, positioned as the active focus for new gameplay and mode innovation.

Success means fast-launching, high-energy physics matchups with distinct escalating fighter kits and one-click creator capture controls (`9:16 Clip`, `Clean HUD`, theme switch, speed control).

## Positioning

Unlike single-mode ball simulations that require external recording crops or fixed rule sets, this suite pairs classic weapon-ball combat with an expanding OS-pointer arena (`ARROW`, `CROSS`, `HAND`, `MARQUEE`, `WAIT`, `PEN`; `Voronoi`, `Swarm`, and interactive `Mouse Play` modes) running client-side with built-in creator capture framing and zero framework overhead.

## Operating Context

- Served directly as static local files over HTTP (for example `http://localhost:3000/`) with no bundler or backend API.
- Creator capture loop centers on choosing mode/arena/modifiers, toggling `📱 Clip` (`9:16`), toggling `👁 Clean` (`H`) to strip chrome, switching `Studio` / `Light` canvas surface, adjusting speed (`1×`, `1.5×`, `2×`), and driving matches with keyboard shortcuts (`Space` start/pause, `A` arena, `C` clip, `H` clean HUD, `R` reset, `M` audio).

## Capabilities and Constraints

- **Stack (confirmed binding constraint):** Vanilla HTML, CSS, and JavaScript (`index.html`, `style.css`, `engine.js`, `powers.js`, `audio.js`, `cursor.html`, `cursor.css`, `cursor-engine.js`, `cursor-roster.js`) with inline SVG UI icons and local sprite SVGs in `assets/`. Zero build tools or frontend frameworks.
- **Page 1 (`index.html` — COLISEUM OVERDRIVE):** Preserve the 6 weapon fighters (`FROST`, `INFERNO`, `TESLA`, `PLAGUE`, `VALKYRIE`, `AEGIS`), 5 modes (`FFA`, `1v1`, `Cup`, `Boss`, `Sandbox`), arena cycling, and match modifiers (`Studio`, `Gravity`, `Chaos Loot`, `Turbo Spin`, `Safe Ring`, `Shuffle`).
- **Page 2 (`cursor.html` — CURSOR WAR, active innovation track):** Features 6 cursor archetypes (`ARROW`, `CROSS`, `HAND`, `MARQUEE`, `WAIT`, `PEN`), 5 modes (`FFA`, `1v1`, `Voronoi`, `Swarm` 16/24, `Mouse Play`), and modifiers (`Click Drops`, `Hyper DPI`, `No Shrink`, `Light` toggle, `Shuffle`), linked mutually with `index.html` via header nav pills.
- **Explicitly open / undecided decisions:**
  - Specific upcoming Cursor War mechanics, desktop obstacles, or new modes beyond the current release.
  - Priority level of mobile touch responsiveness and strict WCAG contrast targets for secondary/hover chrome compared to desktop `9:16` recording legibility (not explicitly committed).
  - Whether future copy updates should remain English-only (matching existing UI labels) or add localization controls.

## Brand Commitments

- **Suite pages:** **COLISEUM OVERDRIVE** (`Escalating Weapon Brawl`) and **CURSOR WAR** (`Desktop Pointer Arena`).
- Keep both pages linked cleanly in the header navigation without removing existing creator capture toggles (`Clip`, `Clean HUD`, `Studio`/`Light`) or mode controls.

## Evidence on Hand

- Working static web application files in the workspace (`index.html`, `cursor.html`, `engine.js`, `cursor-engine.js`, `powers.js`, `cursor-roster.js`, `audio.js`, `assets/glaive.svg`, `assets/warhammer.svg`, `assets/energy-sword.svg`, `assets/scythe.svg`, `assets/spear.svg`, `assets/bastion.svg`, `assets/bee.svg`).
- Local development HTTP server runs on `http://localhost:3000/`.
- **Absences:** No production deployment telemetry, published user analytics, testimonials, or creator benchmarks exist in the repository; never invent usage metrics or social proof.

## Product Principles

1. **Zero-Build Simplicity:** Keep every feature pure vanilla HTML/CSS/JS so the suite opens and runs directly in any modern browser.
2. **Capture-Ready Clarity:** Prioritize readable arena silhouettes, snappy pacing, and uncluttered `9:16` / `Clean HUD` framing for short-form video output.
3. **Cursor War Forward, Weapon Balls Intact:** Focus new mechanical experimentation on `cursor.html` while keeping `index.html` stable and playable as the companion arena.
4. **Distinct Escalating Kits:** Give each ball or cursor archetype recognizable per-hit scaling and counterplay rather than generic stat clones.
