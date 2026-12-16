((globalScope) => {
  "use strict";

  const DEFAULT_TOTAL_VOLTAGE = 12.0;
  const DEFAULT_TOTAL_RESISTANCE = 1000.0;
  const DEFAULT_WIPER_POSITION = 0.5;

  function clampWiperPosition(t, fallback = DEFAULT_WIPER_POSITION) {
    if (typeof t !== "number" || !Number.isFinite(t)) {
      return fallback;
    }
    if (t < 0) return 0;
    if (t > 1) return 1;
    return t;
  }

  function recalculatePotentiometer(pot) {
    const t = pot.wiperPosition;
    pot.resistanceA = pot.resistanceTotal * t;
    pot.resistanceB = pot.resistanceTotal * (1 - t);
    pot.voltageA = pot.totalVoltage * (1 - t);
    pot.voltageB = pot.totalVoltage * t;
    return pot;
  }

  function createPotentiometer(options = {}) {
    const totalVoltage =
      typeof options.totalVoltage === "number" && Number.isFinite(options.totalVoltage) && options.totalVoltage >= 0
        ? options.totalVoltage
        : DEFAULT_TOTAL_VOLTAGE;

    const resistanceTotal =
      typeof options.resistanceTotal === "number" &&
      Number.isFinite(options.resistanceTotal) &&
      options.resistanceTotal > 0
        ? options.resistanceTotal
        : DEFAULT_TOTAL_RESISTANCE;

    const wiperPosition = clampWiperPosition(options.wiperPosition, DEFAULT_WIPER_POSITION);

    const pot = {
      totalVoltage,
      wiperPosition,
      resistanceTotal,
      resistanceA: 0,
      resistanceB: 0,
      voltageA: 0,
      voltageB: 0,
    };

    return recalculatePotentiometer(pot);
  }

  function setWiperPosition(pot, t) {
    pot.wiperPosition = clampWiperPosition(t, pot.wiperPosition);
    return recalculatePotentiometer(pot);
  }

  function getPotentiometerSnapshot(pot) {
    return Object.freeze({
      totalVoltage: pot.totalVoltage,
      wiperPosition: pot.wiperPosition,
      resistanceTotal: pot.resistanceTotal,
      resistanceA: pot.resistanceA,
      resistanceB: pot.resistanceB,
      voltageA: pot.voltageA,
      voltageB: pot.voltageB,
    });
  }

  function validatePotentiometerInvariants(pot, epsilon = 1e-9) {
    const fields = [
      pot.totalVoltage,
      pot.wiperPosition,
      pot.resistanceTotal,
      pot.resistanceA,
      pot.resistanceB,
      pot.voltageA,
      pot.voltageB,
    ];
    if (!fields.every((v) => typeof v === "number" && Number.isFinite(v))) {
      return { valid: false, reason: "Non-finite value detected." };
    }
    if (pot.wiperPosition < 0 || pot.wiperPosition > 1) {
      return { valid: false, reason: "wiperPosition out of [0, 1]." };
    }
    if (pot.voltageA < -epsilon || pot.voltageA > pot.totalVoltage + epsilon) {
      return { valid: false, reason: "voltageA out of bounds." };
    }
    if (pot.voltageB < -epsilon || pot.voltageB > pot.totalVoltage + epsilon) {
      return { valid: false, reason: "voltageB out of bounds." };
    }
    if (Math.abs(pot.voltageA + pot.voltageB - pot.totalVoltage) > epsilon) {
      return { valid: false, reason: "Voltage sum does not equal totalVoltage." };
    }
    if (Math.abs(pot.resistanceA + pot.resistanceB - pot.resistanceTotal) > epsilon) {
      return { valid: false, reason: "Resistance sum does not equal resistanceTotal." };
    }
    return { valid: true, reason: null };
  }

  function createMotor(options = {}) {
    const maxVoltage =
      typeof options.maxVoltage === "number" && Number.isFinite(options.maxVoltage) && options.maxVoltage > 0
        ? options.maxVoltage
        : DEFAULT_TOTAL_VOLTAGE;
    const maxTorque =
      typeof options.maxTorque === "number" && Number.isFinite(options.maxTorque) && options.maxTorque > 0
        ? options.maxTorque
        : 18.0;
    const inertia =
      typeof options.inertia === "number" && Number.isFinite(options.inertia) && options.inertia > 0
        ? options.inertia
        : 1.2;
    const damping =
      typeof options.damping === "number" && Number.isFinite(options.damping) && options.damping >= 0
        ? options.damping
        : 1.8;

    return {
      maxVoltage,
      maxTorque,
      inertia,
      damping,
      voltage: 0,
      drive: 0,
      torque: 0,
      angularVelocity: 0,
      rpm: 0,
      angle: 0,
    };
  }

  function updateMotor(motor, voltage, dt) {
    if (typeof dt !== "number" || !Number.isFinite(dt) || dt <= 0) {
      return motor;
    }
    const safeDt = Math.min(dt, 0.1);
    const safeVoltage =
      typeof voltage === "number" && Number.isFinite(voltage)
        ? Math.max(0, Math.min(motor.maxVoltage, voltage))
        : 0;

    const drive = safeVoltage / motor.maxVoltage;
    const driveTorque = motor.maxTorque * drive;
    const maxOmega = motor.maxAngularVelocity || 25.0;

    const MAX_SUBSTEP = 1 / 120;
    let remaining = safeDt;
    while (remaining > 0) {
      const step = Math.min(remaining, MAX_SUBSTEP);
      const netTorque = driveTorque - motor.damping * motor.angularVelocity;
      const alpha = netTorque / motor.inertia;
      motor.angularVelocity = Math.max(0, Math.min(maxOmega, motor.angularVelocity + alpha * step));
      motor.angle = (motor.angle + motor.angularVelocity * step) % (Math.PI * 2);
      remaining -= step;
    }

    motor.voltage = safeVoltage;
    motor.drive = drive;
    motor.torque = driveTorque;
    motor.rpm = (motor.angularVelocity * 60) / (Math.PI * 2);

    return motor;
  }

  function getMotorSnapshot(motor) {
    return Object.freeze({
      voltage: motor.voltage,
      drive: motor.drive,
      torque: motor.torque,
      angularVelocity: motor.angularVelocity,
      rpm: motor.rpm,
      angle: motor.angle,
    });
  }

  function createGear(config = {}) {
    return {
      id: String(config.id || "gear"),
      driveSource: config.driveSource || "A",
      ratio: typeof config.ratio === "number" && Number.isFinite(config.ratio) && config.ratio !== 0 ? config.ratio : 1,
      externalMesh: config.externalMesh !== false,
      coupling: typeof config.coupling === "number" && Number.isFinite(config.coupling) && config.coupling > 0 ? config.coupling : 14.0,
      inertia: typeof config.inertia === "number" && Number.isFinite(config.inertia) && config.inertia > 0 ? config.inertia : 1.0,
      damping: typeof config.damping === "number" && Number.isFinite(config.damping) && config.damping >= 0 ? config.damping : 0.9,
      angle: 0,
      angularVelocity: 0,
      inputTorque: 0,
      outputTorque: 0,
    };
  }

  function validateGearConfiguration(gearConfigs) {
    if (!Array.isArray(gearConfigs)) {
      return { valid: false, reason: "Gear configuration must be an array." };
    }

    const ids = new Set();
    for (const cfg of gearConfigs) {
      if (!cfg || typeof cfg.id !== "string" || cfg.id.trim() === "") {
        return { valid: false, reason: "Each gear must have a non-empty string id." };
      }
      if (ids.has(cfg.id)) {
        return { valid: false, reason: `Duplicate gear id: ${cfg.id}` };
      }
      ids.add(cfg.id);

      if (typeof cfg.ratio !== "number" || !Number.isFinite(cfg.ratio) || cfg.ratio <= 0) {
        return { valid: false, reason: `Invalid ratio for gear ${cfg.id}` };
      }
      if (cfg.inertia !== undefined && (typeof cfg.inertia !== "number" || !Number.isFinite(cfg.inertia) || cfg.inertia <= 0)) {
        return { valid: false, reason: `Invalid inertia for gear ${cfg.id}` };
      }
      if (cfg.damping !== undefined && (typeof cfg.damping !== "number" || !Number.isFinite(cfg.damping) || cfg.damping < 0)) {
        return { valid: false, reason: `Invalid damping for gear ${cfg.id}` };
      }
    }

    for (const cfg of gearConfigs) {
      const src = cfg.driveSource;
      if (src !== "A" && src !== "B" && !ids.has(src)) {
        return { valid: false, reason: `Missing driveSource '${src}' for gear ${cfg.id}` };
      }
    }

    // Cycle detection
    const byId = {};
    for (const cfg of gearConfigs) byId[cfg.id] = cfg;

    const visiting = new Set();
    const visited = new Set();

    function hasCycle(id) {
      if (visited.has(id)) return false;
      if (visiting.has(id)) return true;
      visiting.add(id);
      const src = byId[id].driveSource;
      if (src !== "A" && src !== "B" && hasCycle(src)) {
        return true;
      }
      visiting.delete(id);
      visited.add(id);
      return false;
    }

    for (const cfg of gearConfigs) {
      if (hasCycle(cfg.id)) {
        return { valid: false, reason: `Circular dependency detected at gear ${cfg.id}` };
      }
    }

    return { valid: true, reason: null };
  }

  function createGearSystem(gearConfigs = []) {
    const validation = validateGearConfiguration(gearConfigs);
    if (!validation.valid) {
      return { valid: false, reason: validation.reason, gears: [], byId: {} };
    }

    const gears = gearConfigs.map(createGear);
    const byId = {};
    for (const g of gears) byId[g.id] = g;
    return { valid: true, reason: null, gears, byId };
  }

  function updateGearSystem(gearSystem, motorA, motorB, dt) {
    if (!gearSystem || !gearSystem.valid || typeof dt !== "number" || !Number.isFinite(dt) || dt <= 0) {
      return gearSystem;
    }

    const safeDt = Math.min(dt, 0.1);
    const MAX_SUBSTEP = 1 / 120;
    const MAX_OMEGA = 40.0;
    let remaining = safeDt;

    while (remaining > 0) {
      const step = Math.min(remaining, MAX_SUBSTEP);
      for (const gear of gearSystem.gears) {
        let sourceOmega = 0;
        if (gear.driveSource === "A") {
          sourceOmega = motorA && Number.isFinite(motorA.angularVelocity) ? motorA.angularVelocity : 0;
        } else if (gear.driveSource === "B") {
          sourceOmega = motorB && Number.isFinite(motorB.angularVelocity) ? motorB.angularVelocity : 0;
        } else if (gearSystem.byId[gear.driveSource]) {
          sourceOmega = gearSystem.byId[gear.driveSource].angularVelocity;
        }

        const dir = gear.externalMesh ? -1 : 1;
        const targetOmega = sourceOmega * gear.ratio * dir;
        const couplingTorque = gear.coupling * (targetOmega - gear.angularVelocity);
        const totalDamping = gear.damping + (gear.extraDamping || 0);
        const netTorque = couplingTorque - totalDamping * gear.angularVelocity;
        const alpha = netTorque / gear.inertia;

        gear.inputTorque = couplingTorque;
        gear.outputTorque = netTorque;
        gear.angularVelocity = Math.max(-MAX_OMEGA, Math.min(MAX_OMEGA, gear.angularVelocity + alpha * step));
        gear.angle = (gear.angle + gear.angularVelocity * step) % (Math.PI * 2);
        if (gear.angle < 0) gear.angle += Math.PI * 2;
      }
      remaining -= step;
    }

    return gearSystem;
  }

  function getGearSystemSnapshot(gearSystem) {
    if (!gearSystem || !gearSystem.valid) return Object.freeze([]);
    return Object.freeze(
      gearSystem.gears.map((g) =>
        Object.freeze({
          id: g.id,
          driveSource: g.driveSource,
          ratio: g.ratio,
          angle: g.angle,
          angularVelocity: g.angularVelocity,
          inputTorque: g.inputTorque,
          outputTorque: g.outputTorque,
        })
      )
    );
  }

  function normalizeAngleDeg(deg) {
    if (typeof deg !== "number" || !Number.isFinite(deg)) return 0;
    return ((deg % 360) + 360) % 360;
  }

  function shortestAngularDistanceDeg(a, b) {
    const na = normalizeAngleDeg(a);
    const nb = normalizeAngleDeg(b);
    return Math.abs(((na - nb + 540) % 360) - 180);
  }

  function createRing(config = {}) {
    return {
      id: String(config.id || "ring"),
      gearId: String(config.gearId || ""),
      angle: normalizeAngleDeg(config.initialAngle || 0),
      angularVelocity: 0,
      targetAngle: normalizeAngleDeg(config.targetAngle || 0),
      toleranceDeg: config.toleranceDeg,
      holdSeconds: config.holdSeconds,
      holdProgress: 0,
      isAligned: false,
      isLocked: false,
    };
  }

  function validateRingConfiguration(ringConfigs, gearSystem) {
    if (!Array.isArray(ringConfigs)) {
      return { valid: false, reason: "Ring configuration must be an array." };
    }
    if (!gearSystem || !gearSystem.valid || !gearSystem.byId) {
      return { valid: false, reason: "Valid gearSystem is required for ring validation." };
    }
    const ids = new Set();
    for (const cfg of ringConfigs) {
      if (!cfg || typeof cfg.id !== "string" || cfg.id.trim() === "") {
        return { valid: false, reason: "Each ring must have a non-empty string id." };
      }
      if (ids.has(cfg.id)) {
        return { valid: false, reason: `Duplicate ring id: ${cfg.id}` };
      }
      ids.add(cfg.id);

      if (typeof cfg.gearId !== "string" || !gearSystem.byId[cfg.gearId]) {
        return { valid: false, reason: `Missing gearId '${cfg.gearId}' for ring ${cfg.id}` };
      }
      if (typeof cfg.targetAngle !== "number" || !Number.isFinite(cfg.targetAngle)) {
        return { valid: false, reason: `Invalid targetAngle for ring ${cfg.id}` };
      }
      if (typeof cfg.toleranceDeg !== "number" || !Number.isFinite(cfg.toleranceDeg) || cfg.toleranceDeg <= 0) {
        return { valid: false, reason: `Invalid toleranceDeg for ring ${cfg.id}` };
      }
      if (typeof cfg.holdSeconds !== "number" || !Number.isFinite(cfg.holdSeconds) || cfg.holdSeconds <= 0) {
        return { valid: false, reason: `Invalid holdSeconds for ring ${cfg.id}` };
      }
    }
    return { valid: true, reason: null };
  }

  function createRingSystem(ringConfigs = [], gearSystem) {
    const validation = validateRingConfiguration(ringConfigs, gearSystem);
    if (!validation.valid) {
      return { valid: false, reason: validation.reason, rings: [], byId: {} };
    }
    const rings = ringConfigs.map(createRing);
    const byId = {};
    for (const r of rings) byId[r.id] = r;
    return { valid: true, reason: null, rings, byId };
  }

  function updateRingSystem(ringSystem, gearSnapshot, dt) {
    if (!ringSystem || !ringSystem.valid || typeof dt !== "number" || !Number.isFinite(dt) || dt <= 0) {
      return ringSystem;
    }
    const safeDt = Math.min(dt, 0.1);
    const gearById = {};
    if (Array.isArray(gearSnapshot)) {
      for (const g of gearSnapshot) gearById[g.id] = g;
    }

    for (const ring of ringSystem.rings) {
      if (ring.isLocked) {
        ring.angularVelocity = 0;
        ring.isAligned = true;
        ring.holdProgress = ring.holdSeconds;
        continue;
      }

      const gear = gearById[ring.gearId];
      const omega = gear && Number.isFinite(gear.angularVelocity) ? gear.angularVelocity : 0;
      ring.angularVelocity = omega;
      ring.angle = normalizeAngleDeg(ring.angle + (omega * 180 / Math.PI) * safeDt);

      const dist = shortestAngularDistanceDeg(ring.angle, ring.targetAngle);
      if (dist <= ring.toleranceDeg) {
        ring.isAligned = true;
        ring.holdProgress = Math.min(ring.holdSeconds, ring.holdProgress + safeDt);
        if (ring.holdProgress >= ring.holdSeconds) {
          ring.isLocked = true;
          ring.angularVelocity = 0;
        }
      } else {
        ring.isAligned = false;
        ring.holdProgress = 0;
      }
    }
    return ringSystem;
  }

  function getRingSystemSnapshot(ringSystem) {
    if (!ringSystem || !ringSystem.valid) return Object.freeze([]);
    return Object.freeze(
      ringSystem.rings.map((r) =>
        Object.freeze({
          id: r.id,
          gearId: r.gearId,
          angle: r.angle,
          angularVelocity: r.angularVelocity,
          targetAngle: r.targetAngle,
          toleranceDeg: r.toleranceDeg,
          holdSeconds: r.holdSeconds,
          holdProgress: r.holdProgress,
          isAligned: r.isAligned,
          isLocked: r.isLocked,
        })
      )
    );
  }

  function createMotorMonitor(options = {}) {
    const overloadLimit =
      typeof options.overloadLimit === "number" && Number.isFinite(options.overloadLimit) && options.overloadLimit > 0
        ? options.overloadLimit
        : 16.0;
    const stallSpeedThreshold =
      typeof options.stallSpeedThreshold === "number" && Number.isFinite(options.stallSpeedThreshold) && options.stallSpeedThreshold >= 0
        ? options.stallSpeedThreshold
        : 0.4;
    const stallTorqueThreshold =
      typeof options.stallTorqueThreshold === "number" && Number.isFinite(options.stallTorqueThreshold) && options.stallTorqueThreshold > 0
        ? options.stallTorqueThreshold
        : 4.0;
    const overloadGraceSeconds =
      typeof options.overloadGraceSeconds === "number" && Number.isFinite(options.overloadGraceSeconds) && options.overloadGraceSeconds > 0
        ? options.overloadGraceSeconds
        : 1.5;
    const stallGraceSeconds =
      typeof options.stallGraceSeconds === "number" && Number.isFinite(options.stallGraceSeconds) && options.stallGraceSeconds > 0
        ? options.stallGraceSeconds
        : 1.8;

    return {
      overloadLimit,
      stallSpeedThreshold,
      stallTorqueThreshold,
      overloadGraceSeconds,
      stallGraceSeconds,
      overloadDuration: 0,
      stallDuration: 0,
      overloadRatio: 0,
      status: "OK",
      failed: false,
      failureReason: null,
    };
  }

  function updateMotorMonitor(monitor, motor, loadTorque, dt) {
    if (!monitor || monitor.failed || typeof dt !== "number" || !Number.isFinite(dt) || dt <= 0) {
      return monitor;
    }
    const safeDt = Math.min(dt, 0.1);
    const safeLoad = typeof loadTorque === "number" && Number.isFinite(loadTorque) ? Math.max(0, loadTorque) : 0;

    monitor.overloadRatio = safeLoad / monitor.overloadLimit;
    if (monitor.overloadRatio >= 1.0) {
      monitor.overloadDuration += safeDt;
    } else {
      monitor.overloadDuration = Math.max(0, monitor.overloadDuration - safeDt * 1.5);
    }

    const isStalling =
      motor.torque >= monitor.stallTorqueThreshold && motor.angularVelocity <= monitor.stallSpeedThreshold;
    if (isStalling) {
      monitor.stallDuration += safeDt;
    } else {
      monitor.stallDuration = Math.max(0, monitor.stallDuration - safeDt * 1.5);
    }

    if (monitor.overloadDuration >= monitor.overloadGraceSeconds) {
      monitor.failed = true;
      monitor.failureReason = "OVERLOAD";
      monitor.status = "OVERLOADED";
    } else if (monitor.stallDuration >= monitor.stallGraceSeconds) {
      monitor.failed = true;
      monitor.failureReason = "STALL";
      monitor.status = "STALLED";
    } else if (monitor.overloadDuration > 0) {
      monitor.status = "OVERLOAD_WARNING";
    } else if (monitor.stallDuration > 0) {
      monitor.status = "STALL_WARNING";
    } else {
      monitor.status = "OK";
    }

    return monitor;
  }

  function getMotorMonitorSnapshot(monitor) {
    return Object.freeze({
      overloadRatio: monitor.overloadRatio,
      overloadDuration: monitor.overloadDuration,
      stallDuration: monitor.stallDuration,
      status: monitor.status,
      failed: monitor.failed,
      failureReason: monitor.failureReason,
    });
  }

  function validateResinHazardConfig(hazardConfigs) {
    if (!Array.isArray(hazardConfigs)) {
      return { valid: false, reason: "Hazard configuration must be an array." };
    }
    const ids = new Set();
    for (const cfg of hazardConfigs) {
      if (!cfg || typeof cfg.id !== "string" || cfg.id.trim() === "") {
        return { valid: false, reason: "Each hazard must have a non-empty string id." };
      }
      if (ids.has(cfg.id)) {
        return { valid: false, reason: `Duplicate hazard id: ${cfg.id}` };
      }
      ids.add(cfg.id);

      if (typeof cfg.x !== "number" || !Number.isFinite(cfg.x)) {
        return { valid: false, reason: `Invalid x for hazard ${cfg.id}` };
      }
      if (cfg.target !== "track" && cfg.target !== "gear") {
        return { valid: false, reason: `Invalid target '${cfg.target}' for hazard ${cfg.id}` };
      }
      if (typeof cfg.interval !== "number" || !Number.isFinite(cfg.interval) || cfg.interval <= 0) {
        return { valid: false, reason: `Invalid interval for hazard ${cfg.id}` };
      }
      if (typeof cfg.fallSpeed !== "number" || !Number.isFinite(cfg.fallSpeed) || cfg.fallSpeed <= 0) {
        return { valid: false, reason: `Invalid fallSpeed for hazard ${cfg.id}` };
      }
      const spawnY = cfg.spawnY !== undefined ? cfg.spawnY : 90;
      const impactY = cfg.impactY !== undefined ? cfg.impactY : 520;
      if (!Number.isFinite(spawnY) || !Number.isFinite(impactY) || spawnY >= impactY) {
        return { valid: false, reason: `Invalid spawnY/impactY for hazard ${cfg.id}` };
      }
      if (cfg.initialDelay !== undefined && (typeof cfg.initialDelay !== "number" || !Number.isFinite(cfg.initialDelay) || cfg.initialDelay < 0)) {
        return { valid: false, reason: `Invalid initialDelay for hazard ${cfg.id}` };
      }
      if (cfg.phaseOffset !== undefined && (typeof cfg.phaseOffset !== "number" || !Number.isFinite(cfg.phaseOffset) || cfg.phaseOffset < 0)) {
        return { valid: false, reason: `Invalid phaseOffset for hazard ${cfg.id}` };
      }
    }
    return { valid: true, reason: null };
  }

  function createResinDripSpawner(hazardConfigs = []) {
    const validation = validateResinHazardConfig(hazardConfigs);
    if (!validation.valid) {
      return { valid: false, reason: validation.reason, schedules: [], drips: [], impacted: [], nextDripSeq: 1 };
    }
    const schedules = hazardConfigs.map((cfg) => ({
      id: cfg.id,
      x: cfg.x,
      target: cfg.target,
      interval: cfg.interval,
      fallSpeed: cfg.fallSpeed,
      spawnY: cfg.spawnY !== undefined ? cfg.spawnY : 90,
      impactY: cfg.impactY !== undefined ? cfg.impactY : 520,
      hardenDuration: cfg.hardenDuration !== undefined ? cfg.hardenDuration : 2.5,
      targetGearId: cfg.targetGearId || null,
      drag: cfg.drag !== undefined ? cfg.drag : 6.0,
      nextSpawnIn: (cfg.initialDelay || 0) + (cfg.phaseOffset || 0),
    }));
    return { valid: true, reason: null, schedules, drips: [], impacted: [], nextDripSeq: 1 };
  }

  function updateResinDripSpawner(spawner, dt) {
    if (!spawner || !spawner.valid || typeof dt !== "number" || !Number.isFinite(dt) || dt <= 0) {
      return spawner;
    }
    const safeDt = Math.min(dt, 0.1);
    const MAX_SUBSTEP = 1 / 120;
    spawner.impacted = [];

    let remaining = safeDt;
    while (remaining > 0) {
      const step = Math.min(remaining, MAX_SUBSTEP);

      for (const sched of spawner.schedules) {
        sched.nextSpawnIn -= step;
        if (sched.nextSpawnIn <= 0) {
          spawner.drips.push({
            id: `${sched.id}#${spawner.nextDripSeq++}`,
            hazardId: sched.id,
            x: sched.x,
            y: sched.spawnY,
            vy: sched.fallSpeed,
            target: sched.target,
            impactY: sched.impactY,
            hardenDuration: sched.hardenDuration,
            targetGearId: sched.targetGearId,
            drag: sched.drag,
            status: "falling",
          });
          sched.nextSpawnIn += sched.interval;
        }
      }

      const stillFalling = [];
      for (const drip of spawner.drips) {
        drip.y += drip.vy * step;
        if (drip.y >= drip.impactY) {
          drip.y = drip.impactY;
          drip.status = "impacted";
          spawner.impacted.push(drip);
        } else {
          stillFalling.push(drip);
        }
      }
      spawner.drips = stillFalling;

      remaining -= step;
    }
    return spawner;
  }

  function getResinDripSpawnerSnapshot(spawner) {
    if (!spawner || !spawner.valid) {
      return Object.freeze({ valid: false, drips: Object.freeze([]), impacted: Object.freeze([]) });
    }
    return Object.freeze({
      valid: true,
      drips: Object.freeze(spawner.drips.map((d) => Object.freeze({ ...d }))),
      impacted: Object.freeze(spawner.impacted.map((d) => Object.freeze({ ...d }))),
    });
  }

  function createHardenedTrackState() {
    return { segments: [], nextSeq: 1 };
  }

  function mergeHardenedSegments(segments) {
    if (segments.length <= 1) return segments;
    const sorted = [...segments].sort((a, b) => a.tStart - b.tStart);
    const merged = [sorted[0]];
    for (let i = 1; i < sorted.length; i++) {
      const prev = merged[merged.length - 1];
      const curr = sorted[i];
      if (curr.tStart <= prev.tEnd + 1e-6) {
        prev.tEnd = Math.max(prev.tEnd, curr.tEnd);
        prev.remaining = Math.max(prev.remaining, curr.remaining);
      } else {
        merged.push(curr);
      }
    }
    return merged;
  }

  function addHardenedTrackSegment(trackState, { x, width = 48, duration = 2.5, sourceDripId = null }, track) {
    if (!trackState || !track || typeof x !== "number" || !Number.isFinite(x)) return null;
    const len = track.x2 - track.x1;
    if (len <= 0) return null;
    const halfW = Math.max(4, width) / 2;
    if (x + halfW < track.x1 || x - halfW > track.x2) return null;

    const tStart = Math.max(0, Math.min(1, (x - halfW - track.x1) / len));
    const tEnd = Math.max(0, Math.min(1, (x + halfW - track.x1) / len));
    if (tEnd <= tStart) return null;

    const seg = {
      id: `seg#${trackState.nextSeq++}`,
      tStart,
      tEnd,
      remaining: typeof duration === "number" && Number.isFinite(duration) && duration > 0 ? duration : 2.5,
      sourceDripId,
    };
    trackState.segments = mergeHardenedSegments([...trackState.segments, seg]);
    return seg;
  }

  function updateHardenedTrack(trackState, impactedDrips, track, dt) {
    if (!trackState || typeof dt !== "number" || !Number.isFinite(dt) || dt < 0) return trackState;
    const safeDt = Math.min(dt, 0.1);
    if (safeDt > 0) {
      trackState.segments = trackState.segments
        .map((s) => ({ ...s, remaining: s.remaining - safeDt }))
        .filter((s) => s.remaining > 0);
    }
    if (Array.isArray(impactedDrips)) {
      for (const drip of impactedDrips) {
        if (drip && drip.target === "track") {
          addHardenedTrackSegment(
            trackState,
            { x: drip.x, width: drip.width || 48, duration: drip.hardenDuration || 2.5, sourceDripId: drip.id },
            track
          );
        }
      }
    }
    return trackState;
  }

  function resolveWiperMovementWithHardening(currentT, desiredT, trackState) {
    let target = clampWiperPosition(desiredT, currentT);
    if (!trackState || !Array.isArray(trackState.segments) || trackState.segments.length === 0) {
      return target;
    }
    for (const seg of trackState.segments) {
      if (target > currentT && currentT <= seg.tStart && target > seg.tStart) {
        target = Math.min(target, seg.tStart);
      } else if (target < currentT && currentT >= seg.tEnd && target < seg.tEnd) {
        target = Math.max(target, seg.tEnd);
      } else if (target > seg.tStart && target < seg.tEnd) {
        const distStart = Math.abs(currentT - seg.tStart);
        const distEnd = Math.abs(currentT - seg.tEnd);
        target = distStart <= distEnd ? seg.tStart : seg.tEnd;
      }
    }
    return clampWiperPosition(target, currentT);
  }

  function getHardenedTrackSnapshot(trackState) {
    if (!trackState || !Array.isArray(trackState.segments)) return Object.freeze([]);
    return Object.freeze(trackState.segments.map((s) => Object.freeze({ ...s })));
  }

  function createHardenedGearState() {
    return { effects: [], nextSeq: 1 };
  }

  function updateHardenedGears(gearHardenState, impactedDrips, gearSystem, dt) {
    if (!gearHardenState || !gearSystem || !gearSystem.valid || typeof dt !== "number" || !Number.isFinite(dt) || dt < 0) {
      return gearHardenState;
    }
    const safeDt = Math.min(dt, 0.1);
    if (safeDt > 0) {
      gearHardenState.effects = gearHardenState.effects
        .map((e) => ({ ...e, remaining: e.remaining - safeDt }))
        .filter((e) => e.remaining > 0);
    }
    if (Array.isArray(impactedDrips)) {
      for (const drip of impactedDrips) {
        if (drip && drip.target === "gear" && drip.targetGearId && gearSystem.byId[drip.targetGearId]) {
          gearHardenState.effects.push({
            id: `gseg#${gearHardenState.nextSeq++}`,
            gearId: drip.targetGearId,
            sourceDripId: drip.id,
            drag: typeof drip.drag === "number" && Number.isFinite(drip.drag) && drip.drag > 0 ? drip.drag : 6.0,
            remaining:
              typeof drip.hardenDuration === "number" && Number.isFinite(drip.hardenDuration) && drip.hardenDuration > 0
                ? drip.hardenDuration
                : 2.5,
          });
        }
      }
    }
    for (const gear of gearSystem.gears) {
      gear.extraDamping = 0;
    }
    for (const eff of gearHardenState.effects) {
      if (gearSystem.byId[eff.gearId]) {
        gearSystem.byId[eff.gearId].extraDamping += eff.drag;
      }
    }
    return gearHardenState;
  }

  function getHardenedGearSnapshot(gearHardenState) {
    if (!gearHardenState || !Array.isArray(gearHardenState.effects)) return Object.freeze([]);
    return Object.freeze(gearHardenState.effects.map((e) => Object.freeze({ ...e })));
  }

  const api = {
    DEFAULT_TOTAL_VOLTAGE,
    DEFAULT_TOTAL_RESISTANCE,
    DEFAULT_WIPER_POSITION,
    clampWiperPosition,
    createPotentiometer,
    setWiperPosition,
    recalculatePotentiometer,
    getPotentiometerSnapshot,
    validatePotentiometerInvariants,
    createMotor,
    updateMotor,
    getMotorSnapshot,
    createGear,
    validateGearConfiguration,
    createGearSystem,
    updateGearSystem,
    getGearSystemSnapshot,
    normalizeAngleDeg,
    shortestAngularDistanceDeg,
    createRing,
    validateRingConfiguration,
    createRingSystem,
    updateRingSystem,
    getRingSystemSnapshot,
    createMotorMonitor,
    updateMotorMonitor,
    getMotorMonitorSnapshot,
    validateResinHazardConfig,
    createResinDripSpawner,
    updateResinDripSpawner,
    getResinDripSpawnerSnapshot,
    createHardenedTrackState,
    addHardenedTrackSegment,
    updateHardenedTrack,
    resolveWiperMovementWithHardening,
    getHardenedTrackSnapshot,
    createHardenedGearState,
    updateHardenedGears,
    getHardenedGearSnapshot,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    globalScope.AmberPhysics = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
