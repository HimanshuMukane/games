(function (global) {
  'use strict';

  let ctx = null;

  function ensureContext() {
    const AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function isSfxEnabled() {
    if (global.ColorMatchStorage && typeof global.ColorMatchStorage.isMuted === 'function') {
      return !global.ColorMatchStorage.isMuted();
    }
    return true;
  }

  function playTone(freq, duration, type = 'sine', vol = 0.06, slide = null, delay = 0) {
    if (!isSfxEnabled()) return;
    const audio = ensureContext();
    if (!audio) return;

    try {
      const startTime = audio.currentTime + delay;
      const osc = audio.createOscillator();
      const gain = audio.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(25, freq), startTime);
      if (slide !== null && slide !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, slide), startTime + duration);
      }

      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.linearRampToValueAtTime(vol, startTime + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0006, startTime + duration);

      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.03);
    } catch (_err) {
      // Ignore WebAudio transient errors gracefully.
    }
  }

  function playCorrect(multiplier = 1, reversed = false) {
    const mult = Math.max(1, Math.min(5, Number(multiplier) || 1));
    playTone(620 + mult * 60, 0.09, 'triangle', 0.06, reversed ? 920 : 820);
    if (reversed) {
      playTone(920, 0.07, 'sine', 0.04, 1180, 0.04);
    }
  }

  function playWrong() {
    playTone(190, 0.14, 'sawtooth', 0.07, 120);
  }

  function playCountdownBeep() {
    playTone(440, 0.07, 'square', 0.04);
  }

  function playTimeUp(isRecord = false) {
    playTone(320, 0.5, 'sine', 0.09, 80);
    if (isRecord) {
      playTone(523.25, 0.11, 'triangle', 0.055, 523.25, 0.14);
      playTone(659.25, 0.12, 'triangle', 0.055, 659.25, 0.23);
      playTone(783.99, 0.18, 'triangle', 0.06, 783.99, 0.32);
    }
  }

  function playReverseAlert() {
    playTone(540, 0.065, 'sine', 0.042, 780);
  }

  function playClick() {
    playTone(680, 0.045, 'triangle', 0.045, 860);
  }

  function bindUnlockGesture() {
    const unlock = () => {
      ensureContext();
      global.removeEventListener('pointerdown', unlock);
      global.removeEventListener('keydown', unlock);
    };
    global.addEventListener('pointerdown', unlock, { once: true, passive: true });
    global.addEventListener('keydown', unlock, { once: true, passive: true });
  }

  bindUnlockGesture();

  global.ColorMatchAudio = {
    unlock: ensureContext,
    playCorrect,
    playWrong,
    playCountdownBeep,
    playTimeUp,
    playReverseAlert,
    playClick
  };
})(window);
