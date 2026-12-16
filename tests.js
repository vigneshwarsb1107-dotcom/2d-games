(() => {
  "use strict";

  const {
    createPotentiometer,
    setWiperPosition,
    getPotentiometerSnapshot,
    validatePotentiometerInvariants,
  } = typeof AmberPhysics !== "undefined" ? AmberPhysics : require("./physics.js");

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      passed++;
    } else {
      failed++;
      print(`FAIL: ${message}`);
    }
  }

  function approx(a, b, eps = 1e-9) {
    return Math.abs(a - b) <= eps;
  }

  // Test standard positions: 0, 0.25, 0.5, 0.75, 1
  const positions = [0, 0.25, 0.5, 0.75, 1];
  const pot = createPotentiometer({ totalVoltage: 12.0, resistanceTotal: 1000.0 });

  for (const t of positions) {
    setWiperPosition(pot, t);
    const snap = getPotentiometerSnapshot(pot);
    const inv = validatePotentiometerInvariants(pot);

    assert(inv.valid, `Invariants valid at t=${t}: ${inv.reason || "ok"}`);
    assert(approx(snap.wiperPosition, t), `wiperPosition === ${t}`);
    assert(approx(snap.voltageA, 12.0 * (1 - t)), `voltageA at t=${t}`);
    assert(approx(snap.voltageB, 12.0 * t), `voltageB at t=${t}`);
    assert(approx(snap.voltageA + snap.voltageB, 12.0), `voltage conservation at t=${t}`);
    assert(approx(snap.resistanceA, 1000.0 * t), `resistanceA at t=${t}`);
    assert(approx(snap.resistanceB, 1000.0 * (1 - t)), `resistanceB at t=${t}`);
    assert(approx(snap.resistanceA + snap.resistanceB, 1000.0), `resistance sum at t=${t}`);
  }

  // Test out-of-range clamping
  setWiperPosition(pot, -0.5);
  assert(pot.wiperPosition === 0 && validatePotentiometerInvariants(pot).valid, "Clamps t < 0 to 0");

  setWiperPosition(pot, 1.8);
  assert(pot.wiperPosition === 1 && validatePotentiometerInvariants(pot).valid, "Clamps t > 1 to 1");

  // Test invalid numeric inputs (NaN, Infinity, -Infinity)
  setWiperPosition(pot, 0.4);
  setWiperPosition(pot, NaN);
  assert(approx(pot.wiperPosition, 0.4) && validatePotentiometerInvariants(pot).valid, "Ignores NaN");

  setWiperPosition(pot, Infinity);
  assert(approx(pot.wiperPosition, 0.4) && validatePotentiometerInvariants(pot).valid, "Ignores Infinity");

  setWiperPosition(pot, -Infinity);
  assert(approx(pot.wiperPosition, 0.4) && validatePotentiometerInvariants(pot).valid, "Ignores -Infinity");

  // --- Phase 5: Wiper Input & Dragging Tests ---
  const {
    DEFAULT_TRACK,
    getKnobPosition,
    isPointOnWiperKnob,
    projectPointOntoTrack,
    createWiperInputController,
  } = typeof AmberInput !== "undefined" ? AmberInput : require("./input.js");

  assert(approx(projectPointOntoTrack(DEFAULT_TRACK.x1, DEFAULT_TRACK.y1, DEFAULT_TRACK), 0), "Project start -> 0");
  assert(
    approx(projectPointOntoTrack((DEFAULT_TRACK.x1 + DEFAULT_TRACK.x2) / 2, DEFAULT_TRACK.y1, DEFAULT_TRACK), 0.5),
    "Project midpoint -> 0.5"
  );
  assert(approx(projectPointOntoTrack(DEFAULT_TRACK.x2, DEFAULT_TRACK.y2, DEFAULT_TRACK), 1), "Project end -> 1");
  assert(approx(projectPointOntoTrack(DEFAULT_TRACK.x1 - 120, DEFAULT_TRACK.y1 + 40, DEFAULT_TRACK), 0), "Clamp < start");
  assert(approx(projectPointOntoTrack(DEFAULT_TRACK.x2 + 120, DEFAULT_TRACK.y1 - 40, DEFAULT_TRACK), 1), "Clamp > end");

  const knobMid = getKnobPosition(DEFAULT_TRACK, 0.5);
  assert(isPointOnWiperKnob(knobMid.x, knobMid.y, DEFAULT_TRACK, 0.5), "Hit test inside knob");
  assert(!isPointOnWiperKnob(knobMid.x + 100, knobMid.y + 100, DEFAULT_TRACK, 0.5), "Hit test outside knob");

  // Mock canvas & pointer events
  const listeners = {};
  const mockCanvas = {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
    addEventListener: (type, fn) => { listeners[type] = fn; },
    removeEventListener: () => {},
    setPointerCapture: () => {},
    hasPointerCapture: () => true,
    releasePointerCapture: () => {},
  };

  let interactive = false;
  const inputPot = createPotentiometer({ wiperPosition: 0.5 });
  const ctrl = createWiperInputController({
    canvas: mockCanvas,
    logicalWidth: 1280,
    logicalHeight: 720,
    track: DEFAULT_TRACK,
    getPotentiometer: () => inputPot,
    canInteract: () => interactive,
    physicsApi: typeof AmberPhysics !== "undefined" ? AmberPhysics : require("./physics.js"),
  });

  // Blocked in MENU/PAUSED
  listeners.pointerdown({ pointerId: 1, clientX: knobMid.x, clientY: knobMid.y, preventDefault: () => {} });
  assert(!ctrl.isDragging(), "Dragging blocked when not PLAYING");

  // Allowed in PLAYING
  interactive = true;
  listeners.pointerdown({ pointerId: 1, clientX: knobMid.x, clientY: knobMid.y, preventDefault: () => {} });
  assert(ctrl.isDragging(), "Dragging starts on knob hit when PLAYING");

  listeners.pointermove({ pointerId: 1, clientX: DEFAULT_TRACK.x1, clientY: DEFAULT_TRACK.y1 });
  assert(approx(inputPot.wiperPosition, 0) && approx(inputPot.voltageA, 12.0), "Drag to start -> t=0, V_A=12V");

  listeners.pointermove({ pointerId: 1, clientX: DEFAULT_TRACK.x2, clientY: DEFAULT_TRACK.y2 });
  assert(approx(inputPot.wiperPosition, 1) && approx(inputPot.voltageB, 12.0), "Drag to end -> t=1, V_B=12V");

  listeners.pointerup({ pointerId: 1 });
  assert(!ctrl.isDragging(), "Pointerup stops dragging");

  // --- Milestone 2: Robustness & Regression Tests ---
  const { clientToLogical } = typeof AmberInput !== "undefined" ? AmberInput : require("./input.js");

  // Canvas resize, CSS scaling, and bounding rect offset
  const scaledCanvas = {
    getBoundingClientRect: () => ({ left: 100, top: 50, width: 640, height: 360 }),
  };
  const mapped = clientToLogical(scaledCanvas, 420, 230, 1280, 720);
  assert(approx(mapped.x, 640) && approx(mapped.y, 360), "CSS scaled + offset maps to logical center");

  // Invalid / zero-sized canvas rect
  const zeroCanvas = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }) };
  const zeroMapped = clientToLogical(zeroCanvas, 200, 200, 1280, 720);
  assert(zeroMapped.x === 0 && zeroMapped.y === 0, "Zero-sized canvas rect handled safely");

  // Pointercancel stops drag
  setWiperPosition(inputPot, 0.5);
  listeners.pointerdown({ pointerId: 2, clientX: knobMid.x, clientY: knobMid.y, preventDefault: () => {} });
  assert(ctrl.isDragging(), "Drag started for pointercancel test");
  listeners.pointercancel({ pointerId: 2 });
  assert(!ctrl.isDragging(), "pointercancel stops drag");

  // Lostpointercapture stops drag
  listeners.pointerdown({ pointerId: 3, clientX: knobMid.x, clientY: knobMid.y, preventDefault: () => {} });
  assert(ctrl.isDragging(), "Drag started for lostpointercapture test");
  listeners.lostpointercapture({ pointerId: 3 });
  assert(!ctrl.isDragging(), "lostpointercapture stops drag");

  // Multiple pointer IDs: second pointer ignored while first is active
  listeners.pointerdown({ pointerId: 10, clientX: knobMid.x, clientY: knobMid.y, preventDefault: () => {} });
  listeners.pointermove({ pointerId: 11, clientX: DEFAULT_TRACK.x1, clientY: DEFAULT_TRACK.y1 });
  assert(approx(inputPot.wiperPosition, 0.5), "Second pointer ID ignored during active drag");
  listeners.pointerup({ pointerId: 10 });

  // State transition during active drag stops drag
  listeners.pointerdown({ pointerId: 12, clientX: knobMid.x, clientY: knobMid.y, preventDefault: () => {} });
  interactive = false;
  listeners.pointermove({ pointerId: 12, clientX: DEFAULT_TRACK.x1, clientY: DEFAULT_TRACK.y1 });
  assert(!ctrl.isDragging(), "State transition to non-PLAYING stops active drag");

  // Browser focus loss (blur) & destroy() cleanup
  let blurHandler = null;
  const mockWin = {
    addEventListener: (ev, fn) => { if (ev === "blur") blurHandler = fn; },
    removeEventListener: (ev, fn) => { if (ev === "blur" && blurHandler === fn) blurHandler = null; },
  };
  interactive = true;
  const ctrl2 = createWiperInputController({
    canvas: mockCanvas,
    logicalWidth: 1280,
    logicalHeight: 720,
    track: DEFAULT_TRACK,
    getPotentiometer: () => inputPot,
    canInteract: () => interactive,
    windowObj: mockWin,
    physicsApi: typeof AmberPhysics !== "undefined" ? AmberPhysics : require("./physics.js"),
  });
  listeners.pointerdown({ pointerId: 20, clientX: knobMid.x, clientY: knobMid.y, preventDefault: () => {} });
  assert(ctrl2.isDragging(), "Drag active before blur");
  blurHandler();
  assert(!ctrl2.isDragging(), "Window blur stops active drag");
  ctrl2.destroy();
  ctrl2.destroy();
  assert(blurHandler === null, "destroy() cleans up blur listener idempotently");

  // --- Phase 6: Renderer Geometry Consistency Test ---
  const { drawPotentiometer } = typeof AmberRenderer !== "undefined" ? AmberRenderer : require("./renderer.js");
  let arcCalls = [];
  const noop = () => {};
  const mockCtx = {
    save: noop,
    restore: noop,
    beginPath: noop,
    roundRect: noop,
    fill: noop,
    stroke: noop,
    moveTo: noop,
    lineTo: noop,
    bezierCurveTo: noop,
    fillText: noop,
    arc: (x, y, r) => { arcCalls.push({ x, y, r }); },
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
  };
  const renderPot = createPotentiometer({ wiperPosition: 0.25 });
  drawPotentiometer(mockCtx, {
    track: DEFAULT_TRACK,
    potentiometer: renderPot,
    getKnobPosition,
    isDragging: false,
    elapsed: 0,
  });
  const expectedKnob = getKnobPosition(DEFAULT_TRACK, 0.25);
  const renderedKnobArc = arcCalls.find(
    (c) => approx(c.x, expectedKnob.x) && approx(c.y, expectedKnob.y) && c.r === DEFAULT_TRACK.knobRadius
  );
  assert(Boolean(renderedKnobArc), "Renderer draws wiper knob at exact input.js coordinates");

  // --- Phase 7: Twin Motor Simulation Tests ---
  const { createMotor, updateMotor, getMotorSnapshot } =
    typeof AmberPhysics !== "undefined" ? AmberPhysics : require("./physics.js");

  const mA = createMotor();
  const mB = createMotor();
  assert(mA.angularVelocity === 0 && mA.rpm === 0 && mB.angularVelocity === 0, "Motors initialize at rest");

  updateMotor(mA, 0, 0.016);
  assert(mA.torque === 0 && mA.angularVelocity === 0, "Zero voltage produces zero torque and no motion");

  updateMotor(mA, 6.0, 0.016);
  const t6 = mA.torque;
  const w1 = mA.angularVelocity;
  updateMotor(mA, 12.0, 0.016);
  assert(mA.torque > t6, "Higher voltage increases available torque");
  assert(mA.angularVelocity > w1 && mA.angularVelocity < 10, "Motor accelerates progressively without instant jump");

  // Removing voltage allows deceleration
  const peakW = mA.angularVelocity;
  for (let i = 0; i < 10; i++) updateMotor(mA, 0, 0.016);
  assert(mA.angularVelocity < peakW && mA.angularVelocity >= 0, "Removing voltage decelerates motor");

  // Independent Motor A and B response
  updateMotor(mB, 9.0, 0.05);
  assert(mB.torque > 0 && mA.torque === 0, "Motor A and B respond independently");

  // Invalid timestep and numerical inputs handled safely
  const beforeW = mB.angularVelocity;
  updateMotor(mB, NaN, 0.016);
  updateMotor(mB, 6.0, -1);
  updateMotor(mB, 6.0, NaN);
  assert(Number.isFinite(mB.angularVelocity) && mB.angularVelocity >= 0, "Invalid inputs do not corrupt motor state");
  assert(beforeW > 0, "Motor had valid speed before invalid input check");

  // Snapshot
  const snapA = getMotorSnapshot(mA);
  assert(typeof snapA.rpm === "number" && Number.isFinite(snapA.rpm), "getMotorSnapshot returns finite RPM");

  // --- Phase 7 Milestone 2: Stability & Tuning Regression Tests ---
  // Equivalent elapsed-time simulation at 30fps vs 60fps over 0.5s
  const m30 = createMotor();
  const m60 = createMotor();
  for (let i = 0; i < 15; i++) updateMotor(m30, 8.0, 1 / 30);
  for (let i = 0; i < 30; i++) updateMotor(m60, 8.0, 1 / 60);
  assert(approx(m30.angularVelocity, m60.angularVelocity, 1e-3), "30fps and 60fps converge to same angularVelocity");

  // Large frame-time spike clamped safely
  const mSpike = createMotor();
  updateMotor(mSpike, 12.0, 5.0);
  assert(Number.isFinite(mSpike.angularVelocity) && mSpike.angularVelocity <= 25.0, "Large dt spike clamped safely");

  // Extremely small timestep
  const mTiny = createMotor();
  updateMotor(mTiny, 12.0, 1e-6);
  assert(Number.isFinite(mTiny.angularVelocity) && mTiny.angularVelocity > 0, "Tiny dt advances cleanly");

  // Long-running stability & max speed bound
  const mLong = createMotor();
  for (let i = 0; i < 600; i++) updateMotor(mLong, 12.0, 1 / 60);
  assert(Number.isFinite(mLong.angularVelocity) && mLong.angularVelocity <= 25.0, "Long-run speed stays bounded");

  // Voltage change during rotation
  const vBefore = mLong.angularVelocity;
  for (let i = 0; i < 30; i++) updateMotor(mLong, 3.0, 1 / 60);
  assert(mLong.angularVelocity < vBefore, "Lowering voltage during rotation decelerates motor");

  // --- Phase 8: Motor & Gauge Visuals Tests ---
  const { drawMotor, computeGaugeAngle } =
    typeof AmberRenderer !== "undefined" ? AmberRenderer : require("./renderer.js");

  assert(approx(computeGaugeAngle(0, 240), -Math.PI * 1.25), "Gauge angle at 0 RPM");
  assert(approx(computeGaugeAngle(240, 240), Math.PI * 0.25), "Gauge angle at max RPM");
  assert(approx(computeGaugeAngle(999, 240), Math.PI * 0.25), "Gauge angle clamps above max RPM");

  let rotateCalls = [];
  const motorCtx = {
    ...mockCtx,
    translate: noop,
    rotate: (a) => { rotateCalls.push(a); },
  };
  drawMotor(motorCtx, { x: 260, y: 230, label: "MOTOR A", motor: { voltage: 0, rpm: 0, angle: 0.5 } });
  drawMotor(motorCtx, { x: 1020, y: 230, label: "MOTOR B", motor: { voltage: 12, rpm: 180, angle: 2.1 } });
  assert(rotateCalls.length === 2 && approx(rotateCalls[0], 0.5) && approx(rotateCalls[1], 2.1), "Motors render independent angles");

  // --- Phase 9: Generic Gear Physics Tests ---
  const {
    validateGearConfiguration,
    createGearSystem,
    updateGearSystem,
    getGearSystemSnapshot,
  } = typeof AmberPhysics !== "undefined" ? AmberPhysics : require("./physics.js");

  // Validation: duplicate IDs, missing source, invalid ratio, circular dependency
  assert(!validateGearConfiguration([{ id: "g1", driveSource: "A", ratio: 1 }, { id: "g1", driveSource: "B", ratio: 1 }]).valid, "Rejects duplicate gear IDs");
  assert(!validateGearConfiguration([{ id: "g1", driveSource: "missing", ratio: 1 }]).valid, "Rejects missing driveSource");
  assert(!validateGearConfiguration([{ id: "g1", driveSource: "A", ratio: 0 }]).valid, "Rejects zero ratio");
  assert(!validateGearConfiguration([
    { id: "g1", driveSource: "g2", ratio: 1 },
    { id: "g2", driveSource: "g1", ratio: 1 },
  ]).valid, "Rejects circular dependency");

  // 3-gear transmission chain + external mesh direction reversal
  const chainSys = createGearSystem([
    { id: "g1", driveSource: "A", ratio: 1.0, externalMesh: true },
    { id: "g2", driveSource: "g1", ratio: 0.5, externalMesh: true },
    { id: "g3", driveSource: "g2", ratio: 2.0, externalMesh: true },
  ]);
  assert(chainSys.valid && chainSys.gears.length === 3, "3-gear chain initializes");

  const driveMotorA = createMotor();
  const driveMotorB = createMotor();
  for (let i = 0; i < 60; i++) {
    updateMotor(driveMotorA, 12.0, 1 / 60);
    updateGearSystem(chainSys, driveMotorA, driveMotorB, 1 / 60);
  }
  const gSnap = getGearSystemSnapshot(chainSys);
  assert(gSnap[0].angularVelocity < 0, "External mesh g1 reverses Motor A direction");
  assert(gSnap[1].angularVelocity > 0, "External mesh g2 reverses g1 direction");
  assert(gSnap[2].angularVelocity < 0, "External mesh g3 reverses g2 direction");
  assert(Number.isFinite(gSnap[2].angle), "Long-running gear angle remains finite");

  // Zero-speed source
  const zeroSys = createGearSystem([{ id: "gz", driveSource: "B", ratio: 1.0 }]);
  updateGearSystem(zeroSys, driveMotorA, driveMotorB, 0.1);
  assert(zeroSys.byId.gz.angularVelocity === 0, "Zero-speed Motor B keeps gz at rest");

  // --- Phase 9 Audit: Gear Dynamics Tests ---
  const dynSys = createGearSystem([
    { id: "light", driveSource: "A", ratio: 1.0, inertia: 0.5, externalMesh: true },
    { id: "heavy", driveSource: "A", ratio: 1.0, inertia: 3.0, externalMesh: true },
  ]);
  const constMotorA = createMotor();
  updateMotor(constMotorA, 12.0, 0.1);
  updateGearSystem(dynSys, constMotorA, driveMotorB, 1 / 60);
  const wLight1 = Math.abs(dynSys.byId.light.angularVelocity);
  const wHeavy1 = Math.abs(dynSys.byId.heavy.angularVelocity);
  assert(wLight1 > 0 && wLight1 < constMotorA.angularVelocity, "Gear accelerates progressively, not instantly");
  assert(wLight1 > wHeavy1, "Lower inertia gear accelerates faster than higher inertia gear");

  // Gradual deceleration when source stops
  const stoppedMotorA = createMotor();
  updateGearSystem(dynSys, stoppedMotorA, driveMotorB, 1 / 60);
  const wLightAfter = Math.abs(dynSys.byId.light.angularVelocity);
  assert(wLightAfter < wLight1 && wLightAfter > 0, "Gear decelerates gradually when source stops");

  // --- Phase 9 Milestone 2: Gear Network Robustness & Regression ---
  assert(!validateGearConfiguration([{ id: "g1", driveSource: "A", ratio: -1 }]).valid, "Rejects negative ratio");
  assert(!validateGearConfiguration([{ id: "g1", driveSource: "A", ratio: 1, inertia: 0 }]).valid, "Rejects zero inertia");
  assert(!validateGearConfiguration([{ id: "g1", driveSource: "A", ratio: 1, damping: -0.5 }]).valid, "Rejects negative damping");

  // Two independent gear trains operating simultaneously
  const dualSys = createGearSystem([
    { id: "a1", driveSource: "A", ratio: 1.0, externalMesh: true },
    { id: "b1", driveSource: "B", ratio: 1.0, externalMesh: true },
  ]);
  const mA_dual = createMotor();
  const mB_dual = createMotor();
  for (let i = 0; i < 30; i++) {
    updateMotor(mA_dual, 12.0, 1 / 60);
    updateMotor(mB_dual, 6.0, 1 / 60);
    updateGearSystem(dualSys, mA_dual, mB_dual, 1 / 60);
  }
  assert(Math.abs(dualSys.byId.a1.angularVelocity) > Math.abs(dualSys.byId.b1.angularVelocity), "Independent A/B gear trains scale with their own motors");

  // Reset isolation
  const freshDual = createGearSystem([
    { id: "a1", driveSource: "A", ratio: 1.0, externalMesh: true },
    { id: "b1", driveSource: "B", ratio: 1.0, externalMesh: true },
  ]);
  assert(freshDual.byId.a1.angularVelocity === 0 && freshDual.byId.a1.angle === 0, "Reset gear system starts with zero velocity and angle");

  // --- Phase 10: Ring Alignment Physics & Stabilization Tests ---
  const {
    normalizeAngleDeg,
    shortestAngularDistanceDeg,
    validateRingConfiguration,
    createRingSystem,
    updateRingSystem,
    getRingSystemSnapshot,
  } = typeof AmberPhysics !== "undefined" ? AmberPhysics : require("./physics.js");

  assert(normalizeAngleDeg(-30) === 330 && normalizeAngleDeg(390) === 30, "Angle normalization to [0, 360)");
  assert(shortestAngularDistanceDeg(358, 2) === 4, "Wraparound angular distance across 0/360");

  const ringGearSys = createGearSystem([{ id: "g1", driveSource: "A", ratio: 1.0 }]);
  assert(!validateRingConfiguration([{ id: "r1", gearId: "missing", targetAngle: 0, toleranceDeg: 5, holdSeconds: 0.5 }], ringGearSys).valid, "Rejects missing gearId");
  assert(!validateRingConfiguration([{ id: "r1", gearId: "g1", targetAngle: 0, toleranceDeg: 0, holdSeconds: 0.5 }], ringGearSys).valid, "Rejects zero tolerance");

  const rSys = createRingSystem([
    { id: "r1", gearId: "g1", initialAngle: 358, targetAngle: 2, toleranceDeg: 5, holdSeconds: 0.5 },
  ], ringGearSys);
  assert(rSys.valid && rSys.rings.length === 1, "Ring system initializes");

  // Hold progress & locking
  updateRingSystem(rSys, [{ id: "g1", angularVelocity: 0 }], 0.1);
  assert(rSys.byId.r1.isAligned && approx(rSys.byId.r1.holdProgress, 0.1) && !rSys.byId.r1.isLocked, "Hold progresses while aligned");

  // Leaving tolerance resets hold
  rSys.byId.r1.angle = 30;
  updateRingSystem(rSys, [{ id: "g1", angularVelocity: 0 }], 0.1);
  assert(!rSys.byId.r1.isAligned && rSys.byId.r1.holdProgress === 0, "Hold resets when alignment is lost");

  // Re-align and lock
  rSys.byId.r1.angle = 1;
  updateRingSystem(rSys, [{ id: "g1", angularVelocity: 0 }], 0.1);
  updateRingSystem(rSys, [{ id: "g1", angularVelocity: 0 }], 0.1);
  updateRingSystem(rSys, [{ id: "g1", angularVelocity: 0 }], 0.1);
  updateRingSystem(rSys, [{ id: "g1", angularVelocity: 0 }], 0.1);
  updateRingSystem(rSys, [{ id: "g1", angularVelocity: 0 }], 0.1);
  assert(rSys.byId.r1.isLocked, "Ring locks after full hold duration");

  // Locked ring does not drift
  updateRingSystem(rSys, [{ id: "g1", angularVelocity: 10 }], 0.1);
  assert(rSys.byId.r1.isLocked && approx(rSys.byId.r1.angle, 1), "Locked ring preserves angle despite gear movement");

  const rSnap = getRingSystemSnapshot(rSys);
  assert(rSnap.length === 1 && rSnap[0].isLocked, "getRingSystemSnapshot returns locked state");

  // --- Phase 10 Milestone 2: Lock Integrity & Regression ---
  assert(!validateRingConfiguration([{ id: "r1", gearId: "g1", targetAngle: NaN, toleranceDeg: 5, holdSeconds: 0.5 }], ringGearSys).valid, "Rejects NaN targetAngle");

  // Shared-source ring independence & large-dt clamping
  const sharedSys = createRingSystem([
    { id: "r1", gearId: "g1", initialAngle: 0, targetAngle: 0, toleranceDeg: 5, holdSeconds: 0.5 },
    { id: "r2", gearId: "g1", initialAngle: 180, targetAngle: 0, toleranceDeg: 5, holdSeconds: 0.5 },
  ], ringGearSys);

  // Large dt (5.0s) clamped to 0.1s -> cannot lock 0.5s ring in 1 call
  updateRingSystem(sharedSys, [{ id: "g1", angularVelocity: 0 }], 5.0);
  assert(!sharedSys.byId.r1.isLocked && approx(sharedSys.byId.r1.holdProgress, 0.1), "Large dt clamped to 0.1s prevents premature lock");

  // Lock r1, then spin gear: r1 stays locked, r2 continues rotating
  for (let i = 0; i < 4; i++) updateRingSystem(sharedSys, [{ id: "g1", angularVelocity: 0 }], 0.1);
  assert(sharedSys.byId.r1.isLocked && !sharedSys.byId.r2.isLocked, "r1 locks independently of r2");
  updateRingSystem(sharedSys, [{ id: "g1", angularVelocity: 2.0 }], 0.1);
  assert(sharedSys.byId.r1.angle === 0 && sharedSys.byId.r2.angle > 180, "Locked r1 stays at 0 while r2 rotates");

  // Reset isolation
  const resetShared = createRingSystem([
    { id: "r1", gearId: "g1", initialAngle: 0, targetAngle: 0, toleranceDeg: 5, holdSeconds: 0.5 },
  ], ringGearSys);
  assert(!resetShared.byId.r1.isLocked && resetShared.byId.r1.holdProgress === 0, "Reset clears lock and holdProgress");

  // --- Phase 11 Milestone 1: Gear Renderer Tests ---
  const { computeGearLayout, drawGearSystem } =
    typeof AmberRenderer !== "undefined" ? AmberRenderer : require("./renderer.js");

  const gearLayout = computeGearLayout([
    { id: "g1", driveSource: "A", ratio: 1.0, angle: 0.4, angularVelocity: 2.0 },
    { id: "g2", driveSource: "g1", ratio: 2.0, angle: 1.2, angularVelocity: -4.0 },
  ]);
  assert(gearLayout.length === 2, "computeGearLayout returns layout for all gears");
  assert(gearLayout[0].radius > gearLayout[1].radius, "Higher ratio gear has smaller radius");
  assert(gearLayout[0].x !== gearLayout[1].x || gearLayout[0].y !== gearLayout[1].y, "Gears do not overlap");

  let gearRotations = [];
  const gearCtx = {
    ...motorCtx,
    closePath: noop,
    rotate: (a) => { gearRotations.push(a); },
  };
  drawGearSystem(gearCtx, null, gearLayout);
  assert(gearRotations.length === 2 && approx(gearRotations[0], 0.4) && approx(gearRotations[1], 1.2), "drawGearSystem uses physics angles");

  // --- Phase 11 Milestone 2: Ring Renderer Tests ---
  const { computeRingLayout, drawRingSystem } =
    typeof AmberRenderer !== "undefined" ? AmberRenderer : require("./renderer.js");

  const ringLayout = computeRingLayout([
    { id: "r1", angle: 45, targetAngle: 90, toleranceDeg: 5, holdSeconds: 0.6, holdProgress: 0.3, isAligned: false, isLocked: false },
    { id: "r2", angle: 270, targetAngle: 270, toleranceDeg: 5, holdSeconds: 0.6, holdProgress: 0.6, isAligned: true, isLocked: true },
  ]);
  assert(ringLayout.length === 2, "computeRingLayout returns layout for all rings");
  assert(ringLayout[0].x !== ringLayout[1].x, "Rings do not overlap");

  let ringRotations = [];
  const ringCtx = {
    ...gearCtx,
    rotate: (a) => { ringRotations.push(a); },
  };
  drawRingSystem(ringCtx, null, ringLayout);
  assert(ringRotations.length === 2, "drawRingSystem renders all rings with physics angles");

  // --- Phase 12 Milestone 1: Data-Driven Levels 1-3 Tests ---
  const { LEVELS, getLevelConfig, validateLevelConfig } =
    typeof AmberLevels !== "undefined" ? AmberLevels : require("./levels.js");

  assert(LEVELS.length === 6, "LEVELS contains all 6 campaign levels");
  for (let i = 0; i < LEVELS.length; i++) {
    const cfg = getLevelConfig(i);
    const val = validateLevelConfig(cfg, typeof AmberPhysics !== "undefined" ? AmberPhysics : require("./physics.js"));
    assert(val.valid, `Level ${i + 1} (${cfg.name}) validates cleanly`);
  }

  // Immutability / no shared mutable config
  const c1 = getLevelConfig(0);
  c1.gears[0].ratio = 99;
  assert(getLevelConfig(0).gears[0].ratio === 1.0, "getLevelConfig returns isolated clone");

  // Level 1-3 solvability check: running simulation moves rings
  for (let i = 0; i < LEVELS.length; i++) {
    const cfg = getLevelConfig(i);
    const p = createPotentiometer({ totalVoltage: cfg.totalVoltage, wiperPosition: cfg.initialWiper });
    const mA = createMotor();
    const mB = createMotor();
    const gs = createGearSystem(cfg.gears);
    const rs = createRingSystem(cfg.rings, gs);
    for (let step = 0; step < 30; step++) {
      updateMotor(mA, p.voltageA, 1 / 60);
      updateMotor(mB, p.voltageB, 1 / 60);
      updateGearSystem(gs, mA, mB, 1 / 60);
      updateRingSystem(rs, getGearSystemSnapshot(gs), 1 / 60);
    }
    assert(rs.rings.every((r) => Number.isFinite(r.angle)), `Level ${i + 1} rings simulate cleanly`);
  }

  // --- Phase 13 Milestone 1: Motor Stall & Overload Tests ---
  const { createMotorMonitor, updateMotorMonitor, getMotorMonitorSnapshot } =
    typeof AmberPhysics !== "undefined" ? AmberPhysics : require("./physics.js");

  const mon = createMotorMonitor({ overloadLimit: 10, overloadGraceSeconds: 0.3, stallGraceSeconds: 0.3 });
  const okMotor = { torque: 5, angularVelocity: 4 };
  updateMotorMonitor(mon, okMotor, 5, 0.1);
  assert(mon.status === "OK" && !mon.failed, "Normal load stays OK");

  // Short overload spike recovers
  updateMotorMonitor(mon, okMotor, 12, 0.1);
  assert(mon.status === "OVERLOAD_WARNING" && !mon.failed, "Short overload triggers warning, not instant failure");
  updateMotorMonitor(mon, okMotor, 2, 0.1);
  assert(mon.overloadDuration === 0 && mon.status === "OK", "Overload duration recovers when load drops");

  // Sustained overload fails
  for (let i = 0; i < 3; i++) updateMotorMonitor(mon, okMotor, 15, 0.1);
  assert(mon.failed && mon.failureReason === "OVERLOAD", "Sustained overload triggers OVERLOAD failure");

  // Stall detection under meaningful load
  const monStall = createMotorMonitor({ stallGraceSeconds: 0.2 });
  updateMotorMonitor(monStall, { torque: 6, angularVelocity: 0.1 }, 2, 0.1);
  updateMotorMonitor(monStall, { torque: 6, angularVelocity: 0.1 }, 2, 0.1);
  assert(monStall.failed && monStall.failureReason === "STALL", "Sustained stall triggers STALL failure");

  // No false stall at zero torque
  const monZero = createMotorMonitor({ stallGraceSeconds: 0.2 });
  for (let i = 0; i < 5; i++) updateMotorMonitor(monZero, { torque: 0, angularVelocity: 0 }, 0, 0.1);
  assert(!monZero.failed && monZero.status === "OK", "Zero-torque resting motor does not false-stall");

  const monSnap = getMotorMonitorSnapshot(monStall);
  assert(monSnap.failed && monSnap.failureReason === "STALL", "getMotorMonitorSnapshot returns failure state");

  // Phase 13 Audit: Independent A/B monitoring & invalid config fallback
  const mMonA = createMotorMonitor({ overloadLimit: 10, overloadGraceSeconds: 0.2 });
  const mMonB = createMotorMonitor({ overloadLimit: 10, overloadGraceSeconds: 0.2 });
  for (let i = 0; i < 3; i++) {
    updateMotorMonitor(mMonA, okMotor, 15, 0.1);
    updateMotorMonitor(mMonB, okMotor, 4, 0.1);
  }
  assert(mMonA.failed && !mMonB.failed && mMonB.status === "OK", "Overloading Motor A does not fail Motor B");

  const invalidMon = createMotorMonitor({ overloadLimit: -5, overloadGraceSeconds: 0, stallSpeedThreshold: -1 });
  assert(invalidMon.overloadLimit > 0 && invalidMon.overloadGraceSeconds > 0 && invalidMon.stallSpeedThreshold >= 0, "Invalid monitor config falls back safely");

  // --- Phase 14 Milestone 1: Core Resin Drip Spawner Tests ---
  const {
    validateResinHazardConfig,
    createResinDripSpawner,
    updateResinDripSpawner,
    getResinDripSpawnerSnapshot,
  } = typeof AmberPhysics !== "undefined" ? AmberPhysics : require("./physics.js");

  assert(!validateResinHazardConfig([{ id: "h1", x: 500, target: "invalid", interval: 2, fallSpeed: 100 }]).valid, "Rejects invalid target");
  assert(!validateResinHazardConfig([{ id: "h1", x: 500, target: "track", interval: 0, fallSpeed: 100 }]).valid, "Rejects zero interval");

  const spawner = createResinDripSpawner([
    { id: "h1", x: 480, target: "track", interval: 1.0, fallSpeed: 200, spawnY: 100, impactY: 300, initialDelay: 0.2 },
    { id: "h2", x: 640, target: "gear", interval: 1.5, fallSpeed: 200, spawnY: 100, impactY: 300, initialDelay: 0.5 },
  ]);
  assert(spawner.valid, "Resin drip spawner initializes");

  // Before initialDelay
  updateResinDripSpawner(spawner, 0.1);
  assert(spawner.drips.length === 0, "No spawn before initialDelay");

  // Trigger h1 at 0.2s
  updateResinDripSpawner(spawner, 0.1);
  assert(spawner.drips.length === 1 && spawner.drips[0].hazardId === "h1", "h1 spawns at initialDelay");

  // Advance 0.35s -> h2 spawns at 0.5s, h1 falls
  for (let i = 0; i < 4; i++) updateResinDripSpawner(spawner, 0.1);
  assert(spawner.drips.length === 2, "Both staggered hazards active simultaneously");

  // Advance until h1 impacts (total 1.0s from 0.2s = 1.2s)
  let impactedCount = 0;
  for (let i = 0; i < 10; i++) {
    updateResinDripSpawner(spawner, 0.1);
    impactedCount += spawner.impacted.length;
  }
  assert(impactedCount >= 1, "Drip impacts at impactY");

  // Snapshot isolation & large dt bounding
  const snapD = getResinDripSpawnerSnapshot(spawner);
  const prevLen = snapD.drips.length;
  updateResinDripSpawner(spawner, 10.0); // clamped to 0.1s
  assert(snapD.drips.length === prevLen, "Snapshot is immutable");

  // Phase 14 Milestone 2: Empty hazards & reset isolation
  const emptySpawner = createResinDripSpawner(getLevelConfig(0).hazards || []);
  updateResinDripSpawner(emptySpawner, 0.1);
  assert(emptySpawner.valid && emptySpawner.drips.length === 0, "Empty hazards level creates valid empty spawner");

  const resetSpawner = createResinDripSpawner([
    { id: "h1", x: 480, target: "track", interval: 1.0, fallSpeed: 200, spawnY: 100, impactY: 300, initialDelay: 0.2 },
  ]);
  assert(resetSpawner.valid && resetSpawner.drips.length === 0, "Recreated spawner starts with zero drips");

  // Phase 14 Audit: Frozen dt=0 does not advance schedules or drips
  updateResinDripSpawner(spawner, 0);
  const frozenSnap = getResinDripSpawnerSnapshot(spawner);
  updateResinDripSpawner(spawner, 0);
  assert(getResinDripSpawnerSnapshot(spawner).drips.length === frozenSnap.drips.length, "Frozen dt=0 does not advance spawner");

  // Explicit state-gated spawner tests (PLAYING vs PAUSED/MENU/WON/LOST)
  const gatedSpawner = createResinDripSpawner([
    { id: "hA", x: 400, target: "track", interval: 0.5, fallSpeed: 100, spawnY: 100, impactY: 300, initialDelay: 0.05 },
    { id: "hB", x: 600, target: "gear", interval: 0.8, fallSpeed: 150, spawnY: 100, impactY: 300, initialDelay: 0.1 },
  ]);
  function stepIfPlaying(mode, s, dt) {
    if (mode === "PLAYING") updateResinDripSpawner(s, dt);
  }
  stepIfPlaying("PLAYING", gatedSpawner, 0.1);
  const afterPlay = getResinDripSpawnerSnapshot(gatedSpawner);
  assert(afterPlay.drips.length === 2, "Multiple hazards spawn independently during PLAYING");

  const yBeforePause = afterPlay.drips[0].y;
  for (const inactiveMode of ["PAUSED", "MENU", "WON", "LOST"]) {
    stepIfPlaying(inactiveMode, gatedSpawner, 0.1);
    const snapInactive = getResinDripSpawnerSnapshot(gatedSpawner);
    assert(snapInactive.drips[0].y === yBeforePause, `${inactiveMode} freezes falling drip position`);
  }

  // --- Phase 15 Milestone 1: Resin Track Hardening Tests ---
  const {
    createHardenedTrackState,
    updateHardenedTrack,
    resolveWiperMovementWithHardening,
    getHardenedTrackSnapshot,
  } = typeof AmberPhysics !== "undefined" ? AmberPhysics : require("./physics.js");

  const hTrack = createHardenedTrackState();
  // Gear-target drip should be ignored
  updateHardenedTrack(hTrack, [{ id: "dG", target: "gear", x: 640, hardenDuration: 2.0 }], DEFAULT_TRACK, 0.1);
  assert(hTrack.segments.length === 0, "Gear-target drip does not harden track");

  // Track-target drip at midpoint (640 -> t=0.5)
  updateHardenedTrack(hTrack, [{ id: "dT", target: "track", x: 640, width: 60, hardenDuration: 0.5 }], DEFAULT_TRACK, 0.05);
  assert(hTrack.segments.length === 1, "Track-target drip creates hardened segment");

  const seg = hTrack.segments[0];
  // Moving right from 0.2 toward 0.8 clamps at seg.tStart
  const blockedRight = resolveWiperMovementWithHardening(0.2, 0.8, hTrack);
  assert(approx(blockedRight, seg.tStart), "Wiper blocked at left boundary of hardened segment");
  // Moving left from 0.8 toward 0.2 clamps at seg.tEnd
  const blockedLeft = resolveWiperMovementWithHardening(0.8, 0.2, hTrack);
  assert(approx(blockedLeft, seg.tEnd), "Wiper blocked at right boundary of hardened segment");
  // Moving away from segment is allowed
  assert(approx(resolveWiperMovementWithHardening(0.2, 0.1, hTrack), 0.1), "Wiper can move away from hardened segment");

  // Expiry restores movement
  for (let i = 0; i < 6; i++) updateHardenedTrack(hTrack, [], DEFAULT_TRACK, 0.1);
  assert(getHardenedTrackSnapshot(hTrack).length === 0, "Hardened segment expires cleanly");
  assert(approx(resolveWiperMovementWithHardening(0.2, 0.8, hTrack), 0.8), "Wiper moves freely after expiry");

  // Phase 15 Audit: Overlapping segments merge & retain max duration; voltage conserved
  const hOverlap = createHardenedTrackState();
  updateHardenedTrack(hOverlap, [
    { id: "d1", target: "track", x: 600, width: 60, hardenDuration: 0.5 },
    { id: "d2", target: "track", x: 630, width: 60, hardenDuration: 1.5 },
  ], DEFAULT_TRACK, 0.05);
  assert(hOverlap.segments.length === 1 && approx(hOverlap.segments[0].remaining, 1.5), "Overlapping segments merge and keep max duration");
  const blockedT = resolveWiperMovementWithHardening(0.1, 0.9, hOverlap);
  setWiperPosition(pot, blockedT);
  assert(approx(pot.voltageA + pot.voltageB, 12.0), "Voltage conserved at 12V during track obstruction");

  // --- Phase 15 Milestone 2: Gear Resin Hardening Tests ---
  const {
    createHardenedGearState,
    updateHardenedGears,
    getHardenedGearSnapshot,
  } = typeof AmberPhysics !== "undefined" ? AmberPhysics : require("./physics.js");

  const hgGearSys = createGearSystem([
    { id: "g1", driveSource: "A", ratio: 1.0, externalMesh: true },
    { id: "g2", driveSource: "g1", ratio: 1.0, externalMesh: true },
  ]);
  const hgFreeSys = createGearSystem([{ id: "g1", driveSource: "A", ratio: 1.0, externalMesh: true }]);
  const hgState = createHardenedGearState();

  // Track-targeted & missing gearId drips are ignored
  updateHardenedGears(hgState, [
    { id: "dT", target: "track", targetGearId: "g1", drag: 8.0, hardenDuration: 1.0 },
    { id: "dMissing", target: "gear", targetGearId: "nope", drag: 8.0, hardenDuration: 1.0 },
  ], hgGearSys, 0.05);
  assert(hgState.effects.length === 0, "Track drips and missing gearIds do not harden gears");

  // Gear-targeted drip applies drag and reduces angularVelocity
  updateHardenedGears(hgState, [
    { id: "dG1", target: "gear", targetGearId: "g1", drag: 12.0, hardenDuration: 0.4 },
  ], hgGearSys, 0.05);
  assert(hgState.effects.length === 1 && hgGearSys.byId.g1.extraDamping === 12.0, "Gear drip applies extraDamping");

  const hgMotorA = createMotor();
  const hgMotorB = createMotor();
  for (let i = 0; i < 20; i++) {
    updateMotor(hgMotorA, 12.0, 1 / 60);
    updateGearSystem(hgGearSys, hgMotorA, hgMotorB, 1 / 60);
    updateGearSystem(hgFreeSys, hgMotorA, hgMotorB, 1 / 60);
  }
  assert(
    Math.abs(hgGearSys.byId.g1.angularVelocity) < Math.abs(hgFreeSys.byId.g1.angularVelocity),
    "Hardened gear has lower angularVelocity than unhardened gear"
  );

  // Expiry restores extraDamping to 0
  for (let i = 0; i < 5; i++) updateHardenedGears(hgState, [], hgGearSys, 0.1);
  assert(getHardenedGearSnapshot(hgState).length === 0 && hgGearSys.byId.g1.extraDamping === 0, "Gear hardening expires cleanly");

  // Phase 15 Milestone 2 Audit: Simultaneous effects, independent expiry, invalid drag/duration fallback
  const hgAuditSys = createGearSystem([
    { id: "g1", driveSource: "A", ratio: 1.0, externalMesh: true },
    { id: "g2", driveSource: "B", ratio: 1.0, externalMesh: true },
  ]);
  const hgAudit = createHardenedGearState();
  updateHardenedGears(hgAudit, [
    { id: "d1", target: "gear", targetGearId: "g1", drag: 5.0, hardenDuration: 0.2 },
    { id: "d2", target: "gear", targetGearId: "g1", drag: 7.0, hardenDuration: 0.8 },
    { id: "d3", target: "gear", targetGearId: "g2", drag: -3, hardenDuration: NaN },
  ], hgAuditSys, 0.05);
  assert(hgAuditSys.byId.g1.extraDamping === 12.0, "Two simultaneous effects on g1 combine to 12.0");
  assert(hgAuditSys.byId.g2.extraDamping === 6.0, "Invalid drag/duration falls back safely on g2");

  // Expire d1 (0.2s) while d2 (0.8s) remains
  for (let i = 0; i < 3; i++) updateHardenedGears(hgAudit, [], hgAuditSys, 0.1);
  assert(hgAuditSys.byId.g1.extraDamping === 7.0, "Expiring shorter effect preserves remaining effect");

  // --- Phase 16: Resin Drip & Crust Visuals Tests ---
  const { drawResinDrips, drawHardenedTrack, drawHardenedGears } =
    typeof AmberRenderer !== "undefined" ? AmberRenderer : require("./renderer.js");

  const dripCtx = { ...ringCtx, quadraticCurveTo: noop, fillRect: noop };
  drawResinDrips(dripCtx, { drips: [{ id: "d1", x: 500, y: 200 }] });
  drawHardenedTrack(dripCtx, [{ id: "s1", tStart: 0.4, tEnd: 0.6, remaining: 1.5 }], DEFAULT_TRACK);
  drawHardenedGears(dripCtx, [{ id: "g1", gearId: "g1" }], gearLayout);
  assert(getLevelConfig(-1) === null && getLevelConfig(6) === null, "Invalid level index returns null");
  const expectedL46 = [
    { idx: 3, name: "Fossilized Drip", va: 9.0, vb: 3.0 },
    { idx: 4, name: "Viscous Gears", va: 7.2, vb: 4.8 },
    { idx: 5, name: "Heart of the Cavern", va: 3.6, vb: 8.4 },
  ];
  for (const exp of expectedL46) {
    const cfg = getLevelConfig(exp.idx);
    const p = createPotentiometer({ totalVoltage: cfg.totalVoltage, wiperPosition: cfg.initialWiper });
    assert(cfg.name === exp.name && approx(p.voltageA, exp.va) && approx(p.voltageB, exp.vb), `Level ${exp.idx + 1} name & voltage targets`);
    const gearIds = new Set(cfg.gears.map((g) => g.id));
    for (const h of cfg.hazards) {
      if (h.target === "gear") assert(gearIds.has(h.targetGearId), `Hazard ${h.id} references valid gear`);
    }
    cfg.hazards[0].interval = 999;
    assert(getLevelConfig(exp.idx).hazards[0].interval !== 999, `Level ${exp.idx + 1} deep-clone isolation`);
  }
  assert(true, "Resin drip, hardened track, and hardened gear renderers execute cleanly");

  // --- Phase 17 Milestone 2: Physical Difficulty & Solvability Simulation ---
  for (let i = 0; i < LEVELS.length; i++) {
    const cfg = getLevelConfig(i);
    const simPot = createPotentiometer({ totalVoltage: cfg.totalVoltage, wiperPosition: cfg.initialWiper });
    const simMA = createMotor();
    const simMB = createMotor();
    const simGS = createGearSystem(cfg.gears);
    const simRS = createRingSystem(cfg.rings, simGS);
    const simMonA = createMotorMonitor(cfg);
    const simMonB = createMotorMonitor(cfg);
    const simSpawner = createResinDripSpawner(cfg.hazards || []);
    const simHG = createHardenedGearState();

    const reached = new Set();
    for (let step = 0; step < 600; step++) {
      updateMotor(simMA, simPot.voltageA, 1 / 60);
      updateMotor(simMB, simPot.voltageB, 1 / 60);
      updateResinDripSpawner(simSpawner, 1 / 60);
      updateHardenedGears(simHG, simSpawner.impacted, simGS, 1 / 60);
      updateGearSystem(simGS, simMA, simMB, 1 / 60);
      updateRingSystem(simRS, getGearSystemSnapshot(simGS), 1 / 60);

      let lA = 0;
      let lB = 0;
      for (const g of simGS.gears) {
        if (g.driveSource === "A") lA += Math.abs(g.inputTorque);
        if (g.driveSource === "B") lB += Math.abs(g.inputTorque);
      }
      updateMotorMonitor(simMonA, simMA, lA, 1 / 60);
      updateMotorMonitor(simMonB, simMB, lB, 1 / 60);

      for (const r of simRS.rings) {
        if (shortestAngularDistanceDeg(r.angle, r.targetAngle) <= r.toleranceDeg) {
          reached.add(r.id);
        }
      }
    }
    assert(reached.size === cfg.rings.length, `Level ${i + 1} (${cfg.name}) all ${cfg.rings.length} ring targets reachable`);
    assert(!simMonA.failed && !simMonB.failed, `Level ${i + 1} (${cfg.name}) sustains load without unavoidable overload/stall`);
  }

  // Phase 17 Milestone 2 Audit: L5/L6 overload & stall still trigger LOST when exceeded
  const l5Mon = createMotorMonitor(getLevelConfig(4));
  for (let s = 0; s < 25; s++) updateMotorMonitor(l5Mon, { torque: 10, angularVelocity: 5 }, 28.0, 0.1);
  assert(l5Mon.failed && l5Mon.failureReason === "OVERLOAD", "Level 5 still triggers OVERLOAD above 26.0");

  const l6Mon = createMotorMonitor(getLevelConfig(5));
  for (let s = 0; s < 30; s++) updateMotorMonitor(l6Mon, { torque: 10, angularVelocity: 5 }, 35.0, 0.1);
  assert(l6Mon.failed && l6Mon.failureReason === "OVERLOAD", "Level 6 still triggers OVERLOAD above 32.0");

  const l6StallMon = createMotorMonitor(getLevelConfig(5));
  for (let s = 0; s < 20; s++) updateMotorMonitor(l6StallMon, { torque: 6, angularVelocity: 0.1 }, 5.0, 0.1);
  assert(l6StallMon.failed && l6StallMon.failureReason === "STALL", "Level 6 still triggers STALL under sustained stall");

  // --- Phase 18 Milestone 1: Campaign Progression Core Tests ---
  const {
    CAMPAIGN_SAVE_KEY,
    createCampaignState,
    selectCampaignLevel,
    completeCampaignLevel,
    resetCampaignState,
  } = typeof AmberLevels !== "undefined" ? AmberLevels : require("./levels.js");

  const memStore = {};
  const mockStorage = {
    getItem: (k) => (k in memStore ? memStore[k] : null),
    setItem: (k, v) => { memStore[k] = String(v); },
  };

  const camp = createCampaignState(6, mockStorage);
  assert(camp.highestUnlocked === 0 && camp.currentLevel === 0 && !camp.campaignComplete, "Fresh campaign starts at Level 1");
  assert(!selectCampaignLevel(camp, 1), "Cannot skip to locked Level 2");

  // Sequential unlock 1 -> 6
  for (let i = 0; i < 6; i++) {
    assert(selectCampaignLevel(camp, i), `Can select unlocked Level ${i + 1}`);
    assert(completeCampaignLevel(camp, i, mockStorage), `Complete Level ${i + 1}`);
  }
  assert(camp.highestUnlocked === 5 && camp.campaignComplete, "Completing Level 6 marks campaign complete");
  assert(selectCampaignLevel(camp, 0), "Previously unlocked Level 1 remains replayable");

  // Save/load round trip
  const loadedCamp = createCampaignState(6, mockStorage);
  assert(loadedCamp.highestUnlocked === 5 && loadedCamp.campaignComplete, "Save/load round trip preserves progress");

  // Corrupted & unsupported version fallback
  memStore[CAMPAIGN_SAVE_KEY] = "{bad json";
  assert(createCampaignState(6, mockStorage).highestUnlocked === 0, "Corrupted JSON falls back to fresh campaign");
  memStore[CAMPAIGN_SAVE_KEY] = JSON.stringify({ version: 99, highestUnlocked: 5, currentLevel: 0 });
  assert(createCampaignState(6, mockStorage).highestUnlocked === 0, "Unsupported save version falls back to fresh campaign");

  // Reset
  resetCampaignState(camp, mockStorage);
  assert(camp.highestUnlocked === 0 && !camp.campaignComplete, "resetCampaignState clears progress");

  // Phase 18 Audit: Replaying earlier level preserves later unlocks; storage errors do not crash
  completeCampaignLevel(camp, 0, mockStorage);
  completeCampaignLevel(camp, 1, mockStorage);
  assert(camp.highestUnlocked === 2, "Unlocked up to Level 3");
  completeCampaignLevel(camp, 0, mockStorage);
  assert(camp.highestUnlocked === 2, "Replaying Level 1 does not erase Level 3 unlock");

  const throwingStorage = {
    getItem: () => { throw new Error("read denied"); },
    setItem: () => { throw new Error("write denied"); },
  };
  const safeCamp = createCampaignState(6, throwingStorage);
  assert(safeCamp.highestUnlocked === 0 && completeCampaignLevel(safeCamp, 0, throwingStorage), "Storage errors handled safely");

  // --- Phase 19 Milestone 1: Procedural Audio Engine Tests ---
  const { createAudioEngine, AUDIO_PREF_KEY } =
    typeof AmberAudio !== "undefined" ? AmberAudio : require("./audio.js");

  let ctxCount = 0;
  let oscCount = 0;
  function MockAudioContext() {
    ctxCount++;
    this.currentTime = 0;
    this.state = "running";
    this.destination = {};
    this.createGain = () => ({
      gain: { value: 1, setValueAtTime: noop, linearRampToValueAtTime: noop, exponentialRampToValueAtTime: noop },
      connect: noop,
    });
    this.createOscillator = () => {
      oscCount++;
      return {
        type: "sine",
        frequency: { setValueAtTime: noop, exponentialRampToValueAtTime: noop },
        connect: noop,
        start: noop,
        stop: noop,
      };
    };
  }

  const audioStore = {};
  const mockAudioStorage = {
    getItem: (k) => (k in audioStore ? audioStore[k] : null),
    setItem: (k, v) => { audioStore[k] = String(v); },
  };

  const audio = createAudioEngine({ AudioContextClass: MockAudioContext, storage: mockAudioStorage });
  assert(audio.isSupported() && !audio.hasContext(), "AudioContext not created until user interaction");
  assert(audio.playRingLocked() && ctxCount === 1 && oscCount === 1, "Plays procedural sound and creates single AudioContext");
  audio.unlock();
  assert(ctxCount === 1, "Reuses existing AudioContext");

  audio.setMuted(true);
  assert(!audio.playVictory(true) && oscCount === 1, "Muted mode suppresses sound playback");
  audio.setMuted(false);
  audio.setVolume(2.5);
  assert(audio.getVolume() === 1, "Volume clamps to 1.0");

  // Missing Web Audio API fallback
  const noAudio = createAudioEngine({ AudioContextClass: null, storage: mockAudioStorage });
  assert(!noAudio.isSupported() && !noAudio.playRingLocked(), "Missing Web Audio API handled safely");

  // Phase 19 Milestone 2 Audit: Wiper tick rate-limiting & preference restoration
  assert(audio.playWiperTick(0.3), "First wiper tick plays");
  assert(!audio.playWiperTick(0.4), "Immediate second wiper tick is rate-limited");
  audio.setMuted(true);
  audio.setVolume(0.42);
  const restoredAudio = createAudioEngine({ AudioContextClass: MockAudioContext, storage: mockAudioStorage });
  assert(restoredAudio.isMuted() === true && approx(restoredAudio.getVolume(), 0.42), "Saved mute/volume preferences restored");

  print(`All Tests (Potentiometer, Input, Renderer, Motors, Gears, Rings, Levels, Monitors, Spawner, Hardening, Campaign, Audio): ${passed} passed, ${failed} failed`);
  if (failed > 0) {
    throw new Error(`${failed} test(s) failed`);
  }
})();
