(function (global) {
  'use strict';

  let actx = null;
  let lastShootMs = 0;
  let muted = global.TowerDefenseStorage ? global.TowerDefenseStorage.isMuted() : false;
  const listeners = new Set();

  const SFX = {
    shoot: [640, 0.05, 'square', 0.018, 220],
    boom: [150, 0.18, 'sawtooth', 0.03, -70],
    frost: [1180, 0.07, 'sine', 0.016, -320],
    kill: [430, 0.08, 'triangle', 0.022, 200],
    leak: [95, 0.34, 'sawtooth', 0.045, -40],
    place: [520, 0.1, 'triangle', 0.035, 170],
    deny: [170, 0.12, 'square', 0.028, -70],
    waveStart: [330, 0.24, 'triangle', 0.04, 150],
    waveClear: [660, 0.3, 'sine', 0.035, 240],
    upgrade: [780, 0.15, 'triangle', 0.035, 200],
    click: [660, 0.055, 'triangle', 0.022, 160]
  };

  function getContext() {
    if (!actx) {
      try {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (AudioCtx) actx = new AudioCtx();
      } catch (_err) {
        actx = null;
      }
    }
    if (actx && actx.state === 'suspended') {
      actx.resume().catch(() => {});
    }
    return actx;
  }

  function unlock() {
    if (!muted) getContext();
  }

  function bindFirstGesture() {
    const onGesture = () => {
      unlock();
      global.removeEventListener('pointerdown', onGesture);
      global.removeEventListener('keydown', onGesture);
    };
    global.addEventListener('pointerdown', onGesture, { once: true, passive: true });
    global.addEventListener('keydown', onGesture, { once: true, passive: true });
  }

  function play(name) {
    if (muted) return;
    const ctx = getContext();
    if (!ctx) return;

    const now = global.performance ? global.performance.now() : Date.now();
    if (name === 'shoot' && now - lastShootMs < 55) return;
    if (name === 'shoot') lastShootMs = now;

    const conf = SFX[name];
    if (!conf) return;

    const [freq, dur, type, vol, slide] = conf;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = ctx.currentTime;

      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slide) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
      }

      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    } catch (_err) {
      // Ignore transient WebAudio node errors cleanly.
    }
  }

  function playSting(winSound) {
    if (muted) return;
    const ctx = getContext();
    if (!ctx) return;

    const seq = winSound ? [523, 659, 784, 1046] : [330, 262, 208, 156];
    seq.forEach((freq, idx) => {
      try {
        const t = ctx.currentTime + idx * 0.12;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = winSound ? 'triangle' : 'sawtooth';
        osc.frequency.setValueAtTime(freq, t);

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.05, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0006, t + 0.3);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.34);
      } catch (_err) {
        // Ignore transient errors cleanly.
      }
    });
  }

  function notify() {
    listeners.forEach((cb) => {
      try { cb(muted); } catch (_err) {}
    });
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    if (global.TowerDefenseStorage) {
      global.TowerDefenseStorage.setMuted(muted);
    }
    if (!muted) {
      getContext();
      play('place');
    }
    notify();
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function isMuted() {
    return muted;
  }

  function onChange(cb) {
    if (typeof cb === 'function') listeners.add(cb);
    return () => listeners.delete(cb);
  }

  bindFirstGesture();

  global.TowerDefenseAudio = {
    unlock,
    play,
    playSting,
    setMuted,
    toggleMute,
    isMuted,
    onChange
  };
})(window);
