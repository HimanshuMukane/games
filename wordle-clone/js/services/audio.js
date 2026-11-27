(function (global) {
  'use strict';

  /**
   * Procedural WebAudio SFX engine preserving 23-wordle-clone's audio design.
   */
  let ctx = null;
  let boundUnlock = false;

  function ensureContext() {
    if (ctx === null) {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      ctx = AudioCtx ? new AudioCtx() : false;
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx || null;
  }

  function canPlay() {
    if (global.WordleStorage && typeof global.WordleStorage.isMuted === 'function') {
      if (global.WordleStorage.isMuted()) return false;
    }
    return true;
  }

  function tone(freq, dur, type, vol, slide, when) {
    if (!canPlay()) return;
    const c = ensureContext();
    if (!c) return;
    try {
      const t = c.currentTime + (when || 0);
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
    } catch (_err) {}
  }

  function noise(dur, vol, fq, when) {
    if (!canPlay()) return;
    const c = ensureContext();
    if (!c) return;
    try {
      const t = c.currentTime + (when || 0);
      const n = Math.floor(c.sampleRate * dur);
      const buf = c.createBuffer(1, n, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < n; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / n);
      }
      const src = c.createBufferSource();
      src.buffer = buf;
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = fq || 1200;
      const gain = c.createGain();
      gain.gain.value = vol || 0.1;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(c.destination);
      src.start(t);
    } catch (_err) {}
  }

  function unlock() {
    ensureContext();
  }

  function bindAutoUnlock() {
    if (boundUnlock) return;
    boundUnlock = true;
    global.addEventListener('pointerdown', unlock, { passive: true });
    global.addEventListener('keydown', unlock, { passive: true });
  }

  global.WordleAudio = {
    bindAutoUnlock,
    unlock,
    playType: () => tone(820 + Math.random() * 120, 0.04, 'triangle', 0.04),
    playDelete: () => tone(420, 0.05, 'triangle', 0.04, 300),
    playCursor: () => tone(610, 0.028, 'sine', 0.022),
    playClick: () => tone(680, 0.038, 'triangle', 0.032),
    playError: () => {
      tone(160, 0.14, 'square', 0.05, 110);
      noise(0.08, 0.05, 600);
    },
    playFlip: (i) => {
      noise(0.09, 0.045, 2400);
      tone(300 + i * 60, 0.07, 'sine', 0.035, 420 + i * 60);
    },
    playLand: (res) => {
      const fq = res === 'correct' ? 880 : res === 'present' ? 620 : 260;
      tone(fq, 0.1, 'triangle', 0.05);
    },
    playWin: () => {
      [523, 659, 784, 1047, 1319].forEach((f, i) => {
        tone(f, 0.22, 'triangle', 0.09, null, i * 0.09);
      });
    },
    playLose: () => {
      [392, 330, 277, 220].forEach((f, i) => {
        tone(f, 0.26, 'sawtooth', 0.05, f * 0.92, i * 0.14);
      });
    }
  };
})(window);
