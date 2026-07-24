// Every tunable number in the game lives here (plus the per-entity configs
// in workers/buildings/layers/upgrades). Balance tuning = editing this folder.
export const BALANCE = {
  dig: {
    baseSpeed: 0, // descent is fully worker-driven — no free progress without dwarves
    startDepthM: 20, // fresh games open on an abandoned shaft already dug this deep
    rubbleClearSec: 6, // seconds of one miner's work to break the rubble blocking the face
    perMiner: 0.02, // m/s each (before layer hardness) — miners are the primary early driver
    perScout: 0.05, // m/s each (before layer hardness) — scouts are dedicated diggers
    caveIn: {
      chancePerSec: 0.02, // base risk while Bulk-mining (scaled by layer hazard)
      stunSec: 60,
      stunMult: 0.25, // production multiplier while stunned
      stoneLossRatio: 0.1,
      templeReductionPerLevel: 0.2, // chance *= (1 - this)^templeLevel
    },
  },
  smelt: { orePerIngot: 2, capacityPerSmelterLevel: 0.5 }, // conversions/s ceiling per smelter level
  ale: {
    consumptionPerWorker: 0.06, // ale/s per worker — one brewer sustains ~9 dwarves, keeping ale a live pressure
    happyMult: 1.5, // work speed while ale is comfortable
    strikeMult: 0.6, // work speed when dry (0.6/1.5 = 40% of the merry pace)
    // Below this ale/storage ratio morale slides linearly from happy to strike
    // ("thirsty" band) instead of snapping — Phase 1 smooth morale.
    thirstyRatio: 0.25,
    storageBase: 50,
    storagePerBreweryLevel: 50,
    adBarrelAmount: 50,
    initialAle: 20,
  },
  feast: {
    aleCost: 50,
    durationSec: 240, // game-time (playedSec) — pauses offline
    cooldownSec: 600,
    productionMult: 1.25, // all production while the feast lasts
  },
  rally: {
    cooldownSec: 5,
    baseStone: 2, // floor so the very first rallies always feel like something
    secondsOfMining: 5, // grants this many seconds of current mining output
  },
  // Daily Decree (NEW_FEATURES.md §4): a wall-clock retention reward paid in
  // Crowns, growing with the claim streak.
  daily: {
    cooldownHours: 20, // claimable this long after the last claim
    streakGraceHours: 48, // claim within this window to keep the streak; miss it and it resets
    baseCrowns: 15,
    perStreakCrowns: 5, // extra Crowns per streak day
    streakCap: 7, // streak stops boosting the reward beyond this
  },
  // Early Mine button (spec 2026-07-20-early-mine-button-design.md): manual
  // click-mining, available only until the first Mine Shaft is built.
  manualMine: {
    stoneMin: 2, // each click grants a random [stoneMin..stoneMax] stone
    stoneMax: 3,
  },
  // Collectible finds (NEW_FEATURES.md §1): keepsakes that drop from a mined-out
  // rock chunk and fill the King's Hall Collection.
  finds: {
    dropChancePerChunk: 0.12, // base chance a mined-out chunk yields a find
    firstFindBoost: 3, // chance multiplier while the layer has yielded nothing yet
  },
  mineInteractions: {
    cooldownSecMin: 10,
    cooldownSecMax: 18,
    lifetimeSec: 50, // unmined chunk crumbles after this long
    maxActive: 3, // concurrent chunks on the walls
    clicksMin: 3, // clicks to mine a chunk out
    clicksMax: 5,
    spawnBandM: 70, // chunks appear within this many meters above the dig face
    minDepthM: 4, // never above this depth (avoids the surface edge)
    rewardMiningSec: 4, // whole-chunk budget = this many seconds of current stone rate
    rewardMinStone: 3,
    rewardMaxStone: 25, // hard cap on the whole-chunk stone budget
    secondaryChance: 0.35, // per-click chance to also drop a pinch of the layer's secondary
    secondaryCapMult: 0.5, // secondary amount = stone reward * ratio, capped by this fraction
  },
  production: {
    forgeMultPerLevel: 1.25, // mining only
    greatHallMultPerLevel: 1.05, // all production
    templeMultPerLevel: 1.05, // all production
  },
  caps: {
    miner: { base: 2, perLevel: 3, building: 'mineShaft' }, // small base so the crew truly needs Mine Shafts to grow
    smith: { base: 0, perLevel: 2, building: 'smelter' },
    brewer: { base: 0, perLevel: 2, building: 'brewery' },
    scout: { base: 0, perLevel: 1, building: 'greatHall' },
  },
  reveal: { stone: 0, ale: 0, ore: 75, ingot: 75, gold: 200, gem: 450 },
  // chunkSec 5: fine-grained enough that ale/morale drain smoothly instead of
  // "did one whole minute of thirst fit" (Phase 0 offline fairness fix)
  offline: { capHours: 12, rate: 0.5, chunkSec: 5, minModalSec: 60 },
  blessing: { mult: 2, durationHours: 4 },
  autosaveSec: 10,
} as const;
