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
   - `Duel 3P`, `Boss 5P`, `Hyper`, `Gauntlet`, `Bracket`, **Aura League** seasons, and **Custom Match & Fighter Editor** (names, colors, 1–5 phases, stats, `localStorage` presets, Share Code JSON/Base64)
   - Fixed-step 120Hz combat physics with Multi-Phase Shatter, Center `Force Clash` beam struggle, Dark Impact Frame `Black Flash`, Conditional Threshold Skills, and Secret Triggers (`3x Crit Overdrive`, `Last Stand Miracle`)
   - Seeded matches: the same seed replays the same duel, and **Find Best Duel** picks the most dramatic one before you record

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

Every recording also saves its upload kit next to the video, with the same file name: `… - Captions.txt` (the three YouTube titles, the YouTube description, the Instagram and TikTok captions and a pinned comment, the same text as `📋 Captions`) and `… - Cover.png` (a 1080×1920 cover from the Thumbnail maker). Both are taken from the match the moment the recording stops. They follow the spoiler choice in `📋 Captions` (spoiler-free by default): then the captions don't name the winner and the cover uses the best moment before the KO. The first time, Chrome asks whether the page may download multiple files; allow it. Captions credit the weapon icons (CC BY 3.0) and keep Instagram to 5 hashtags.

While recording, the game draws on a steady 60 fps grid, whatever the screen's refresh rate (the match itself keeps its fixed ticks); a busy laptop can deliver fewer frames than that. The video encoder is warmed up silently right after the page loads, so the first clip no longer freezes near the start. The very first recording after a game or browser update can still hitch briefly at a few big moments while the GPU compiles its shaders; play one match in `9:16 Clip` first, or just record again, and it is smooth.

Outside the HUD only two bands stay visible under the Reels, TikTok and Shorts UI on every app (y 180–270 and y 1320–1520), so the frame uses them like a sports broadcast:

- **Series strip** (top): `AURA LEAGUE S1 • EP 07`, the tournament round, the rivalry name or the mode.
- **Skill ribbon** (under the arena): one card per fighter with its skill name, what triggers it (`4 HITS`, `3 HITS TAKEN`…) and pips that fill up. A card pulses when the skill is one trigger away, flashes when it fires (with a `×N` count), and greys out for the loser at the KO.
- **Stats panel** (under each skill card): live `DMG`, `CRIT` and `HEAL` (crit and heal values pop when they change), the skill's one-sentence description, then the `SECRET SKILL` (what changes in Phase 3), which turns yellow once it is awake. The panel runs down to y 1760, so a long caption covers the secret line first and the numbers last.
- **Skill intro (2.8 s, `Skill Intro` toggle in Mods, on by default)**: before the face-off, a card per fighter slides in with the fighter itself, its title, skill name and a one-sentence description, under the `WHO WINS?` hook. It runs on real time and holds the simulation, so the duel that follows is identical with or without it (same seed, same result). Turn it off to compare hooks with Trial Reels.
- **Win odds (`Win Odds` toggle in Mods, on by default)**: when a Clip/REC duel starts, the same setup is simulated 48 times off-screen on seeds derived from the setup, and the intro shows a `WIN ODDS` bar in both fighters' colours (e.g. 78% vs 22%). The same setup always shows the same odds. If the fighter with 35% or less wins, the winner card reads `UPSET!` with the odds. The first match of a new setup takes about a second to start while the odds are worked out; after that they are cached.
- **Auto tempo (`Auto Tempo` toggle in Mods, on by default)**: before a Clip/REC match starts its seed is played once off-screen, so the game knows when the phase breaks, the Final Showdown and the KO will happen. The quiet stretches then play at up to 2x (a `▶▶ 2.0x` pill next to the clock), while the first 2 s of the fight, each phase break, Royale eliminations and the last 8 s before the KO play at real speed; clashes and domains are only eased. A typical REC clip goes from about 71 s to about 52 s. Tempo only changes how many fixed ticks run per second, so the result, locked seeds and league episodes are identical with it on or off. Gauntlet and Bracket (and a match changed with a director button) fall back to judging from the screen: fast until both fighters are near the end.
- **Face-off (1.1 s)**: the HUD fades in and the HP bars fill segment by segment from `VS`. After a skill intro, each description card shrinks straight into its ribbon slot; without it, each skill card grows out of its core, pauses in the empty lower arena and drops into the ribbon. Panned whooshes and a lock sound go with the cards.
- **One prompt line** between arena and ribbon (seconds 4–7): `CALL IT BEFORE THE KO`.
- The rest of the empty bands only carries colour: fighter glows that pulse on phase breaks, embers drifting up in each fighter's colour (faster in the Final Showdown), and in the Final Showdown the arena rim burns in both colours.

