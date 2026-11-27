(function (global) {
  'use strict';

  /**
   * Procedural Web Audio SFX & BGM synthesizer preserved from 09-2048.
   * Respects master mute state and suspends/silences when tab is hidden.
   */
  const BGM_SEQ = [196, 0, 247, 0, 196, 0, 294, 262, 196, 0, 247, 0, 330, 294, 262, 0];
  const BGM_STEP_MS = 400;

  let ctx = null;
  let bgmTimer = null;
  let bgmStep = 0;
  let bgmActive = false;

  function isMuted() {
    if (global.Game2048Storage && typeof global.Game2048Storage.isMuted === 'function') {
      return global.Game2048Storage.isMuted();
    }
    return false;
  }

  function isLegacyBgmBlocked() {
    try {
      return global.localStorage.getItem('aaa_bgm') === '1';
    } catch (_err) {
      return false;
    }
  }

  function ensureContext() {
    try {
      if (!ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return null;
        ctx = new AudioCtx();
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return ctx;
    } catch (_err) {
      return null;
    }
  }

  function unlock() {
    if (isMuted()) return null;
    return ensureContext();
  }

  function tone(freq, duration, type, volume, slideTo, delay) {
    if (isMuted()) return;
    const audio = ensureContext();
    if (!audio) return;

    const startTime = audio.currentTime + (delay || 0);
    try {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(Math.max(20, freq), startTime);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), startTime + duration);
      }

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(volume || 0.05, startTime + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.03);
    } catch (_err) {
      // Ignore WebAudio scheduling exceptions on constrained environments.
    }
  }

  function noiseSfx(duration, volume, filterFreq) {
    if (isMuted()) return;
    const audio = ensureContext();
    if (!audio) return;

    try {
      const now = audio.currentTime;
      const len = Math.floor(audio.sampleRate * duration);
      const buf = audio.createBuffer(1, len, audio.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }

      const src = audio.createBufferSource();
      src.buffer = buf;

      const filter = audio.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = filterFreq || 900;

      const gain = audio.createGain();
      gain.gain.setValueAtTime(volume || 0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(audio.destination);
      src.start(now);
    } catch (_err) {
      // Ignore WebAudio noise buffer issues.
    }
  }

  function playMove() {
    noiseSfx(0.05, 0.03, 1200);
    tone(280, 0.05, 'sine', 0.03, 340);
  }

  function playMerge(tileValue) {
    const f = 340 + Math.min(600, Math.log2(Math.max(2, tileValue)) * 40);
    tone(f, 0.09, 'triangle', 0.06);
    tone(f * 1.5, 0.12, 'sine', 0.05, null, 0.05);
  }

  function playSpawn() {
    tone(600, 0.04, 'sine', 0.02, 800);
  }

  function playWin() {
    [523, 659, 784, 1047, 1319].forEach((f, idx) => {
      tone(f, 0.18, 'triangle', 0.07, null, idx * 0.09);
    });
  }

  function playLose() {
    [330, 277, 220, 165].forEach((f, idx) => {
      tone(f, 0.2, 'sawtooth', 0.05, null, idx * 0.13);
    });
  }

  function playStuck() {
    tone(180, 0.09, 'sawtooth', 0.03, 140);
  }

  function playClick() {
    tone(520, 0.045, 'triangle', 0.032, 720);
  }

  function playUndo() {
    tone(480, 0.07, 'sine', 0.04, 320);
  }

  function tickBgm() {
    if (isMuted() || isLegacyBgmBlocked()) return;
    if (global.document && global.document.hidden) return;
    if (!ctx || ctx.state !== 'running') return;

    const note = BGM_SEQ[bgmStep % BGM_SEQ.length];
    bgmStep += 1;
    if (!note) return;

    tone(note, 0.3, 'sine', 0.022);
    if (bgmStep % 8 === 0) {
      tone(note / 2, 0.35, 'triangle', 0.02);
    }
  }

  function startBgm() {
    bgmActive = true;
    stopBgmTimer();
    if (isMuted()) return;
    ensureContext();
    bgmStep = 0;
    bgmTimer = global.setInterval(tickBgm, BGM_STEP_MS);
  }

  function stopBgmTimer() {
    if (bgmTimer) {
      global.clearInterval(bgmTimer);
      bgmTimer = null;
    }
  }

  function stopBgm() {
    bgmActive = false;
    stopBgmTimer();
  }

  function syncMuteState() {
    if (isMuted()) {
      stopBgmTimer();
    } else if (bgmActive && !bgmTimer) {
      ensureContext();
      bgmTimer = global.setInterval(tickBgm, BGM_STEP_MS);
    }
  }

  global.document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (global.document.hidden) {
      if (ctx.state === 'running') {
        ctx.suspend().catch(() => {});
      }
    } else if (!isMuted() && bgmActive) {
      ctx.resume().catch(() => {});
    }
  });

  global.Game2048Audio = {
    unlock,
    playMove,
    playMerge,
    playSpawn,
    playWin,
    playLose,
    playStuck,
    playClick,
    playUndo,
    startBgm,
    stopBgm,
    syncMuteState
  };
})(window);
