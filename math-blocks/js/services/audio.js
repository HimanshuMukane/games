(function (global) {
  'use strict';

  /**
   * Procedural Web Audio API synthesizer preserving the original Math Blocks
   * tone palette with responsive mute & gesture unlock support.
   */
  let ac = null;

  function isSfxEnabled() {
    if (global.MathBlocksStorage && typeof global.MathBlocksStorage.isSfxEnabled === 'function') {
      return global.MathBlocksStorage.isSfxEnabled();
    }
    return true;
  }

  function ensureAudio() {
    const AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ac) {
      try {
        ac = new AudioCtx();
      } catch (_err) {
        return null;
      }
    }
    if (ac && ac.state === 'suspended') {
      ac.resume().catch(() => {});
    }
    return ac;
  }

  function tone(freq, dur, type = 'sine', vol = 0.06, slide = null, delay = 0) {
    if (!isSfxEnabled()) return;
    const ctx = ensureAudio();
    if (!ctx) return;

    try {
      const start = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(30, freq), start);
      if (slide) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, slide), start + dur);
      }

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(vol, start + Math.min(0.012, dur * 0.35));
      gain.gain.exponentialRampToValueAtTime(0.0006, start + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      osc.stop(start + dur + 0.03);
    } catch (_err) {
      // Ignore audio scheduling errors in restricted contexts.
    }
  }

  function playSelect(sum) {
    tone(300 + Math.min(500, (Number(sum) || 0) * 24), 0.05, 'sine', 0.048);
  }

  function playBacktrack(chainLength) {
    tone(300 + Math.min(360, (Number(chainLength) || 0) * 40), 0.04, 'sine', 0.035);
  }

  function playClear(chainLength) {
    const base = 520 + Math.min(400, (Number(chainLength) || 2) * 60);
    tone(base, 0.14, 'triangle', 0.08, 900);
    tone(base * 1.5, 0.12, 'sine', 0.04, 1280, 0.035);
  }

  function playOverTarget() {
    tone(200, 0.1, 'sine', 0.05, 140);
  }

  function playTick() {
    tone(440, 0.06, 'square', 0.04);
  }

  function playHint() {
    tone(640, 0.08, 'triangle', 0.05, 880);
  }

  function playTimeUp() {
    tone(300, 0.5, 'sine', 0.09, 80);
  }

  function playUiClick() {
    tone(620, 0.045, 'triangle', 0.045, 840);
  }

  function playCursorMove() {
    tone(240, 0.02, 'sine', 0.015);
  }

  function bindFirstGesture() {
    const unlock = () => {
      ensureAudio();
      global.removeEventListener('pointerdown', unlock);
      global.removeEventListener('keydown', unlock);
    };
    global.addEventListener('pointerdown', unlock, { once: true, passive: true });
    global.addEventListener('keydown', unlock, { once: true, passive: true });
  }

  bindFirstGesture();

  global.MathBlocksAudio = {
    ensureAudio,
    playSelect,
    playBacktrack,
    playClear,
    playOverTarget,
    playTick,
    playHint,
    playTimeUp,
    playUiClick,
    playCursorMove
  };
})(window);