The skill name is the same everywhere: on the card, and in the text that pops when the skill fires.

#### Core designs

Each core has its own body, and it evolves at every phase break (Phase 1, Phase 2, awakened Phase 3). The collider is still a circle; fins, rays and the disk only decorate it.

| Core | Body | Phase 2 | Phase 3 |
| --- | --- | --- | --- |
| AETHER | A sphere with an iris that keeps its eye on the opponent | Six points of light ring the iris ("Six Eyes") | The iris turns Hollow Purple |
| CRIMSON | Four cleaver fins in an X around a blood-red core cut by a double slash | Longer fins | Pale fins, the slash burns white |
| TEMPEST | A turbine: saw-tooth rim and a vortex that spin with the wind | Taller teeth | A fourth vortex arm, ten teeth |
| ABYSS | A black hole with a photon ring and a tilted accretion disk around it | Wider disk | The disk burns pale pink |
| SOLAR | A sun whose corona flares longer as the Thermal heat builds | Longer rays | Twelve rays, white-hot core |
| AEGIS | A hexagonal plate with rivets and a shield crest (gold when Bastion Nova is almost charged) | The plate splits into armour segments | A second plate turned 30° joins it |

On a hit the whole silhouette flashes white, from Phase 2 the body shows glowing cracks, and on its last legs its edge flickers red.

#### Frame effects and sound

Big moments use the whole 9:16 frame, not just the arena:

| Moment | On screen | Added sound (on top of the existing SFX) |
| --- | --- | --- |
| Face-off start / end | `FIGHT!` stamp, white pop | Announcer `READY` … `FIGHT!`, boxing bell |
| Hit | HP bars shake and flash white, a white damage trail drains after a beat | — |
| Wall bounce | The core squashes against the wall and wobbles back, the struck strip of wall lights up in its colour, a puff of dust | — |
| Wall slam | Hot cracks fan out from the impact and cool down, rubble flies off the wall, a half-ring shockwave, a dust cloud, the comic `WALL SLAM!` burst and a camera kick toward the wall | Rubble rattle on top of the slam |
| Body bump | Contact flash and ring, sparks squirting out sideways in both colours, both cores squash (scaled by how hard they met) | A dull thud |
| Knocked flying | Two skid marks scored into the floor behind the core, with dust | — |
| Crit | Small zoom punch and shake | Heavy punch layer |
| Skill fires | A streak of light runs from the core to its skill card, which then lights up | Rising chirp on that fighter's side (stereo) |
| Phase break | Edge glow in the broken core's colour, shake, zoom punch, the emptied HP segment breaks off the HUD | Glass shatter layer |
| Force Clash / Guard Break | Speed lines on the clash, white flash and shake on the break | — |
| Black Flash | Dark frame, red edge glow, heavy shake | Punch layer |
| Combo Breaker | Cyan edge glow, shake | Announcer `COMBO BREAKER` (at most every 20 s) |
| Sudden Overdrive (45 s) | Red edge glow | Announcer `SUDDEN DEATH` |
| Final Showdown | Gold edge glow | Announcer `FINAL ROUND`, crowd swell |
| Last phase under 30% HP | The frame around the arena darkens; on every heartbeat that fighter's side pulses red, its HP number and last bar segment throb red and the arena throbs faintly | A heartbeat replaces the Pulse rhythm and speeds up as the HP drains (about 70 to 150 BPM), with a low drone swelling under it |
| One big hit from a KO (last phase at 15%) | A red lock-on ring snaps onto that core and tightens on every heartbeat | Two targeting beeps on that fighter's side |
| Both cores at 25% or less in their last phase | `LAST HIT WINS!` stamp and a beat of slow motion | Crowd swell and a rising sweep |
| KO | The decisive frame holds for 0.22 s, then: `K.O.` stamp, white flash, big shake, shards flying out of the arena over the HUD, speed lines through the slow motion | Heartbeat and drone cut dead, then glass shatter + punch under the KO slam |
| Winner | Confetti in the winner's colours | Announcer `WINNER` (or `FLAWLESS VICTORY`), crowd cheer |
| Result card | — | Boxing bell ×3; league outro: chime on `+1 W`, whoosh when rows move, jingle on `UP NEXT` |

