(function (global) {
  'use strict';

  let ctx = null;

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return ctx;
    }

    const AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return null;

    ctx = new AudioCtx();
    return ctx;
  }

  function isEnabled() {
    if (global.SudokuStorage && typeof global.SudokuStorage.isMuted === 'function') {
      return !global.SudokuStorage.isMuted();
    }
    return true;
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!isEnabled()) return;
    const audio = ensureContext();
    if (!audio) return;

    try {
      const startAt = audio.currentTime + (delay || 0);
      const osc = audio.createOscillator();
      const gain = audio.createGain();

      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(Math.max(30, freq), startAt);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), startAt + dur);
      }

      gain.gain.setValueAtTime(0.001, startAt);
      gain.gain.linearRampToValueAtTime(vol || 0.08, startAt + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0005, startAt + dur);

      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(startAt);
      osc.stop(startAt + dur + 0.03);
    } catch (_e) {}
  }

  function bindUnlock() {
    const unlock = () => {
      ensureContext();
      global.removeEventListener('pointerdown', unlock);
      global.removeEventListener('keydown', unlock);
    };
    global.addEventListener('pointerdown', unlock, { once: true, passive: true });
    global.addEventListener('keydown', unlock, { once: true, passive: true });
  }

  function tap() {
    tone(520, 0.05, 'triangle', 0.05);
  }

  function select() {
    tone(680 + Math.random() * 50, 0.035, 'triangle', 0.038);
  }

  function note() {
    tone(760, 0.035, 'sine', 0.04);
  }

  function good() {
    tone(659, 0.08, 'triangle', 0.06);
    tone(880, 0.1, 'triangle', 0.06, null, 0.06);
  }

  function digitComplete() {
    tone(1046, 0.14, 'triangle', 0.07);
    tone(1568, 0.18, 'triangle', 0.06, null, 0.08);
  }

  function bad() {
    tone(180, 0.13, 'square', 0.055, 120);
  }

  function erase() {
    tone(300, 0.055, 'triangle', 0.045, 200);
  }

  function undo() {
    tone(440, 0.06, 'triangle', 0.045, 320);
  }

  function checkOk() {
    tone(660, 0.08, 'sine', 0.05);
    tone(880, 0.11, 'sine', 0.05, null, 0.06);
  }

  function checkWarn() {
    tone(280, 0.11, 'triangle', 0.06, 210);
  }

  function win(isNewBest) {
    [523, 659, 784, 1047, 1319].forEach((f, i) => {
      tone(f, 0.2, 'triangle', 0.08, null, i * 0.09);
    });
    if (isNewBest) {
      tone(1318, 0.06, 'square', 0.045, null, 0.46);
      tone(1760, 0.14, 'square', 0.045, null, 0.52);
    }
  }

  function lose() {
    [392, 330, 262, 196].forEach((f, i) => {
      tone(f, 0.24, 'sawtooth', 0.05, f * 0.92, i * 0.12);
    });
  }

  bindUnlock();

  global.SudokuAudio = {
    tap,
    select,
    note,
    good,
    digitComplete,
    bad,
    erase,
    undo,
    checkOk,
    checkWarn,
    win,
    lose
  };
})(window);
