(function (global) {
  'use strict';

  /**
   * Application coordinator: screen transitions, HUD/modal bindings,
   * global keyboard shortcuts, focus-trap prevention, and visibility auto-pause.
   */
  const GAMEOVER_RESTART_GUARD_MS = 350;

  function $(id) {
    return global.document.getElementById(id);
  }

  function syncMuteButtons() {
    const muted = global.PianoStorage ? global.PianoStorage.isMuted() : false;
    const hudMute = $('btn-hud-mute');
    if (hudMute) {
      hudMute.textContent = muted ? '🔇' : '🔊';
      hudMute.title = muted ? 'Unmute Sound (M)' : 'Mute Sound (M)';
      hudMute.classList.toggle('is-muted', muted);
      hudMute.setAttribute('aria-pressed', String(muted));
    }

    if (global.PianoHomeUI) {
      global.PianoHomeUI.refresh();
    }
  }

  function toggleMute() {
    if (!global.PianoStorage) return;
    const muted = global.PianoStorage.toggleMuted();
    if (global.PianoAudio) {
      global.PianoAudio.syncMute();
      if (!muted) global.PianoAudio.playClick();
    }
    syncMuteButtons();
    if (global.PianoScreens) {
      global.PianoScreens.showToast(muted ? 'Sound Muted' : 'Sound Enabled', 1400);
    }
  }

  function startRun(modeId) {
    const targetMode = modeId || (global.PianoStorage ? global.PianoStorage.getSelectedMode() : 'classic');
    if (global.PianoScreens) {
      global.PianoScreens.showScreen('game');
    }
    if (global.PianoGame) {
      global.PianoGame.start(targetMode);
    }
    syncMuteButtons();
  }

  function returnHome() {
    if (global.PianoGame) {
      global.PianoGame.stop();
    }
    if (global.PianoScreens) {
      global.PianoScreens.showScreen('home');
    }
    if (global.PianoHomeUI) {
      global.PianoHomeUI.refresh();
    }
  }

  function showGameOverModal(summary) {
    const modal = $('screen-gameover');
    if (modal) {
      modal.classList.toggle('has-new-best', Boolean(summary.isNewBest));
    }

    const kicker = $('go-kicker');
    if (kicker) {
      kicker.textContent = summary.mode ? `${summary.mode.name} · ${summary.reason}` : summary.reason;
      kicker.classList.toggle('kicker-gold', Boolean(summary.isNewBest));
      kicker.classList.toggle('kicker-danger', !summary.isNewBest);
    }

    const scoreEl = $('go-score');
    if (scoreEl) scoreEl.textContent = String(summary.score);

    const bestEl = $('go-best');
    if (bestEl) bestEl.textContent = String(summary.bestScore);

    const comboEl = $('go-combo');
    if (comboEl) comboEl.textContent = `${summary.maxCombo}x`;

    const speedEl = $('go-speed');
    if (speedEl) speedEl.textContent = `${summary.tempoMultiplier.toFixed(2)}x`;

    if (global.PianoScreens) {
      global.PianoScreens.showModal('gameover');
    }
    if (global.PianoHomeUI) {
      global.PianoHomeUI.refresh();
    }
  }

  function handlePauseRequest() {
    if (!global.PianoGame) return;
    if (global.PianoGame.getState() === 'playing') {
      global.PianoGame.pause();
    } else if (global.PianoGame.getState() === 'paused') {
      global.PianoGame.resume();
    }
  }

  function handleRestartRequest() {
    if (!global.PianoGame) return;
    const modeId = global.PianoGame.getCurrentModeId();
    startRun(modeId);
  }

  function handleHomeKeyDown(ev) {
    const key = ev.key.toLowerCase();
    if (key === '1') {
      ev.preventDefault();
      if (global.PianoAudio) global.PianoAudio.playClick();
      global.PianoHomeUI.selectMode('classic');
    } else if (key === '2') {
      ev.preventDefault();
      if (global.PianoAudio) global.PianoAudio.playClick();
      global.PianoHomeUI.selectMode('offbeat');
    } else if (key === 'arrowleft' || key === 'arrowup') {
      ev.preventDefault();
      if (global.PianoAudio) global.PianoAudio.playClick();
      global.PianoHomeUI.cycleMode(-1);
    } else if (key === 'arrowright' || key === 'arrowdown') {
      ev.preventDefault();
      if (global.PianoAudio) global.PianoAudio.playClick();
      global.PianoHomeUI.cycleMode(1);
    } else if (key === 'enter' || key === ' ') {
      ev.preventDefault();
      if (global.PianoAudio) global.PianoAudio.playClick();
      startRun(global.PianoHomeUI.getSelectedMode());
    }
  }

  function handleGameKeyDown(ev) {
    const key = ev.key.toLowerCase();
    const modal = global.PianoScreens ? global.PianoScreens.getActiveModal() : null;
    const gameState = global.PianoGame ? global.PianoGame.getState() : 'idle';

    if (modal === 'pause' || gameState === 'paused') {
      if (key === 'p' || key === 'escape' || key === ' ' || key === 'enter') {
        ev.preventDefault();
        global.PianoGame.resume();
      } else if (key === 'r') {
        ev.preventDefault();
        handleRestartRequest();
      } else if (key === 'h') {
        ev.preventDefault();
        returnHome();
      }
      return;
    }

    if (modal === 'gameover' || gameState === 'over') {
      if (key === ' ' || key === 'enter') {
        ev.preventDefault();
        if (global.PianoGame.getOverElapsedMs() > GAMEOVER_RESTART_GUARD_MS) {
          handleRestartRequest();
        }
      } else if (key === 'r') {
        ev.preventDefault();
        if (global.PianoGame.getOverElapsedMs() > 200) {
          handleRestartRequest();
        }
      } else if (key === 'escape') {
        ev.preventDefault();
        returnHome();
      }
      return;
    }

    if (gameState === 'playing') {
      const lane = global.PianoModes ? global.PianoModes.resolveLaneFromEvent(ev) : -1;
      if (lane !== -1) {
        ev.preventDefault();
        global.PianoGame.tapLane(lane);
        return;
      }

      if (key === 'p' || key === 'escape') {
        ev.preventDefault();
        global.PianoGame.pause();
      } else if (key === 'r') {
        ev.preventDefault();
        handleRestartRequest();
      }
    }
  }

  function bindGlobalEvents() {
    // Prevent focus traps on any clicked button or control.
    global.document.addEventListener('click', (ev) => {
      const btn = ev.target && ev.target.closest ? ev.target.closest('button') : null;
      if (btn) btn.blur();
    }, true);

    // Auto-blur focused buttons so Enter/Space/arrows never re-trigger UI controls.
    global.document.addEventListener('focusin', (ev) => {
      const el = ev.target;
      if (el && el.tagName && /^(BUTTON|SELECT)$/.test(el.tagName)) {
        global.setTimeout(() => el.blur(), 0);
      }
    });

    global.addEventListener('keydown', (ev) => {
      if (ev.repeat) return;
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;

      const key = ev.key.toLowerCase();
      if (key === 'm') {
        ev.preventDefault();
        toggleMute();
        return;
      }

      const activeScreen = global.PianoScreens ? global.PianoScreens.getActiveScreen() : 'home';
      if (activeScreen === 'home') {
        handleHomeKeyDown(ev);
      } else {
        handleGameKeyDown(ev);
      }
    });

    global.document.addEventListener('visibilitychange', () => {
      if (global.document.hidden && global.PianoGame && global.PianoGame.getState() === 'playing') {
        global.PianoGame.pause();
      }
    });

    global.addEventListener('blur', () => {
      if (global.PianoGame && global.PianoGame.getState() === 'playing') {
        global.PianoGame.pause();
      }
    });
  }

  function bindControls() {
    const hudPause = $('btn-hud-pause');
    const hudRestart = $('btn-hud-restart');
    const hudMute = $('btn-hud-mute');
    const hudHome = $('btn-hud-home');

    const pauseResume = $('btn-pause-resume');
    const pauseRestart = $('btn-pause-restart');
    const pauseHome = $('btn-pause-home');

    const goRestart = $('btn-go-restart');
    const goHome = $('btn-go-home');

    if (hudPause) {
      hudPause.addEventListener('click', () => {
        if (global.PianoAudio) global.PianoAudio.playClick();
        handlePauseRequest();
      });
    }

    if (hudRestart) {
      hudRestart.addEventListener('click', () => {
        if (global.PianoAudio) global.PianoAudio.playClick();
        handleRestartRequest();
      });
    }

    if (hudMute) {
      hudMute.addEventListener('click', toggleMute);
    }

    if (hudHome) {
      hudHome.addEventListener('click', () => {
        if (global.PianoAudio) global.PianoAudio.playClick();
        returnHome();
      });
    }

    if (pauseResume) {
      pauseResume.addEventListener('click', () => {
        if (global.PianoAudio) global.PianoAudio.playClick();
        if (global.PianoGame) global.PianoGame.resume();
      });
    }

    if (pauseRestart) {
      pauseRestart.addEventListener('click', () => {
        if (global.PianoAudio) global.PianoAudio.playClick();
        handleRestartRequest();
      });
    }

    if (pauseHome) {
      pauseHome.addEventListener('click', () => {
        if (global.PianoAudio) global.PianoAudio.playClick();
        returnHome();
      });
    }

    if (goRestart) {
      goRestart.addEventListener('click', () => {
        if (global.PianoAudio) global.PianoAudio.playClick();
        handleRestartRequest();
      });
    }

    if (goHome) {
      goHome.addEventListener('click', () => {
        if (global.PianoAudio) global.PianoAudio.playClick();
        returnHome();
      });
    }
  }

  function boot() {
    if (global.PianoHomeUI) {
      global.PianoHomeUI.init({
        onStart: startRun,
        onToggleMute: toggleMute
      });
    }

    if (global.PianoGame) {
      global.PianoGame.init({
        onGameOver: showGameOverModal,
        onPause: () => {
          if (global.PianoScreens) global.PianoScreens.showModal('pause');
        },
        onResume: () => {
          if (global.PianoScreens) global.PianoScreens.showModal(null);
        }
      });
    }

    bindControls();
    bindGlobalEvents();
    syncMuteButtons();

    if (global.PianoScreens) {
      global.PianoScreens.showScreen('home');
    }
  }

  if (global.document.readyState === 'loading') {
    global.document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})(window);
