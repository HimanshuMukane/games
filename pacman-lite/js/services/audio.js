(function (global) {
  'use strict';

  /**
   * Procedural Web Audio SFX synthesizer preserving all original Pac-Man Lite cues.
   */
  let audioCtx = null;

  function ensureContext() {
    if (audioCtx === null) {
      const AudioCtor = global.AudioContext || global.webkitAudioContext;
      audioCtx = AudioCtor ? new AudioCtor() : false;
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(function () {});
    }
    return audioCtx || null;
  }

  function canPlay() {
    if (global.PacmanStorage && typeof global.PacmanStorage.isMuted === 'function') {
      return !global.PacmanStorage.isMuted();
    }
    return true;
  }

  function tone(freq, dur, type, vol, slide, delay) {
    if (!canPlay()) return;
    const c = ensureContext();
    if (!c) return;
    try {
      const t = c.currentTime + (delay || 0);
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t);
      if (slide) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t + dur);
      }
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(vol || 0.08, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0006, t + dur);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    } catch (_err) {
      // Ignore WebAudio playback restrictions cleanly.
    }
  }

  function noise(dur, vol, cutoff, delay) {
    if (!canPlay()) return;
    const c = ensureContext();
    if (!c) return;
    try {
      const t = c.currentTime + (delay || 0);
      const count = Math.floor(c.sampleRate * dur);
      const buffer = c.createBuffer(1, count, c.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < count; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / count);
      }
      const src = c.createBufferSource();
      src.buffer = buffer;
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = cutoff || 1200;
      const gain = c.createGain();
      gain.gain.value = vol || 0.1;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(c.destination);
      src.start(t);
    } catch (_err) {
      // Ignore WebAudio playback restrictions cleanly.
    }
  }

  function bindUnlockGestures() {
    const unlock = () => {
      ensureContext();
    };
    global.addEventListener('pointerdown', unlock, { passive: true });
    global.addEventListener('keydown', unlock, { passive: true });
  }

  bindUnlockGestures();

  global.PacmanAudio = {
    unlock: ensureContext,
    click: function () {
      tone(660, 0.05, 'triangle', 0.04, 880);
    },
    waka: function (alt) {
      if (alt) {
        tone(420, 0.06, 'square', 0.045, 300);
      } else {
        tone(300, 0.06, 'square', 0.045, 420);
      }
    },
    power: function () {
      tone(180, 0.5, 'sawtooth', 0.06, 900);
      noise(0.3, 0.04, 2000, 0.05);
    },
    siren: function (alt) {
      tone(alt ? 240 : 300, 0.3, 'triangle', 0.028);
    },
    eatGhost: function () {
      tone(160, 0.4, 'sawtooth', 0.08, 1200);
      tone(800, 0.25, 'square', 0.05, 1600, 0.08);
    },
    die: function () {
      for (let i = 0; i < 8; i++) {
        tone(600 - i * 60, 0.09, 'triangle', 0.06, 600 - i * 60 - 40, i * 0.085);
      }
      tone(140, 0.45, 'sawtooth', 0.07, 60, 0.72);
    },
    win: function () {
      [523, 659, 784, 1047, 1319].forEach(function (f, i) {
        tone(f, 0.2, 'triangle', 0.08, null, i * 0.09);
      });
    },
    oneup: function () {
      [784, 988, 1175, 1568].forEach(function (f, i) {
        tone(f, 0.14, 'square', 0.055, null, i * 0.08);
      });
    },
    lose: function () {
      [392, 330, 262, 196].forEach(function (f, i) {
        tone(f, 0.3, 'sawtooth', 0.05, f * 0.92, i * 0.15);
      });
    },
    intro: function () {
      [262, 330, 392, 523, 392, 523].forEach(function (f, i) {
        tone(f, 0.11, 'triangle', 0.055, null, i * 0.09);
      });
    }
  };
})(window);
