(function (global) {
  'use strict';

  /**
   * Lightweight procedural Web Audio synthesizer matching original bubble shooter SFX.
   * Reuses a single noise buffer to minimize per-frame / per-shot allocations.
   */
  let ctx = null;
  let sharedNoiseBuffer = null;

  function isMuted() {
    if (global.BubbleStorage && typeof global.BubbleStorage.isMuted === 'function') {
      return global.BubbleStorage.isMuted();
    }
    return false;
  }

  function ensureContext() {
    if (ctx === false) return null;
    if (!ctx) {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) {
        ctx = false;
        return null;
      }
      ctx = new AudioCtx();
      buildNoiseBuffer(ctx);
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function buildNoiseBuffer(audioCtx) {
    try {
      const len = Math.floor(audioCtx.sampleRate * 0.45);
      const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = Math.random() * 2 - 1;
      }
      sharedNoiseBuffer = buf;
    } catch (_err) {
      sharedNoiseBuffer = null;
    }
  }

  function tone(freq, dur, type, vol, slide, delay) {
    if (isMuted()) return;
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
    } catch (_err) {}
  }

  function noise(dur, vol, fq, delay, filterType) {
    if (isMuted()) return;
    const c = ensureContext();
    if (!c || !sharedNoiseBuffer) return;

    try {
      const t = c.currentTime + (delay || 0);
      const src = c.createBufferSource();
      src.buffer = sharedNoiseBuffer;

      const filter = c.createBiquadFilter();
      filter.type = filterType || 'lowpass';
      filter.frequency.setValueAtTime(fq || 1200, t);

      const gain = c.createGain();
      gain.gain.setValueAtTime(vol || 0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(c.destination);
      src.start(t, 0, Math.min(dur, sharedNoiseBuffer.duration));
    } catch (_err) {}
  }

  function tap() {
    tone(520, 0.05, 'triangle', 0.05);
  }

  function shoot() {
    tone(700, 0.09, 'sawtooth', 0.05, 1400);
  }

  function bounce() {
    tone(440, 0.035, 'triangle', 0.03, 560);
  }

  function swap() {
    tone(520, 0.055, 'triangle', 0.05, 860);
    tone(780, 0.06, 'sine', 0.045, 1080, 0.035);
  }

  function clack() {
    noise(0.045, 0.09, 1600);
    tone(220, 0.05, 'triangle', 0.07, 150);
  }

  function pop(comboIdx) {
    const i = comboIdx || 0;
    tone(500 + i * 80, 0.07, 'sine', 0.07, 900 + i * 120);
    noise(0.03, 0.04, 3000, 0, 'highpass');
  }

  function coin() {
    tone(1318, 0.06, 'square', 0.045);
    tone(1760, 0.12, 'square', 0.045, null, 0.06);
  }

  function bad() {
    tone(180, 0.12, 'square', 0.05, 120);
  }

  function win() {
    const notes = [523, 659, 784, 1047, 1319];
    for (let i = 0; i < notes.length; i++) {
      tone(notes[i], 0.2, 'triangle', 0.08, null, i * 0.09);
    }
  }

  function lose() {
    const notes = [392, 330, 262, 196];
    for (let i = 0; i < notes.length; i++) {
      const f = notes[i];
      tone(f, 0.26, 'sawtooth', 0.05, f * 0.92, i * 0.13);
    }
  }

  function bindUnlock() {
    const unlock = () => {
      ensureContext();
    };
    global.addEventListener('pointerdown', unlock, { passive: true });
    global.addEventListener('keydown', unlock, { passive: true });
  }

  bindUnlock();

  global.BubbleAudio = {
    unlock: ensureContext,
    tap,
    shoot,
    bounce,
    swap,
    clack,
    pop,
    coin,
    bad,
    win,
    lose
  };
})(window);
