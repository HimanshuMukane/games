(function (global) {
  'use strict';

  /**
   * Application coordinator for Math Blocks:
   * handles screen transitions, pause/gameover flows, mute toggles,
   * auto-blur anti-focus-trap protection, and global keyboard routing.
   */
  const GAMEOVER_KEY_GUARD_MS = 380;

  let currentMode = 'classic';
  let gameOverShownAt = 0;

  function $(id) {
    return global.document.getElementById(id);
  }

  function blurTarget(target) {
    if (target && typeof target.blur === 'function') {
      target.blur();
    }
  }

  function syncMuteUI() {
    if (global.MathBlocksHomeUI && typeof global.MathBlocksHomeUI.syncMuteUI === 'function') {
      global.MathBlocksHomeUI.syncMuteUI();
    }
  }

  function toggleMute() {
    if (!global.MathBlocksStorage) return;
    const next = global.MathBlocksStorage.toggleSfx();
    syncMuteUI();
    if (next && global.MathBlocksAudio) {
      global.MathBlocksAudio.playUiClick();
    }
    if (global.MathBlocksScreens) {
      global.MathBlocksScreens.showToast(next ? 'Sound Enabled' : 'Sound Muted', 1500);
    }
  }

  function startMode(modeId) {
    currentMode = modeId === 'plus' ? 'plus' : 'classic';
    if (global.MathBlocksStorage) {
      global.MathBlocksStorage.setLastMode(currentMode);
    }
    if (global.MathBlocksScreens) {
      global.MathBlocksScreens.showBase('play');
    }
    if (global.MathBlocksGame) {
      global.MathBlocksGame.startRun(currentMode);
    }
  }

  function restartRun() {
    if (global.MathBlocksScreens) {
      global.MathBlocksScreens.showBase('play');
    }
    if (global.MathBlocksGame) {
      global.MathBlocksGame.startRun(currentMode);
    }
  }

  function pauseGame() {
    if (!global.MathBlocksScreens || global.MathBlocksScreens.getCurrent() !== 'play') return;
    if (!global.MathBlocksGame) return;

    const snap = global.MathBlocksGame.getSnapshot();
    if (!snap.playing) return;

    global.MathBlocksGame.pause();

    const modeEl = $('pause-mode');
    const scoreEl = $('pause-score');
    const timeEl = $('pause-time');
    if (modeEl) modeEl.textContent = snap.modeName;
    if (scoreEl) scoreEl.textContent = String(snap.score);
    if (timeEl) timeEl.textContent = `${snap.timeLeft}s`;

    syncMuteUI();
    global.MathBlocksScreens.openModal('pause');
  }

  function resumeGame() {
    if (!global.MathBlocksScreens || global.MathBlocksScreens.getCurrent() !== 'pause') return;
    global.MathBlocksScreens.closeModal();
    if (global.MathBlocksGame) {
      global.MathBlocksGame.resume();
    }
  }

  function returnHome() {
    if (global.MathBlocksGame) {
      global.MathBlocksGame.stop();
    }
    if (global.MathBlocksHomeUI) {
      global.MathBlocksHomeUI.refresh();
    }
    if (global.MathBlocksScreens) {
      global.MathBlocksScreens.showBase('home');
    }
  }

  function handleTimeUp(result) {
    gameOverShownAt = global.performance ? global.performance.now() : Date.now();
    const modeId = result && result.mode ? result.mode : currentMode;
    const score = result ? result.score : 0;
    const clears = result ? result.clears : 0;

    const modeCfg = global.MathBlocksConfig ? global.MathBlocksConfig.getModeConfig(modeId) : null;
    const record = global.MathBlocksStorage
      ? global.MathBlocksStorage.recordRunResult(modeId, score, clears)
      : { isNewBestScore: false, isNewBestClears: false, stats: { bestScore: score, bestClears: clears } };

    const card = $('gameover-card');
    const kicker = $('gameover-kicker');
    const title = $('gameover-title');
    const subtitle = $('gameover-subtitle');
    const goScore = $('go-score');
    const goClears = $('go-clears');
    const goBestScore = $('go-best-score');
    const goBestClears = $('go-best-clears');

    if (card) card.classList.toggle('is-record', Boolean(record.isNewBestScore));
    if (kicker) {
      kicker.textContent = record.isNewBestScore
        ? `NEW RECORD · ${modeCfg ? modeCfg.shortName : modeId.toUpperCase()}`
        : (modeCfg ? modeCfg.name : 'RUN COMPLETE');
      kicker.classList.toggle('is-gold', Boolean(record.isNewBestScore));
    }
    if (title) title.textContent = 'TIME UP!';
    if (subtitle) {
      subtitle.textContent = record.isNewBestScore
        ? 'A new personal best score!'
        : (clears > 0 ? 'Blocks tallied. Ready for another round?' : 'Give it another run!');
    }

    if (goScore) goScore.textContent = String(score);
    if (goClears) goClears.textContent = String(clears);
    if (goBestScore) goBestScore.textContent = String(record.stats.bestScore);
    if (goBestClears) goBestClears.textContent = String(record.stats.bestClears);

    if (global.MathBlocksHomeUI) {
      global.MathBlocksHomeUI.refresh();
    }
    if (global.MathBlocksScreens) {
      global.MathBlocksScreens.openModal('gameover');
    }
  }

  function bindUiControls() {
    const playMuteBtn = $('btn-play-mute');
    const playHomeBtn = $('btn-play-home');
    const pauseBtn = $('btn-pause');
    const resBtn = $('resBtn');

    const resumeBtn = $('btn-resume');
    const pauseRestartBtn = $('btn-pause-restart');
    const pauseMuteBtn = $('btn-pause-mute');
    const pauseHomeBtn = $('btn-pause-home');

    const playAgainBtn = $('btn-play-again');
    const gameoverHomeBtn = $('btn-gameover-home');

    if (playMuteBtn) {
      playMuteBtn.addEventListener('click', (ev) => {
        blurTarget(ev.currentTarget);
        toggleMute();
      });
    }

    if (playHomeBtn) {
      playHomeBtn.addEventListener('click', (ev) => {
        blurTarget(ev.currentTarget);
        if (global.MathBlocksAudio) global.MathBlocksAudio.playUiClick();
        returnHome();
      });
    }

    if (pauseBtn) {
      pauseBtn.addEventListener('click', (ev) => {
        blurTarget(ev.currentTarget);
        if (global.MathBlocksAudio) global.MathBlocksAudio.playUiClick();
        pauseGame();
      });
    }

    if (resBtn) {
      resBtn.addEventListener('click', (ev) => {
        blurTarget(ev.currentTarget);
        if (global.MathBlocksAudio) global.MathBlocksAudio.playUiClick();
        restartRun();
      });
    }

    if (resumeBtn) {
      resumeBtn.addEventListener('click', (ev) => {
        blurTarget(ev.currentTarget);
        if (global.MathBlocksAudio) global.MathBlocksAudio.playUiClick();
        resumeGame();
      });
    }

    if (pauseRestartBtn) {
      pauseRestartBtn.addEventListener('click', (ev) => {
        blurTarget(ev.currentTarget);
        if (global.MathBlocksAudio) global.MathBlocksAudio.playUiClick();
        restartRun();
      });
    }

    if (pauseMuteBtn) {
      pauseMuteBtn.addEventListener('click', (ev) => {
        blurTarget(ev.currentTarget);
        toggleMute();
      });
    }

    if (pauseHomeBtn) {
      pauseHomeBtn.addEventListener('click', (ev) => {
        blurTarget(ev.currentTarget);
        if (global.MathBlocksAudio) global.MathBlocksAudio.playUiClick();
        returnHome();
      });
    }

    if (playAgainBtn) {
      playAgainBtn.addEventListener('click', (ev) => {
        blurTarget(ev.currentTarget);
        if (global.MathBlocksAudio) global.MathBlocksAudio.playUiClick();
        restartRun();
      });
    }

    if (gameoverHomeBtn) {
      gameoverHomeBtn.addEventListener('click', (ev) => {
        blurTarget(ev.currentTarget);
        if (global.MathBlocksAudio) global.MathBlocksAudio.playUiClick();
        returnHome();
      });
    }

    // Prevent any HUD/toolbar button from retaining keyboard focus
    global.document.addEventListener('click', (ev) => {
      const btn = ev.target && ev.target.closest ? ev.target.closest('button, select') : null;
      if (btn) {
        blurTarget(btn);
      }
    });
  }

  function handleHomeKeydown(ev) {
    const code = ev.code;
    const key = ev.key.toLowerCase();
    const tag = ev.target && ev.target.tagName ? ev.target.tagName.toUpperCase() : '';

    if (key === '1' || code === 'Digit1') {
      ev.preventDefault();
      global.MathBlocksHomeUI.selectMode('classic', false);
      return;
    }
    if (key === '2' || code === 'Digit2') {
      ev.preventDefault();
      global.MathBlocksHomeUI.selectMode('plus', false);
      return;
    }
    if (code === 'ArrowLeft' || key === 'a') {
      ev.preventDefault();
      global.MathBlocksHomeUI.stepMode(-1);
      return;
    }
    if (code === 'ArrowRight' || key === 'd') {
      ev.preventDefault();
      global.MathBlocksHomeUI.stepMode(1);
      return;
    }
    if (code === 'Enter' || code === 'Space' || ev.key === ' ') {
      if (tag === 'BUTTON') return;
      ev.preventDefault();
      if (global.MathBlocksAudio) global.MathBlocksAudio.playUiClick();
      global.MathBlocksHomeUI.startSelectedMode();
    }
  }

  function handlePlayKeydown(ev) {
    if (ev.target && ev.target.tagName === 'BUTTON' && typeof ev.target.blur === 'function') {
      ev.target.blur();
    }
    const code = ev.code;
    const key = ev.key.toLowerCase();
    const shift = ev.shiftKey;

    if (code === 'ArrowUp' || code === 'KeyW' || key === 'w') {
      ev.preventDefault();
      global.MathBlocksGame.moveCursor(-1, 0, shift);
      return;
    }
    if (code === 'ArrowDown' || code === 'KeyS' || key === 's') {
      ev.preventDefault();
      global.MathBlocksGame.moveCursor(1, 0, shift);
      return;
    }
    if (code === 'ArrowLeft' || code === 'KeyA' || key === 'a') {
      ev.preventDefault();
      global.MathBlocksGame.moveCursor(0, -1, shift);
      return;
    }
    if (code === 'ArrowRight' || code === 'KeyD' || key === 'd') {
      ev.preventDefault();
      global.MathBlocksGame.moveCursor(0, 1, shift);
      return;
    }

    if (code === 'Space' || ev.key === ' ' || code === 'Enter') {
      ev.preventDefault();
      global.MathBlocksGame.activateCursorCell();
      return;
    }

    if (code === 'Backspace') {
      ev.preventDefault();
      global.MathBlocksGame.popLastBlock();
      return;
    }

    if (key === 'c' || code === 'KeyC') {
      ev.preventDefault();
      global.MathBlocksGame.clearChain();
      return;
    }

    if (code === 'Escape') {
      ev.preventDefault();
      const snap = global.MathBlocksGame.getSnapshot();
      if (snap.selectedLength > 0) {
        global.MathBlocksGame.clearChain();
      } else {
        pauseGame();
      }
      return;
    }

    if (key === 'h' || code === 'KeyH') {
      ev.preventDefault();
      global.MathBlocksGame.useHint();
      return;
    }

    if (key === 'r' || code === 'KeyR') {
      ev.preventDefault();
      restartRun();
      return;
    }

    if (key === 'p' || code === 'KeyP') {
      ev.preventDefault();
      pauseGame();
    }
  }

  function handlePauseKeydown(ev) {
    const code = ev.code;
    const key = ev.key.toLowerCase();

    if (key === 'p' || code === 'KeyP' || code === 'Escape' || code === 'Enter' || code === 'Space') {
      ev.preventDefault();
      resumeGame();
      return;
    }
    if (key === 'r' || code === 'KeyR') {
      ev.preventDefault();
      restartRun();
    }
  }

  function handleGameOverKeydown(ev) {
    const code = ev.code;
    const key = ev.key.toLowerCase();

    if (code === 'Escape') {
      ev.preventDefault();
      returnHome();
      return;
    }

    if (code === 'Enter' || code === 'Space' || ev.key === ' ' || key === 'r' || code === 'KeyR') {
      ev.preventDefault();
      const now = global.performance ? global.performance.now() : Date.now();
      if (now - gameOverShownAt >= GAMEOVER_KEY_GUARD_MS) {
        restartRun();
      }
    }
  }

  function bindGlobalKeyboard() {
    global.addEventListener('keydown', (ev) => {
      const tag = ev.target && ev.target.tagName ? ev.target.tagName.toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const key = ev.key.toLowerCase();
      if (key === 'm' || ev.code === 'KeyM') {
        ev.preventDefault();
        toggleMute();
        return;
      }

      const screen = global.MathBlocksScreens ? global.MathBlocksScreens.getCurrent() : 'home';
      if (screen === 'home') {
        handleHomeKeydown(ev);
      } else if (screen === 'play') {
        handlePlayKeydown(ev);
      } else if (screen === 'pause') {
        handlePauseKeydown(ev);
      } else if (screen === 'gameover') {
        handleGameOverKeydown(ev);
      }
    });
  }

  function bootstrap() {
    if (global.MathBlocksGame) {
      global.MathBlocksGame.init({
        onTimeUp: handleTimeUp
      });
    }
    if (global.MathBlocksHomeUI) {
      global.MathBlocksHomeUI.init();
    }

    bindUiControls();
    bindGlobalKeyboard();

    if (global.MathBlocksScreens) {
      global.MathBlocksScreens.showBase('home');
    }
  }

  global.MathBlocksApp = {
    startMode,
    restartRun,
    pauseGame,
    resumeGame,
    returnHome,
    toggleMute
  };

  global.document.addEventListener('DOMContentLoaded', bootstrap);
})(window);
