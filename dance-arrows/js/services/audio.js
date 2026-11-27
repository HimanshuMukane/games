(function (global) {
  'use strict';

  /**
   * Procedural WebAudio synth sequencer & SFX engine for Dance Arrows.
   * Preserves kick, snare, hats, sawtooth bass, square lead, detuned pad, crash, riser, impact,
   * hit/miss/UI/countdown SFX, with instant master mute & clean music bus resets.
   */
  const UNMUTED_GAIN = 0.55;

  let actx = null;
  let master = null;
  let musicBus = null;
  let sfxBus = null;
  let noiseBuf = null;
  let audioFail = false;

  function readMuted() {
    if (global.DanceArrowsStorage && typeof global.DanceArrowsStorage.isMuted === 'function') {
      return global.DanceArrowsStorage.isMuted();
    }
    return false;
  }

  function initAudio() {
    if (actx || audioFail) return actx;
    try {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) throw new Error('WebAudio unsupported');
      actx = new AC();
      master = actx.createGain();
      master.gain.value = readMuted() ? 0 : UNMUTED_GAIN;

      const comp = actx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.004;
      comp.release.value = 0.18;

      musicBus = actx.createGain();
      sfxBus = actx.createGain();
      musicBus.connect(master);
      sfxBus.connect(master);
      master.connect(comp);
      comp.connect(actx.destination);

      noiseBuf = actx.createBuffer(1, Math.floor(actx.sampleRate * 1.2), actx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        d[i] = Math.random() * 2 - 1;
      }
      return actx;
    } catch (_err) {
      audioFail = true;
      actx = null;
      master = null;
      musicBus = null;
      sfxBus = null;
      return null;
    }
  }

  function ensureUnlocked() {
    const ctx = initAudio();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function bindFirstGestureUnlock() {
    const unlock = () => {
      ensureUnlocked();
      global.removeEventListener('pointerdown', unlock);
      global.removeEventListener('keydown', unlock);
    };
    global.addEventListener('pointerdown', unlock, { once: true, passive: true });
    global.addEventListener('keydown', unlock, { once: true, passive: true });
  }

  function syncMute() {
    if (!actx || !master) return;
    const target = readMuted() ? 0 : UNMUTED_GAIN;
    master.gain.setTargetAtTime(target, actx.currentTime, 0.015);
  }

  function resetMusicBus() {
    if (!actx || !master) return;
    if (musicBus) {
      try {
        musicBus.disconnect();
      } catch (_err) {}
    }
    musicBus = actx.createGain();
    musicBus.connect(master);
  }

  function suspend() {
    if (actx && actx.state === 'running') {
      actx.suspend().catch(() => {});
    }
  }

  function resume() {
    if (actx && actx.state === 'suspended') {
      return actx.resume().catch(() => {});
    }
    return Promise.resolve();
  }

  function getContext() {
    return actx;
  }

  function currentTime() {
    return actx ? actx.currentTime : 0;
  }

  function isAvailable() {
    return Boolean(actx) && !audioFail;
  }

  function noise(t, dur, type, freq, q, vol, bus) {
    if (!actx || !noiseBuf) return;
    const dest = bus || musicBus;
    if (!dest) return;
    const s = actx.createBufferSource();
    s.buffer = noiseBuf;
    const f = actx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const gn = actx.createGain();
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(Math.max(0.001, vol), t + 0.004);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f);
    f.connect(gn);
    gn.connect(dest);
    s.start(t);
    s.stop(t + dur + 0.02);
  }

  function tone(t, type, f0, f1, dur, vol, bus) {
    if (!actx) return;
    const dest = bus || musicBus;
    if (!dest) return;
    const o = actx.createOscillator();
    const gn = actx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t);
    if (f1 && f1 !== f0) {
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    }
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(Math.max(0.0005, vol), t + 0.006);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(gn);
    gn.connect(dest);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  function kick(t) {
    if (!actx || !musicBus) return;
    const o = actx.createOscillator();
    const gn = actx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.11);
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(0.75, t + 0.005);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.27);
    o.connect(gn);
    gn.connect(musicBus);
    o.start(t);
    o.stop(t + 0.3);
    noise(t, 0.02, 'highpass', 3200, 1, 0.1, musicBus);
  }

  function snare(t) {
    noise(t, 0.16, 'bandpass', 1800, 0.8, 0.3, musicBus);
    tone(t, 'triangle', 210, 160, 0.1, 0.16, musicBus);
  }

  function hat(t, v) {
    noise(t, 0.045, 'highpass', 9000, 1.2, 0.07 * (v || 1), musicBus);
  }

  function openHat(t) {
    noise(t, 0.16, 'highpass', 7000, 1, 0.07, musicBus);
  }

  function bass(t, f) {
    if (!actx || !musicBus) return;
    const o = actx.createOscillator();
    const gn = actx.createGain();
    const lp = actx.createBiquadFilter();
    o.type = 'sawtooth';
    o.frequency.value = f;
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1200, t);
    lp.frequency.exponentialRampToValueAtTime(220, t + 0.18);
    lp.Q.value = 6;
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(0.18, t + 0.01);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
    o.connect(lp);
    lp.connect(gn);
    gn.connect(musicBus);
    o.start(t);
    o.stop(t + 0.22);
  }

  function lead(t, f) {
    if (!actx || !musicBus) return;
    const o = actx.createOscillator();
    const gn = actx.createGain();
    const lp = actx.createBiquadFilter();
    o.type = 'square';
    o.frequency.value = f;
    lp.type = 'lowpass';
    lp.frequency.value = 2400;
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(0.04, t + 0.005);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
    o.connect(lp);
    lp.connect(gn);
    gn.connect(musicBus);
    o.start(t);
    o.stop(t + 0.15);
  }

  function pad(t, freqs, dur) {
    if (!actx || !musicBus) return;
    const gn = actx.createGain();
    const lp = actx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.linearRampToValueAtTime(0.032, t + 0.22);
    gn.gain.setValueAtTime(0.032, t + Math.max(0.23, dur - 0.2));
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.12);
    lp.connect(gn);
    gn.connect(musicBus);
    for (const f of freqs) {
      for (const det of [-4, 4]) {
        const o = actx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.detune.value = det;
        o.connect(lp);
        o.start(t);
        o.stop(t + dur + 0.2);
      }
    }
  }

  function crash(t) {
    noise(t, 0.9, 'highpass', 4500, 0.7, 0.18, musicBus);
    noise(t, 0.4, 'bandpass', 8000, 0.5, 0.09, musicBus);
  }

  function riser(t, dur) {
    if (!actx || !noiseBuf || !musicBus) return;
    const s = actx.createBufferSource();
    s.buffer = noiseBuf;
    const bp = actx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 4;
    bp.frequency.setValueAtTime(400, t);
    bp.frequency.exponentialRampToValueAtTime(6000, t + dur);
    const gn = actx.createGain();
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(0.13, t + dur * 0.92);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(bp);
    bp.connect(gn);
    gn.connect(musicBus);
    s.start(t);
    s.stop(t + dur + 0.05);
  }

  function impact(t) {
    tone(t, 'sine', 110, 35, 0.7, 0.42, musicBus);
    noise(t, 0.3, 'lowpass', 300, 0.7, 0.22, musicBus);
  }

  function playEvent(e, t) {
    switch (e.k) {
      case 'kick': kick(t); break;
      case 'snare': snare(t); break;
      case 'hat': hat(t, e.v); break;
      case 'openhat': openHat(t); break;
      case 'bass': bass(t, e.f); break;
      case 'lead': lead(t, e.f); break;
      case 'pad': pad(t, e.f, e.d); break;
      case 'crash': crash(t); break;
      case 'riser': riser(t, e.d); break;
      case 'impact': impact(t); break;
    }
  }

  function hitSnd(lane) {
    if (!actx || actx.state !== 'running') return;
    const t = actx.currentTime;
    const f = [660, 550, 880, 740][lane] || 660;
    tone(t, 'triangle', f, f * 1.5, 0.08, 0.07, sfxBus);
    noise(t, 0.02, 'highpass', 6000, 1, 0.04, sfxBus);
  }

  function missSnd() {
    if (!actx || actx.state !== 'running') return;
    const t = actx.currentTime;
    tone(t, 'sawtooth', 120, 70, 0.18, 0.09, sfxBus);
  }

  function beep(t, f, dur, vol) {
    if (!actx) return;
    tone(t, 'square', f, f, dur || 0.07, vol || 0.045, musicBus);
  }

  function uiSnd() {
    const ctx = ensureUnlocked();
    if (!ctx || readMuted()) return;
    const t = ctx.currentTime;
    tone(t, 'square', 880, 880, 0.05, 0.035, sfxBus);
  }

  function winSnd() {
    if (!actx || actx.state !== 'running' || readMuted()) return;
    const t = actx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      tone(t + idx * 0.07, 'triangle', f, f, idx === 3 ? 0.28 : 0.12, 0.07, sfxBus);
    });
  }

  function failSnd() {
    if (!actx || actx.state !== 'running' || readMuted()) return;
    const t = actx.currentTime;
    tone(t, 'sawtooth', 180, 65, 0.35, 0.09, sfxBus);
  }

  bindFirstGestureUnlock();

  global.DanceArrowsAudio = {
    initAudio,
    ensureUnlocked,
    syncMute,
    resetMusicBus,
    suspend,
    resume,
    getContext,
    currentTime,
    isAvailable,
    playEvent,
    hitSnd,
    missSnd,
    beep,
    uiSnd,
    winSnd,
    failSnd
  };
})(window);
