(function (global) {
  'use strict';

  /**
   * Procedural Web Audio API synthesizer for SFX and ambient space music.
   * Lazily initializes AudioContext on first user interaction.
   */
  let ctx = null;
  let masterGain = null;
  let sfxGain = null;
  let musicGain = null;
  let musicTimer = null;
  let musicStep = 0;
  let musicDesired = false;

  const FALLBACK_SETTINGS = { sfx: true, music: true, volume: 0.7 };

  function readSettings() {
    if (global.DashWaveStorage && typeof global.DashWaveStorage.getSettings === 'function') {
      return global.DashWaveStorage.getSettings();
    }
    return { ...FALLBACK_SETTINGS };
  }

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => { });
      }
      return ctx;
    }

    const AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return null;

    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    sfxGain = ctx.createGain();
    musicGain = ctx.createGain();

    sfxGain.connect(masterGain);
    musicGain.connect(masterGain);
    masterGain.connect(ctx.destination);

    syncSettings(false);
    return ctx;
  }

  function bindFirstGestureUnlock() {
    const unlock = () => {
      ensureContext();
      if (musicDesired) startMusic();
      global.removeEventListener('pointerdown', unlock);
      global.removeEventListener('keydown', unlock);
    };
    global.addEventListener('pointerdown', unlock, { once: true, passive: true });
    global.addEventListener('keydown', unlock, { once: true, passive: true });
  }

  function syncSettings(allowStart = true) {
    const settings = readSettings();
    const vol = Math.min(1, Math.max(0, Number(settings.volume) || 0));

    if (ctx && masterGain && sfxGain && musicGain) {
      const now = ctx.currentTime;
      masterGain.gain.setTargetAtTime(vol, now, 0.02);
      sfxGain.gain.setTargetAtTime(settings.sfx ? 1 : 0, now, 0.02);
      musicGain.gain.setTargetAtTime(settings.music ? 0.28 : 0, now, 0.04);
    }

    if (!settings.music) {
      stopMusicInternal(false);
    } else if (allowStart && musicDesired && !musicTimer) {
      startMusic();
    }
  }

  function canPlaySfx() {
    const settings = readSettings();
    return Boolean(settings.sfx && settings.volume > 0);
  }

  function playTone(freqStart, freqEnd, duration, type, gainPeak, delay = 0) {
    if (!canPlaySfx()) return;
    const audio = ensureContext();
    if (!audio) return;

    const startTime = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const gain = audio.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), startTime);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + duration);
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + Math.min(0.015, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(sfxGain);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  function playClick() {
    playTone(680, 920, 0.055, 'triangle', 0.16);
  }

  function playNearMiss() {
    playTone(960, 1480, 0.07, 'square', 0.09);
  }

  function playDashUp() {
    playTone(300, 620, 0.09, 'sawtooth', 0.11);
  }

  function playDashDown() {
    playTone(540, 260, 0.09, 'sawtooth', 0.1);
  }

  function playStardust() {
    playTone(880, 1180, 0.08, 'sine', 0.16, 0);
    playTone(1320, 1760, 0.11, 'triangle', 0.14, 0.045);
  }

  function playCrash() {
    if (!canPlaySfx()) return;
    const audio = ensureContext();
    if (!audio) return;

    // Low impact drop
    playTone(150, 38, 0.32, 'sawtooth', 0.28, 0);

    // Filtered noise burst
    const duration = 0.28;
    const sampleCount = Math.floor(audio.sampleRate * duration);
    const buffer = audio.createBuffer(1, sampleCount, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }

    const noise = audio.createBufferSource();
    noise.buffer = buffer;

    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(950, audio.currentTime);
    filter.frequency.exponentialRampToValueAtTime(140, audio.currentTime + duration);

    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.32, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(sfxGain);

    noise.start(audio.currentTime);
    noise.stop(audio.currentTime + duration + 0.02);
  }

  function playUnlock() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      playTone(freq, freq * 1.02, 0.14, 'triangle', 0.16, idx * 0.06);
    });
  }

  function playWin() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, idx) => {
      playTone(freq, freq, idx === notes.length - 1 ? 0.34 : 0.14, 'triangle', 0.18, idx * 0.08);
    });
  }

  function scheduleMusicNote() {
    const settings = readSettings();
    if (!settings.music || !ctx || ctx.state !== 'running') return;

    // Space synth arpeggio + sub bass pulse (A minor pentatonic)
    const arp = [220, 261.63, 329.63, 392.0, 440, 392.0, 329.63, 261.63];
    const bass = [110, 110, 87.31, 98.0];
    const now = ctx.currentTime;

    const arpFreq = arp[musicStep % arp.length];
    const arpOsc = ctx.createOscillator();
    const arpGain = ctx.createGain();
    arpOsc.type = 'sine';
    arpOsc.frequency.setValueAtTime(arpFreq, now);
    arpGain.gain.setValueAtTime(0.0001, now);
    arpGain.gain.linearRampToValueAtTime(0.18, now + 0.025);
    arpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    arpOsc.connect(arpGain);
    arpGain.connect(musicGain);
    arpOsc.start(now);
    arpOsc.stop(now + 0.3);

    if (musicStep % 2 === 0) {
      const bassFreq = bass[Math.floor(musicStep / 2) % bass.length];
      const bassOsc = ctx.createOscillator();
      const bassFilter = ctx.createBiquadFilter();
      const bassGain = ctx.createGain();

      bassOsc.type = 'triangle';
      bassOsc.frequency.setValueAtTime(bassFreq, now);
      bassFilter.type = 'lowpass';
      bassFilter.frequency.setValueAtTime(360, now);

      bassGain.gain.setValueAtTime(0.0001, now);
      bassGain.gain.linearRampToValueAtTime(0.24, now + 0.04);
      bassGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);

      bassOsc.connect(bassFilter);
      bassFilter.connect(bassGain);
      bassGain.connect(musicGain);
      bassOsc.start(now);
      bassOsc.stop(now + 0.55);
    }

    musicStep += 1;
  }

  function startMusic() {
    musicDesired = true;
    const settings = readSettings();
    if (!settings.music) return;

    const audio = ensureContext();
    if (!audio) return;

    syncSettings(false);
    if (musicTimer) return;

    musicStep = 0;
    scheduleMusicNote();
    musicTimer = global.setInterval(scheduleMusicNote, 320);
  }

  function stopMusicInternal(clearDesired) {
    if (clearDesired) musicDesired = false;
    if (musicTimer) {
      global.clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  function stopMusic() {
    stopMusicInternal(true);
  }

  bindFirstGestureUnlock();

  global.DashWaveAudio = {
    playClick,
    playNearMiss,
    playDashUp,
    playDashDown,
    playStardust,
    playCrash,
    playUnlock,
    playWin,
    startMusic,
    stopMusic,
    syncSettings
  };
})(window);