Effects run on the render clock and never touch the match or its seeded RNG, so a seed plays out identically with or without them (the slow-motion beats only stretch real time; the match still advances in the same fixed ticks). The announcer can be switched off in Mods (`Announcer`) if you add a voice-over or music in the edit; the heartbeat and drone follow the `Pulse` toggle. **Phonk BGM** (`Mods → Phonk BGM`, off by default) can play a built-in Drift Phonk beat or import any local `.mp3`/`.ogg`/`.wav` via **♪ Load Track**, routed straight into `REC` with automatic ducking under announcer calls and heavy impacts. Sound sources are listed in `assets/sfx/CREDITS.md` (all CC0). The weapon icons are CC BY 3.0 (`assets/duel/CREDITS.md`): credit them in the post caption, for example `Weapon icons: game-icons.net (Lorc, Delapouite, DarkZaitzev), CC BY 3.0` (the generated captions already include this line).

**Reading the middle of a fight (every ruleset).** The 9:16 frame shows why the next big moment is coming instead of leaving it to the desktop cards. Under each HP bar a gold meter fills toward the next Blade Storm Clash, and `CLASH READY!` replaces that side's phase tag when it is full. The strip under the title is a momentum bar; when the lead really swings it calls `LEAD CHANGE!` or `COMEBACK!` (at most three a match, a few seconds apart). The clock turns into `OVERDRIVE IN 3..2..1` before Sudden Overdrive, then shows a `DMG ×` pill. Hit-stop is weighted by the size of the hit, and the routine popups are gone: a block shows a shield flash and a heal a glow instead of `BLOCK N` / `+N HP`. Each core carries one mark at a time, by priority (KO lock-on, STAGGER, GUARD BROKEN, READ, ULT READY, cracked, CLASH READY, SKILL READY, charging), and the frame shows one short call at a time (`CLOSE!` on a near miss, `BLACK FLASH?` when the next parry would fire one, and the Season 3 calls below). The clash itself pushes with each core's own look and ends in a Guard Break of its own; while the cores converge, chips name the visible edge (`+PHASE`, `+COMEBACK`, `+OVERDRIVE`) on the side it helps. In Clip mode the first and the last clash of a match play at 1×, the ones in between at 2×.

### Seeds and Find Best Duel

Every match runs on a 6-digit seed, shown in the seed pill next to the parry counter. The simulation advances in fixed 1/120 s ticks, so a seed replays the identical duel at any frame rate or speed setting. Click the pill to lock the current seed: Reset, Rematch and `REC` then replay that exact duel (handy when a live duel turns out great and you want it on video). Director buttons and `K`/`L` are disabled while a seed is locked, since they would change the outcome.

**Find Best Duel** (Setup → Matchup) simulates 30 duels of the current matchup off-screen in about a second, scores each one for drama (lead changes, tight finish, both fighters on their last legs, comeback, long final showdown, an upset against the win odds) and labels its story: `BACK & FORTH` (3+ lead changes), `COMEBACK`, `HELD ON` (led all the way, only just survived), `PHOTO FINISH` or `STEADY`. Each scan locks the best duel of the next story in turn (back-and-forth, held on, comeback), so a series of clips is not always the same comeback; the list then shows the best of the other stories. Pick another row to lock a different one, or scan 30 more for the next story. Works for `Duel 3P`, `Boss 5P`, `Hyper`, `Royale` and `Custom`.

### Aura League

A season is a round robin (every core meets every other core once: 15 episodes), then semifinals 1v4 and 2v3, then the final. Each episode has a fixed seed derived from the season and episode number, and only its first result counts, so the table stays honest and a failed recording can be redone with the same duel. League episodes use standard rules (Sanctum map, all mods on).

