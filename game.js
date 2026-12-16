(() => {
  "use strict";

  const LOGICAL_WIDTH = 1280;
  const LOGICAL_HEIGHT = 720;

  const STATES = Object.freeze({
    MENU: "MENU",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
    WON: "WON",
    LOST: "LOST",
  });

  const ALLOWED_TRANSITIONS = Object.freeze({
    [STATES.MENU]: [STATES.PLAYING],
    [STATES.PLAYING]: [STATES.PAUSED, STATES.WON, STATES.LOST, STATES.PLAYING],
    [STATES.PAUSED]: [STATES.PLAYING, STATES.MENU],
    [STATES.WON]: [STATES.PLAYING, STATES.MENU],
    [STATES.LOST]: [STATES.PLAYING, STATES.MENU],
  });

  const canvas = document.getElementById("game-canvas");
  if (!canvas) {
    throw new Error("Missing #game-canvas element.");
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("2D rendering context unavailable.");
  }

  const overlay = document.getElementById("state-overlay");
  const overlayKicker = document.getElementById("overlay-kicker");
  const overlayTitle = document.getElementById("overlay-title");
  const overlayDesc = document.getElementById("overlay-desc");
  const levelSelectGrid = document.getElementById("level-select-grid");
  const btnPrimary = document.getElementById("btn-primary");
  const btnSecondary = document.getElementById("btn-secondary");
  const hudStatus = document.getElementById("hud-status");
  const hudLevel = document.getElementById("hud-level");
  const hudVoltageA = document.getElementById("hud-voltage-a");
  const hudVoltageB = document.getElementById("hud-voltage-b");
  const hudRings = document.getElementById("hud-rings");
  const btnMute = document.getElementById("btn-mute");

  const audio = window.AmberAudio.createAudioEngine();
  const initialCampaign = window.AmberLevels.createCampaignState();
  const initialLevel = window.AmberLevels.getLevelConfig(initialCampaign.currentLevel);
  const initialGearSystem = window.AmberPhysics.createGearSystem(initialLevel.gears);

  const state = {
    mode: STATES.MENU,
    campaign: initialCampaign,
    levelIndex: initialCampaign.currentLevel,
    confirmResetPending: false,
    levelConfig: initialLevel,
    dpr: 1,
    elapsed: 0,
    lastTimestamp: 0,
    rafId: null,
    particles: createParticles(28),
    potentiometer: window.AmberPhysics.createPotentiometer({
      totalVoltage: initialLevel.totalVoltage,
      wiperPosition: initialLevel.initialWiper,
    }),
    motorA: window.AmberPhysics.createMotor(),
    motorB: window.AmberPhysics.createMotor(),
    gearSystem: initialGearSystem,
    ringSystem: window.AmberPhysics.createRingSystem(initialLevel.rings, initialGearSystem),
    monitorA: window.AmberPhysics.createMotorMonitor(initialLevel),
    monitorB: window.AmberPhysics.createMotorMonitor(initialLevel),
    dripSpawner: window.AmberPhysics.createResinDripSpawner(initialLevel.hazards || []),
    hardenedTrack: window.AmberPhysics.createHardenedTrackState(),
    hardenedGears: window.AmberPhysics.createHardenedGearState(),
    track: window.AmberInput.DEFAULT_TRACK,
  };

  function createParticles(count) {
    const list = [];
    for (let i = 0; i < count; i++) {
      list.push({
        x: Math.random() * LOGICAL_WIDTH,
        y: Math.random() * LOGICAL_HEIGHT,
        r: 1 + Math.random() * 2.1,
        vy: -6 - Math.random() * 10,
        vx: (Math.random() - 0.5) * 6,
        alpha: 0.18 + Math.random() * 0.35,
        phase: Math.random() * Math.PI * 2,
      });
    }
    return list;
  }

  function resetPlayableSession() {
    const cfg = window.AmberLevels.getLevelConfig(state.levelIndex) || window.AmberLevels.getLevelConfig(0);
    state.levelConfig = cfg;
    state.elapsed = 0;
    state.potentiometer = window.AmberPhysics.createPotentiometer({
      totalVoltage: cfg.totalVoltage,
      wiperPosition: cfg.initialWiper,
    });
    state.motorA = window.AmberPhysics.createMotor();
    state.motorB = window.AmberPhysics.createMotor();
    state.gearSystem = window.AmberPhysics.createGearSystem(cfg.gears);
    state.ringSystem = window.AmberPhysics.createRingSystem(cfg.rings, state.gearSystem);
    state.monitorA = window.AmberPhysics.createMotorMonitor(cfg);
    state.monitorB = window.AmberPhysics.createMotorMonitor(cfg);
    state.dripSpawner = window.AmberPhysics.createResinDripSpawner(cfg.hazards || []);
    state.hardenedTrack = window.AmberPhysics.createHardenedTrackState();
    state.hardenedGears = window.AmberPhysics.createHardenedGearState();
  }

  function syncHud() {
    if (hudStatus) {
      const labels = {
        [STATES.MENU]: "MENU",
        [STATES.PLAYING]: "ACTIVE",
        [STATES.PAUSED]: "PAUSED",
        [STATES.WON]: "ALIGNED",
        [STATES.LOST]: "OVERLOAD",
      };
      hudStatus.textContent = labels[state.mode] || state.mode;
    }
    if (hudVoltageA && hudVoltageB && state.potentiometer) {
      hudVoltageA.textContent = `${state.potentiometer.voltageA.toFixed(1)} V`;
      hudVoltageB.textContent = `${state.potentiometer.voltageB.toFixed(1)} V`;
    }
    if (hudLevel && state.levelConfig) {
      hudLevel.textContent = `CAVERN 0${state.levelConfig.id}`;
    }
    if (hudRings && state.ringSystem) {
      const locked = state.ringSystem.rings.filter((r) => r.isLocked).length;
      hudRings.textContent = `${locked} / ${state.ringSystem.rings.length}`;
    }
    if (btnMute) {
      const muted = audio.isMuted();
      btnMute.textContent = muted ? "MUTED" : "SOUND: ON";
      btnMute.setAttribute("aria-pressed", String(muted));
    }
  }

  function renderLevelSelectGrid() {
    if (!levelSelectGrid) return;
    levelSelectGrid.innerHTML = "";
    const levels = window.AmberLevels.LEVELS;
    for (let i = 0; i < levels.length; i++) {
      const lvl = levels[i];
      const unlocked = i <= state.campaign.highestUnlocked;
      const completed = state.campaign.completedLevels.includes(i);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "level-btn";
      if (i === state.levelIndex) btn.classList.add("is-selected");
      if (completed) btn.classList.add("is-completed");
      btn.disabled = !unlocked;

      const title = document.createElement("span");
      title.className = "level-btn-title";
      title.textContent = `0${lvl.id} • ${lvl.name}`;

      const meta = document.createElement("span");
      meta.className = "level-btn-meta";
      meta.textContent = !unlocked ? "LOCKED" : completed ? "CLEARED" : "OPEN";

      btn.appendChild(title);
      btn.appendChild(meta);
      if (unlocked) {
        btn.addEventListener("click", () => {
          if (window.AmberLevels.selectCampaignLevel(state.campaign, i)) {
            state.levelIndex = i;
            transitionTo(STATES.PLAYING);
          }
        });
      }
      levelSelectGrid.appendChild(btn);
    }
  }

  function syncOverlay() {
    if (!overlay || !overlayKicker || !overlayTitle || !overlayDesc || !btnPrimary || !btnSecondary) {
      return;
    }

    if (state.mode === STATES.PLAYING) {
      overlay.hidden = true;
      if (levelSelectGrid) levelSelectGrid.hidden = true;
      return;
    }

    overlay.hidden = false;
    if (levelSelectGrid) levelSelectGrid.hidden = state.mode !== STATES.MENU;

    if (state.mode === STATES.MENU) {
      state.confirmResetPending = false;
      overlayKicker.textContent = `G1195 • ${state.campaign.completedLevels.length} / ${window.AmberLevels.LEVELS.length} CLEARED`;
      overlayTitle.textContent = "AMBER POTENTIOMETER";
      overlayDesc.textContent =
        "Select an unlocked cavern to divide voltage between twin motors and align the coupled puzzle rings.";
      renderLevelSelectGrid();
      btnPrimary.textContent = "START";
      btnSecondary.hidden = true;
    } else if (state.mode === STATES.PAUSED) {
      overlayKicker.textContent = "SYSTEM SUSPENDED";
      overlayTitle.textContent = "PAUSED";
      overlayDesc.textContent = "Press Space or click Resume to continue.";
      btnPrimary.textContent = "RESUME";
      btnSecondary.textContent = "MAIN MENU";
      btnSecondary.hidden = false;
    } else if (state.mode === STATES.WON) {
      const isFinalLevel = state.levelIndex === window.AmberLevels.LEVELS.length - 1;
      const lvlName = state.levelConfig ? state.levelConfig.name : `CAVERN 0${state.levelIndex + 1}`;
      if (isFinalLevel) {
        overlayKicker.textContent = "ALL 6 CAVERNS CLEARED";
        overlayTitle.textContent = "CAMPAIGN COMPLETE";
        overlayDesc.textContent = `${lvlName} stabilized. The fossilized amber mechanism is fully resonant.`;
        btnPrimary.textContent = state.confirmResetPending ? "CONFIRM NEW CAMPAIGN?" : "NEW CAMPAIGN";
      } else {
        overlayKicker.textContent = "CAVERN RESONANCE LOCKED";
        overlayTitle.textContent = `${lvlName.toUpperCase()} CLEARED`;
        overlayDesc.textContent = "All coupled rings stabilized. Proceed to the next cavern.";
        btnPrimary.textContent = "NEXT LEVEL";
      }
      btnSecondary.textContent = "MAIN MENU";
      btnSecondary.hidden = false;
    } else if (state.mode === STATES.LOST) {
      overlayKicker.textContent = "MOTOR INTEGRITY FAILURE";
      overlayTitle.textContent = "SYSTEM OVERLOAD";
      overlayDesc.textContent = "The amber mechanism jammed or overloaded. Restart to try again.";
      btnPrimary.textContent = "RESTART";
      btnSecondary.textContent = "MAIN MENU";
      btnSecondary.hidden = false;
    }
  }

  function transitionTo(nextMode) {
    const allowed = ALLOWED_TRANSITIONS[state.mode];
    if (!allowed || !allowed.includes(nextMode)) {
      return false;
    }

    if (nextMode === STATES.PLAYING && state.mode !== STATES.PAUSED) {
      resetPlayableSession();
    }

    if (nextMode !== STATES.PLAYING && inputController) {
      inputController.cancelDrag();
    }

    state.mode = nextMode;
    syncHud();
    syncOverlay();
    return true;
  }

  function restartSession() {
    if (state.mode === STATES.MENU) return false;
    resetPlayableSession();
    state.mode = STATES.PLAYING;
    syncHud();
    syncOverlay();
    return true;
  }

  function handlePrimaryAction() {
    audio.unlock();
    if (state.mode === STATES.MENU || state.mode === STATES.PAUSED) {
      transitionTo(STATES.PLAYING);
    } else if (state.mode === STATES.WON) {
      const isFinalLevel = state.levelIndex === window.AmberLevels.LEVELS.length - 1;
      if (isFinalLevel) {
        if (!state.confirmResetPending) {
          state.confirmResetPending = true;
          syncOverlay();
          return;
        }
        window.AmberLevels.resetCampaignState(state.campaign);
        state.levelIndex = 0;
        state.confirmResetPending = false;
        transitionTo(STATES.MENU);
      } else {
        const nextIdx = state.levelIndex + 1;
        if (window.AmberLevels.selectCampaignLevel(state.campaign, nextIdx)) {
          state.levelIndex = nextIdx;
        }
        transitionTo(STATES.PLAYING);
      }
    } else if (state.mode === STATES.LOST) {
      restartSession();
    }
  }

  function handleSecondaryAction() {
    if (state.mode === STATES.PAUSED || state.mode === STATES.WON || state.mode === STATES.LOST) {
      transitionTo(STATES.MENU);
    }
  }

  function handleKeyDown(event) {
    if (event.code === "Space") {
      if (state.mode === STATES.PLAYING) {
        event.preventDefault();
        transitionTo(STATES.PAUSED);
      } else if (state.mode === STATES.PAUSED) {
        event.preventDefault();
        transitionTo(STATES.PLAYING);
      }
    } else if (event.code === "KeyR") {
      if (state.mode !== STATES.MENU) {
        event.preventDefault();
        restartSession();
      }
    } else if (event.code === "Escape") {
      if (state.mode === STATES.PAUSED || state.mode === STATES.WON || state.mode === STATES.LOST) {
        event.preventDefault();
        transitionTo(STATES.MENU);
      }
    }
  }

  function resizeCanvas() {
    const stage = canvas.parentElement;
    const availWidth = stage ? stage.clientWidth - 20 : window.innerWidth;
    const availHeight = stage ? stage.clientHeight - 20 : window.innerHeight;

    const targetAspect = LOGICAL_WIDTH / LOGICAL_HEIGHT;
    let cssWidth = Math.max(320, availWidth);
    let cssHeight = cssWidth / targetAspect;

    if (cssHeight > availHeight) {
      cssHeight = Math.max(180, availHeight);
      cssWidth = cssHeight * targetAspect;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.dpr = dpr;

    canvas.style.width = `${Math.floor(cssWidth)}px`;
    canvas.style.height = `${Math.floor(cssHeight)}px`;
    canvas.width = Math.floor(LOGICAL_WIDTH * dpr);
    canvas.height = Math.floor(LOGICAL_HEIGHT * dpr);
  }

  function update(dt) {
    if (state.mode !== STATES.PLAYING) {
      return;
    }
    state.elapsed += dt;
    window.AmberPhysics.updateMotor(state.motorA, state.potentiometer.voltageA, dt);
    window.AmberPhysics.updateMotor(state.motorB, state.potentiometer.voltageB, dt);
    window.AmberPhysics.updateHardenedGears(
      state.hardenedGears,
      state.dripSpawner.impacted,
      state.gearSystem,
      dt
    );
    window.AmberPhysics.updateGearSystem(state.gearSystem, state.motorA, state.motorB, dt);
    const prevRingStates = state.ringSystem.rings.map((r) => ({ aligned: r.isAligned, locked: r.isLocked }));
    window.AmberPhysics.updateRingSystem(
      state.ringSystem,
      window.AmberPhysics.getGearSystemSnapshot(state.gearSystem),
      dt
    );
    state.ringSystem.rings.forEach((r, idx) => {
      const prev = prevRingStates[idx];
      if (!prev) return;
      if (!prev.locked && r.isLocked) audio.playRingLocked();
      else if (!prev.aligned && r.isAligned && !r.isLocked) audio.playRingAligned();
    });
    if (state.ringSystem.rings.length > 0 && state.ringSystem.rings.every((r) => r.isLocked)) {
      audio.playVictory(state.levelIndex === window.AmberLevels.LEVELS.length - 1);
      window.AmberLevels.completeCampaignLevel(state.campaign, state.levelIndex);
      transitionTo(STATES.WON);
      return;
    }

    const prevWarnA = state.monitorA.status === "OVERLOAD_WARNING" || state.monitorA.status === "STALL_WARNING";
    const prevWarnB = state.monitorB.status === "OVERLOAD_WARNING" || state.monitorB.status === "STALL_WARNING";
    let loadA = 0;
    let loadB = 0;
    for (const g of state.gearSystem.gears) {
      if (g.driveSource === "A") loadA += Math.abs(g.inputTorque);
      if (g.driveSource === "B") loadB += Math.abs(g.inputTorque);
    }
    window.AmberPhysics.updateMotorMonitor(state.monitorA, state.motorA, loadA, dt);
    window.AmberPhysics.updateMotorMonitor(state.monitorB, state.motorB, loadB, dt);
    const nowWarnA = state.monitorA.status === "OVERLOAD_WARNING" || state.monitorA.status === "STALL_WARNING";
    const nowWarnB = state.monitorB.status === "OVERLOAD_WARNING" || state.monitorB.status === "STALL_WARNING";
    if ((!prevWarnA && nowWarnA) || (!prevWarnB && nowWarnB)) {
      audio.playOverloadWarning();
    }
    if (state.monitorA.failed || state.monitorB.failed) {
      audio.playMotorFail();
      transitionTo(STATES.LOST);
      return;
    }
    window.AmberPhysics.updateResinDripSpawner(state.dripSpawner, dt);
    if (state.dripSpawner.impacted.length > 0) {
      audio.playDripImpact(state.dripSpawner.impacted[0].target);
    }
    window.AmberPhysics.updateHardenedTrack(
      state.hardenedTrack,
      state.dripSpawner.impacted,
      state.track,
      dt
    );
    for (const p of state.particles) {
      p.y += p.vy * dt;
      p.x += (p.vx + Math.sin(state.elapsed * 0.8 + p.phase) * 3) * dt;
      if (p.y < -10) {
        p.y = LOGICAL_HEIGHT + 10;
        p.x = Math.random() * LOGICAL_WIDTH;
      }
      if (p.x < -10) p.x = LOGICAL_WIDTH + 10;
      if (p.x > LOGICAL_WIDTH + 10) p.x = -10;
    }
  }

  function drawCavernBackdrop() {
    const bg = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
    bg.addColorStop(0, "#191009");
    bg.addColorStop(0.5, "#120b06");
    bg.addColorStop(1, "#090503");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    const pulse = 0.92 + Math.sin(state.elapsed * 1.1) * 0.08;
    const centerGlow = ctx.createRadialGradient(
      LOGICAL_WIDTH * 0.5,
      LOGICAL_HEIGHT * 0.52,
      40,
      LOGICAL_WIDTH * 0.5,
      LOGICAL_HEIGHT * 0.52,
      540
    );
    centerGlow.addColorStop(0, `rgba(219, 132, 38, ${0.14 * pulse})`);
    centerGlow.addColorStop(0.55, `rgba(148, 76, 18, ${0.06 * pulse})`);
    centerGlow.addColorStop(1, "rgba(12, 7, 4, 0)");
    ctx.fillStyle = centerGlow;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  }

  function drawRockFormations() {
    ctx.fillStyle = "#160e08";
    ctx.beginPath();
    ctx.moveTo(0, 120);
    ctx.lineTo(180, 75);
    ctx.lineTo(360, 105);
    ctx.lineTo(580, 62);
    ctx.lineTo(840, 96);
    ctx.lineTo(1060, 68);
    ctx.lineTo(1280, 110);
    ctx.lineTo(1280, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#120b06";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(145, 0);
    ctx.lineTo(110, 210);
    ctx.lineTo(132, 460);
    ctx.lineTo(95, 720);
    ctx.lineTo(0, 720);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(LOGICAL_WIDTH, 0);
    ctx.lineTo(LOGICAL_WIDTH - 145, 0);
    ctx.lineTo(LOGICAL_WIDTH - 110, 220);
    ctx.lineTo(LOGICAL_WIDTH - 135, 470);
    ctx.lineTo(LOGICAL_WIDTH - 95, 720);
    ctx.lineTo(LOGICAL_WIDTH, 720);
    ctx.closePath();
    ctx.fill();
  }

  function drawAmberVeinsAndFossils() {
    const veins = [
      { x1: 28, y1: 95, x2: 112, y2: 260, w: 14 },
      { x1: 42, y1: 360, x2: 118, y2: 530, w: 10 },
      { x1: LOGICAL_WIDTH - 34, y1: 120, x2: LOGICAL_WIDTH - 114, y2: 300, w: 13 },
      { x1: LOGICAL_WIDTH - 48, y1: 410, x2: LOGICAL_WIDTH - 116, y2: 590, w: 11 },
    ];

    for (const v of veins) {
      const grad = ctx.createLinearGradient(v.x1, v.y1, v.x2, v.y2);
      grad.addColorStop(0, "rgba(232, 140, 36, 0.35)");
      grad.addColorStop(0.5, "rgba(247, 178, 72, 0.52)");
      grad.addColorStop(1, "rgba(180, 92, 20, 0.18)");
      ctx.strokeStyle = grad;
      ctx.lineWidth = v.w;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(v.x1, v.y1);
      ctx.quadraticCurveTo((v.x1 + v.x2) * 0.5 + 12, (v.y1 + v.y2) * 0.5, v.x2, v.y2);
      ctx.stroke();
    }

    drawFossilSpiral(74, 185, 22);
    drawFossilSpiral(LOGICAL_WIDTH - 76, 215, 20);
  }

  function drawFossilSpiral(cx, cy, radius) {
    ctx.save();
    ctx.fillStyle = "rgba(224, 136, 36, 0.16)";
    ctx.strokeStyle = "rgba(245, 182, 86, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "rgba(72, 36, 10, 0.7)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let a = 0; a < Math.PI * 4.5; a += 0.25) {
      const r = (a / (Math.PI * 4.5)) * (radius * 0.72);
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (a === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawMechanicalWorkbench() {
    const plateX = 180;
    const plateY = 90;
    const plateW = LOGICAL_WIDTH - 360;
    const plateH = LOGICAL_HEIGHT - 180;

    ctx.save();
    ctx.fillStyle = "rgba(24, 16, 10, 0.86)";
    ctx.strokeStyle = "rgba(204, 128, 44, 0.28)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(plateX, plateY, plateW, plateH, 12);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "rgba(224, 145, 50, 0.12)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(plateX + 40, LOGICAL_HEIGHT * 0.68);
    ctx.lineTo(plateX + plateW - 40, LOGICAL_HEIGHT * 0.68);
    ctx.stroke();

    const rivets = [
      [plateX + 18, plateY + 18],
      [plateX + plateW - 18, plateY + 18],
      [plateX + 18, plateY + plateH - 18],
      [plateX + plateW - 18, plateY + plateH - 18],
    ];
    for (const [rx, ry] of rivets) {
      ctx.fillStyle = "#5c3b1e";
      ctx.beginPath();
      ctx.arc(rx, ry, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawParticles() {
    for (const p of state.particles) {
      ctx.fillStyle = `rgba(246, 185, 92, ${p.alpha})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function renderScene() {
    ctx.save();
    ctx.scale(state.dpr, state.dpr);

    drawCavernBackdrop();
    drawRockFormations();
    drawAmberVeinsAndFossils();
    drawMechanicalWorkbench();
    window.AmberRenderer.drawMotor(ctx, {
      x: 260,
      y: 230,
      label: "MOTOR A",
      motor: state.motorA,
    });
    window.AmberRenderer.drawMotor(ctx, {
      x: 1020,
      y: 230,
      label: "MOTOR B",
      motor: state.motorB,
    });
    const gearSnap = window.AmberPhysics.getGearSystemSnapshot(state.gearSystem);
    const gearLayout = window.AmberRenderer.computeGearLayout(gearSnap);
    window.AmberRenderer.drawGearSystem(ctx, gearSnap, gearLayout);
    window.AmberRenderer.drawHardenedGears(
      ctx,
      window.AmberPhysics.getHardenedGearSnapshot(state.hardenedGears),
      gearLayout
    );
    window.AmberRenderer.drawRingSystem(
      ctx,
      window.AmberPhysics.getRingSystemSnapshot(state.ringSystem)
    );
    window.AmberRenderer.drawPotentiometer(ctx, {
      track: state.track,
      potentiometer: state.potentiometer,
      getKnobPosition: window.AmberInput.getKnobPosition,
      isDragging: inputController.isDragging(),
      elapsed: state.elapsed,
    });
    window.AmberRenderer.drawHardenedTrack(
      ctx,
      window.AmberPhysics.getHardenedTrackSnapshot(state.hardenedTrack),
      state.track
    );
    window.AmberRenderer.drawResinDrips(
      ctx,
      window.AmberPhysics.getResinDripSpawnerSnapshot(state.dripSpawner)
    );
    drawParticles();

    ctx.restore();
  }

  function frame(timestamp) {
    if (!state.lastTimestamp) {
      state.lastTimestamp = timestamp;
    }
    const dt = Math.min((timestamp - state.lastTimestamp) / 1000, 0.1);
    state.lastTimestamp = timestamp;

    update(dt);
    renderScene();

    state.rafId = window.requestAnimationFrame(frame);
  }

  if (btnPrimary) btnPrimary.addEventListener("click", handlePrimaryAction);
  if (btnSecondary) btnSecondary.addEventListener("click", handleSecondaryAction);
  if (btnMute) {
    btnMute.addEventListener("click", () => {
      audio.unlock();
      audio.setMuted(!audio.isMuted());
      syncHud();
    });
  }
  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("resize", resizeCanvas);

  const inputController = window.AmberInput.createWiperInputController({
    canvas,
    logicalWidth: LOGICAL_WIDTH,
    logicalHeight: LOGICAL_HEIGHT,
    track: state.track,
    getPotentiometer: () => state.potentiometer,
    canInteract: () => state.mode === STATES.PLAYING,
    constrainWiperPosition: (curT, nextT) =>
      window.AmberPhysics.resolveWiperMovementWithHardening(curT, nextT, state.hardenedTrack),
    onWiperChange: () => {
      audio.playWiperTick(state.potentiometer.wiperPosition);
      syncHud();
    },
  });

  window.AmberGame = {
    STATES,
    getState: () => state.mode,
    transitionTo,
    restartSession,
    getPotentiometer: () => window.AmberPhysics.getPotentiometerSnapshot(state.potentiometer),
    getMotors: () => ({
      motorA: window.AmberPhysics.getMotorSnapshot(state.motorA),
      motorB: window.AmberPhysics.getMotorSnapshot(state.motorB),
    }),
    getGears: () => window.AmberPhysics.getGearSystemSnapshot(state.gearSystem),
    getRings: () => window.AmberPhysics.getRingSystemSnapshot(state.ringSystem),
    getMonitors: () => ({
      monitorA: window.AmberPhysics.getMotorMonitorSnapshot(state.monitorA),
      monitorB: window.AmberPhysics.getMotorMonitorSnapshot(state.monitorB),
    }),
    getDrips: () => window.AmberPhysics.getResinDripSpawnerSnapshot(state.dripSpawner),
    getHardenedTrack: () => window.AmberPhysics.getHardenedTrackSnapshot(state.hardenedTrack),
    getHardenedGears: () => window.AmberPhysics.getHardenedGearSnapshot(state.hardenedGears),
    getLevelConfig: () => window.AmberLevels.getLevelConfig(state.levelIndex),
    getCampaign: () => ({ ...state.campaign, completedLevels: [...state.campaign.completedLevels] }),
  };

  resizeCanvas();
  syncHud();
  syncOverlay();
  state.rafId = window.requestAnimationFrame(frame);
})();
