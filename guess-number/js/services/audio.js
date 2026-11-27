(function (global) {
  'use strict';

  /**
   * Procedural Web Audio SFX synthesizer preserving the source game's
   * temperature-mapped tone response, sonar ping, ding, and win/loss cues.
   */
  let ctx = null;

  function ensureContext() {
    if (ctx === false) return null;
    if (!ctx) {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      ctx = AudioCtx ? new AudioCtx() : false;
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx || null;
  }

  function isEnabled() {
    if (global.GuessNumberStorage && typeof global.GuessNumberStorage.isMuted === 'function') {
      return !global.GuessNumberStorage.isMuted();
    }
    return true;
  }

  function tone(freq, duration, type, volume, slideTo, delay) {
    if (!isEnabled()) return;
    const ac = ensureContext();
    if (!ac) return;

    try {
      const start = ac.currentTime + (delay || 0);
      const osc = ac.createOscillator();
      const gain = ac.createGain();

      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(Math.max(20, freq), start);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), start + duration);
      }

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(volume || 0.08, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0006, start + duration);

      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(start);
      osc.stop(start + duration + 0.03);
    } catch (_err) {
      // Ignore Web Audio state errors silently.
    }
  }

  function tap() {
    tone(520, 0.05, 'triangle', 0.05);
  }

  function key() {
    tone(680 + Math.random() * 60, 0.035, 'triangle', 0.04);
  }

  function step() {
    tone(360, 0.04, 'triangle', 0.045, 420);
  }

  function bad() {
    tone(180, 0.12, 'square', 0.05, 120);
  }

  function ding() {
    tone(1046, 0.15, 'triangle', 0.07);
    tone(1568, 0.18, 'triangle', 0.06, null, 0.08);
  }

  function coin() {
    tone(1318, 0.06, 'square', 0.05);
    tone(1760, 0.12, 'square', 0.05, null, 0.06);
  }

  function sonar() {
    tone(880, 0.35, 'sine', 0.06);
    tone(880, 0.2, 'sine', 0.03, null, 0.18);
  }

  function guessTemp(temp) {
    if (temp >= 100) return;
    const baseFreq = 180 + temp * 6.5;
    tone(baseFreq, 0.18, 'sine', 0.075, baseFreq * 1.15);
    if (temp >= 82) {
      ding();
    }
  }

  function win(isNewBest) {
    [523, 659, 784, 1047, 1319].forEach((freq, idx) => {
      tone(freq, 0.2, 'triangle', 0.08, null, idx * 0.09);
    });
    if (isNewBest) {
      tone(1318, 0.06, 'square', 0.045, null, 0.45);
      tone(1760, 0.14, 'square', 0.045, null, 0.51);
    }
  }

  function lose() {
    [392, 330, 262, 196].forEach((freq, idx) => {
      tone(freq, 0.26, 'sawtooth', 0.05, freq * 0.92, idx * 0.13);
    });
  }

  function bindUnlock() {
    const unlock = () => {
      ensureContext();
    };
    global.addEventListener('pointerdown', unlock, { once: true, passive: true });
    global.addEventListener('keydown', unlock, { once: true, passive: true });
  }

  bindUnlock();

  global.GuessNumberAudio = {
    unlock: ensureContext,
    tap,
    key,
    step,
    bad,
    ding,
    coin,
    sonar,
    guessTemp,
    win,
    lose
  };
})(window);
