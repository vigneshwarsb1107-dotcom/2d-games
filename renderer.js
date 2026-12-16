((globalScope) => {
  "use strict";

  function drawTerminalNode(ctx, x, y, label, voltage, totalVoltage) {
    const ratio = totalVoltage > 0 ? Math.max(0, Math.min(1, voltage / totalVoltage)) : 0;

    ctx.save();
    // Outer brass mounting collar
    ctx.fillStyle = "#2b1c0e";
    ctx.strokeStyle = "#8c5c28";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner amber core with voltage-proportional intensity
    const glow = ctx.createRadialGradient(x, y, 2, x, y, 16);
    glow.addColorStop(0, `rgba(255, 214, 128, ${0.35 + ratio * 0.65})`);
    glow.addColorStop(0.6, `rgba(224, 134, 34, ${0.25 + ratio * 0.55})`);
    glow.addColorStop(1, "rgba(70, 32, 8, 0.9)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, 14, 0, Math.PI * 2);
    ctx.fill();

    // Center rivet
    ctx.fillStyle = "#d99b43";
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();

    // Terminal label & live voltage readout
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(243, 213, 165, 0.72)";
    ctx.font = "600 11px system-ui, -apple-system, sans-serif";
    ctx.fillText(label, x, y - 34);

    ctx.fillStyle = `rgba(248, 198, 108, ${0.65 + ratio * 0.35})`;
    ctx.font = "700 14px system-ui, -apple-system, sans-serif";
    ctx.fillText(`${voltage.toFixed(1)} V`, x, y + 44);
    ctx.restore();
  }

  function drawPotentiometer(ctx, { track, potentiometer, getKnobPosition, isDragging = false, elapsed = 0 }) {
    const { x1, y1, x2, y2, knobRadius = 24 } = track;
    const trackLen = x2 - x1;
    const trackHeight = 24;
    const topY = y1 - trackHeight / 2;

    ctx.save();

    // Recessed stone/brass housing bar
    ctx.fillStyle = "#160e08";
    ctx.strokeStyle = "rgba(168, 106, 38, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x1 - 16, topY - 8, trackLen + 32, trackHeight + 16, 12);
    ctx.fill();
    ctx.stroke();

    // Layered translucent amber-resin resistance track
    const amberGrad = ctx.createLinearGradient(x1, topY, x1, topY + trackHeight);
    amberGrad.addColorStop(0, "rgba(186, 98, 22, 0.85)");
    amberGrad.addColorStop(0.35, "rgba(235, 148, 44, 0.92)");
    amberGrad.addColorStop(0.7, "rgba(196, 104, 24, 0.88)");
    amberGrad.addColorStop(1, "rgba(102, 48, 10, 0.95)");
    ctx.fillStyle = amberGrad;
    ctx.beginPath();
    ctx.roundRect(x1, topY, trackLen, trackHeight, 8);
    ctx.fill();

    // Internal glowing resin veins
    const pulse = 0.75 + Math.sin(elapsed * 2.0) * 0.15;
    ctx.strokeStyle = `rgba(255, 212, 128, ${0.28 * pulse})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x1 + 14, y1 - 3);
    ctx.bezierCurveTo(x1 + trackLen * 0.33, y1 - 8, x1 + trackLen * 0.66, y1 + 5, x2 - 14, y1 - 2);
    ctx.stroke();

    // Polished top highlight
    ctx.strokeStyle = "rgba(255, 232, 185, 0.28)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x1 + 10, topY + 3);
    ctx.lineTo(x2 - 10, topY + 3);
    ctx.stroke();

    // Tick marks along the track (0%, 25%, 50%, 75%, 100%)
    ctx.strokeStyle = "rgba(243, 213, 165, 0.25)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const tx = x1 + trackLen * (i / 4);
      ctx.beginPath();
      ctx.moveTo(tx, topY - 4);
      ctx.lineTo(tx, topY);
      ctx.stroke();
    }

    // Fixed terminal nodes
    drawTerminalNode(ctx, x1, y1, "MOTOR A", potentiometer.voltageA, potentiometer.totalVoltage);
    drawTerminalNode(ctx, x2, y2, "MOTOR B", potentiometer.voltageB, potentiometer.totalVoltage);

    // Movable brass-and-amber wiper knob (exact center from input.js geometry)
    const knob = getKnobPosition(track, potentiometer.wiperPosition);

    // Subtle drop shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
    ctx.beginPath();
    ctx.arc(knob.x, knob.y + 4, knobRadius + 2, 0, Math.PI * 2);
    ctx.fill();

    // Brass outer ring
    const brassGrad = ctx.createLinearGradient(knob.x, knob.y - knobRadius, knob.x, knob.y + knobRadius);
    brassGrad.addColorStop(0, isDragging ? "#f2be6b" : "#d99b43");
    brassGrad.addColorStop(0.5, "#9c6422");
    brassGrad.addColorStop(1, "#5c3710");
    ctx.fillStyle = brassGrad;
    ctx.strokeStyle = isDragging ? "#ffe0a3" : "#c78632";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(knob.x, knob.y, knobRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner amber jewel
    const jewelGrad = ctx.createRadialGradient(knob.x - 3, knob.y - 3, 2, knob.x, knob.y, knobRadius * 0.58);
    jewelGrad.addColorStop(0, "#ffe4a8");
    jewelGrad.addColorStop(0.55, "#e08b28");
    jewelGrad.addColorStop(1, "#70360a");
    ctx.fillStyle = jewelGrad;
    ctx.beginPath();
    ctx.arc(knob.x, knob.y, knobRadius * 0.55, 0, Math.PI * 2);
    ctx.fill();

    // Center indicator notch
    ctx.strokeStyle = "rgba(255, 240, 205, 0.7)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(knob.x, knob.y - knobRadius + 3);
    ctx.lineTo(knob.x, knob.y - knobRadius + 9);
    ctx.stroke();

    ctx.restore();
  }

  function computeGaugeAngle(rpm, maxRpm = 240) {
    const clamped = Math.max(0, Math.min(maxRpm, Number.isFinite(rpm) ? rpm : 0));
    const ratio = maxRpm > 0 ? clamped / maxRpm : 0;
    const startAngle = -Math.PI * 1.25;
    const endAngle = Math.PI * 0.25;
    return startAngle + (endAngle - startAngle) * ratio;
  }

  function drawRpmGauge(ctx, cx, cy, rpm, maxRpm = 240) {
    const r = 26;
    ctx.save();
    ctx.fillStyle = "#120b06";
    ctx.strokeStyle = "#8c5c28";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Scale arc
    ctx.strokeStyle = "rgba(224, 145, 50, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 5, -Math.PI * 1.25, Math.PI * 0.25);
    ctx.stroke();

    // Needle
    const angle = computeGaugeAngle(rpm, maxRpm);
    ctx.strokeStyle = "#f5b85c";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(angle) * (r - 6), cy + Math.sin(angle) * (r - 6));
    ctx.stroke();

    ctx.fillStyle = "#d99b43";
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fill();

    // Numerical RPM readout
    ctx.fillStyle = "#f3d5a5";
    ctx.font = "600 11px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${Math.round(rpm)} RPM`, cx, cy + r + 14);
    ctx.restore();
  }

  function drawMotor(ctx, { x, y, label, motor, maxVoltage = 12, maxRpm = 240 }) {
    const ratio = maxVoltage > 0 ? Math.max(0, Math.min(1, motor.voltage / maxVoltage)) : 0;
    const radius = 50;

    ctx.save();

    // Mounting brackets
    ctx.fillStyle = "#2b1c0e";
    ctx.strokeStyle = "#7a4e1f";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - radius - 10, y - 16, (radius + 10) * 2, 32, 6);
    ctx.fill();
    ctx.stroke();

    // Outer brass housing
    const housingGrad = ctx.createRadialGradient(x - 10, y - 10, 8, x, y, radius);
    housingGrad.addColorStop(0, "#4a3016");
    housingGrad.addColorStop(0.75, "#26170b");
    housingGrad.addColorStop(1, "#170e06");
    ctx.fillStyle = housingGrad;
    ctx.strokeStyle = "#b57830";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Copper windings with voltage-responsive glow
    ctx.strokeStyle = `rgba(235, 138, 42, ${0.28 + ratio * 0.65})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(x, y, radius - 11, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating armature
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(motor.angle || 0);
    ctx.strokeStyle = "#d99b43";
    ctx.lineWidth = 4;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * (radius - 16), Math.sin(a) * (radius - 16));
      ctx.stroke();
    }
    ctx.restore();

    // Center bearing
    ctx.fillStyle = "#e0a24a";
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fill();

    // Label & voltage
    ctx.textAlign = "center";
    ctx.fillStyle = "#f3d5a5";
    ctx.font = "700 12px system-ui, -apple-system, sans-serif";
    ctx.fillText(label, x, y - radius - 12);

    ctx.fillStyle = `rgba(248, 198, 108, ${0.65 + ratio * 0.35})`;
    ctx.font = "600 12px system-ui, -apple-system, sans-serif";
    ctx.fillText(`${motor.voltage.toFixed(1)} V`, x, y + radius + 18);

    // Compact analog RPM gauge
    drawRpmGauge(ctx, x, y + radius + 58, motor.rpm, maxRpm);

    ctx.restore();
  }

  function computeGearLayout(gearSnapshot, bounds = { x: 420, y: 150, width: 440, height: 210 }) {
    if (!Array.isArray(gearSnapshot) || gearSnapshot.length === 0) {
      return [];
    }
    const count = gearSnapshot.length;
    const cols = Math.min(count, 3);
    const rows = Math.ceil(count / cols);
    const cellW = bounds.width / cols;
    const cellH = bounds.height / rows;

    return gearSnapshot.map((gear, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const ratio = gear.ratio > 0 ? gear.ratio : 1;
      const radius = Math.max(20, Math.min(42, 32 / Math.sqrt(ratio)));
      const teeth = Math.max(8, Math.round(radius * 0.42));
      return {
        gear,
        x: bounds.x + cellW * (col + 0.5),
        y: bounds.y + cellH * (row + 0.5),
        radius,
        teeth,
      };
    });
  }

  function drawGear(ctx, gear, { x, y, radius = 32, teeth = 12 }) {
    const active = Math.abs(gear.angularVelocity || 0) > 0.05;
    const toothDepth = 5;
    const outerR = radius + toothDepth;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(gear.angle || 0);

    // Gear teeth
    ctx.fillStyle = active ? "#b57830" : "#6e471c";
    ctx.strokeStyle = active ? "#e5a24a" : "#4a2e10";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < teeth; i++) {
      const a0 = (i / teeth) * Math.PI * 2;
      const a1 = ((i + 0.35) / teeth) * Math.PI * 2;
      const a2 = ((i + 0.5) / teeth) * Math.PI * 2;
      const a3 = ((i + 0.85) / teeth) * Math.PI * 2;
      if (i === 0) ctx.moveTo(Math.cos(a0) * radius, Math.sin(a0) * radius);
      else ctx.lineTo(Math.cos(a0) * radius, Math.sin(a0) * radius);
      ctx.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
      ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
      ctx.lineTo(Math.cos(a3) * radius, Math.sin(a3) * radius);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner brass body
    const bodyGrad = ctx.createRadialGradient(-4, -4, 3, 0, 0, radius);
    bodyGrad.addColorStop(0, active ? "#5e3d1a" : "#3a2410");
    bodyGrad.addColorStop(1, "#1e1208");
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.arc(0, 0, radius - 3, 0, Math.PI * 2);
    ctx.fill();

    // Spokes
    ctx.strokeStyle = active ? "#d99b43" : "#7a4e1f";
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * (radius - 5), Math.sin(a) * (radius - 5));
      ctx.stroke();
    }

    // Center hub & axle
    ctx.fillStyle = active ? "#e5a24a" : "#8c5c28";
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawGearSystem(ctx, gearSnapshot, layout) {
    const items = layout || computeGearLayout(gearSnapshot);
    if (items.length === 0) return;

    const byId = {};
    for (const item of items) byId[item.gear.id] = item;

    ctx.save();
    // Draw subtle coupling lines
    ctx.strokeStyle = "rgba(217, 138, 43, 0.22)";
    ctx.lineWidth = 2;
    for (const item of items) {
      const src = item.gear.driveSource;
      if (byId[src]) {
        ctx.beginPath();
        ctx.moveTo(byId[src].x, byId[src].y);
        ctx.lineTo(item.x, item.y);
        ctx.stroke();
      }
    }
    ctx.restore();

    for (const item of items) {
      drawGear(ctx, item.gear, item);
    }
  }

  function computeRingLayout(ringSnapshot, bounds = { x: 420, y: 365, width: 440, height: 100 }) {
    if (!Array.isArray(ringSnapshot) || ringSnapshot.length === 0) {
      return [];
    }
    const count = ringSnapshot.length;
    const cellW = bounds.width / count;
    const radius = Math.max(24, Math.min(38, cellW * 0.34));
    return ringSnapshot.map((ring, idx) => ({
      ring,
      x: bounds.x + cellW * (idx + 0.5),
      y: bounds.y + bounds.height * 0.5,
      radius,
    }));
  }

  function drawRing(ctx, ring, { x, y, radius = 36 }) {
    const degToRad = Math.PI / 180;
    const targetRad = (ring.targetAngle - 90) * degToRad;
    const tolRad = (ring.toleranceDeg || 5) * degToRad;
    const currentRad = (ring.angle - 90) * degToRad;
    const holdRatio = ring.holdSeconds > 0 ? Math.max(0, Math.min(1, ring.holdProgress / ring.holdSeconds)) : 0;

    ctx.save();

    // Outer housing
    ctx.fillStyle = "#160e08";
    ctx.strokeStyle = ring.isLocked ? "#f7c774" : ring.isAligned ? "#e59838" : "#6e471c";
    ctx.lineWidth = ring.isLocked ? 3 : 2;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Stationary target tolerance arc
    ctx.strokeStyle = ring.isLocked ? "rgba(255, 220, 140, 0.85)" : "rgba(224, 145, 50, 0.45)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(x, y, radius - 5, targetRad - tolRad, targetRad + tolRad);
    ctx.stroke();

    // Stationary target marker
    ctx.strokeStyle = "#ffe0a3";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(targetRad) * (radius - 10), y + Math.sin(targetRad) * (radius - 10));
    ctx.lineTo(x + Math.cos(targetRad) * (radius + 3), y + Math.sin(targetRad) * (radius + 3));
    ctx.stroke();

    // Stabilization hold-progress arc
    if (holdRatio > 0) {
      ctx.strokeStyle = ring.isLocked ? "#ffe4a8" : "#f5b85c";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, radius - 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * holdRatio);
      ctx.stroke();
    }

    // Rotating inner indicator driven by actual ring.angle
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(currentRad);
    ctx.strokeStyle = ring.isLocked ? "#ffe4a8" : "#d99b43";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(radius - 10, 0);
    ctx.stroke();
    ctx.restore();

    // Center bearing
    ctx.fillStyle = ring.isLocked ? "#ffe0a3" : "#8c5c28";
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();

    // Compact status label
    ctx.textAlign = "center";
    ctx.fillStyle = ring.isLocked ? "#ffe0a3" : "rgba(243, 213, 165, 0.78)";
    ctx.font = "600 11px system-ui, -apple-system, sans-serif";
    ctx.fillText(
      ring.isLocked ? "LOCKED" : `${Math.round(ring.angle)}° / ${Math.round(ring.targetAngle)}°`,
      x,
      y + radius + 15
    );

    ctx.restore();
  }

  function drawRingSystem(ctx, ringSnapshot, layout) {
    const items = layout || computeRingLayout(ringSnapshot);
    for (const item of items) {
      drawRing(ctx, item.ring, item);
    }
  }

  function drawResinDrips(ctx, dripSnapshot) {
    if (!dripSnapshot || !Array.isArray(dripSnapshot.drips)) return;
    for (const drip of dripSnapshot.drips) {
      ctx.save();
      ctx.translate(drip.x, drip.y);

      // Trailing amber streak
      const trailGrad = ctx.createLinearGradient(0, -24, 0, 0);
      trailGrad.addColorStop(0, "rgba(235, 148, 44, 0)");
      trailGrad.addColorStop(1, "rgba(235, 148, 44, 0.45)");
      ctx.strokeStyle = trailGrad;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(0, -4);
      ctx.stroke();

      // Teardrop body
      const dropGrad = ctx.createRadialGradient(-2, -2, 1, 0, 0, 9);
      dropGrad.addColorStop(0, "#ffe4a8");
      dropGrad.addColorStop(0.55, "#e08b28");
      dropGrad.addColorStop(1, "rgba(120, 54, 10, 0.92)");
      ctx.fillStyle = dropGrad;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.quadraticCurveTo(7, -1, 6, 4);
      ctx.arc(0, 4, 6, 0, Math.PI, false);
      ctx.quadraticCurveTo(-7, -1, 0, -10);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }
  }

  function drawHardenedTrack(ctx, hardenedSegments, track) {
    if (!Array.isArray(hardenedSegments) || hardenedSegments.length === 0 || !track) return;
    const len = track.x2 - track.x1;
    for (const seg of hardenedSegments) {
      const sx = track.x1 + seg.tStart * len;
      const sw = Math.max(8, (seg.tEnd - seg.tStart) * len);
      const sy = track.y1 - 14;

      ctx.save();
      ctx.fillStyle = "rgba(214, 118, 28, 0.78)";
      ctx.strokeStyle = "#ffd896";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(sx, sy, sw, 28, 5);
      ctx.fill();
      ctx.stroke();

      // Duration bar
      const ratio = Math.max(0, Math.min(1, seg.remaining / 2.5));
      ctx.fillStyle = "rgba(255, 228, 168, 0.85)";
      ctx.fillRect(sx + 3, sy + 23, (sw - 6) * ratio, 2);
      ctx.restore();
    }
  }

  function drawHardenedGears(ctx, hardenedGearEffects, gearLayout) {
    if (!Array.isArray(hardenedGearEffects) || hardenedGearEffects.length === 0 || !Array.isArray(gearLayout)) {
      return;
    }
    const activeByGear = {};
    for (const eff of hardenedGearEffects) {
      activeByGear[eff.gearId] = (activeByGear[eff.gearId] || 0) + 1;
    }
    for (const item of gearLayout) {
      if (!activeByGear[item.gear.id]) continue;
      ctx.save();
      ctx.strokeStyle = "rgba(245, 168, 56, 0.65)";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(item.x, item.y, item.radius - 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  const api = {
    drawPotentiometer,
    drawMotor,
    computeGaugeAngle,
    computeGearLayout,
    drawGear,
    drawGearSystem,
    computeRingLayout,
    drawRing,
    drawRingSystem,
    drawResinDrips,
    drawHardenedTrack,
    drawHardenedGears,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    globalScope.AmberRenderer = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