How to run a season: press **League** in the top bar. The League panel shows the table and the schedule; `▶ PLAY EP n` starts the next episode and `● REC EP n` records it as a Reels clip. After an episode, FIGHT, Space, REC or `▶ NEXT EPISODE` move on to the next one; click an episode in the list to replay it (its first result stays). In a Reels clip the strip shows `AURA LEAGUE S1 • EP 07`, the skill intro cards carry each core's rank and record, and the HUD shows records. After the KO an animated league card plays: the winner, then the standings as they were before the episode, the winner's W and the loser's L ticking up (`+1 W` / `+1 L`), rows sliding to their new places with rank arrows, and finally `UP NEXT` with the next episode's fighters sliding in (playoff episodes show the bracket instead of the table). A league REC keeps running ~6.8 s after the KO so the whole animation is in the clip. Progress is kept in `localStorage`.

`Season N ▶` files the season under **Past Seasons** (champion, final table and every result) and starts the next one; a finished season moves on straight away, leaving one halfway asks first. From Season 2 on, each season plays the 15 matchups in its own order (every core still fights once per three episodes, never two episodes in a row); Season 1 keeps its original order. Past titles show up in the table and on the skill intro cards (`DEFENDING CHAMP`, `S1 CHAMP`, `2X CHAMP`). `↺ Reset to S1` starts the whole league over from Season 1, episode 1 (it clears Past Seasons too, so use Export Save first to keep a copy); since every seed comes from the season and episode number, Season 1 replays exactly the same duels as before.

**Relegation match.** `LEAGUE_CHALLENGERS` (`{ 2: "wildcard" }` in `duel-engine.js`) names a new core for a season. That season opens with Episode 1, `RELEGATION MATCH`: last season's last place against the challenger. The winner takes the spot in all five of its round-robin episodes, the loser sits the season out, and the season has 19 episodes (playoffs 17-19). The relegation match can be redone until Episode 2 is played; the roster carries on into later seasons. Its hook is `WHO STAYS?`, its outro card stamps `JOINS THE LEAGUE` / `STAYS IN` and `RELEGATED`, and its captions list both cores as one open spot so they don't give the result away.

**Episode stories.** Every league episode gets one pre-match angle, built only from the episodes before it and from past seasons, so it never gives its own result away: playoff stakes worked out over every outcome of the unplayed round-robin episodes (`WIN OR GO HOME`, `X MUST WIN`, `X CAN CLINCH TOP 4`), last season's final or semifinal rematch, the champion's return, `#1 vs #2`, unbeaten and winless runs, streaks, revenge, first ever meeting and the named rivalries. The angle the episode before used is skipped. The story is the opening hook, the "call it" prompt at seconds 4-7, YouTube title 1, the first line of the captions, the cover subhook and the League panel's `Next` line.

**Continuity and the Season 2 look.** Skill intro cards show a gold `S1 CHAMPION` badge on past champions and a plate with the two cores' past head-to-head (`S1 H2H`). League seasons from 2 on play on the `Nova Rift` arena skin with two extra KO looks, `SHATTER` and `SUPERNOVA` (picked by the finish, or by the seed); Season 1 keeps the classic look. Mods → Skin previews `Classic` / `S2` in any mode (not saved).

**Preview Lab (setup tab `🧪 Preview`).** Checks a coming season's features without starting that season in the league (`Season N ▶` is one-way). *Ruleset duel*: pick any ruleset from `RULESETS`, the arena look (Classic / S2 Nova Rift) and any two cores, then `▶ Play`, `⏭ Ending` (jumps to 3 s before the KO) or `● REC`. *Sandbox season*: pick a season (2 up to the last one a ruleset or challenger is planned for), a pretend champion and last place for a made-up previous season (or `🎲 Random`), and a scene: the relegation match, the champion's intro (badge + head-to-head plate), any episode with its opening hook, or the Grand Final with its outro. Earlier episodes are filled with made-up results so each scene opens with the table and story it would have. Nothing is saved: while the preview is on, the real league object is parked untouched, `saveLeague()` writes nothing (browser or disk), preview matches stay out of stats and history, and leaving the tab (or `✕ Exit Preview`, or any mode button) puts the league and the previous setup back. The sandbox never reads the real league, and preview seeds are above 999999, so they can never be a league episode's seed. The 9:16 frame shows a `PREVIEW` tag above the series strip (always on sandbox scenes, a checkbox for ruleset duels) and recordings are named `PREVIEW - …`.

