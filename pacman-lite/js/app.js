(function (global) {
  'use strict';

  /**
   * Application coordinator: binds Home, HUD, Pause, Game Over, Audio Mute,
   * and focus-trap-free global keyboard shortcuts.
   */
  const KEY_TO_DIR = {
    arrowup: 'up',
    w: 'up',
    arrowdown: 'down',
    s: 'down',
    arrowleft: 'left',
    a: 'left',
    arrowright: 'right',
    d: 'right'
  };

  const GAMEOVER_KEY_GUARD_MS = 350;

  let activeModeId = 'classic';
  let gameOverShownAt = 0;

  function $(id) {
    return global.document.getElementById(id);
  }

  function playClick() {
    if (global.PacmanAudio && typeof global.PacmanAudio.click === 'function') {
      global.PacmanAudio.click();
    }
  }

  function syncMuteUI() {
    const muted = global.PacmanStorage ? global.PacmanStorage.isMuted() : false;

    const homeBtn = $('btn-home-mute');
    if (homeBtn) {
      homeBtn.classList.toggle('is-muted', muted);
      homeBtn.textContent = muted ? '🔇 SOUND: OFF' : '🔊 SOUND: ON';
      homeBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    }

    const hudBtn = $('btn-hud-mute');
    if (hudBtn) {
      hudBtn.classList.toggle('is-muted', muted);
      hudBtn.textContent = muted ? '🔇' : '🔊';
      hudBtn.title = muted ? 'Unmute Sound (M)' : 'Mute Sound (M)';
      hudBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    }

    const pauseBtn = $('btn-pause-mute');
    if (pauseBtn) {
      pauseBtn.classList.toggle('is-muted', muted);
      pauseBtn.textContent = muted ? 'SOUND: OFF' : 'SOUND: ON';
    }
  }

  function toggleMute(showFeedback) {
    if (!global.PacmanStorage) return;
    const muted = global.PacmanStorage.toggleMuted();
    syncMuteUI();
    if (!muted) playClick();
    if (showFeedback && global.PacmanScreens) {
      global.PacmanScreens.showToast(muted ? 'Sound Muted' : 'Sound Enabled', 1300);
    }
  }

  function renderHud(snap) {
    if (!snap) return;

    const scoreEl = $('hud-score');
    const highEl = $('hud-high');
    const levelEl = $('hud-level');
    const modeEl = $('hud-mode-pill');
    const livesEl = $('hud-lives');

    if (scoreEl) scoreEl.textContent = String(snap.score);
    if (highEl) highEl.textContent = String(snap.highScore);
    if (levelEl) levelEl.textContent = String(snap.level);

    if (modeEl && snap.mode) {
      modeEl.textContent = snap.mode.label;
      modeEl.classList.toggle('is-plus', snap.mode.id === 'plus');
    }

    if (livesEl) {
      while (livesEl.firstChild) livesEl.removeChild(livesEl.firstChild);
      const count = Math.max(0, snap.lives);
      for (let i = 0; i < count; i++) {
        const icon = global.document.createElement('span');
        icon.className = 'life';
        livesEl.appendChild(icon);
      }
    }
  }

  function startMode(modeId) {
    activeModeId = modeId === 'plus' ? 'plus' : 'classic';
    if (global.PacmanScreens) {
      global.PacmanScreens.show('play');
    }
    if (global.PacmanGame) {
      global.PacmanGame.startRun(activeModeId);
      global.requestAnimationFrame(function () {
        global.PacmanGame.fitCanvas();
      });
    }
  }

  function restartRun() {
    startMode(activeModeId);
  }

  function pauseGame() {
    if (!global.PacmanScreens || global.PacmanScreens.getCurrent() !== 'play') return;
    if (!global.PacmanGame || !global.PacmanGame.pause()) return;

    const snap = global.PacmanGame.getSnapshot();
    const subEl = $('pause-subtitle');
    if (subEl && snap.mode) {
      subEl.textContent = `${snap.mode.label} · Level ${snap.level} · Score ${snap.score}`;
    }
    global.PacmanScreens.openModal('pause');
  }

  function resumeGame() {
    if (!global.PacmanScreens || global.PacmanScreens.getCurrent() !== 'pause') return;
    global.PacmanScreens.closeModal();
    if (global.PacmanGame) {
      global.PacmanGame.resume();
    }
  }

  function returnHome() {
    if (global.PacmanGame) {
      global.PacmanGame.stopToHome();
    }
    if (global.PacmanHomeUI) {
      global.PacmanHomeUI.refresh();
    }
    if (global.PacmanScreens) {
      global.PacmanScreens.show('home');
    }
  }

  function handleGameOver(data) {
    gameOverShownAt = global.performance ? global.performance.now() : Date.now();

    const card = $('gameover-card');
    const emblem = $('gameover-emblem');
    const kicker = $('gameover-kicker');
    const title = $('gameover-title');
    const scoreEl = $('gameover-score');
    const bestEl = $('gameover-best');
    const levelEl = $('gameover-level');
    const modeEl = $('gameover-mode');

    const isRecord = Boolean(data && data.isNewHigh);

    if (card) card.classList.toggle('is-new-high', isRecord);
    if (emblem) {
      emblem.src = isRecord ? 'assets/ui/victory.svg' : 'assets/ui/emblem.svg';
      emblem.alt = isRecord ? 'New High Score Emblem' : 'Pac-Man Lite Emblem';
    }
    if (kicker) {
      kicker.textContent = isRecord ? 'NEW HIGH SCORE!' : 'MAZE TERMINATED';
      kicker.className = isRecord ? 'modal-kicker kicker-gold' : 'modal-kicker kicker-danger';
    }
    if (title) {
      title.textContent = isRecord ? 'NEW RECORD!' : 'GAME OVER';
    }
    if (scoreEl) scoreEl.textContent = String(data.score || 0);
    if (bestEl) {
      bestEl.textContent = String(data.highScore || 0);
      bestEl.classList.toggle('is-gold', isRecord);
    }
    if (levelEl) levelEl.textContent = String(data.level || 1);
    if (modeEl && data.mode) modeEl.textContent = data.mode.label;

    if (global.PacmanHomeUI) global.PacmanHomeUI.refresh();
    if (global.PacmanScreens) global.PacmanScreens.openModal('gameover');
  }

  function bindAutoBlurButton(id, handler) {
    const btn = $(id);
    if (!btn) return;
    btn.addEventListener('click', function () {
      btn.blur();
      handler();
    });
  }

  function bindUiControls() {
    bindAutoBlurButton('btn-hud-mute', function () {
      toggleMute(true);
    });
    bindAutoBlurButton('btn-hud-restart', function () {
      playClick();
      restartRun();
    });
    bindAutoBlurButton('btn-hud-pause', function () {
      playClick();
      pauseGame();
    });
    bindAutoBlurButton('btn-hud-home', function () {
      playClick();
      returnHome();
    });

    bindAutoBlurButton('btn-resume', function () {
      playClick();
      resumeGame();
    });
    bindAutoBlurButton('btn-restart', function () {
      playClick();
      restartRun();
    });
    bindAutoBlurButton('btn-pause-mute', function () {
      toggleMute(false);
    });
    bindAutoBlurButton('btn-pause-home', function () {
      playClick();
      returnHome();
    });

    bindAutoBlurButton('btn-gameover-retry', function () {
      playClick();
      restartRun();
    });
    bindAutoBlurButton('btn-gameover-home', function () {
      playClick();
      returnHome();
    });
  }

  function bindKeyboard() {
    global.addEventListener(
      'keydown',
      function (e) {
        const key = (e.key || '').toLowerCase();
        const screen = global.PacmanScreens ? global.PacmanScreens.getCurrent() : 'home';

        if (key === 'm') {
          e.preventDefault();
          toggleMute(true);
          return;
        }

        if (screen === 'home') {
          if (key === '1') {
            e.preventDefault();
            if (global.PacmanHomeUI) global.PacmanHomeUI.selectMode('classic');
            return;
          }
          if (key === '2') {
            e.preventDefault();
            if (global.PacmanHomeUI) global.PacmanHomeUI.selectMode('plus');
            return;
          }
          if (key === 'arrowleft' || key === 'a') {
            e.preventDefault();
            if (global.PacmanHomeUI) global.PacmanHomeUI.stepMode(-1);
            return;
          }
          if (key === 'arrowright' || key === 'd') {
            e.preventDefault();
            if (global.PacmanHomeUI) global.PacmanHomeUI.stepMode(1);
            return;
          }
          if (key === 'enter' || key === ' ') {
            e.preventDefault();
            playClick();
            if (global.PacmanHomeUI) global.PacmanHomeUI.startSelected();
          }
          return;
        }

        if (screen === 'play') {
          if (KEY_TO_DIR[key]) {
            e.preventDefault();
            if (global.PacmanGame) global.PacmanGame.setDirection(KEY_TO_DIR[key]);
            return;
          }
          if (key === 'p' || key === 'escape') {
            e.preventDefault();
            pauseGame();
            return;
          }
          if (key === 'r') {
            e.preventDefault();
            restartRun();
          }
          return;
        }

        if (screen === 'pause') {
          if (key === 'p' || key === 'escape' || key === 'enter' || key === ' ') {
            e.preventDefault();
            resumeGame();
            return;
          }
          if (key === 'r') {
            e.preventDefault();
            restartRun();
            return;
          }
          if (key === 'h') {
            e.preventDefault();
            returnHome();
          }
          return;
        }

        if (screen === 'gameover') {
          if (key === 'r') {
            e.preventDefault();
            restartRun();
            return;
          }
          if (key === 'h') {
            e.preventDefault();
            returnHome();
            return;
          }
          if (key === 'enter' || key === ' ') {
            e.preventDefault();
            const now = global.performance ? global.performance.now() : Date.now();
            if (now - gameOverShownAt >= GAMEOVER_KEY_GUARD_MS) {
              restartRun();
            }
          }
        }
      },
      { passive: false }
    );
  }

  function autoBlurControls() {
    global.document.addEventListener(
      'focusin',
      function (e) {
        const t = e.target;
        if (t && typeof t.blur === 'function' && t.matches && t.matches('button, select, input, textarea')) {
          t.blur();
        }
      },
      true
    );
  }

  function bootstrap() {
    autoBlurControls();
    if (global.PacmanGame) {
      global.PacmanGame.init({
        canvas: $('game'),
        viewportEl: $('play-viewport'),
        stageEl: $('maze-stage'),
        onHudUpdate: renderHud,
        onGameOver: handleGameOver
      });
    }

    if (global.PacmanHomeUI) {
      global.PacmanHomeUI.init({
        onStartMode: startMode,
        onToggleSound: function () {
          toggleMute(true);
        }
      });
    }

    bindUiControls();
    bindKeyboard();
    syncMuteUI();

    if (global.PacmanScreens) {
      global.PacmanScreens.show('home');
    }
  }

  global.document.addEventListener('DOMContentLoaded', bootstrap);
})(window);
