(function (global) {
  'use strict';

  const GAMEOVER_KEY_GUARD_MS = 320;
  let gameOverShownAt = 0;
  let activeModeId = 'classic';

  function $(id) {
    return global.document.getElementById(id);
  }

  function playClick() {
    if (global.ColorMatchAudio && typeof global.ColorMatchAudio.playClick === 'function') {
      global.ColorMatchAudio.playClick();
    }
  }

  function syncMuteUI() {
    const muted = global.ColorMatchStorage ? global.ColorMatchStorage.isMuted() : false;

    const hudMuteBtn = $('btn-hud-mute');
    if (hudMuteBtn) {
      hudMuteBtn.classList.toggle('is-muted', muted);
      hudMuteBtn.textContent = muted ? '🔇' : '🔊';
      hudMuteBtn.title = muted ? 'Unmute Sound (M)' : 'Mute Sound (M)';
      hudMuteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    }

    const pauseMuteBtn = $('btn-pause-mute');
    if (pauseMuteBtn) {
      pauseMuteBtn.textContent = muted ? 'SOUND: OFF (M)' : 'SOUND: ON (M)';
    }

    if (global.ColorMatchHomeUI && typeof global.ColorMatchHomeUI.syncMuteUI === 'function') {
      global.ColorMatchHomeUI.syncMuteUI();
    }
  }

  function toggleMute() {
    if (!global.ColorMatchStorage) return;
    const nowMuted = global.ColorMatchStorage.toggleMuted();
    syncMuteUI();
    if (!nowMuted) playClick();

    if (global.ColorMatchScreens) {
      global.ColorMatchScreens.showToast(nowMuted ? 'Sound Muted' : 'Sound On', 1400);
    }
  }

  function startMode(modeId) {
    const cfg = global.ColorMatchConfig ? global.ColorMatchConfig.getMode(modeId) : { id: modeId || 'classic' };
    activeModeId = cfg.id;

    if (global.ColorMatchScreens) {
      global.ColorMatchScreens.show('game');
    }
    if (global.ColorMatchGame) {
      global.ColorMatchGame.startRound(activeModeId);
    }
  }

  function pauseGame() {
    if (!global.ColorMatchGame || !global.ColorMatchGame.isPlaying()) return;
    if (global.ColorMatchGame.pause()) {
      const pauseTitle = $('pause-mode-tag');
      if (pauseTitle && global.ColorMatchConfig) {
        pauseTitle.textContent = global.ColorMatchConfig.getMode(activeModeId).title;
      }
      if (global.ColorMatchScreens) {
        global.ColorMatchScreens.show('pause');
      }
    }
  }

  function resumeGame() {
    if (!global.ColorMatchGame || !global.ColorMatchGame.isPaused()) return;
    if (global.ColorMatchGame.resume() && global.ColorMatchScreens) {
      global.ColorMatchScreens.show('game');
    }
  }

  function restartGame() {
    startMode(activeModeId);
  }

  function returnToHome() {
    if (global.ColorMatchGame) {
      global.ColorMatchGame.stop();
    }
    if (global.ColorMatchHomeUI) {
      global.ColorMatchHomeUI.refresh();
    }
    if (global.ColorMatchScreens) {
      global.ColorMatchScreens.show('home');
    }
  }

  function handleGameOver(result) {
    gameOverShownAt = global.performance ? global.performance.now() : Date.now();
    const cfg = global.ColorMatchConfig ? global.ColorMatchConfig.getMode(result.modeId) : null;

    const kickerEl = $('gameover-kicker');
    const titleEl = $('gameover-title');
    const subEl = $('gameover-subtitle');
    const scoreEl = $('gameover-score');
    const streakEl = $('gameover-streak');
    const bestEl = $('gameover-best');
    const accEl = $('gameover-accuracy');

    if (kickerEl) {
      kickerEl.textContent = cfg ? cfg.title : 'COLOR MATCH RUSH';
    }
    if (titleEl) {
      titleEl.textContent = result.isNewBest ? 'NEW RECORD!' : 'TIME UP!';
    }
    if (subEl) {
      subEl.classList.toggle('is-record', Boolean(result.isNewBest));
      subEl.textContent = result.isNewBest
        ? `New personal best in ${cfg ? cfg.title : 'this mode'}!`
        : `${result.correctCount} of ${result.answers} prompts correct.`;
    }

    if (scoreEl) scoreEl.textContent = String(result.score);
    if (streakEl) streakEl.textContent = String(result.maxStreak);
    if (bestEl) bestEl.textContent = String(result.bestScore);
    if (accEl) accEl.textContent = `${result.accuracy}%`;

    if (global.ColorMatchHomeUI) {
      global.ColorMatchHomeUI.refresh();
    }
    if (global.ColorMatchScreens) {
      global.ColorMatchScreens.show('gameover');
    }
  }

  function bindGlobalAutoBlur() {
    global.document.addEventListener('click', (ev) => {
      const target = ev.target;
      if (!target || typeof target.closest !== 'function') return;
      const control = target.closest('button, select');
      if (control && typeof control.blur === 'function') {
        control.blur();
      }
    });

    global.document.addEventListener('change', (ev) => {
      const target = ev.target;
      if (target && target.tagName === 'SELECT' && typeof target.blur === 'function') {
        target.blur();
      }
    });
  }

  function bindControls() {
    const hudMuteBtn = $('btn-hud-mute');
    const hudRestartBtn = $('btn-hud-restart');
    const hudPauseBtn = $('btn-hud-pause');
    const resumeBtn = $('btn-resume');
    const pauseRestartBtn = $('btn-pause-restart');
    const pauseMuteBtn = $('btn-pause-mute');
    const pauseHomeBtn = $('btn-pause-home');
    const playAgainBtn = $('btn-play-again');
    const gameoverHomeBtn = $('btn-gameover-home');

    if (hudMuteBtn) hudMuteBtn.addEventListener('click', toggleMute);
    if (hudRestartBtn) {
      hudRestartBtn.addEventListener('click', () => {
        playClick();
        restartGame();
      });
    }
    if (hudPauseBtn) {
      hudPauseBtn.addEventListener('click', () => {
        playClick();
        pauseGame();
      });
    }

    if (resumeBtn) {
      resumeBtn.addEventListener('click', () => {
        playClick();
        resumeGame();
      });
    }
    if (pauseRestartBtn) {
      pauseRestartBtn.addEventListener('click', () => {
        playClick();
        restartGame();
      });
    }
    if (pauseMuteBtn) pauseMuteBtn.addEventListener('click', toggleMute);
    if (pauseHomeBtn) {
      pauseHomeBtn.addEventListener('click', () => {
        playClick();
        returnToHome();
      });
    }

    if (playAgainBtn) {
      playAgainBtn.addEventListener('click', () => {
        playClick();
        restartGame();
      });
    }
    if (gameoverHomeBtn) {
      gameoverHomeBtn.addEventListener('click', () => {
        playClick();
        returnToHome();
      });
    }
  }

  function handleHomeKeys(ev) {
    if (ev.code === 'Digit1' || ev.code === 'Numpad1') {
      ev.preventDefault();
      if (global.ColorMatchHomeUI) global.ColorMatchHomeUI.selectMode('classic');
      return;
    }
    if (ev.code === 'Digit2' || ev.code === 'Numpad2') {
      ev.preventDefault();
      if (global.ColorMatchHomeUI) global.ColorMatchHomeUI.selectMode('reverse');
      return;
    }
    if (ev.code === 'ArrowLeft' || ev.code === 'ArrowRight' || ev.code === 'KeyA' || ev.code === 'KeyD') {
      ev.preventDefault();
      if (global.ColorMatchHomeUI) global.ColorMatchHomeUI.cycleMode();
      return;
    }
    if (ev.code === 'Enter' || ev.code === 'Space') {
      ev.preventDefault();
      if (global.ColorMatchHomeUI) {
        global.ColorMatchHomeUI.startMode(global.ColorMatchHomeUI.getSelectedMode());
      }
    }
  }

  function handleGameKeys(ev) {
    if (ev.code === 'KeyP' || ev.code === 'Escape') {
      ev.preventDefault();
      pauseGame();
      return;
    }
    if (ev.code === 'KeyR') {
      ev.preventDefault();
      playClick();
      restartGame();
      return;
    }
    if (ev.code === 'Space' || ev.code === 'Enter') {
      ev.preventDefault();
      return;
    }

    if (ev.repeat) return;

    if (
      ev.code === 'ArrowLeft' ||
      ev.code === 'KeyA' ||
      ev.code === 'KeyN' ||
      ev.code === 'Digit1' ||
      ev.code === 'Numpad1'
    ) {
      ev.preventDefault();
      global.ColorMatchGame.submitAnswer(false);
      return;
    }

    if (
      ev.code === 'ArrowRight' ||
      ev.code === 'KeyD' ||
      ev.code === 'KeyY' ||
      ev.code === 'Digit2' ||
      ev.code === 'Numpad2'
    ) {
      ev.preventDefault();
      global.ColorMatchGame.submitAnswer(true);
    }
  }

  function handlePauseKeys(ev) {
    if (ev.code === 'KeyP' || ev.code === 'Escape') {
      ev.preventDefault();
      playClick();
      resumeGame();
      return;
    }
    if (ev.code === 'KeyR') {
      ev.preventDefault();
      playClick();
      restartGame();
      return;
    }
    if (ev.code === 'KeyH') {
      ev.preventDefault();
      playClick();
      returnToHome();
    }
  }

  function handleGameOverKeys(ev) {
    if (ev.code === 'KeyR') {
      ev.preventDefault();
      playClick();
      restartGame();
      return;
    }
    if (ev.code === 'Escape' || ev.code === 'KeyH') {
      ev.preventDefault();
      playClick();
      returnToHome();
      return;
    }
    if (ev.code === 'Enter' || ev.code === 'Space') {
      ev.preventDefault();
      const now = global.performance ? global.performance.now() : Date.now();
      if (now - gameOverShownAt >= GAMEOVER_KEY_GUARD_MS) {
        playClick();
        restartGame();
      }
    }
  }

  function bindKeyboardShortcuts() {
    global.addEventListener('keydown', (ev) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;

      const tag = ev.target && ev.target.tagName ? ev.target.tagName.toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (ev.code === 'KeyM') {
        ev.preventDefault();
        toggleMute();
        return;
      }

      const screen = global.ColorMatchScreens ? global.ColorMatchScreens.getCurrent() : 'home';
      if (screen === 'home') {
        handleHomeKeys(ev);
      } else if (screen === 'game') {
        handleGameKeys(ev);
      } else if (screen === 'pause') {
        handlePauseKeys(ev);
      } else if (screen === 'gameover') {
        handleGameOverKeys(ev);
      }
    });
  }

  function bindVisibilityAutoPause() {
    global.document.addEventListener('visibilitychange', () => {
      if (global.document.hidden && global.ColorMatchGame && global.ColorMatchGame.isPlaying()) {
        pauseGame();
      }
    });
  }

  function bootstrap() {
    bindGlobalAutoBlur();
    bindControls();
    bindKeyboardShortcuts();
    bindVisibilityAutoPause();

    if (global.ColorMatchGame) {
      global.ColorMatchGame.init({
        onGameOver: handleGameOver
      });
    }

    if (global.ColorMatchHomeUI) {
      global.ColorMatchHomeUI.init({
        onStart: startMode,
        onToggleMute: toggleMute
      });
    }

    syncMuteUI();

    if (global.ColorMatchScreens) {
      global.ColorMatchScreens.show('home');
    }
  }

  global.document.addEventListener('DOMContentLoaded', bootstrap);
})(window);