### Rulesets (balance patches) and the determinism check

A balance patch changes how every seed plays out, so patches are rulesets (`RULESETS` at the top of `duel-engine.js`). Each league season keeps the ruleset it was created with: Season 1 keeps replaying the same duels after a Season 2 patch, a new season starts on the newest ruleset for its number, and every other mode plays the newest ruleset. A patch only lists what it changes on top of the previous one: core fields from `duel-roster.js` (numbers or on-screen skill text) and tuning values (`TUNE`).

**Season 3 patch (ruleset 3, from Season 3; no patch notes yet).** New mechanics sit behind `TUNE` flags that are off in rulesets 1 and 2, so earlier seasons replay unchanged. Every core gets an ultimate with its own meter under the skill card (`ULT READY`, then a named wind-up and strike: `PRISM LANCE`, `SEVER CROSS`, `GALE CYCLONE`, `VOID COLLAPSE`, `SUNCHAIN`, `BULWARK RUSH`, `ALL IN`, `APEX DIVE`); a lost phase fills it a lot, so the core that is behind gets its answer. A blade pointing straight into an incoming projectile bats it back at its owner (`DEFLECT!`); after three returns the next blade it meets makes it burst (`BURST!`). AEGIS fires a half-power Nova and CRIMSON a half-power Cleave every 10 wall bounces. Each Phase Break moves the walls in a step. A core that just lost a phase is cracked for a few seconds, and a wall slam then staggers it (`STAGGER!`: grey, drifting, no dash, parry or strike until it is hit). The third parry in a row gives a `READ!` to the core behind on HP, and the rival's next dash into its blade is countered (`COUNTER!`). The clash bias favours the HP race (the core behind) plus Overdrive with some luck, instead of the older phase and comeback terms, and clashes come about half as often. Kit changes: AETHER's barrier needs 3 blocks, AEGIS's and CRIMSON's blades hit a little lighter, SOLAR's Thermal Release recharges in 3 s. Try it in the Preview Lab (`🧪 Preview` → Ruleset duel → `S3 Patch`) or with `AC_DEBUG.forceRules(3)`. The reproducible pacing measurements behind these numbers are in `tools/pacing/`.

**Patch Notes video.** When the ruleset of the next season (or the latest one before it) has `notes` (`[core id, what changed, before, after, "buff" | "nerf"]`), the League panel shows `▶ Patch Notes` and `● REC Patch Notes`. The first plays a ~12 s 9:16 piece in the Clip frame: a `PATCH NOTES` header, one row per note (core art, the change, a BUFF ▲ / NERF ▼ tag), then the ruleset's optional `teaser` (`{ core, title, line }`, the core drawn big). The second records it from the top, stops by itself at the end and saves `Aura League S<n> - Patch Notes.mp4` plus a PNG of the last frame (no captions or cover). It is built from the ruleset data only, so the next patch reuses it, and it never touches a match: while it plays the match is held, and it carries on afterwards.

`node tools/check-determinism.mjs` (Node 22+, Chrome or Edge) checks that nothing changed a result: off-screen duels across modes and maps on every ruleset, each against its own saved results in `tools/golden-results.json`, live matches with ragged frame times, Clip mode, auto tempo and full drawing every frame (drawing must never consume the match RNG), and a full replay of every saved league season. Run it before pushing anything that touches the game. `--rules=2,3` checks only those rulesets' duels. After adding a ruleset on purpose, `--update` saves the new ruleset's duel results, and `--update --redo=<newest id>` re-saves them while that patch is still being tuned; results of older rulesets and saved league seasons are never overwritten, because a season that stops replaying is a bug.

## Run Locally

Serve the repository over any static HTTP server (for example port `8080`):

```bash
python -m http.server 8080
```

Then open:
- `http://localhost:8080/index.html`
- `http://localhost:8080/cursor.html`
- `http://localhost:8080/duel.html`

To also keep the Aura League, stats and custom preset in a file (`.aura-clash-save.json`, survives browser switches), use the bundled server instead: `node server.js` (port `8080`, or `PORT=...`; `HOST=0.0.0.0` to open it from a phone on the same Wi-Fi). It only accepts saves from the game's own page and never serves dotfiles such as `.git` or the save file.
