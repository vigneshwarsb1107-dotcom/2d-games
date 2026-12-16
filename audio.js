((globalScope) => {
  "use strict";

  const AUDIO_PREF_KEY = "amber_potentiometer_audio_v1";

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

  function getDefaultAudioContextClass() {
    if (typeof window !== "undefined") {
      return window.AudioContext || window.webkitAudioContext || null;
    }
    return null;
  }

  function loadAudioPrefs(storage) {
    const fallback = { muted: false, volume: 0.6 };
    if (!storage || typeof storage.getItem !== "function") return fallback;
    try {
      const raw = storage.getItem(AUDIO_PREF_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return fallback;
      const vol =
        typeof parsed.volume === "number" && Number.isFinite(parsed.volume)
          ? Math.max(0, Math.min(1, parsed.volume))
          : fallback.volume;
      return { muted: Boolean(parsed.muted), volume: vol };
    } catch (_) {
      return fallback;
    }
  }

  function saveAudioPrefs(prefs, storage) {
    if (!storage || typeof storage.setItem !== "function") return false;
    try {
      storage.setItem(AUDIO_PREF_KEY, JSON.stringify({ muted: prefs.muted, volume: prefs.volume }));
      return true;
    } catch (_) {
      return false;
    }
  }

  function createAudioEngine(options = {}) {
    const AudioCtxClass =
      options.AudioContextClass !== undefined ? options.AudioContextClass : getDefaultAudioContextClass();
    const storage = options.storage !== undefined ? options.storage : getDefaultStorage();
    const prefs = loadAudioPrefs(storage);

    let ctx = null;
    let masterGain = null;
    const lastPlayed = {};

    function ensureContext() {
      if (!AudioCtxClass) return null;
      if (!ctx) {
        ctx = new AudioCtxClass();
        masterGain = ctx.createGain();
        masterGain.gain.value = prefs.muted ? 0 : prefs.volume;
        masterGain.connect(ctx.destination);
      }
      if (ctx.state === "suspended" && typeof ctx.resume === "function") {
        ctx.resume();
      }
      return ctx;
    }

    function canPlay(key, minIntervalMs = 60) {
      if (prefs.muted || prefs.volume <= 0) return false;
      const now = Date.now();
      if (lastPlayed[key] && now - lastPlayed[key] < minIntervalMs) {
        return false;
      }
      lastPlayed[key] = now;
      return Boolean(ensureContext());
    }

    function playTone({ freq = 220, endFreq = freq, duration = 0.12, type = "sine", gain = 0.2 }) {
      if (!ctx || !masterGain) return;
      const now = ctx.currentTime || 0;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== freq && osc.frequency.exponentialRampToValueAtTime) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      }
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(gain, now + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(env);
      env.connect(masterGain);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    return {
      unlock: () => Boolean(ensureContext()),
      isSupported: () => Boolean(AudioCtxClass),
      isMuted: () => prefs.muted,
      getVolume: () => prefs.volume,
      hasContext: () => Boolean(ctx),
      setMuted(muted) {
        prefs.muted = Boolean(muted);
        if (masterGain) masterGain.gain.value = prefs.muted ? 0 : prefs.volume;
        saveAudioPrefs(prefs, storage);
      },
      setVolume(v) {
        if (typeof v !== "number" || !Number.isFinite(v)) return;
        prefs.volume = Math.max(0, Math.min(1, v));
        if (masterGain && !prefs.muted) masterGain.gain.value = prefs.volume;
        saveAudioPrefs(prefs, storage);
      },
      playWiperTick(t = 0.5) {
        if (!canPlay("wiper", 55)) return false;
        playTone({ freq: 180 + t * 140, duration: 0.045, type: "triangle", gain: 0.08 });
        return true;
      },
      playRingAligned() {
        if (!canPlay("aligned", 250)) return false;
        playTone({ freq: 330, endFreq: 440, duration: 0.14, type: "sine", gain: 0.12 });
        return true;
      },
      playRingLocked() {
        if (!canPlay("locked", 150)) return false;
        playTone({ freq: 440, endFreq: 660, duration: 0.22, type: "triangle", gain: 0.18 });
        return true;
      },
      playDripImpact(target = "track") {
        if (!canPlay("drip", 100)) return false;
        playTone({
          freq: target === "gear" ? 210 : 150,
          endFreq: 75,
          duration: 0.14,
          type: "sine",
          gain: 0.16,
        });
        return true;
      },
      playOverloadWarning() {
        if (!canPlay("overload", 600)) return false;
        playTone({ freq: 130, endFreq: 95, duration: 0.2, type: "sawtooth", gain: 0.1 });
        return true;
      },
      playMotorFail() {
        if (!canPlay("fail", 400)) return false;
        playTone({ freq: 160, endFreq: 55, duration: 0.35, type: "sawtooth", gain: 0.18 });
        return true;
      },
      playVictory(isCampaignComplete = false) {
        if (!canPlay("victory", 400)) return false;
        playTone({ freq: 392, endFreq: isCampaignComplete ? 784 : 587, duration: 0.38, type: "triangle", gain: 0.2 });
        return true;
      },
    };
  }

  const api = {
    AUDIO_PREF_KEY,
    createAudioEngine,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    globalScope.AmberAudio = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
