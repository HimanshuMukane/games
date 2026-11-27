(function (global) {
  'use strict';

  /**
   * Dance Arrows main bootstrapper: wires Home UI, Gameplay HUD, receptor touch/slide pads,
   * keyboard presets (ARROWS + DFJK / ARROWS + WASD), Pause/Results overlays, and shortcuts.
   */
  const C = global.DanceArrowsConfig;
  const Storage = global.DanceArrowsStorage;
  const Audio = global.DanceArrowsAudio;
  const Game = global.DanceArrowsGame;
  const Screens = global.DanceArrowsScreens;
  const HomeUI = global.DanceArrowsHomeUI;

  const DONE_KEY_GUARD_MS = 350;

  let activePointers = new Map();
  let doneShownAt = 0;
  let lastRunConfig = { modeId: 'classic', diffKey: 'normal' };

  function $(id) {
    return global.document.getElementById(id);
  }

  function blurActive() {
    const el = global.document.activeElement;
    if (el && typeof el.blur === 'function') {
      el.blur();
    }
  }

  function syncKeyPresetUI() {
    const preset = C.getKeyPreset(Storage.getKeyPreset());
    const hudKeysBtn = $('btn-hud-keys');
    const pauseKeysBtn = $('btn-pause-keys');

    if (hudKeysBtn) {
      hudKeysBtn.textContent = preset.shortLabel;
      hudKeysBtn.title = `Key Preset: ${preset.label} (Click or press K)`;
    }
    if (pauseKeysBtn) {
      pauseKeysBtn.textContent = `KEYS: ${preset.shortLabel}`;
    }

    for (let i = 0; i < 4; i++) {
      const labelEl = global.document.querySelector(`[data-pad-key="${i}"]`);
      if (labelEl) {
        labelEl.textContent = preset.padLabels[i];
      }
    }

    HomeUI.refresh();
  }

  function syncMuteUI() {
    const muted = Storage.isMuted();
    Audio.syncMute();

    const hudMuteBtn = $('btn-hud-mute');
    const pauseMuteBtn = $('btn-pause-mute');
    if (hudMuteBtn) {
      hudMuteBtn.textContent = muted ? '🔇' : '🔊';
      hudMuteBtn.classList.toggle('is-muted', muted);
    }
    if (pauseMuteBtn) {
      pauseMuteBtn.textContent = muted ? 'SOUND: OFF' : 'SOUND: ON';
    }

    HomeUI.refresh();
  }

  function toggleMute() {
    Storage.toggleMute();
    syncMuteUI();
    Screens.showToast(Storage.isMuted() ? 'Audio Muted' : 'Audio On');
  }

  function toggleKeyPreset() {
    const next = Storage.toggleKeyPreset();
    Game.clearAllLaneTokens();
    activePointers.clear();
    syncKeyPresetUI();
    Audio.uiSnd();
    const preset = C.getKeyPreset(next);
    Screens.showToast(`Keys: ${preset.label}`);
  }

  function updateHud(data) {
    const scoreEl = $('hud-score');
    const comboEl = $('hud-combo');
    const accEl = $('hud-acc');
    const energyFill = $('hud-energy-fill');
    const energyVal = $('hud-energy-val');
    const progFill = $('hud-progress-fill');
    const progVal = $('hud-progress-val');

    if (scoreEl) scoreEl.textContent = String(data.score).padStart(6, '0');
    if (comboEl) comboEl.textContent = String(data.combo);
    if (accEl) accEl.textContent = data.acc.toFixed(1) + '%';

    const pctEnergy = Math.max(0, Math.min(100, Math.round(data.energy)));
    if (energyFill) {
      energyFill.style.width = pctEnergy + '%';
      energyFill.classList.toggle('is-warn', pctEnergy <= 55 && pctEnergy > 28);
      energyFill.classList.toggle('is-danger', pctEnergy <= 28);
    }
    if (energyVal) energyVal.textContent = pctEnergy + '%';

    const pctProg = Math.max(0, Math.min(100, Math.round(data.progress * 100)));
    if (progFill) progFill.style.width = pctProg + '%';
    if (progVal) progVal.textContent = pctProg + '%';
  }

  function handlePadStateChange(lane, pressed) {
    const pad = global.document.querySelector(`.receptor-pad[data-lane="${lane}"]`);
    if (pad) {
      pad.classList.toggle('is-pressed', pressed);
    }
  }

  function handleTrackResize(metrics) {
    const padsEl = $('receptor-pads');
    if (padsEl && metrics && metrics.trackW) {
      padsEl.style.width = metrics.trackW + 'px';
    }
  }

  function startRun(cfg) {
    blurActive();
    activePointers.clear();

    const modeId = cfg && cfg.modeId === 'mirror' ? 'mirror' : 'classic';
    const diffKey = cfg && cfg.diffKey ? cfg.diffKey : Storage.getDifficulty(modeId);
    lastRunConfig = { modeId, diffKey };

    const modeCfg = C.getMode(modeId);
    const diffCfg = C.getDiff(diffKey);

    const hudTag = $('hud-mode-tag');
    if (hudTag) {
      hudTag.textContent = `${modeCfg.name} · ${diffCfg.name}`;
      hudTag.classList.toggle('is-mirror', modeId === 'mirror');
    }
    const pauseSub = $('pause-subtitle');
    if (pauseSub) {
      pauseSub.textContent = `${modeCfg.name} · ${diffCfg.name}`;
    }

    Screens.show('game');
    syncKeyPresetUI();
    syncMuteUI();
    Game.startRun({ modeId, diffKey });
  }

  function handleFinish(res) {
    doneShownAt = global.performance.now();
    activePointers.clear();

    const modeCfg = C.getMode(res.modeId);
    const diffCfg = C.getDiff(res.diffKey);
    const recordRes = Storage.submitRun(res.modeId, res.diffKey, res);

    const card = $('done-modal-card');
    if (card) card.classList.toggle('is-fail', res.failed);

    const banner = $('done-svg-banner');
    if (banner) banner.classList.toggle('hidden', res.failed);

    const resultTag = $('result-tag');
    if (resultTag) {
      resultTag.textContent = res.failed ? 'STAGE FAILED' : 'CLEARED';
      resultTag.classList.toggle('fail', res.failed);
    }

    const doneModeTag = $('done-mode-tag');
    if (doneModeTag) {
      doneModeTag.textContent = `${modeCfg.name} · ${diffCfg.name}`;
    }

    const gradeEl = $('grade');
    if (gradeEl) {
      gradeEl.textContent = res.grade;
      gradeEl.dataset.grade = res.grade;
    }

    const newRecordBadge = $('new-record-badge');
    if (newRecordBadge) {
      newRecordBadge.classList.toggle('hidden', !recordRes.isNewBestScore);
    }

    const bestScore = recordRes.record ? recordRes.record.bestScore : res.score;
    const statsEl = $('stats');
    if (statsEl) {
      const missTotal = (res.counts.miss || 0) + (res.counts.broken || 0);
      statsEl.innerHTML =
        `<div class="stat-row"><span>SCORE</span><b>${String(res.score).padStart(6, '0')}</b></div>` +
        `<div class="stat-row"><span>MAX COMBO</span><b>${res.maxCombo}</b></div>` +
        `<div class="stat-row"><span>PERFECT</span><b>${res.counts.perfect}</b></div>` +
        `<div class="stat-row"><span>GREAT</span><b>${res.counts.great}</b></div>` +
        `<div class="stat-row"><span>GOOD</span><b>${res.counts.good}</b></div>` +
        `<div class="stat-row"><span>MISS</span><b>${missTotal}</b></div>` +
        `<div class="stat-row"><span>ACCURACY</span><b>${res.acc.toFixed(1)}%</b></div>` +
        `<div class="stat-row"><span>BEST</span><b>${String(bestScore).padStart(6, '0')}</b></div>`;
    }

    HomeUI.refresh();
    Screens.show('done');
  }

  function pauseGame() {
    if (Game.getState() !== 'playing') return;
    activePointers.clear();
    Game.pauseRun();
    Screens.show('pause');
  }

  function resumeGame() {
    if (Game.getState() !== 'paused') return;
    blurActive();
    Screens.show('game');
    Game.resumeRun();
  }

  function returnHome() {
    blurActive();
    activePointers.clear();
    Game.stopToMenu();
    HomeUI.refresh();
    Screens.show('home');
  }

  /* ---------- non-capturing pointer & slide input across canvas & pads ---------- */
  function bindPointerInput() {
    const cv = $('cv');
    const padsEl = $('receptor-pads');

    function startPointer(e) {
      if (!Game.isActive()) return;
      e.preventDefault();
      blurActive();
      const lane = Game.getLaneFromClientX(e.clientX);
      const token = 'p' + e.pointerId;
      activePointers.set(e.pointerId, lane);
      Game.pressLane(lane, token);
    }

    if (cv) cv.addEventListener('pointerdown', startPointer);
    if (padsEl) padsEl.addEventListener('pointerdown', startPointer);

    global.addEventListener('pointermove', (e) => {
      if (!activePointers.has(e.pointerId)) return;
      if (!Game.isActive()) {
        const oldLane = activePointers.get(e.pointerId);
        activePointers.delete(e.pointerId);
        Game.releaseLane(oldLane, 'p' + e.pointerId);
        return;
      }
      if (e.pointerType === 'mouse' && e.buttons === 0) {
        const oldLane = activePointers.get(e.pointerId);
        activePointers.delete(e.pointerId);
        Game.releaseLane(oldLane, 'p' + e.pointerId);
        return;
      }
      const nextLane = Game.getLaneFromClientX(e.clientX);
      const prevLane = activePointers.get(e.pointerId);
      if (nextLane !== prevLane) {
        const token = 'p' + e.pointerId;
        Game.releaseLane(prevLane, token);
        activePointers.set(e.pointerId, nextLane);
        Game.pressLane(nextLane, token);
      }
    });

    function finishPointer(e) {
      const lane = activePointers.get(e.pointerId);
      if (lane === undefined) return;
      activePointers.delete(e.pointerId);
      Game.releaseLane(lane, 'p' + e.pointerId);
    }

    global.addEventListener('pointerup', finishPointer);
    global.addEventListener('pointercancel', finishPointer);
  }

  function bindKeyboard() {
    global.addEventListener('keydown', (e) => {
      const code = e.code;

      if (code === 'Space' || code === 'Enter' || code.indexOf('Arrow') === 0) {
        e.preventDefault();
      }
      if (e.repeat) return;

      if (code === 'KeyM') {
        e.preventDefault();
        toggleMute();
        return;
      }

      const currentScreen = Screens.getCurrent();

      if (currentScreen === 'home') {
        HomeUI.handleKeyDown(e);
        return;
      }

      if (code === 'Escape' || code === 'KeyP') {
        e.preventDefault();
        if (currentScreen === 'game' && Game.getState() === 'playing') {
          pauseGame();
        } else if (currentScreen === 'game' && Game.getState() === 'ready') {
          returnHome();
        } else if (currentScreen === 'pause') {
          resumeGame();
        } else if (currentScreen === 'done') {
          returnHome();
        }
        return;
      }

      if (currentScreen === 'pause') {
        if (code === 'KeyR') {
          e.preventDefault();
          startRun(lastRunConfig);
        } else if (code === 'KeyQ') {
          e.preventDefault();
          returnHome();
        }
        return;
      }

      if (currentScreen === 'done') {
        if (code === 'KeyR') {
          e.preventDefault();
          startRun(lastRunConfig);
          return;
        }
        if (code === 'Enter' || code === 'Space') {
          e.preventDefault();
          if (global.performance.now() - doneShownAt >= DONE_KEY_GUARD_MS) {
            startRun(lastRunConfig);
          }
          return;
        }
        return;
      }

      if (currentScreen === 'game' && Game.isActive()) {
        if (code === 'KeyR') {
          e.preventDefault();
          startRun(lastRunConfig);
          return;
        }
        const preset = C.getKeyPreset(Storage.getKeyPreset());
        const lane = preset.keys[code];
        if (lane !== undefined) {
          Game.pressLane(lane, code);
        }
      }
    });

    global.addEventListener('keyup', (e) => {
      const code = e.code;
      if (code.indexOf('Arrow') === 0) e.preventDefault();
      const preset = C.getKeyPreset(Storage.getKeyPreset());
      const lane = preset.keys[code];
      if (lane !== undefined) {
        Game.releaseLane(lane, code);
      }
    });

    global.addEventListener('blur', () => {
      activePointers.clear();
      Game.clearAllLaneTokens();
    });

    global.document.addEventListener('visibilitychange', () => {
      if (global.document.hidden) {
        activePointers.clear();
        Game.clearAllLaneTokens();
        if (Game.getState() === 'playing') {
          pauseGame();
        }
      }
    });
  }

  function bindControls() {
    // Global auto-blur on every button click to prevent Space/Enter/Arrow focus traps
    global.document.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('button') : null;
      if (btn && typeof btn.blur === 'function') {
        btn.blur();
      }
    });

    // Auto-blur any focused button/select so Enter/Space/arrows never fire UI controls.
    global.document.addEventListener('focusin', (e) => {
      const el = e.target;
      if (el && typeof el.blur === 'function' && /^(BUTTON|SELECT|INPUT|TEXTAREA)$/.test(el.tagName)) {
        el.blur();
      }
    });

    const hudKeysBtn = $('btn-hud-keys');
    if (hudKeysBtn) hudKeysBtn.addEventListener('click', toggleKeyPreset);

    const hudMuteBtn = $('btn-hud-mute');
    if (hudMuteBtn) hudMuteBtn.addEventListener('click', toggleMute);

    const hudPauseBtn = $('btn-hud-pause');
    if (hudPauseBtn) hudPauseBtn.addEventListener('click', pauseGame);

    const resumeBtn = $('btn-resume');
    if (resumeBtn) resumeBtn.addEventListener('click', resumeGame);

    const pauseRestartBtn = $('btn-pause-restart');
    if (pauseRestartBtn) pauseRestartBtn.addEventListener('click', () => startRun(lastRunConfig));

    const pauseKeysBtn = $('btn-pause-keys');
    if (pauseKeysBtn) pauseKeysBtn.addEventListener('click', toggleKeyPreset);

    const pauseMuteBtn = $('btn-pause-mute');
    if (pauseMuteBtn) pauseMuteBtn.addEventListener('click', toggleMute);

    const pauseHomeBtn = $('btn-pause-home');
    if (pauseHomeBtn) pauseHomeBtn.addEventListener('click', returnHome);

    const retryBtn = $('btn-retry');
    if (retryBtn) retryBtn.addEventListener('click', () => startRun(lastRunConfig));

    const doneHomeBtn = $('btn-done-home');
    if (doneHomeBtn) doneHomeBtn.addEventListener('click', returnHome);
  }

  function bootstrap() {
    Game.init({
      onHudUpdate: updateHud,
      onFinish: handleFinish,
      onPadStateChange: handlePadStateChange,
      onTrackResize: handleTrackResize
    });

    HomeUI.init({
      onStart: startRun,
      onToggleKeys: toggleKeyPreset,
      onToggleMute: toggleMute
    });

    bindControls();
    bindPointerInput();
    bindKeyboard();

    syncKeyPresetUI();
    syncMuteUI();
    Screens.show('home');
  }

  global.DanceArrowsApp = {
    startRun,
    pauseGame,
    resumeGame,
    returnHome,
    toggleMute,
    toggleKeyPreset
  };

  global.document.addEventListener('DOMContentLoaded', bootstrap);
})(window);
