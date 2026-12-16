((globalScope) => {
  "use strict";

  const LEVELS = Object.freeze([
    {
      id: 1,
      slug: "amber-threshold",
      name: "Amber Threshold",
      totalVoltage: 12.0,
      initialWiper: 0.3,
      gears: [
        { id: "g1", driveSource: "A", ratio: 1.0, externalMesh: true, inertia: 1.0, damping: 0.9 },
      ],
      rings: [
        { id: "r1", gearId: "g1", initialAngle: 0, targetAngle: 180, toleranceDeg: 5.0, holdSeconds: 0.6 },
      ],
      hazards: [],
    },
    {
      id: 2,
      slug: "twin-resonance",
      name: "Twin Resonance",
      totalVoltage: 12.0,
      initialWiper: 0.5,
      gears: [
        { id: "gA", driveSource: "A", ratio: 1.0, externalMesh: true, inertia: 1.0, damping: 0.9 },
        { id: "gB", driveSource: "B", ratio: 1.5, externalMesh: true, inertia: 1.1, damping: 0.9 },
      ],
      rings: [
        { id: "rA", gearId: "gA", initialAngle: 0, targetAngle: 120, toleranceDeg: 4.5, holdSeconds: 0.7 },
        { id: "rB", gearId: "gB", initialAngle: 0, targetAngle: 240, toleranceDeg: 4.5, holdSeconds: 0.7 },
      ],
      hazards: [],
    },
    {
      id: 3,
      slug: "counter-torque",
      name: "Counter-Torque",
      totalVoltage: 12.0,
      initialWiper: 0.65,
      gears: [
        { id: "gA", driveSource: "A", ratio: 1.0, externalMesh: true, inertia: 1.0, damping: 0.9 },
        { id: "gIdler", driveSource: "gA", ratio: 0.8, externalMesh: true, inertia: 1.2, damping: 0.9 },
        { id: "gB", driveSource: "B", ratio: 1.25, externalMesh: true, inertia: 1.0, damping: 0.9 },
      ],
      rings: [
        { id: "r1", gearId: "gIdler", initialAngle: 0, targetAngle: 90, toleranceDeg: 4.0, holdSeconds: 0.8 },
        { id: "r2", gearId: "gB", initialAngle: 0, targetAngle: 270, toleranceDeg: 4.0, holdSeconds: 0.8 },
      ],
      hazards: [],
    },
    {
      id: 4,
      slug: "fossilized-drip",
      name: "Fossilized Drip",
      totalVoltage: 12.0,
      initialWiper: 0.25,
      gears: [
        { id: "gA", driveSource: "A", ratio: 1.0, externalMesh: true, inertia: 1.0, damping: 0.9 },
        { id: "gB", driveSource: "B", ratio: 1.2, externalMesh: true, inertia: 1.1, damping: 0.9 },
      ],
      rings: [
        { id: "r1", gearId: "gA", initialAngle: 0, targetAngle: 150, toleranceDeg: 4.0, holdSeconds: 0.8 },
        { id: "r2", gearId: "gB", initialAngle: 0, targetAngle: 210, toleranceDeg: 4.0, holdSeconds: 0.8 },
      ],
      hazards: [
        {
          id: "h4_track",
          x: 520,
          target: "track",
          interval: 4.0,
          fallSpeed: 140,
          spawnY: 90,
          impactY: 520,
          initialDelay: 1.2,
          hardenDuration: 2.2,
        },
      ],
    },
    {
      id: 5,
      slug: "viscous-gears",
      name: "Viscous Gears",
      totalVoltage: 12.0,
      initialWiper: 0.4,
      overloadLimit: 26.0,
      overloadGraceSeconds: 2.2,
      gears: [
        { id: "gA", driveSource: "A", ratio: 1.0, externalMesh: true, inertia: 1.0, damping: 0.9 },
        { id: "gMid", driveSource: "gA", ratio: 0.75, externalMesh: true, inertia: 1.2, damping: 0.9 },
        { id: "gB", driveSource: "B", ratio: 1.25, externalMesh: true, inertia: 1.0, damping: 0.9 },
      ],
      rings: [
        { id: "r1", gearId: "gA", initialAngle: 0, targetAngle: 90, toleranceDeg: 3.8, holdSeconds: 0.85 },
        { id: "r2", gearId: "gMid", initialAngle: 0, targetAngle: 180, toleranceDeg: 3.8, holdSeconds: 0.85 },
        { id: "r3", gearId: "gB", initialAngle: 0, targetAngle: 270, toleranceDeg: 3.8, holdSeconds: 0.85 },
      ],
      hazards: [
        {
          id: "h5_track",
          x: 640,
          target: "track",
          interval: 4.5,
          fallSpeed: 150,
          spawnY: 90,
          impactY: 520,
          initialDelay: 1.0,
          hardenDuration: 2.2,
        },
        {
          id: "h5_gear",
          x: 560,
          target: "gear",
          targetGearId: "gA",
          drag: 5.0,
          interval: 5.0,
          fallSpeed: 140,
          spawnY: 90,
          impactY: 255,
          initialDelay: 2.2,
          hardenDuration: 2.5,
        },
      ],
    },
    {
      id: 6,
      slug: "heart-of-the-cavern",
      name: "Heart of the Cavern",
      totalVoltage: 12.0,
      initialWiper: 0.7,
      overloadLimit: 32.0,
      overloadGraceSeconds: 2.5,
      gears: [
        { id: "gA", driveSource: "A", ratio: 1.1, externalMesh: true, inertia: 1.0, damping: 0.9 },
        { id: "gB", driveSource: "B", ratio: 0.9, externalMesh: true, inertia: 1.1, damping: 0.9 },
        { id: "gCore", driveSource: "gB", ratio: 1.35, externalMesh: true, inertia: 1.2, damping: 0.9 },
      ],
      rings: [
        { id: "r1", gearId: "gA", initialAngle: 0, targetAngle: 60, toleranceDeg: 3.5, holdSeconds: 1.0 },
        { id: "r2", gearId: "gB", initialAngle: 0, targetAngle: 180, toleranceDeg: 3.5, holdSeconds: 1.0 },
        { id: "r3", gearId: "gCore", initialAngle: 0, targetAngle: 300, toleranceDeg: 3.5, holdSeconds: 1.0 },
      ],
      hazards: [
        {
          id: "h6_track",
          x: 720,
          target: "track",
          interval: 4.2,
          fallSpeed: 160,
          spawnY: 90,
          impactY: 520,
          initialDelay: 0.8,
          hardenDuration: 2.2,
        },
        {
          id: "h6_gearA",
          x: 490,
          target: "gear",
          targetGearId: "gA",
          drag: 5.5,
          interval: 5.2,
          fallSpeed: 150,
          spawnY: 90,
          impactY: 255,
          initialDelay: 1.8,
          hardenDuration: 2.4,
        },
        {
          id: "h6_gearB",
          x: 790,
          target: "gear",
          targetGearId: "gB",
          drag: 5.5,
          interval: 5.6,
          fallSpeed: 150,
          spawnY: 90,
          impactY: 255,
          initialDelay: 3.0,
          hardenDuration: 2.4,
        },
      ],
    },
  ]);

  function cloneConfig(cfg) {
    return JSON.parse(JSON.stringify(cfg));
  }

  function getLevelConfig(index) {
    if (typeof index !== "number" || !Number.isInteger(index) || index < 0 || index >= LEVELS.length) {
      return null;
    }
    return cloneConfig(LEVELS[index]);
  }

  function validateLevelConfig(config, physicsApi = globalScope.AmberPhysics) {
    if (!config || typeof config !== "object") {
      return { valid: false, reason: "Level config must be an object." };
    }
    if (typeof config.id !== "number" || typeof config.name !== "string" || !config.name) {
      return { valid: false, reason: "Level must have numeric id and non-empty name." };
    }
    if (!physicsApi) {
      return { valid: false, reason: "physicsApi is required." };
    }
    const gearSys = physicsApi.createGearSystem(config.gears);
    if (!gearSys.valid) {
      return { valid: false, reason: `Invalid gears: ${gearSys.reason}` };
    }
    const ringSys = physicsApi.createRingSystem(config.rings, gearSys);
    if (!ringSys.valid) {
      return { valid: false, reason: `Invalid rings: ${ringSys.reason}` };
    }
    if (config.hazards && physicsApi.validateResinHazardConfig) {
      const hazVal = physicsApi.validateResinHazardConfig(config.hazards);
      if (!hazVal.valid) {
        return { valid: false, reason: `Invalid hazards: ${hazVal.reason}` };
      }
    }
    return { valid: true, reason: null };
  }

  const CAMPAIGN_SAVE_KEY = "amber_potentiometer_save_v1";
  const CAMPAIGN_SAVE_VERSION = 1;

  function getDefaultStorage() {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        return window.localStorage;
      }
    } catch (_) {
      return null;
    }
    return null;
  }

  function createFreshCampaignState(totalLevels = LEVELS.length) {
    return {
      totalLevels,
      currentLevel: 0,
      highestUnlocked: 0,
      completedLevels: [],
      campaignComplete: false,
    };
  }

  function loadCampaignState(totalLevels = LEVELS.length, storage = getDefaultStorage()) {
    const fresh = createFreshCampaignState(totalLevels);
    if (!storage || typeof storage.getItem !== "function") return fresh;
    try {
      const raw = storage.getItem(CAMPAIGN_SAVE_KEY);
      if (!raw) return fresh;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || parsed.version !== CAMPAIGN_SAVE_VERSION) {
        return fresh;
      }
      const hi = parsed.highestUnlocked;
      const cur = parsed.currentLevel;
      if (!Number.isInteger(hi) || hi < 0 || hi >= totalLevels) return fresh;
      if (!Number.isInteger(cur) || cur < 0 || cur > hi) return fresh;
      const completed = Array.isArray(parsed.completedLevels)
        ? [...new Set(parsed.completedLevels.filter((n) => Number.isInteger(n) && n >= 0 && n < totalLevels))]
        : [];
      return {
        totalLevels,
        currentLevel: cur,
        highestUnlocked: hi,
        completedLevels: completed,
        campaignComplete: Boolean(parsed.campaignComplete) && completed.includes(totalLevels - 1),
      };
    } catch (_) {
      return fresh;
    }
  }

  function saveCampaignState(campaign, storage = getDefaultStorage()) {
    if (!storage || typeof storage.setItem !== "function" || !campaign) return false;
    try {
      storage.setItem(
        CAMPAIGN_SAVE_KEY,
        JSON.stringify({
          version: CAMPAIGN_SAVE_VERSION,
          currentLevel: campaign.currentLevel,
          highestUnlocked: campaign.highestUnlocked,
          completedLevels: campaign.completedLevels,
          campaignComplete: campaign.campaignComplete,
        })
      );
      return true;
    } catch (_) {
      return false;
    }
  }

  function createCampaignState(totalLevels = LEVELS.length, storage = getDefaultStorage()) {
    return loadCampaignState(totalLevels, storage);
  }

  function selectCampaignLevel(campaign, index) {
    if (!campaign || !Number.isInteger(index) || index < 0 || index > campaign.highestUnlocked) {
      return false;
    }
    campaign.currentLevel = index;
    return true;
  }

  function completeCampaignLevel(campaign, index = campaign.currentLevel, storage = getDefaultStorage()) {
    if (!campaign || !Number.isInteger(index) || index < 0 || index > campaign.highestUnlocked) {
      return false;
    }
    if (!campaign.completedLevels.includes(index)) {
      campaign.completedLevels.push(index);
    }
    if (index + 1 < campaign.totalLevels && index + 1 > campaign.highestUnlocked) {
      campaign.highestUnlocked = index + 1;
    }
    if (index === campaign.totalLevels - 1) {
      campaign.campaignComplete = true;
    }
    saveCampaignState(campaign, storage);
    return true;
  }

  function resetCampaignState(campaign, storage = getDefaultStorage()) {
    const fresh = createFreshCampaignState(campaign ? campaign.totalLevels : LEVELS.length);
    if (campaign) {
      campaign.currentLevel = fresh.currentLevel;
      campaign.highestUnlocked = fresh.highestUnlocked;
      campaign.completedLevels = fresh.completedLevels;
      campaign.campaignComplete = fresh.campaignComplete;
    }
    saveCampaignState(fresh, storage);
    return fresh;
  }

  const api = {
    LEVELS,
    getLevelConfig,
    validateLevelConfig,
    CAMPAIGN_SAVE_KEY,
    CAMPAIGN_SAVE_VERSION,
    createCampaignState,
    loadCampaignState,
    saveCampaignState,
    selectCampaignLevel,
    completeCampaignLevel,
    resetCampaignState,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    globalScope.AmberLevels = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
