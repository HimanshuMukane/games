(function (global) {
  'use strict';

  /**
   * Procedural Web Audio API synthesizer for tile slides, UI taps, hints, and victory SFX.
   * Respects persistent mute state and lazily unlocks AudioContext on first user gesture.
   */
  let ctx = null;
  let mutedCache = null;

  function readMuted() {
    if (mutedCache !== null) return mutedCache;
    if (global.SlidingPuzzleStorage && typeof global.SlidingPuzzleStorage.isMuted === 'function') {
      mutedCache = global.SlidingPuzzleStorage.isMuted();
      return mutedCache;
    }
    return false;
  }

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

  function bindFirstGestureUnlock() {
    const unlock = () => {
      ensureContext();
      global.removeEventListener('pointerdown', unlock);
      global.removeEventListener('keydown', unlock);
    };
    global.addEventListener('pointerdown', unlock, { once: true, passive: true });
    global.addEventListener('keydown', unlock, { once: true, passive: true });
  }

  function playTone(freqStart, freqEnd, duration, type, peakGain, delay = 0) {
    if (readMuted()) return;
    const audio = ensureContext();
    if (!audio) return;

    try {
      const startTime = audio.currentTime + delay;
      const osc = audio.createOscillator();
      const gain = audio.createGain();

      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(Math.max(30, freqStart), startTime);
      if (freqEnd && freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), startTime + duration);
      }

      gain.gain.setValueAtTime(0.0008, startTime);
      gain.gain.linearRampToValueAtTime(peakGain || 0.06, startTime + Math.min(0.014, duration * 0.28));
      gain.gain.exponentialRampToValueAtTime(0.0005, startTime + duration);

      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.03);
    } catch (_err) {
      // Ignore transient WebAudio scheduling errors.
    }
  }

  function playNoise(duration, peakGain, cutoffHz, filterType = 'lowpass', delay = 0) {
    if (readMuted()) return;
    const audio = ensureContext();
    if (!audio) return;

    try {
      const startTime = audio.currentTime + delay;
      const sampleCount = Math.max(1, Math.floor(audio.sampleRate * duration));
      const buffer = audio.createBuffer(1, sampleCount, audio.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
      }

      const src = audio.createBufferSource();
      src.buffer = buffer;

      const filter = audio.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(cutoffHz || 1100, startTime);

      const gain = audio.createGain();
      gain.gain.setValueAtTime(peakGain || 0.06, startTime);
      gain.gain.exponentialRampToValueAtTime(0.0005, startTime + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(audio.destination);
      src.start(startTime);
      src.stop(startTime + duration + 0.02);
    } catch (_err) {
      // Ignore transient WebAudio scheduling errors.
    }
  }

  function playTap() {
    playTone(540, 620, 0.048, 'triangle', 0.05);
  }

  function playSlide(tileCount = 1) {
    const extra = Math.min(3, Math.max(0, tileCount - 1));
    playNoise(0.075 + extra * 0.012, 0.055, 950 + extra * 220, 'lowpass');
    playTone(250 + extra * 45, 195 + extra * 25, 0.07, 'sine', 0.048);
  }

  function playBump() {
    playTone(155, 110, 0.06, 'triangle', 0.035);
  }

  function playHint() {
    playTone(740, 880, 0.08, 'triangle', 0.045, 0);
    playTone(1046, 1174, 0.1, 'triangle', 0.04, 0.05);
  }

  function playShuffle() {
    playNoise(0.09, 0.07, 2200, 'highpass');
    playTone(300, 420, 0.065, 'sine', 0.04);
  }

  function playWin() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((freq, idx) => {
      playTone(freq, freq, idx === notes.length - 1 ? 0.28 : 0.18, 'triangle', 0.08, idx * 0.085);
    });
  }

  function playNewBest() {
    playTone(1318.5, 1318.5, 0.07, 'square', 0.04, 0);
    playTone(1760, 1760, 0.14, 'square', 0.04, 0.065);
  }

  function isMuted() {
    return readMuted();
  }

  function setMuted(muted) {
    mutedCache = Boolean(muted);
    if (global.SlidingPuzzleStorage && typeof global.SlidingPuzzleStorage.setMuted === 'function') {
      global.SlidingPuzzleStorage.setMuted(mutedCache);
    }
    return mutedCache;
  }

  function toggleMute() {
    const next = !isMuted();
    setMuted(next);
    if (!next) {
      playTap();
    }
    return next;
  }

  bindFirstGestureUnlock();

  global.SlidingPuzzleAudio = {
    playTap,
    playSlide,
    playBump,
    playHint,
    playShuffle,
    playWin,
    playNewBest,
    isMuted,
    setMuted,
    toggleMute
  };
})(window);
