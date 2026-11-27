(function (global) {
  'use strict';

  /**
   * Procedural WebAudio pentatonic note & arcade SFX synthesizer.
   */
  let ctx = null;
  let masterGain = null;

  function isMuted() {
    return global.PianoStorage ? global.PianoStorage.isMuted() : false;
  }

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
    masterGain = ctx.createGain();
    masterGain.gain.value = isMuted() ? 0 : 1;
    masterGain.connect(ctx.destination);
    return ctx;
  }

  function syncMute() {
    if (!ctx || !masterGain) return;
    masterGain.gain.setTargetAtTime(isMuted() ? 0 : 1, ctx.currentTime, 0.015);
  }

  function playNote(scoreIndex) {
    if (isMuted()) return;
    const audio = ensureContext();
    if (!audio) return;

    const scale = global.PianoModes ? global.PianoModes.PENTATONIC_SCALE : [261.63, 293.66, 329.63, 392, 440];
    const freq = scale[Math.abs(scoreIndex) % scale.length];
    const now = audio.currentTime;

    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  function playComboMilestone(combo) {
    if (isMuted()) return;
    const audio = ensureContext();
    if (!audio) return;

    const tier = Math.min(12, Math.max(1, Math.floor(combo / 10)));
    const baseFreq = 523.25 * Math.pow(1.06, tier % 6);
    const notes = [baseFreq, baseFreq * 1.25, baseFreq * 1.5];

    notes.forEach((freq, idx) => {
      const start = audio.currentTime + idx * 0.035;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.08, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(start);
      osc.stop(start + 0.19);
    });
  }

  function playError() {
    if (isMuted()) return;
    const audio = ensureContext();
    if (!audio) return;

    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(70, now + 0.3);

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  function playClick() {
    if (isMuted()) return;
    const audio = ensureContext();
    if (!audio) return;

    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.05);

    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  function playNewBest() {
    if (isMuted()) return;
    const audio = ensureContext();
    if (!audio) return;

    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const start = audio.currentTime + idx * 0.075;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.13, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(start);
      osc.stop(start + 0.25);
    });
  }

  function bindFirstGesture() {
    const unlock = () => {
      ensureContext();
      global.removeEventListener('pointerdown', unlock);
      global.removeEventListener('keydown', unlock);
    };
    global.addEventListener('pointerdown', unlock, { once: true, passive: true });
    global.addEventListener('keydown', unlock, { once: true, passive: true });
  }

  bindFirstGesture();

  global.PianoAudio = {
    playNote,
    playComboMilestone,
    playError,
    playClick,
    playNewBest,
    syncMute
  };
})(window);
