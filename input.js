((globalScope) => {
  "use strict";

  const DEFAULT_TRACK = Object.freeze({
    x1: 340,
    y1: 520,
    x2: 940,
    y2: 520,
    knobRadius: 24,
    hitRadius: 34,
  });

  function getKnobPosition(track, t) {
    const clamped = Math.max(0, Math.min(1, t));
    return {
      x: track.x1 + (track.x2 - track.x1) * clamped,
      y: track.y1 + (track.y2 - track.y1) * clamped,
    };
  }

  function isPointOnWiperKnob(px, py, track, t) {
    const knob = getKnobPosition(track, t);
    const dx = px - knob.x;
    const dy = py - knob.y;
    const hitRadius = track.hitRadius || track.knobRadius || 30;
    return dx * dx + dy * dy <= hitRadius * hitRadius;
  }

  function projectPointOntoTrack(px, py, track) {
    const dx = track.x2 - track.x1;
    const dy = track.y2 - track.y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq <= 0) return 0;
    const rawT = ((px - track.x1) * dx + (py - track.y1) * dy) / lenSq;
    if (rawT < 0) return 0;
    if (rawT > 1) return 1;
    return rawT;
  }

  function clientToLogical(canvas, clientX, clientY, logicalWidth, logicalHeight) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return { x: 0, y: 0 };
    }
    return {
      x: ((clientX - rect.left) / rect.width) * logicalWidth,
      y: ((clientY - rect.top) / rect.height) * logicalHeight,
    };
  }

  function createWiperInputController({
    canvas,
    logicalWidth,
    logicalHeight,
    track = DEFAULT_TRACK,
    getPotentiometer,
    canInteract,
    constrainWiperPosition,
    onWiperChange,
    physicsApi = globalScope.AmberPhysics,
    windowObj = typeof window !== "undefined" ? window : null,
  }) {
    let activePointerId = null;
    let isDragging = false;
    let destroyed = false;

    function stopDragging(pointerId) {
      if (!isDragging) return;
      isDragging = false;
      if (
        pointerId !== null &&
        pointerId !== undefined &&
        canvas.hasPointerCapture &&
        canvas.hasPointerCapture(pointerId)
      ) {
        canvas.releasePointerCapture(pointerId);
      }
      activePointerId = null;
    }

    function onWindowBlur() {
      stopDragging(activePointerId);
    }

    function onPointerDown(event) {
      if (!canInteract()) return;
      if (isDragging) return;

      const pot = getPotentiometer();
      if (!pot) return;

      const pt = clientToLogical(canvas, event.clientX, event.clientY, logicalWidth, logicalHeight);
      if (!isPointOnWiperKnob(pt.x, pt.y, track, pot.wiperPosition)) {
        return;
      }

      isDragging = true;
      activePointerId = event.pointerId;
      if (canvas.setPointerCapture) {
        canvas.setPointerCapture(event.pointerId);
      }
      event.preventDefault();
    }

    function onPointerMove(event) {
      if (!isDragging || event.pointerId !== activePointerId) return;
      if (!canInteract()) {
        stopDragging(event.pointerId);
        return;
      }

      const pot = getPotentiometer();
      if (!pot) return;

      const pt = clientToLogical(canvas, event.clientX, event.clientY, logicalWidth, logicalHeight);
      let t = projectPointOntoTrack(pt.x, pt.y, track);
      if (constrainWiperPosition) {
        t = constrainWiperPosition(pot.wiperPosition, t);
      }
      physicsApi.setWiperPosition(pot, t);
      if (onWiperChange) {
        onWiperChange(pot);
      }
    }

    function onPointerUp(event) {
      if (event.pointerId === activePointerId) {
        stopDragging(event.pointerId);
      }
    }

    function onPointerCancel(event) {
      if (event.pointerId === activePointerId) {
        stopDragging(event.pointerId);
      }
    }

    function onLostPointerCapture(event) {
      if (event.pointerId === activePointerId) {
        stopDragging(null);
      }
    }

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerCancel);
    canvas.addEventListener("lostpointercapture", onLostPointerCapture);
    if (windowObj && windowObj.addEventListener) {
      windowObj.addEventListener("blur", onWindowBlur);
    }

    return {
      isDragging: () => isDragging,
      cancelDrag: () => stopDragging(activePointerId),
      destroy() {
        if (destroyed) return;
        destroyed = true;
        stopDragging(activePointerId);
        canvas.removeEventListener("pointerdown", onPointerDown);
        canvas.removeEventListener("pointermove", onPointerMove);
        canvas.removeEventListener("pointerup", onPointerUp);
        canvas.removeEventListener("pointercancel", onPointerCancel);
        canvas.removeEventListener("lostpointercapture", onLostPointerCapture);
        if (windowObj && windowObj.removeEventListener) {
          windowObj.removeEventListener("blur", onWindowBlur);
        }
      },
    };
  }

  const api = {
    DEFAULT_TRACK,
    getKnobPosition,
    isPointOnWiperKnob,
    projectPointOntoTrack,
    clientToLogical,
    createWiperInputController,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    globalScope.AmberInput = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
