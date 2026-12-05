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
    {
      // Concept (S2 challenger): the only core whose strength shows on screen as it grows.
      id: "zenith",
      name: "ZENITH",
      title: "Ascension Core",
      skillName: "Ascend",
      skillShort: "3 Hits: Level Up + Burst (Lv 4 MAX)",
      skillDesc: "Every 3 hits (even blocked): the spear levels up (+25% reach, +3 DMG, up to Lv 4) with a burst that hits close rivals. Losing a phase drops a level. At Lv 4, every 3 hits fires a Zenith Lance.",
      awakeDesc: "Phase 3: Zenith Domain makes hits inside it count double toward the next level, and the Lance pierces shields.",
      secretShort: "Phase 3: domain hits count double & the lance pierces shields.",
      color: "#e2e8f0",
      secondary: "#a5b4fc",
      iconSvg: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21V4M7.5 9 12 3l4.5 6M8.5 17h7"/></svg>`,
      radius: 28,
      speed: 380,
      damage: 14,
      knockback: 185,
      weaponCount: 2,
      weaponReach: 46,
      weaponSpin: 4.6,
      reverseOnParry: true,
      speedOnParry: false,
      threshold: 3,
      // Ascend, per level above Lv 1 (kit fields so a ruleset can tune them). Sim-tuned on
      // league conditions: ~51% overall, 35% vs TEMPEST to 64% vs AETHER.
      levelMax: 4,
      levelReach: 0.25,
      levelDamage: 3,
      levelBurst: 16,
      levelLoss: 1,
      lanceDamage: 16,
    },
    {
      // Concept (S2 challenger, the gambler alternative to ZENITH): every roll is a visible
      // gamble whose faces come from the match seed, so a re-record rolls the same dice.
      id: "wildcard",
      name: "WILDCARD",
      title: "Fortune Core",
      skillName: "High Roller",
      skillShort: "4 Wall Bounces: Roll the Die (6 = JACKPOT)",
      skillDesc: "Every 4 wall bounces: rolls a die. 1 BUST (self-damage that never breaks a phase), 2-3 card fan, 4-5 next hit x3, 6 JACKPOT (a coin strike that always lands + next hit x3).",
      awakeDesc: "Phase 3: Loaded Dice rolls two dice and keeps the higher; double 1 is SNAKE EYES (BUST x2).",
      secretShort: "Phase 3: two dice, keep the higher; double 1 = SNAKE EYES.",
      color: "#10b981",
      secondary: "#fbbf24",
      iconSvg: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/></svg>`,
      radius: 28,
      speed: 380,
      damage: 14.5,
      knockback: 185,
      weaponCount: 2,
      weaponReach: 46,
      weaponSpin: 4.6,
      reverseOnParry: true,
      speedOnParry: false,
      threshold: 4,
      // High Roller faces (kit fields so a ruleset can tune them). Sim-tuned on league
      // conditions: ~50% overall, 40% vs AEGIS to 63% vs ABYSS. Most of its power is the
      // common LOADED x3 (4, 5 or 6), so a cold or hot run of dice swings it by ~15 points.
      rollTime: 0.5,
      bustDamage: 8,
      fanCount: 3,
      fanDamage: 5,
      loadedMul: 3,
      loadedPierce: 0,
      jackpotDamage: 22,
      jackpotHeal: 0,
    },
  ];

  const RIVALRIES = [
    { pair: ["aether", "crimson"], tag: "RIVALRY // INFINITY vs SEVERANCE", color: "#38bdf8" },
    { pair: ["solar", "abyss"], tag: "RIVALRY // ECLIPSE DUEL", color: "#eab308" },
    { pair: ["tempest", "aegis"], tag: "RIVALRY // GALE vs FORTRESS", color: "#a3e635" },
    { pair: ["crimson", "zenith"], tag: "RIVALRY // RUSH vs ASCENT", color: "#e2e8f0" },
    { pair: ["tempest", "wildcard"], tag: "RIVALRY // LUCK vs SKILL", color: "#10b981" },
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

  // Weapon silhouettes from Game-Icons.net (CC BY 3.0, see assets/duel/CREDITS.md): the path
  // data of assets/duel/*.svg, drawn with Path2D. Loading the .svg files as images would
  // taint the canvas when the game is opened straight from disk (file://), and a tainted
  // canvas cannot be recorded (REC's captureStream throws). Same 512x512 viewBox.
  const WEAPON_PATH_DATA = {
    aether: "M256.25 20.656c-32.78 0-64.03 6.79-92.438 19-8.182-10.618-20.994-17.468-35.437-17.468-24.716 0-44.78 20.033-44.78 44.75 0 8.356 2.324 16.18 6.31 22.874-42.638 42.655-69.093 101.49-69.093 166.282 0 129.617 105.823 234.72 235.438 234.72 129.615-.002 234.72-105.103 234.72-234.72 0-129.618-105.105-235.438-234.72-235.438zm0 19.313c119.515 0 216.094 96.607 216.094 216.124s-96.58 216.094-216.094 216.094c-119.515 0-216.813-96.577-216.813-216.094 0-59.568 24.176-113.438 63.22-152.5 7.273 5.113 16.15 8.094 25.718 8.094 24.716 0 44.75-20.034 44.75-44.75 0-3.453-.385-6.804-1.125-10.032C197.91 46 226.396 39.97 256.25 39.97zm-.125 51.81c-91.3 0-165.875 74.575-165.875 165.876 0 91.3 74.576 165.406 165.875 165.406 35.12 0 67.708-10.965 94.5-29.656 7.13 4.23 15.45 6.656 24.344 6.656 26.396 0 47.81-21.384 47.81-47.78 0-12.763-5.005-24.366-13.155-32.938 7.677-19.067 11.906-39.884 11.906-61.688 0-91.3-74.106-165.875-165.405-165.875zm0 19.126c81.2 0 146.78 65.55 146.78 146.75 0 17.833-3.172 34.924-8.967 50.72-5.81-2.513-12.237-3.907-18.97-3.907-26.396 0-47.78 21.414-47.78 47.81 0 10.59 3.454 20.362 9.28 28.283-23.065 15.084-50.66 23.843-80.343 23.843-81.2 0-147.22-65.55-147.22-146.75s66.02-146.75 147.22-146.75zm-1.063 19.625c-7.462 31.99-21.767 62.112-42.906 83.25-21.14 21.14-48.73 32.913-80.72 40.376 31.99 7.462 62.112 21.736 83.25 42.875 21.14 21.14 32.914 48.764 40.376 80.75 7.463-31.986 19.204-59.61 40.344-80.75 21.14-21.138 51.262-35.412 83.25-42.874-32.236-7.428-59.455-19.11-80.72-40.375-21.262-21.263-35.446-51.013-42.873-83.25zm.094 86.564c20.498 0 37.125 16.627 37.125 37.125 0 20.496-16.626 37.124-37.124 37.124-20.497 0-37.125-16.628-37.125-37.125 0-20.5 16.63-37.126 37.126-37.126z", // orbital.svg
    crimson: "M482.403 42.826c-10.537-8.76-24.84-4.167-43.264 11.643-76.1 65.307-202.78 179.14-282.432 269.103l21.07 21.07c82.21-87.285 203.37-205.524 304.625-301.817zm-338.477 293.42l-17.17 17.028 22.302 22.303c5.313-5.817 10.787-11.75 16.41-17.79zm-56.796.03l-12.728 12.728 79.196 79.196 12.728-12.728zm2.942 54.185l-60.475 60.475c.372 11.49 10.708 22.336 22.628 22.627l60.474-60.474-8.137-8.136c2.657 4.264 2.84 8.705.457 11.097-3.124 3.123-9.554 1.758-14.363-3.05 4.808 4.808 6.174 11.24 3.05 14.363-3.125 3.124-9.555 1.76-14.364-3.05 4.81 4.81 6.174 11.24 3.05 14.363-3.124 3.125-9.555 1.76-14.363-3.05 4.808 4.81 6.173 11.24 3.05 14.364-3.125 3.124-9.556 1.76-14.364-3.05 4.808 4.81 6.174 11.24 3.05 14.364-3.125 3.124-9.555 1.76-14.364-3.05-4.808-4.808-6.173-11.24-3.05-14.363 3.125-3.123 9.556-1.758 14.364 3.05-4.808-4.808-6.173-11.238-3.05-14.362 3.125-3.125 9.555-1.76 14.364 3.05-4.81-4.81-6.174-11.24-3.05-14.364 3.125-3.124 9.555-1.76 14.363 3.05-4.808-4.81-6.173-11.24-3.05-14.364 3.125-3.124 9.556-1.76 14.364 3.05-4.808-4.81-6.173-11.24-3.05-14.364 2.39-2.383 6.828-2.202 11.09.45z", // katana.svg
    tempest: "M357.21 397.104c-.06-.037-.12-.07-.178-.104l.132-.49-.884.04c-5.936-3.526-11.136-5.927-13.142-8.434-9.141-11.416-6.92-28.381 4.964-37.9 11.88-9.513 28.924-7.974 38.064 3.442 2.174 2.714 3.022 9.286 4.944 16.62.23-.31.449-.624.669-.936l95.943-3.317-81.422-52.17-.539 1.977c-5.05 4.38-8.87 8.379-11.813 9.455-13.73 5.029-29.11-2.477-34.345-16.775-5.237-14.293 1.65-29.957 15.383-34.991 3.266-1.197 9.778.096 17.354.607a92.027 92.027 0 0 0-1.167-1.626l26.481-92.238-25.68 21.058-284.368-162.27L364.354 223.97l-20.91 17.144a10.069 10.069 0 0 1-.284-.07l.093.228-.375.303.703.463c2.735 6.347 5.536 11.354 5.687 14.561.691 14.608-11.078 27.036-26.284 27.755-15.205.717-28.093-10.541-28.784-25.15-.162-3.473 3.01-9.286 5.761-16.35-.352.113-.7.24-1.053.357L24.278 21.942l230.264 257.616 1.161-.927c6.764-.609 12.284-1.651 15.338-.799 14.085 3.931 22.184 19.008 18.087 33.67-4.097 14.66-18.834 23.358-32.92 19.424-3.35-.934-7.88-5.78-13.724-10.618-.007.528.014 1.05.017 1.577l-23.132 18.057L24.278 78.538l167.526 282.927-24.973 19.496 96.534-5.654-.46-1.218c1.515-6.653 2.217-12.266 3.972-14.92 8.076-12.191 24.913-15.264 37.603-6.855 12.693 8.406 16.435 25.104 8.36 37.294-1.92 2.904-7.928 5.723-14.328 9.8.462.155.928.286 1.39.433l32.801 90.217 24.27-92.874c.083-.02.16-.048.237-.08zm-38.598-66.252c-6.756-4.444-8.628-13.524-4.185-20.281 4.444-6.757 13.523-8.632 20.279-4.188 6.755 4.443 8.628 13.522 4.185 20.28-4.444 6.755-13.522 8.632-20.28 4.189z", // wind-shuriken.svg
    abyss: "M171.125 20.28c-3.678.004-7.287.027-10.844.095l-5.718.125-2.5 5.125c-6.484 13.307-23.588 23.72-45.937 31.625-8.73 3.088-18.122 5.803-27.72 8.313l9.657 16.812c8.253-2.24 16.435-4.714 24.313-7.5 22.043-7.795 42.253-18.258 53.375-35.813 54.302-.54 123.166 6.728 181.688 29.126 54.774 20.963 99.65 54.383 117.812 106.624-2.063-.668-4.205-1.333-6.313-2l-63.28-52.593-25.876 30-43.124-46.47-23.156 34.313-45.28-45.907-27.908 38.125-46-45.81-23.78 45.124-38.782-27.72-7.406 26.282 23.594 41.094c13.6-7.09 32.617-14.47 49.875-17.72 12.606-2.37 24.367-2.552 32.093-.31 7.727 2.24 11.237 5.162 12.656 13l1.813 9.968 9.78-2.594c74.608-19.777 168.01 4.457 231.97 26.437l15.78 5.44-3.624-16.314C472.78 117.786 417.833 75.1 354.126 50.72c-59.725-22.86-127.835-30.473-183-30.44zM40.72 50.313c-12.622.486-23.765 10.62-23.376 28.626 94.07 133.71 175.316 272.647 239.47 417.562h41.436L52.406 53.22c-2.063-.898-4.34-1.96-6.437-2.345-1.836-.336-3.45-.637-5.25-.563z", // void-scythe.svg
    solar: "M242.104 17.87l-102.96 205.92c15.477 17.84 29.092 50.475 36.428 112.638 62.163 7.336 94.8 20.95 112.64 36.427l205.92-102.96-159.827 31.966-77.022 25.675-12.137-60.68-60.68-12.138 25.673-77.022zm251.03.995l-244.52 189.63-18.5 36.997 30.33 6.065 6.064 30.326 36.998-18.498zM191.275 275.47l45.257 45.255-12.727 12.726-45.254-45.253zm-38.727 28.827L68.44 388.402l-17.87 60.3 107.535-107.536c-1.566-13.837-3.443-26.08-5.558-36.87zm18.287 49.598L63.297 461.43l60.3-17.87 84.106-84.107c-10.788-2.115-23.032-3.992-36.87-5.558zM41.76 415.085l-23.89 23.89v55.156h55.155l23.89-23.89-78.386 23.23z", // solar-trident.svg
    aegis: "M255.31 17.707C210.816 17.31 166 23.734 127.038 36.57l-6.42 2.116v60.978l-76.463 41.822 1.54 6.866c25.895 115.578 95.61 228.743 205.44 333.564l6.473 6.178 6.452-6.2C370.945 379.166 438.893 267.838 463.43 152.12l1.388-6.552-77.142-45.82V42.072l-6-2.3c-37.692-14.448-81.87-21.668-126.365-22.065zM244.8 36.77v63.642l-52.33 30.5-53.163-30.644v-47.89c5.96-1.814 12.082-3.46 18.318-4.964-1.59 4.072-2.473 8.498-2.473 13.133 0 19.957 16.18 36.135 36.137 36.135 19.956 0 36.134-16.178 36.134-36.135 0-8.574-2.993-16.447-7.983-22.643 8.414-.628 16.883-1.005 25.36-1.133zm18.69.12c8.22.235 16.405.72 24.514 1.438-4.788 6.13-7.65 13.84-7.65 22.22 0 19.956 16.18 36.134 36.136 36.134 19.957 0 36.137-16.178 36.137-36.135 0-3.88-.62-7.61-1.75-11.113 6.194 1.72 12.248 3.607 18.11 5.683v45.264l-52.454 30.237-53.043-30.912V36.89zm88.828 94.67c-4.048 6.168-6.41 13.54-6.41 21.47 0 21.642 17.546 39.19 39.19 39.19 21.643 0 39.19-17.548 39.19-39.19 0-3.705-.527-7.284-1.487-10.68l20.82 12.365c-10.61 46.76-28.647 92.954-53.91 138.265v-48.597l-63.11-36.78v-61.216l25.718-14.826zm-194.37 1.024l24.76 14.273v61.454l-61.894 36.073v44.388c-25.66-45.406-44.112-91.46-55.2-137.72l22.382-12.24c-1.72 4.41-2.672 9.2-2.672 14.22 0 21.642 17.546 39.19 39.19 39.19 21.643 0 39.19-17.548 39.19-39.19 0-7.494-2.107-14.493-5.755-20.446zm65.234 2.06c-2.228 4.693-3.48 9.94-3.48 15.48 0 19.956 16.18 36.134 36.136 36.134 19.957 0 36.137-16.178 36.137-36.135 0-4.878-.973-9.528-2.725-13.773l17.844 10.398v62.04l-51.832 30.208-53.666-31.277v-60.495l21.586-12.58zM161.436 242.34c-2.12 4.637-3.313 9.79-3.313 15.22 0 20.238 16.407 36.645 36.645 36.645 20.237 0 36.644-16.407 36.644-36.644 0-4.21-.717-8.25-2.023-12.013l16.428 9.576v56.035L188 344.814v41.61c-17.932-22.006-34.1-44.252-48.498-66.682v-64.62l21.934-12.782zm123.822.806c-1.895 4.425-2.95 9.296-2.95 14.415 0 20.238 16.407 36.645 36.645 36.645 20.238 0 36.645-16.407 36.645-36.644 0-4.487-.81-8.784-2.286-12.757l17.71 10.32v69.123c-14.053 22.063-29.835 43.898-47.333 65.463v-44.896l-58.983-34.332v-55.36l20.55-11.976zm-57.56 100.184c-2.492 4.65-3.91 9.962-3.91 15.608 0 18.27 14.813 33.082 33.083 33.082 18.27 0 33.083-14.812 33.083-33.082 0-4.976-1.106-9.69-3.074-13.924L305 355.56v56.323c-14.762 16.9-30.56 33.627-47.44 50.158-18.152-17.645-35.098-35.5-50.873-53.526V355.56l21.012-12.23z", // energy-shield.svg
  };
  const WEAPON_ASSETS = {};
  if (typeof Path2D !== "undefined") {
    for (const [key, d] of Object.entries(WEAPON_PATH_DATA)) WEAPON_ASSETS[key] = { path: new Path2D(d), ready: true };
  }

  function paintWeaponIcon(c, asset, pad, size) {
    c.save();
    c.translate(pad, pad);
    c.scale(size / 512, size / 512);
    c.fillStyle = "#ffffff";
    c.fill(asset.path);
    c.restore();
  }

  const SPRITE_CACHE = new Map();

  // CRIMSON's blade colour per pierce stack (0 to 8): from its rose to a deep blood red.
  const CRIMSON_PIERCE_RAMP = Array.from({ length: 9 }, (_, i) => {
    const k = i / 8;
    const ch = (a, b) => Math.round(a + (b - a) * k).toString(16).padStart(2, "0");
    return `#${ch(0xf4, 0xd4)}${ch(0x3f, 0x0b)}${ch(0x5e, 0x1f)}`;
  });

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

    paintWeaponIcon(fctx, asset, pad, drawSz);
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
    paintWeaponIcon(rctx, asset, pad, drawSz);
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
      const tease = Boolean(opts.arcCol); // an override colour is a warning, so it reads stronger
      const arcCol = opts.arcCol || ((f.overdriveTimer || 0) > 0 ? "#fde047" : col);
      const arcR = r + reach * 0.72;
      const arcSpan = isDashing ? 0.78 : isAwakeBlades ? 0.54 : tease ? 0.5 : 0.36;
      ctx.strokeStyle = arcCol;
      ctx.globalAlpha = isDashing ? 0.30 : isAwakeBlades ? 0.22 : tease ? 0.3 : 0.14;
      ctx.lineWidth = isDashing ? 13 : isAwakeBlades ? 10 : 7;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(0, 0, arcR, -sweepDir * arcSpan, 0, sweepDir < 0);
      ctx.stroke();

      ctx.globalAlpha = isDashing ? 0.65 : isAwakeBlades ? 0.48 : tease ? 0.7 : 0.28;
      ctx.lineWidth = isDashing ? 5.2 : isAwakeBlades ? 3.8 : 2.5;
      ctx.strokeStyle = isDashing && !tease ? "#ffffff" : arcCol;
      ctx.stroke();
      ctx.globalAlpha = 1;

      // TEMPEST speed stacks (+1 per parry, kept all match): one wind streak per stack
      // trailing the blade, so the core's growing speed is visible on the weapon.
      const wind = f.id === "tempest" ? Math.min(4, f.tempestSpeedStacks || 0) : 0;
      if (wind > 0) {
        ctx.strokeStyle = lightBg ? "#3f6212" : "#ecfccb";
        ctx.lineWidth = 3;
        for (let k = 0; k < wind; k++) {
          const R = r + reach * (0.4 + 0.19 * k);
          const tail = 0.55 + 0.14 * k;
          ctx.globalAlpha = 0.9 - 0.1 * k;
          ctx.beginPath();
          ctx.arc(0, 0, R, -sweepDir * tail, -sweepDir * 0.1, sweepDir < 0);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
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
      // Pierce stacks (+8% per Cross Cleave, kept all match) redden the blade one step at a
      // time and grow a red glow along it. Quantised to 9 colours so the sprite cache stays small.
      const pierce = ghost ? 0 : Math.min(8, Math.round((f.pierceBonus || 0) / 0.08));
      const plain = !flash && !((f.overdriveTimer || 0) > 0);
      const bladeCol = pierce > 0 && plain ? CRIMSON_PIERCE_RAMP[pierce] : weaponCol;
      if (pierce > 0) {
        ctx.beginPath();
        ctx.moveTo(r + 6, 0);
        ctx.lineTo(r + reach + 2, 0);
        ctx.strokeStyle = "#ff1f2d";
        ctx.lineCap = "round";
        ctx.globalAlpha = 0.18 + 0.07 * pierce;
        ctx.lineWidth = 3 + 0.9 * pierce;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      const sp = getWeaponSprite("crimson", bladeCol, strokeCol, lightBg, ghost, true);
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
        ctx.fillStyle = bladeCol;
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
    } else if (f.id === "zenith") {
      // Drawn lance (no icon asset): the shaft follows weaponReach, which already carries the
      // Ascend level, and the head widens per level and turns gold at Lv MAX.
      const lv = f.zenLevel || 1;
      const isMax = lv >= ((f.kit && f.kit.levelMax) || 4);
      const baseX = r - 2;
      const tipX = r + reach;
      const headLen = 14 + lv * 2.5;
      const headW = 5 + lv * 1.1;
      const neckX = tipX - headLen;
      const edge = lightBg ? "#0f172a" : "#334155";
      ctx.lineCap = "round";
      if (!ghost) {
        ctx.beginPath();
        ctx.moveTo(baseX, 0);
        ctx.lineTo(neckX + 2, 0);
        ctx.strokeStyle = edge;
        ctx.lineWidth = 5.6;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(baseX, 0);
      ctx.lineTo(neckX + 2, 0);
      ctx.strokeStyle = weaponCol;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(neckX - 1, -headW * 0.8);
      ctx.lineTo(neckX - 1, headW * 0.8);
      ctx.strokeStyle = isMax && !ghost ? "#fbbf24" : weaponCol;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(neckX, 0);
      ctx.lineTo(neckX + headLen * 0.36, -headW);
      ctx.lineTo(tipX, 0);
      ctx.lineTo(neckX + headLen * 0.36, headW);
      ctx.closePath();
      ctx.fillStyle = flash ? "#ffffff" : isMax && !ghost ? "#fde68a" : weaponCol;
      ctx.fill();
      if (!ghost) {
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = edge;
        ctx.stroke();
      }
    } else if (f.id === "wildcard") {
      // Drawn playing card (no icon asset) along the weapon segment, with a suit pip; it
      // turns gold while a LOADED hit is waiting.
      const loaded = !ghost && f.wcLoaded;
      const x0 = r + 1;
      const len = Math.max(12, reach - 1);
      const hw = 9.5;
      rrPath(ctx, x0, -hw, len, hw * 2, 3.5);
      ctx.fillStyle = flash ? "#ffffff" : ghost ? col : loaded ? "#fde68a" : "#f8fafc";
      ctx.fill();
      if (!ghost) {
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = loaded ? "#f59e0b" : col;
        ctx.stroke();
        rrPath(ctx, x0 + 3.5, -hw + 3.5, len - 7, hw * 2 - 7, 2);
        ctx.lineWidth = 1;
        ctx.strokeStyle = lightBg ? "rgba(15, 23, 42, 0.35)" : "rgba(6, 78, 59, 0.35)";
        ctx.stroke();
        const cx = x0 + len * 0.55;
        ctx.beginPath();
        ctx.moveTo(cx - 6.5, 0);
        ctx.lineTo(cx, -4.6);
        ctx.lineTo(cx + 6.5, 0);
        ctx.lineTo(cx, 4.6);
        ctx.closePath();
        ctx.fillStyle = (opts.weaponIdx || 0) % 2 === 0 ? "#e11d48" : "#0f172a";
        ctx.fill();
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

  // ---------------------------------------------------------------------------
  // Core bodies: one silhouette per archetype that evolves with the phase stage
  // (Phase 1, Phase 2, awakened Phase 3). Purely visual: the collider is still the
  // circle of radius r; fins, rays, teeth and the void disk only decorate it.
  // ---------------------------------------------------------------------------
  const TAU = Math.PI * 2;
  const AEGIS_CREST = typeof Path2D !== "undefined" ? new Path2D("M12 3 5 6v6c0 4.5 3 7.8 7 9 4-1.2 7-4.5 7-9V6l-7-3Z") : null;

  function coreStage(f) {
    return Math.max(1, Math.min(3, f.phaseStage || 1));
  }

  function hexPath(ctx, R, rot = 0, begin = true) {
    if (begin) ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = rot + (k * Math.PI) / 3;
      if (k === 0) ctx.moveTo(Math.cos(a) * R, Math.sin(a) * R);
      else ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R);
    }
    ctx.closePath();
  }

  // Star outline: n points alternating between rOut and rIn.
  function starPath(ctx, n, rOut, rIn, rot = 0, begin = true) {
    if (begin) ctx.beginPath();
    for (let k = 0; k < n * 2; k++) {
      const a = rot + (k * Math.PI) / n;
      const rr = k % 2 === 0 ? rOut : rIn;
      if (k === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
  }

  // Turbine rim: n saw teeth that rise slowly and drop sharply (reads as spin).
  function sawRing(ctx, r, h, n, rot = 0) {
    const span = TAU / n;
    ctx.beginPath();
    for (let k = 0; k < n; k++) {
      const a0 = rot + k * span;
      const aTip = a0 + span * 0.78;
      const aDrop = a0 + span * 0.86;
      const am = a0 + span * 0.42;
      if (k === 0) ctx.moveTo(Math.cos(a0) * r, Math.sin(a0) * r);
      else ctx.lineTo(Math.cos(a0) * r, Math.sin(a0) * r);
      ctx.quadraticCurveTo(Math.cos(am) * (r + h * 0.3), Math.sin(am) * (r + h * 0.3), Math.cos(aTip) * (r + h), Math.sin(aTip) * (r + h));
      ctx.lineTo(Math.cos(aDrop) * r, Math.sin(aDrop) * r);
    }
    ctx.closePath();
  }

  // One CRIMSON cleaver fin along +x, its base hidden inside the body.
  function crimsonFin(ctx, r, tip) {
    ctx.beginPath();
    ctx.moveTo(r * 0.45, -r * 0.44);
    ctx.quadraticCurveTo(r * 1.02, -r * 0.46, tip, r * 0.08);
    ctx.quadraticCurveTo(r * 0.92, r * 0.06, r * 0.5, r * 0.32);
    ctx.closePath();
  }

  // Outer silhouette of a core (hit flash and afterimage ghosts).
  function traceCoreSilhouette(ctx, f, r) {
    const stage = coreStage(f);
    const spin = f.auraSpin || 0;
    if (f.id === "aegis") {
      hexPath(ctx, r * 1.12, -Math.PI / 2);
    } else if (f.id === "solar") {
      starPath(ctx, stage >= 3 ? 12 : 8, r + 3 + stage * 1.8, r * 0.97, spin * 0.22);
    } else if (f.id === "tempest") {
      sawRing(ctx, r, 3 + stage * 1.6, stage >= 3 ? 10 : 8, spin * 1.4);
    } else if (f.id === "crimson") {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      starPath(ctx, 4, r + 7 + stage * 3, r * 0.62, spin * 0.3 + Math.PI / 4, false);
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
    }
  }

  // Snappy kinetic compression on wall/body impacts (high stiffness, no rubber wobble).
  function coreSquash(f) {
    if (!f.squashAt) return null;
    const t = (performance.now() - f.squashAt) / 1000;
    if (t < 0 || t > 0.24) return null;
    const amt = (f.squashAmt || 0) * Math.exp(-t * 16) * Math.cos(t * 24);
    return Math.abs(amt) < 0.004 ? null : { ang: f.squashAng || 0, amt };
  }

  function bodyDisc(ctx, r, o) {
    ctx.beginPath();
    ctx.arc(0, 0, r + o.jit, 0, TAU);
    ctx.fillStyle = o.base;
    ctx.fill();
    ctx.lineWidth = o.rimW;
    ctx.strokeStyle = o.rimCol;
    ctx.stroke();
  }

  // AETHER, Limitless: a perfect sphere with an iris that keeps its eye on the
  // opponent; Six Eyes light up in Phase 2, the iris turns Hollow Purple in Phase 3.
  function bodyAether(ctx, f, r, o) {
    const awake = o.stage >= 3;
    bodyDisc(ctx, r, o);
    const ir = r * 0.74;
    const g = ctx.createRadialGradient(0, 0, r * 0.06, 0, 0, ir);
    g.addColorStop(0, "#f0f9ff");
    g.addColorStop(0.38, awake ? "#a855f7" : o.col);
    g.addColorStop(1, awake ? "#3b0764" : "#0c4a6e");
    ctx.beginPath();
    ctx.arc(0, 0, ir, 0, TAU);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.save();
    ctx.rotate(o.spin * 0.35);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.32)";
    ctx.lineWidth = Math.max(1, r * 0.04);
    ctx.beginPath();
    for (let k = 0; k < 12; k++) {
      const a = (k * TAU) / 12;
      ctx.moveTo(Math.cos(a) * ir * 0.45, Math.sin(a) * ir * 0.45);
      ctx.lineTo(Math.cos(a) * ir * 0.93, Math.sin(a) * ir * 0.93);
    }
    ctx.stroke();
    ctx.restore();
    if (o.stage >= 2) {
      ctx.save();
      ctx.rotate(-o.spin * 0.5);
      ctx.fillStyle = awake ? "#fda4af" : "#e0f2fe";
      for (let k = 0; k < 6; k++) {
        const a = (k * TAU) / 6;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * ir * 0.76, Math.sin(a) * ir * 0.76, r * 0.055, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
    const la = typeof f.lookAng === "number" ? f.lookAng : 0;
    const px = Math.cos(la) * r * 0.14;
    const py = Math.sin(la) * r * 0.14;
    ctx.beginPath();
    ctx.arc(px, py, r * 0.25, 0, TAU);
    ctx.fillStyle = "#020617";
    ctx.fill();
    ctx.lineWidth = Math.max(1.2, r * 0.055);
    ctx.strokeStyle = o.od ? "#fde047" : awake ? "#f0abfc" : "#bae6fd";
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px - r * 0.08, py - r * 0.09, r * 0.075, 0, TAU);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
  }

  // CRIMSON, Cleave: four cleaver fins in an X (longer each phase) and a blood-red
  // core cut by a double slash that burns white in Phase 3.
  function bodyCrimson(ctx, f, r, o) {
    const tip = r + 7 + o.stage * 3;
    const rot = o.spin * 0.3 + Math.PI / 4;
    ctx.save();
    ctx.rotate(rot);
    for (let k = 0; k < 4; k++) {
      ctx.save();
      ctx.rotate((k * Math.PI) / 2);
      crimsonFin(ctx, r, tip);
      ctx.fillStyle = o.stage >= 3 ? o.sec : o.col;
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#0f172a";
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    bodyDisc(ctx, r, o);
    const g = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 0.7);
    g.addColorStop(0, o.stage >= 3 ? "#fff1f2" : o.sec);
    g.addColorStop(0.45, o.col);
    g.addColorStop(1, "#4c0519");
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.68, 0, TAU);
    ctx.fillStyle = g;
    ctx.fill();
    const hw = r * (o.stage >= 3 ? 0.15 : 0.11);
    ctx.save();
    ctx.rotate(rot);
    for (let k = 0; k < 2; k++) {
      if (k) ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(-r * 0.6, 0);
      ctx.quadraticCurveTo(0, -hw * 2, r * 0.6, 0);
      ctx.quadraticCurveTo(0, hw * 2, -r * 0.6, 0);
      ctx.closePath();
      ctx.fillStyle = o.od ? "#fde047" : "#ffffff";
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = o.col;
      ctx.stroke();
    }
    ctx.restore();
  }

  // TEMPEST, Gale: a turbine whose saw-tooth rim and inner vortex spin with the wind
  // (mirrored for a reverse spin); a fourth arm and more teeth in Phase 3.
  function bodyTempest(ctx, f, r, o) {
    const dir = (f.spinDir || 1) < 0 ? -1 : 1;
    ctx.save();
    ctx.scale(1, dir);
    sawRing(ctx, r + o.jit, 3 + o.stage * 1.6, o.stage >= 3 ? 10 : 8, o.spin * 1.4);
    ctx.fillStyle = o.base;
    ctx.fill();
    ctx.lineWidth = o.rimW;
    ctx.lineJoin = "round";
    ctx.strokeStyle = o.rimCol;
    ctx.stroke();
    const arms = o.stage >= 3 ? 4 : 3;
    ctx.rotate(o.spin * 2.4);
    ctx.lineCap = "round";
    for (let k = 0; k < arms; k++) {
      const a0 = (k * TAU) / arms;
      ctx.beginPath();
      for (let s = 0; s <= 8; s++) {
        const t = s / 8;
        const rad = r * (0.14 + 0.6 * t);
        const ang = a0 + t * 2.1;
        if (s === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      ctx.lineWidth = r * 0.17;
      ctx.strokeStyle = o.col;
      ctx.stroke();
      ctx.lineWidth = r * 0.06;
      ctx.strokeStyle = o.stage >= 3 ? o.sec : "rgba(255, 255, 255, 0.8)";
      ctx.stroke();
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.17, 0, TAU);
    ctx.fillStyle = o.od ? "#fde047" : "#ffffff";
    ctx.fill();
  }

  // ABYSS accretion disk, drawn in two halves around the body for depth.
  function abyssDisk(ctx, r, o, front) {
    const rx = r * (1.34 + 0.07 * o.stage);
    const ry = r * 0.34;
    ctx.save();
    ctx.rotate(-0.35 + Math.sin(o.spin * 0.25) * 0.12);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, front ? 0 : Math.PI, front ? Math.PI : TAU);
    ctx.lineCap = "round";
    ctx.lineWidth = r * 0.2;
    ctx.strokeStyle = o.col;
    ctx.globalAlpha = front ? 0.9 : 0.5;
    ctx.stroke();
    ctx.lineWidth = r * 0.07;
    ctx.strokeStyle = o.stage >= 3 ? "#fdf4ff" : o.sec;
    ctx.globalAlpha = front ? 1 : 0.65;
    ctx.stroke();
    ctx.restore();
  }

  // ABYSS, Void: a black hole with a photon ring and a tilted accretion disk that
  // widens each phase and burns pale pink in Phase 3.
  function bodyAbyss(ctx, f, r, o) {
    abyssDisk(ctx, r, o, false);
    bodyDisc(ctx, r, { ...o, base: o.lightBg ? "#1e1b4b" : "#05020e" });
    const g = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 0.95);
    g.addColorStop(0, "rgba(0, 0, 0, 0)");
    g.addColorStop(0.72, `rgba(${o.rgb}, 0.45)`);
    g.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.95, 0, TAU);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.save();
    ctx.rotate(-o.spin * 0.8);
    ctx.setLineDash([r * 0.26, r * 0.17]);
    ctx.lineWidth = Math.max(1.2, r * 0.05);
    ctx.strokeStyle = "rgba(232, 121, 249, 0.65)";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, TAU);
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.5, 0, TAU);
    ctx.lineWidth = Math.max(1.5, r * 0.07);
    ctx.strokeStyle = o.od ? "#fde047" : o.sec;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.32, 0, TAU);
    ctx.fillStyle = "#000000";
    ctx.fill();
    abyssDisk(ctx, r, o, true);
  }

  // SOLAR, Thermal: a sun whose corona flares longer as the heat builds and gains
  // four more rays in Phase 3; the core grows white-hot with the heat.
  function bodySolar(ctx, f, r, o) {
    const heat = Math.min(1, (f.condCount || 0) / 6);
    ctx.save();
    ctx.rotate(o.spin * 0.22);
    starPath(ctx, o.stage >= 3 ? 12 : 8, r + 3 + o.stage * 1.8 + heat * 4, r * 0.9);
    ctx.fillStyle = o.stage >= 3 || heat > 0.66 ? "#fde047" : o.sec;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = o.stroke;
    ctx.stroke();
    ctx.restore();
    const g = ctx.createRadialGradient(-r * 0.22, -r * 0.24, r * 0.05, 0, 0, r);
    g.addColorStop(0, "#fffbeb");
    g.addColorStop(0.35, "#fde047");
    g.addColorStop(0.72, o.col);
    g.addColorStop(1, "#9a3412");
    ctx.beginPath();
    ctx.arc(0, 0, r + o.jit, 0, TAU);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = o.rimW * 0.8;
    ctx.strokeStyle = o.rimCol;
    ctx.stroke();
    ctx.save();
    ctx.rotate(-o.spin * 0.6);
    ctx.setLineDash([r * 0.3, r * 0.2]);
    ctx.lineWidth = Math.max(1.4, r * 0.07);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.6)";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0, TAU);
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(0, 0, r * (0.2 + 0.06 * heat + (o.stage >= 3 ? 0.05 : 0)), 0, TAU);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
  }

  // AEGIS, Bastion: a heavy hexagonal plate with rivets and a shield crest; seams
  // split the plate in Phase 2, a second plate turned 30 degrees joins in Phase 3.
  // The crest turns gold when the Bastion Nova is almost charged.
  function bodyAegis(ctx, f, r, o) {
    const R = (r + o.jit) * 1.12;
    const rot = -Math.PI / 2;
    if (o.stage >= 3) {
      ctx.save();
      ctx.rotate(o.spin * 0.15);
      hexPath(ctx, R * 1.04, rot + Math.PI / 6);
      ctx.fillStyle = o.sec;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = o.stroke;
      ctx.stroke();
      ctx.restore();
    }
    hexPath(ctx, R, rot);
    ctx.fillStyle = o.base;
    ctx.fill();
    ctx.lineWidth = o.rimW + 0.4;
    ctx.lineJoin = "round";
    ctx.strokeStyle = o.rimCol;
    ctx.stroke();
    const g = ctx.createLinearGradient(0, -r * 0.7, 0, r * 0.7);
    g.addColorStop(0, o.sec);
    g.addColorStop(0.5, o.col);
    g.addColorStop(1, "#9a3412");
    hexPath(ctx, r * 0.7, rot);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = o.stroke;
    ctx.globalAlpha = 0.7;
    ctx.stroke();
    ctx.globalAlpha = 1;
    if (o.stage >= 2) {
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = rot + (k * Math.PI) / 3;
        ctx.moveTo(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7);
        ctx.lineTo(Math.cos(a) * R * 0.96, Math.sin(a) * R * 0.96);
      }
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = o.col;
      ctx.stroke();
    }
    ctx.fillStyle = o.lightBg ? "#0f172a" : "#e2e8f0";
    for (let k = 0; k < 6; k++) {
      const a = rot + Math.PI / 6 + (k * Math.PI) / 3;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * R * 0.8, Math.sin(a) * R * 0.8, Math.max(1.2, r * 0.06), 0, TAU);
      ctx.fill();
    }
    if (AEGIS_CREST) {
      const charged = Math.min(1, (f.condCount || 0) / 38) > 0.65;
      const s = r * 0.043;
      ctx.save();
      ctx.scale(s, s);
      ctx.translate(-12, -12);
      ctx.fillStyle = o.od || charged ? "#fde047" : o.lightBg ? "#ffffff" : "#0f172a";
      ctx.fill(AEGIS_CREST);
      ctx.lineWidth = 1.6 / s;
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#ffffff";
      ctx.stroke(AEGIS_CREST);
      ctx.restore();
    }
  }

  // The previous generic body, kept for any core without a design of its own.
  function bodyGeneric(ctx, f, r, o) {
    bodyDisc(ctx, r, o);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.64, 0, TAU);
    ctx.fillStyle = o.col;
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = o.stroke;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.24, 0, TAU);
    ctx.fillStyle = o.od ? "#fde047" : "#ffffff";
    ctx.fill();
  }

  // ZENITH, Ascension: a four-point star that grows with the Ascend level and turns
  // gold at Lv MAX.
  function bodyZenith(ctx, f, r, o) {
    bodyDisc(ctx, r, o);
    const lv = f.zenLevel || 1;
    const isMax = lv >= ((f.kit && f.kit.levelMax) || 4);
    const rOut = r * (0.42 + 0.1 * lv);
    starPath(ctx, 4, rOut, rOut * 0.34, -Math.PI / 2);
    ctx.fillStyle = isMax ? "#fde68a" : o.col;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.lineJoin = "round";
    ctx.strokeStyle = o.lightBg ? o.stroke : o.sec;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.15, 0, TAU);
    ctx.fillStyle = o.od ? "#fde047" : "#ffffff";
    ctx.fill();
  }

  // Rounded-rectangle path (arcTo, so it does not depend on ctx.roundRect).
  function rrPath(ctx, x, y, w, h, rad) {
    const q = Math.min(rad, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + q, y);
    ctx.arcTo(x + w, y, x + w, y + h, q);
    ctx.arcTo(x + w, y + h, x, y + h, q);
    ctx.arcTo(x, y + h, x, y, q);
    ctx.arcTo(x, y, x + w, y, q);
    ctx.closePath();
  }

  const DIE_PIPS = {
    1: [[0, 0]],
    2: [[-1, -1], [1, 1]],
    3: [[-1, -1], [0, 0], [1, 1]],
    4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
    5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
    6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
  };

  // A die face of side s centred on (x, y); used by WILDCARD's core and its roll pop-up.
  function drawDie(ctx, x, y, s, face, o = {}) {
    ctx.save();
    ctx.translate(x, y);
    if (o.rot) ctx.rotate(o.rot);
    rrPath(ctx, -s / 2, -s / 2, s, s, s * 0.22);
    ctx.fillStyle = o.fill || "#f8fafc";
    ctx.fill();
    ctx.lineWidth = o.lw || 2;
    ctx.strokeStyle = o.stroke || "#0f172a";
    ctx.stroke();
    const u = s * 0.27;
    ctx.fillStyle = o.pip || "#0f172a";
    for (const [px, py] of DIE_PIPS[face] || DIE_PIPS[6]) {
      ctx.beginPath();
      ctx.arc(px * u, py * u, s * (face === 1 ? 0.14 : 0.09), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  // WILDCARD, Fortune: the core is a die that shows its last roll and turns gold while a
  // LOADED hit is waiting.
  function bodyWildcard(ctx, f, r, o) {
    bodyDisc(ctx, r, o);
    const loaded = Boolean(f.wcLoaded);
    drawDie(ctx, 0, 0, r * 1.05, f.wcFace || 6, {
      fill: loaded ? "#fde68a" : o.col,
      stroke: o.lightBg ? o.stroke : loaded ? "#f59e0b" : o.sec,
      pip: loaded ? "#0f172a" : "#ffffff",
      lw: 1.6,
    });
  }

  const CORE_BODIES = { aether: bodyAether, crimson: bodyCrimson, tempest: bodyTempest, abyss: bodyAbyss, solar: bodySolar, aegis: bodyAegis, zenith: bodyZenith, wildcard: bodyWildcard };

  function drawCoreBody(ctx, f, r, o) {
    if (o.flash) {
      // Hit flash: the whole silhouette pops white for a frame or two.
      traceCoreSilhouette(ctx, f, r + o.jit);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.lineJoin = "round";
      ctx.strokeStyle = o.lightBg ? "#0f172a" : f.color;
      ctx.stroke();
      return;
    }
    (CORE_BODIES[f.id] || bodyGeneric)(ctx, f, r, o);

    // Battle damage: glowing cracks from Phase 2, brighter in Phase 3.
    if (o.stage >= 2) {
      const seedOff = f.slot === 1 ? 1.95 : 0.35;
      ctx.save();
      ctx.strokeStyle = f.id === "solar" ? "#7c2d12" : o.stage >= 3 ? "#fef08a" : "#ffffff";
      ctx.globalAlpha = o.stage >= 3 ? 0.85 : 0.6;
      ctx.lineWidth = o.stage >= 3 ? 1.9 : 1.4;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (let c = 0; c < (o.stage >= 3 ? 3 : 2); c++) {
        const ca = seedOff + c * 2.08;
        ctx.moveTo(Math.cos(ca) * r * 0.3, Math.sin(ca) * r * 0.3);
        ctx.lineTo(Math.cos(ca + 0.16) * r * 0.58, Math.sin(ca + 0.16) * r * 0.58);
        ctx.lineTo(Math.cos(ca - 0.12) * r * 0.9, Math.sin(ca - 0.12) * r * 0.9);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Last legs: the silhouette's edge flickers red.
    if (o.crit) {
      traceCoreSilhouette(ctx, f, r + o.jit);
      ctx.lineWidth = 2.4;
      ctx.lineJoin = "round";
      ctx.strokeStyle = `rgba(239, 68, 68, ${(0.35 + 0.35 * Math.sin(o.now * 0.05)).toFixed(3)})`;
      ctx.stroke();
    }

    // A small specular glint sells the volume of the round cores.
    if (f.id === "tempest" || f.id === "aegis") return;
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = Math.max(1.4, r * 0.08);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.8, Math.PI * 1.12, Math.PI * 1.36);
    ctx.stroke();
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

    traceCoreSilhouette(ctx, ag, ag.radius * 0.94);
    ctx.fillStyle = ag.color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = strokeCol;
    ctx.globalAlpha *= 0.65;
    ctx.stroke();
    ctx.restore();
  }

  // `deco` (optional, from the engine's core indicator layer): `noChargeHalo` drops the
  // dashed overcharge halo while a CLASH READY ring takes its place, and `arcCol` recolours
  // the weapons' motion arc (red when the next parry fires Black Flash).
  function drawCoreFighter(ctx, f, lightBg = false, deco = null) {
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
    if (isAwake || (f.overcharged && !(deco && deco.noChargeHalo))) {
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
      drawFighterWeapon(ctx, f, angles[w], { strokeCol, col, lightBg, weaponIdx: w, arcCol: deco ? deco.arcCol : null });
    }

    // Core body: one silhouette per archetype that evolves with the phase stage.
    // Squash from wall and body impacts bends only the body; the weapons keep orbiting.
    const sq = coreSquash(f);
    ctx.save();
    if (sq) {
      ctx.rotate(sq.ang);
      ctx.scale(1 - sq.amt, 1 + sq.amt * 0.7);
      ctx.rotate(-sq.ang);
    }
    drawCoreBody(ctx, f, r, {
      col,
      sec: (f.kit && f.kit.secondary) || f.color,
      rgb: Array.isArray(f.rgb) ? f.rgb.join(",") : "148,163,184",
      base: lightBg ? "#ffffff" : "#0f172a",
      stroke: strokeCol,
      rimCol: f.relic && f.relic.kind === "giant_blade" ? "#fde047" : col,
      rimW: isCritHp ? 3.6 : 3.2,
      jit: isCritHp ? Math.sin(now * 0.085) * 0.9 : 0,
      stage: coreStage(f),
      spin: f.auraSpin || 0,
      flash: f.flashTimer > 0,
      od: f.overdriveTimer > 0,
      crit: f.phasesLeft === 1 && f.hp < f.maxHp * 0.35,
      now,
      lightBg,
    });
    ctx.restore();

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

  // Drift Phonk (F minor, 32 sixteenth-note steps)
  const PHONK_COWBELL = [
    349.23, 0, 349.23, 0, 415.30, 0, 349.23, 0, 523.25, 0, 554.37, 0, 523.25, 0, 415.30, 0,
    554.37, 0, 554.37, 0, 523.25, 0, 415.30, 0, 415.30, 0, 392.00, 0, 349.23, 0, 523.25, 0,
  ];
  const PHONK_BASS = [43.65, 51.91, 69.30, 65.41]; // F1, G#1, C#2, C2
  const PHONK_KICK = new Set([0, 3, 6, 10, 16, 19, 22, 26, 29]);
  const PHONK_ROLL = new Set([13, 14, 15, 29, 30, 31]);

  function makeDriveCurve(amount = 14) {
    const n = 256;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = Math.tanh(x * amount);
    }
    return curve;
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
      this.bgmEnabled = false; // Phonk BGM toggle (Mods > Phonk BGM; auto-enabled on ♪ Load Track)
      this.bgmSource = "synth"; // "synth" | "custom"
      this.bgmGain = null;
      this.bgmDuckGain = null;
      this.bgmFilter = null;
      this.bgmDrive = null;
      this.bgmNoiseBuf = null;
      this.bgmStep = 0;
      this.bgmNextTime = 0;
      this.bgmActiveStage = 0;
      this.customBgm = null; // { buffer, name, offset, startedAt, src }
      this.enabled = true;
      this.announcer = true; // announcer voice lines (Mods > Announcer)
      this.voiceUntil = 0; // audio-clock time the current announcer line ends
      this.bed = null; // tension drone nodes while it plays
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

        this.bgmFilter = typeof this.ctx.createBiquadFilter === "function" ? this.ctx.createBiquadFilter() : null;
        this.bgmDuckGain = this.ctx.createGain();
        this.bgmDuckGain.gain.value = 1.0;
        this.bgmGain = this.ctx.createGain();
        this.bgmGain.gain.value = 0.44;
        if (this.bgmFilter) {
          this.bgmFilter.type = "lowpass";
          this.bgmFilter.frequency.value = 18000;
          this.bgmFilter.Q.value = 0.85;
          this.bgmFilter.connect(this.bgmDuckGain);
        }
        this.bgmDuckGain.connect(this.bgmGain);
        this.bgmGain.connect(this.master);

        if (typeof this.ctx.createWaveShaper === "function") {
          this.bgmDrive = this.ctx.createWaveShaper();
          this.bgmDrive.curve = makeDriveCurve(12);
          this.bgmDrive.oversample = "2x";
          this.bgmDrive.connect(this.bgmFilter || this.bgmDuckGain);
        }
        const nLen = Math.round(this.ctx.sampleRate * 0.25);
        this.bgmNoiseBuf = this.ctx.createBuffer(1, nLen, this.ctx.sampleRate);
        const nData = this.bgmNoiseBuf.getChannelData(0);
        for (let i = 0; i < nLen; i++) nData[i] = Math.random() * 2 - 1;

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

    duckBgm(dur = 0.16, level = 0.36) {
      if (!this.ctx || !this.bgmDuckGain) return;
      const now = this.ctx.currentTime;
      this.bgmDuckGain.gain.cancelScheduledValues(now);
      this.bgmDuckGain.gain.setValueAtTime(Math.max(0.05, this.bgmDuckGain.gain.value), now);
      this.bgmDuckGain.gain.linearRampToValueAtTime(level, now + 0.018);
      this.bgmDuckGain.gain.setValueAtTime(level, now + dur);
      this.bgmDuckGain.gain.linearRampToValueAtTime(1.0, now + dur + 0.14);
    }

    isBgmPlaying() {
      return Boolean(this.enabled && this.bgmEnabled && this.bgmActiveStage > 0);
    }

    async loadCustomBgm(arrayBuffer, name) {
      const ctx = this.ensure(true);
      if (!ctx || !arrayBuffer) return false;
      try {
        const buf = await ctx.decodeAudioData(arrayBuffer.slice(0));
        this.stopCustomSource(true);
        this.customBgm = { buffer: buf, name: String(name || "Custom Track"), offset: 0, startedAt: 0, src: null };
        this.bgmSource = "custom";
        this.bgmEnabled = true;
        return true;
      } catch {
        return false;
      }
    }

    clearCustomBgm() {
      this.stopCustomSource(true);
      this.bgmSource = "synth";
      // Drop the decoded track too (a 3-minute song is ~70 MB of PCM); the UI treats it
      // as gone, so nothing can reuse it.
      this.customBgm = null;
    }

    stopCustomSource(resetOffset = false) {
      const cb = this.customBgm;
      if (!cb) return;
      if (cb.src) {
        if (!resetOffset && this.ctx && cb.buffer && cb.buffer.duration > 0) {
          cb.offset = (cb.offset + Math.max(0, this.ctx.currentTime - cb.startedAt)) % cb.buffer.duration;
        }
        try {
          cb.src.stop();
        } catch {}
        try {
          cb.src.disconnect();
        } catch {}
        cb.src = null;
      }
      if (resetOffset) cb.offset = 0;
    }

    resetBgm() {
      this.bgmStep = 0;
      this.bgmNextTime = 0;
      this.bgmActiveStage = 0;
      if (this.ctx && this.bgmGain) {
        const t = this.ctx.currentTime;
        this.bgmGain.gain.cancelScheduledValues(t);
        this.bgmGain.gain.setValueAtTime(this.bgmSource === "custom" ? 0.46 : 0.44, t);
      }
      if (this.ctx && this.bgmDuckGain) {
        this.bgmDuckGain.gain.cancelScheduledValues(this.ctx.currentTime);
        this.bgmDuckGain.gain.setValueAtTime(1.0, this.ctx.currentTime);
      }
      this.stopCustomSource(true);
    }

    stopBgm(hard = false) {
      this.bgmActiveStage = 0;
      this.bgmNextTime = 0;
      if (hard && this.ctx && this.bgmGain) {
        const t = this.ctx.currentTime;
        this.bgmGain.gain.cancelScheduledValues(t);
        this.bgmGain.gain.setValueAtTime(Math.max(0.0001, this.bgmGain.gain.value), t);
        this.bgmGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
      }
      this.stopCustomSource(hard);
    }

    schedulePhonkStep(t0, step, stage) {
      const ctx = this.ctx;
      const cleanBus = this.bgmFilter || this.bgmDuckGain;
      const gritBus = this.bgmDrive || cleanBus;
      if (!ctx || !cleanBus) return;
      const isIntro = stage === 1;
      const isClimax = stage >= 3;

      // 1. Gritty 808 Sub-Bass + Kick
      const kickHit = isIntro ? (step % 16 === 0) : PHONK_KICK.has(step);
      if (kickHit) {
        const kOsc = ctx.createOscillator();
        const kGain = ctx.createGain();
        kOsc.type = "sine";
        kOsc.frequency.setValueAtTime(isIntro ? 95 : 138, t0);
        kOsc.frequency.exponentialRampToValueAtTime(42, t0 + 0.065);
        kGain.gain.setValueAtTime(0.001, t0);
        kGain.gain.linearRampToValueAtTime(isIntro ? 0.34 : 0.62, t0 + 0.005);
        kGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
        kOsc.connect(kGain);
        kGain.connect(cleanBus);
        kOsc.start(t0);
        kOsc.stop(t0 + 0.15);

        const bassFreq = PHONK_BASS[Math.floor(step / 8) % PHONK_BASS.length];
        const bOsc = ctx.createOscillator();
        const bLp = ctx.createBiquadFilter ? ctx.createBiquadFilter() : null;
        const bGain = ctx.createGain();
        bOsc.type = "triangle";
        bOsc.frequency.setValueAtTime(bassFreq * 1.4, t0);
        bOsc.frequency.exponentialRampToValueAtTime(bassFreq, t0 + 0.04);
        bGain.gain.setValueAtTime(0.001, t0);
        bGain.gain.linearRampToValueAtTime(isIntro ? 0.20 : 0.34, t0 + 0.01);
        bGain.gain.exponentialRampToValueAtTime(0.001, t0 + (isIntro ? 0.24 : 0.32));
        if (bLp) {
          bLp.type = "lowpass";
          bLp.frequency.value = isIntro ? 180 : 280;
          bOsc.connect(bLp);
          bLp.connect(bGain);
        } else {
          bOsc.connect(bGain);
        }
        bGain.connect(gritBus);
        bOsc.start(t0);
        bOsc.stop(t0 + 0.34);
      }

      // 2. Half-Time Trap Snare on beats 2 & 4 (steps 8, 24)
      if (!isIntro && (step === 8 || step === 24 || (isClimax && step === 30))) {
        const sAmp = step === 30 ? 0.14 : 0.34;
        if (this.bgmNoiseBuf) {
          const nSrc = ctx.createBufferSource();
          nSrc.buffer = this.bgmNoiseBuf;
          const bp = ctx.createBiquadFilter ? ctx.createBiquadFilter() : null;
          const sGain = ctx.createGain();
          sGain.gain.setValueAtTime(0.001, t0);
          sGain.gain.linearRampToValueAtTime(sAmp, t0 + 0.004);
          sGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.13);
          if (bp) {
            bp.type = "bandpass";
            bp.frequency.value = 1850;
            bp.Q.value = 0.9;
            nSrc.connect(bp);
            bp.connect(sGain);
          } else {
            nSrc.connect(sGain);
          }
          sGain.connect(cleanBus);
          nSrc.start(t0);
          nSrc.stop(t0 + 0.14);
        }
        const tOsc = ctx.createOscillator();
        const tGain = ctx.createGain();
        tOsc.type = "triangle";
        tOsc.frequency.setValueAtTime(210, t0);
        tOsc.frequency.exponentialRampToValueAtTime(115, t0 + 0.05);
        tGain.gain.setValueAtTime(0.001, t0);
        tGain.gain.linearRampToValueAtTime(sAmp * 0.7, t0 + 0.003);
        tGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.07);
        tOsc.connect(tGain);
        tGain.connect(cleanBus);
        tOsc.start(t0);
        tOsc.stop(t0 + 0.08);
      }

      // 3. Crisp Trap Hi-Hats + Climax 32nd Rolls
      const hatHit = isIntro ? (step % 4 === 0) : (step % 2 === 0 || PHONK_ROLL.has(step) || (isClimax && step > 24));
      if (hatHit && this.bgmNoiseBuf) {
        const spawnHat = (ht, vol, dur) => {
          const hSrc = ctx.createBufferSource();
          hSrc.buffer = this.bgmNoiseBuf;
          const hp = ctx.createBiquadFilter ? ctx.createBiquadFilter() : null;
          const hGain = ctx.createGain();
          hGain.gain.setValueAtTime(0.001, ht);
          hGain.gain.linearRampToValueAtTime(vol, ht + 0.002);
          hGain.gain.exponentialRampToValueAtTime(0.001, ht + dur);
          if (hp) {
            hp.type = "highpass";
            hp.frequency.value = 7600;
            hSrc.connect(hp);
            hp.connect(hGain);
          } else {
            hSrc.connect(hGain);
          }
          hGain.connect(cleanBus);
          hSrc.start(ht);
          hSrc.stop(ht + dur + 0.01);
        };
        const roll = PHONK_ROLL.has(step);
        spawnHat(t0, isIntro ? 0.04 : roll ? 0.09 : 0.12, roll ? 0.032 : 0.048);
        if (isClimax && (step === 14 || step === 30)) {
          spawnHat(t0 + 0.052, 0.075, 0.03);
        }
      }

      // 4. Classic Memphis 808 Cowbell Melody (dual detuned square @ 1 : 1.482)
      const note = PHONK_COWBELL[step];
      if (note > 0 && (!isIntro || step % 4 === 0)) {
        const playCowbell = (freq, vol) => {
          const o1 = ctx.createOscillator();
          const o2 = ctx.createOscillator();
          const bp = ctx.createBiquadFilter ? ctx.createBiquadFilter() : null;
          const cGain = ctx.createGain();
          o1.type = "square";
          o2.type = "square";
          o1.frequency.setValueAtTime(freq, t0);
          o2.frequency.setValueAtTime(freq * 1.482, t0);
          cGain.gain.setValueAtTime(0.001, t0);
          cGain.gain.linearRampToValueAtTime(vol, t0 + 0.004);
          cGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.145);
          if (bp) {
            bp.type = "bandpass";
            bp.frequency.value = freq * 1.85;
            bp.Q.value = 2.4;
            o1.connect(bp);
            o2.connect(bp);
            bp.connect(cGain);
          } else {
            o1.connect(cGain);
            o2.connect(cGain);
          }
          cGain.connect(gritBus);
          o1.start(t0);
          o2.start(t0);
          o1.stop(t0 + 0.16);
          o2.stop(t0 + 0.16);
        };
        playCowbell(note, isIntro ? 0.10 : 0.17);
        if (isClimax && step % 8 === 0) {
          playCowbell(note * 2, 0.065);
        }
      }
    }

    stepBgm(stage = 0) {
      if (!this.enabled || !this.bgmEnabled || stage <= 0) {
        if (this.bgmActiveStage > 0) this.stopBgm(false);
        return;
      }
      const ctx = this.ctx;
      if (!ctx || !this.bgmGain || ctx.state !== "running") return;

      const t = ctx.currentTime;
      const isCustom = this.bgmSource === "custom" && this.customBgm && this.customBgm.buffer;
      const targetGain = isCustom ? 0.46 : 0.44;
      this.bgmGain.gain.setTargetAtTime(targetGain, t, 0.04);
      if (this.bgmFilter) {
        this.bgmFilter.frequency.setTargetAtTime(stage === 1 ? 760 : 18000, t, stage === 1 ? 0.08 : 0.035);
      }

      this.bgmActiveStage = stage;
      if (isCustom) {
        const cb = this.customBgm;
        if (!cb.src) {
          const src = ctx.createBufferSource();
          src.buffer = cb.buffer;
          src.loop = true;
          src.connect(this.bgmFilter || this.bgmDuckGain);
          const off = cb.buffer.duration > 0 ? cb.offset % cb.buffer.duration : 0;
          cb.startedAt = t;
          cb.src = src;
          src.start(t, off);
        }
        return;
      }

      // Lookahead scheduler. The window has to be longer than one 16th step (104-110 ms
      // at 136-144 BPM) plus a frame hitch: at 85 ms any stall made the next step start
      // late and sound cut off.
      this.stopCustomSource(false);
      const bpm = stage >= 3 ? 144 : 136;
      const stepDur = 60 / (bpm * 4);
      if (!this.bgmNextTime || this.bgmNextTime < t - 0.12) {
        this.bgmNextTime = t + 0.015;
      }
      while (this.bgmNextTime < t + 0.2) {
        this.schedulePhonkStep(this.bgmNextTime, this.bgmStep, stage);
        this.bgmNextTime += stepDur;
        this.bgmStep = (this.bgmStep + 1) % 32;
      }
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

    // `rise` is the pitch step per parry of a streak; the open-play parry passes a steeper
    // one so each parry of a streak is audibly higher than the last.
    playParry(streak = 1, rise = 0.055) {
      if (!this.allow("parry", 42)) return;
      const pitch = 0.96 + Math.min(8, streak) * rise;
      const ok = this.sfx("parry", { rate: pitch, jitter: 0.06, vol: 0.44, maxDur: 0.42 });
      this.sfx("slice", { rate: pitch * 1.08, jitter: 0.08, vol: 0.24 });
      if (!ok) {
        const mul = 1 + Math.min(8, streak) * rise * 1.6;
        this.tone(720 * mul, 1340 * mul, 0.09, "triangle", 0.16);
        this.tone(1180 * mul, 1950 * mul, 0.07, "sine", 0.1, 0.02);
      }
    }

    // CLOSE CALL: a blade whips past a core without touching it. A fast air whoosh panned
    // to the dodging core's side plus a thin high whistle; quieter than any hit.
    playCloseCall(pan = 0) {
      if (!this.allow("closeCall", 400)) return;
      const ctx = this.ensure();
      if (!ctx || !this.master || ctx.state !== "running") return;
      let dest = this.master;
      if (typeof ctx.createStereoPanner === "function") {
        const p = ctx.createStereoPanner();
        p.pan.value = Math.max(-1, Math.min(1, pan));
        p.connect(this.master);
        dest = p;
      }
      if (!this.sfx("swish", { rate: 1.3, jitter: 0.05, vol: 0.3, pan }) && window.SfxBank) {
        window.SfxBank.playNoiseWhoosh(ctx, dest, 0.26, 3000, 500, 0.12);
      }
      const t0 = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(2400, t0);
      osc.frequency.exponentialRampToValueAtTime(1500, t0 + 0.18);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.045, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.2);
      osc.connect(g);
      g.connect(dest);
      osc.start(t0);
      osc.stop(t0 + 0.22);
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
      // Rubble rattling off the wall, just behind the hit.
      this.sfx("crunch", { rate: 1.32, jitter: 0.08, vol: 0.26, maxDur: 0.4, delay: 0.035 });
      this.tone(110, 34, 0.22, "triangle", ok ? 0.10 : 0.22);
    }

    // Two cores bumping bodies (0..1 by closing speed): a dull thud, louder when hard.
    playBodyBump(power = 0.5) {
      if (power < 0.25 || !this.allow("bodyBump", 110)) return;
      if (!this.sfx("hitMed", { rate: 0.74, jitter: 0.06, vol: 0.14 + 0.24 * power })) {
        this.tone(150, 60, 0.09, "triangle", 0.05 + 0.06 * power);
      }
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
      this.duckBgm(0.18, 0.28);
      const ok = this.sfx("subDrop", { rate: 0.96, vol: 0.62, maxDur: 0.65 });
      this.sfx("crunch", { rate: 1.05, vol: 0.46 });
      this.sfx("punch", { rate: 0.78, vol: 0.5 });
      this.tone(120, 32, 0.26, "sawtooth", ok ? 0.12 : 0.26);
      this.tone(880, 190, 0.16, "square", ok ? 0.07 : 0.14, 0.01);
    }

    // A phase is a shell of the core breaking: crunch + real glass on top.
    playPhaseBreak() {
      this.duckBgm(0.16, 0.34);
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
      this.duckBgm(0.20, 0.32);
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
      this.duckBgm(0.14, 0.40);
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
      this.stopBgm(true);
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
      this.duckBgm(Math.min(1.2, dur), 0.38);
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

    // Reels HUD: the lead changed hands (a swish toward the new leader, two rising notes)
    // or a core that was far behind took it back (a low drop and three rising notes).
    playLeadChange(comeback = false, pan = 0) {
      if (!this.allow("lead", 900)) return;
      this.sfx("swish", { vol: 0.34, rate: 1.08, pan });
      if (comeback) this.sfx("subDrop", { vol: 0.32, rate: 1.2, maxDur: 0.45 });
      const notes = comeback ? [523.25, 659.25, 880] : [659.25, 987.77];
      notes.forEach((f, i) => this.tone(f, f * 1.01, 0.18, "triangle", 0.09, 0.05 + i * 0.075));
    }

    playSuccess() {
      if (!this.sfx("success", { vol: 0.4 })) {
        this.tone(523, 1046, 0.18, "triangle", 0.1);
      }
    }

    playUpNext() {
      this.sfx("jingleNext", { vol: 0.46 });
    }

    // Heartbeat for a core on its last legs. It replaces the Pulse rhythm (same toggle)
    // and goes through the pulse bus, so announcer lines duck it. A low "lub" and a
    // softer "dub": the sine body is felt on headphones, the triangle an octave up
    // keeps it audible on phone speakers, which cannot play 60 Hz.
    playHeartbeat(strength = 0.5) {
      if (!this.enabled || !this.pulseEnabled || this.isBgmPlaying()) return;
      const ctx = this.ensure();
      if (!ctx || !this.pulseGain || ctx.state !== "running") return;
      const s = Math.max(0, Math.min(1, strength));
      const vol = 0.6 + 0.35 * s;
      const thump = (t0, v, f0) => {
        const body = ctx.createOscillator();
        const bodyGain = ctx.createGain();
        body.type = "sine";
        body.frequency.setValueAtTime(f0, t0);
        body.frequency.exponentialRampToValueAtTime(f0 * 0.6, t0 + 0.13);
        bodyGain.gain.setValueAtTime(0.0001, t0);
        bodyGain.gain.linearRampToValueAtTime(v, t0 + 0.008);
        bodyGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.17);
        body.connect(bodyGain);
        bodyGain.connect(this.pulseGain);
        body.start(t0);
        body.stop(t0 + 0.19);
        const top = ctx.createOscillator();
        const topGain = ctx.createGain();
        top.type = "triangle";
        top.frequency.setValueAtTime(f0 * 2.1, t0);
        top.frequency.exponentialRampToValueAtTime(f0 * 1.2, t0 + 0.06);
        topGain.gain.setValueAtTime(0.0001, t0);
        topGain.gain.linearRampToValueAtTime(v * 0.4, t0 + 0.004);
        topGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.07);
        top.connect(topGain);
        topGain.connect(this.pulseGain);
        top.start(t0);
        top.stop(t0 + 0.09);
      };
      const t0 = ctx.currentTime + 0.005;
      thump(t0, vol, 64);
      thump(t0 + 0.19, vol * 0.7, 56);
    }

    // Low drone under the heartbeat, swelling with the tension (0..1); also on the pulse
    // bus. Never starts the audio context by itself. Fades out when the tension drops
    // or the match pauses, and is cut dead at the KO (stopTensionBed(true)).
    setTensionBed(level) {
      const ctx = this.ctx;
      const live = this.enabled && this.pulseEnabled && ctx && ctx.state === "running" && this.pulseGain;
      const want = live ? Math.max(0, Math.min(1, level)) : 0;
      if (want <= 0.02) {
        if (this.bed) this.stopTensionBed(false);
        return;
      }
      const t = ctx.currentTime;
      if (!this.bed) {
        const out = ctx.createGain();
        out.gain.value = 0.0001;
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 160;
        lp.Q.value = 5;
        const oscs = [[55, "sawtooth"], [55.45, "sawtooth"], [82.4, "sine"]].map(([freq, type]) => {
          const o = ctx.createOscillator();
          o.type = type;
          o.frequency.value = freq;
          o.connect(lp);
          o.start(t);
          return o;
        });
        lp.connect(out);
        out.connect(this.pulseGain);
        this.bed = { out, lp, oscs, level: 0 };
      }
      if (Math.abs(want - this.bed.level) < 0.01) return;
      this.bed.level = want;
      this.bed.out.gain.setTargetAtTime(0.16 * want, t, 0.35);
      this.bed.lp.frequency.setTargetAtTime(160 + 1000 * want * want, t, 0.4);
    }

    stopTensionBed(hard = false) {
      const b = this.bed;
      this.bed = null;
      if (!b || !this.ctx) return;
      const t = this.ctx.currentTime;
      const fade = hard ? 0.03 : 0.5;
      b.out.gain.cancelScheduledValues(t);
      b.out.gain.setValueAtTime(Math.max(0.0001, b.out.gain.value), t);
      b.out.gain.linearRampToValueAtTime(0.0001, t + fade);
      b.oscs.forEach((o) => {
        try {
          o.stop(t + fade + 0.05);
        } catch {}
      });
      setTimeout(() => {
        try {
          b.out.disconnect();
        } catch {}
      }, (fade + 0.3) * 1000);
    }

    // A core drops into KO range: two quick targeting beeps on its side.
    playLockOn(pan = 0) {
      if (!this.allow("lockOn", 400)) return;
      const ctx = this.ensure();
      if (!ctx || !this.master) return;
      const beep = (freq, delay) => {
        const t0 = ctx.currentTime + delay;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "square";
        o.frequency.setValueAtTime(freq, t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.05, t0 + 0.004);
        g.gain.setValueAtTime(0.05, t0 + 0.05);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.07);
        o.connect(g);
        let node = g;
        if (pan && typeof ctx.createStereoPanner === "function") {
          const p = ctx.createStereoPanner();
          p.pan.value = pan;
          g.connect(p);
          node = p;
        }
        node.connect(this.master);
        o.start(t0);
        o.stop(t0 + 0.08);
      };
      beep(1320, 0);
      beep(1760, 0.1);
    }

    // "LAST HIT WINS!": a rising sweep that swells into the moment.
    playRiser() {
      if (!this.allow("riser", 3000)) return;
      const ctx = this.ensure();
      if (!ctx || !this.master) return;
      const t0 = ctx.currentTime;
      const o = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(110, t0);
      o.frequency.exponentialRampToValueAtTime(440, t0 + 0.9);
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(400, t0);
      lp.frequency.exponentialRampToValueAtTime(3200, t0 + 0.9);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.06, t0 + 0.85);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.95);
      o.connect(lp);
      lp.connect(g);
      g.connect(this.master);
      o.start(t0);
      o.stop(t0 + 1.0);
    }

    // Season 3 ultimates: a bright chime when a ULT meter fills, a short rising charge
    // under the wind-up, and a heavy hit when the ultimate resolves.
    playUltReady(pan = 0) {
      if (!this.allow("ultReady", 300)) return;
      const ok = this.sfx("powerUp", { rate: 1.4, vol: 0.3, pan, maxDur: 0.45 });
      this.tone(988, 1318, 0.12, "triangle", ok ? 0.05 : 0.1);
      this.tone(1318, 1976, 0.18, "sine", ok ? 0.05 : 0.1, 0.09);
    }

    playUltWindup(pan = 0) {
      if (!this.allow("ultWindup", 400)) return;
      this.duckBgm(0.24, 0.55);
      this.sfx("draw", { rate: 0.86, vol: 0.4, pan });
      const ctx = this.ensure();
      if (!ctx || !this.master) return;
      const t0 = ctx.currentTime;
      const o = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(140, t0);
      o.frequency.exponentialRampToValueAtTime(620, t0 + 0.46);
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(500, t0);
      lp.frequency.exponentialRampToValueAtTime(4200, t0 + 0.46);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.08, t0 + 0.42);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
      o.connect(lp);
      lp.connect(g);
      g.connect(this.master);
      o.start(t0);
      o.stop(t0 + 0.55);
    }

    playUltImpact(shape = "") {
      if (!this.allow("ultImpact", 120)) return;
      this.duckPulse(0.12);
      this.duckBgm(0.2, 0.4);
      const ok = this.sfx("lowBoom", { rate: 0.88, vol: 0.56 });
      this.sfx("subDrop", { rate: 1.0, vol: 0.44, maxDur: 0.55 });
      if (shape === "line" || shape === "chain") this.sfx("laser", { rate: 0.9, vol: 0.34 });
      else if (shape === "cross" || shape === "charge" || shape === "dive") this.sfx("slice", { rate: 0.82, vol: 0.4 });
      else this.sfx("swish", { rate: 0.7, vol: 0.34 });
      if (!ok) this.tone(160, 36, 0.4, "sawtooth", 0.24);
    }
  }

  window.AC = {
    ARCHETYPES,
    RIVALRIES,
    TRAITS,
    findRivalry,
    drawCoreFighter,
    drawAfterimageGhost,
    drawDie,
    DuelSoundEngine,
  };
})();
