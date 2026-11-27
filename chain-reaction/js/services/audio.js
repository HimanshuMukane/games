(function (global) {
  'use strict';

  /**
   * Procedural Web Audio SFX synthesizer preserving Chain Reaction's
   * escalating cascade pitch, orb placement tone, and win/fail fanfares.
   */
  let ctx = null;

  function isSfxEnabled() {
    if (global.ChainStorage && typeof global.ChainStorage.isMuted === 'function') {
      return !global.ChainStorage.isMuted();
    }
    return true;
  }

  function ensureAudio() {
    if (!ctx) {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx();
      } catch (_err) {
        return null;
      }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function bindFirstUnlock() {
    const unlock = () => {
      ensureAudio();
      global.removeEventListener('pointerdown', unlock);
      global.removeEventListener('keydown', unlock);
    };
    global.addEventListener('pointerdown', unlock, { once: true, passive: true });
    global.addEventListener('keydown', unlock, { once: true, passive: true });
  }

  function tone(freq, duration, type, vol, slideFreq, delay) {
    if (!isSfxEnabled()) return;
    const audio = ensureAudio();
    if (!audio) return;

    try {
      const start = audio.currentTime + (delay || 0);
      const osc = audio.createOscillator();
      const gain = audio.createGain();

      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(Math.max(30, freq), start);
      if (slideFreq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideFreq), start + duration);
      }

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(vol || 0.05, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0006, start + duration);

      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(start);
      osc.stop(start + duration + 0.05);
    } catch (_err) {
      // Ignore transient audio context errors.
    }
  }

  function playPlace(orbCount) {
    const n = Number(orbCount) || 1;
    tone(300 + n * 40, 0.06, 'triangle', 0.05, 380 + n * 50, 0);
  }

  function playCascadeBlip(wave, count) {
    if (!isSfxEnabled()) return;
    const audio = ensureAudio();
    if (!audio) return;

    try {
      const now = audio.currentTime;
      const osc = audio.createOscillator();
      const gain = audio.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(Math.min(160 * Math.pow(1.14, wave), 1400), now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(Math.min(0.12 + count * 0.01, 0.3), now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(now);
      osc.stop(now + 0.2);
    } catch (_err) {
      // Ignore transient audio context errors.
    }
  }

  function playFanfare(win) {
    const seq = win ? [523, 659, 784, 1046] : [392, 330, 262, 196];
    const type = win ? 'triangle' : 'sawtooth';
    for (let i = 0; i < seq.length; i++) {
      tone(seq[i], 0.26, type, 0.05, null, i * 0.11);
    }
  }

  function playClick() {
    tone(620, 0.045, 'triangle', 0.04, 840, 0);
  }

  function playCursorTick() {
    tone(430, 0.025, 'sine', 0.02, 480, 0);
  }

  bindFirstUnlock();

  global.ChainAudio = {
    ensureAudio,
    playPlace,
    playCascadeBlip,
    playFanfare,
    playClick,
    playCursorTick
  };
})(window);
