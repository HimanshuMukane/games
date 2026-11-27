(function (global) {
  'use strict';

  /**
   * Main Bubble Shooter application coordinator:
   * initializes game engine, home/pause/gameover UI, HUD updates, mute state, and keyboard shortcuts.
   */
  const FAIL_KEY_GUARD_MS = 400;

  let activeMode = 'classic';
  let gameOverShownAt = 0;

  // Cached HUD state to prevent redundant DOM mutations
  let hudCache = {
    mode: '',
    score: -1,
    best: -1,
    shotsLeft: -1,
    swapKey: ''
  };

  function $(id) {
    return global.document.getElementById(id);
  }

  function playTap() {
    if (global.BubbleAudio && typeof global.BubbleAudio.tap === 'function') {
      global.BubbleAudio.tap();
    }
  }

  function syncMuteButtons() {
    const muted = global.BubbleStorage ? global.BubbleStorage.isMuted() : false;
    const label = muted ? '🔇' : '🔊';
    const homeLabel = muted ? 'SOUND: OFF' : 'SOUND: ON';

    const homeMute = $('btn-home-mute');
    if (homeMute) {
      homeMute.textContent = homeLabel;
      homeMute.classList.toggle('is-muted', muted);
      homeMute.setAttribute('aria-pressed', String(muted));
    }

    const hudMute = $('btn-hud-mute');
    if (hudMute) {
      hudMute.textContent = label;
      hudMute.classList.toggle('is-muted', muted);
      hudMute.setAttribute('aria-pressed', String(muted));
      hudMute.title = muted ? 'Unmute Sound (M)' : 'Mute Sound (M)';
    }
  }

  function toggleMute() {
    if (!global.BubbleStorage) return;
    const muted = global.BubbleStorage.toggleMuted();
    syncMuteButtons();
    if (!muted) {
      playTap();
    }
    if (global.BubbleScreens) {
      global.BubbleScreens.showToast(muted ? 'Sound Muted' : 'Sound Enabled', 1400);
    }
  }

  function configureStaticModeUI(modeId) {
    const cfg = global.BubbleModes ? global.BubbleModes.getMode(modeId) : null;
    const modeTag = $('hud-mode-tag');
    if (modeTag) {
      modeTag.textContent = cfg ? cfg.name : modeId.toUpperCase();
      modeTag.classList.toggle('mode-swap', modeId === 'swap');
    }

    const swapBtn = $('btn-hud-swap');
    if (swapBtn) {
      swapBtn.style.display = modeId === 'swap' ? '' : 'none';
    }

    const controlsHint = $('game-controls-hint');
    if (controlsHint) {
      controlsHint.innerHTML = modeId === 'swap'
        ? 'AIM: <strong>MOUSE / DRAG / ← →</strong> (SHIFT SLOW) &middot; FIRE: <strong>CLICK / ENTER / ↑</strong> &middot; <span class="swap-hint">SWAP: <strong>SPACE / R-CLICK / WHEEL</strong></span>'
        : 'AIM: <strong>MOUSE / DRAG / ← →</strong> (SHIFT SLOW) &middot; FIRE: <strong>CLICK / SPACE / ENTER / ↑</strong> &middot; PAUSE: <strong>P</strong>';
    }
  }

  function handleHudUpdate(snap) {
    if (!snap) return;

    if (hudCache.mode !== snap.mode) {
      hudCache.mode = snap.mode;
      configureStaticModeUI(snap.mode);
    }

    if (hudCache.score !== snap.score) {
      hudCache.score = snap.score;
      const scoreEl = $('hud-score');
      if (scoreEl) scoreEl.textContent = String(snap.score);
    }

    if (hudCache.best !== snap.best) {
      hudCache.best = snap.best;
      const bestEl = $('hud-best');
      if (bestEl) bestEl.textContent = String(snap.best);
    }

    if (hudCache.shotsLeft !== snap.shotsLeft) {
      hudCache.shotsLeft = snap.shotsLeft;
      const dropCount = $('hud-drop-count');
      if (dropCount) dropCount.textContent = String(snap.shotsLeft);

      const dropBox = $('hud-drop-box');
      if (dropBox) {
        dropBox.classList.toggle('is-warning', snap.shotsLeft <= 1);
      }

      const pips = $('hud-drop-pips');
      if (pips && pips.children.length) {
        for (let i = 0; i < pips.children.length; i++) {
          pips.children[i].classList.toggle('active', i < snap.shotsLeft);
        }
      }
    }

    const swapKey = snap.mode === 'swap' ? (snap.swapAvailable ? 'ready' : 'used') : 'hidden';
    if (hudCache.swapKey !== swapKey) {
      hudCache.swapKey = swapKey;
      const swapBtn = $('btn-hud-swap');
      if (swapBtn && snap.mode === 'swap') {
        swapBtn.classList.toggle('is-ready', snap.swapAvailable);
        swapBtn.classList.toggle('is-used', !snap.swapAvailable);
        swapBtn.disabled = !snap.swapAvailable;
        swapBtn.textContent = snap.swapAvailable ? '⇄ SWAP [SPACE]' : '⇄ SWAP USED';
      }
    }
  }

  function handleGameOver(summary) {
    if (!summary) return;
    gameOverShownAt = global.performance ? global.performance.now() : Date.now();

    const overScreen = $('screen-gameover');
    const modeCfg = global.BubbleModes ? global.BubbleModes.getMode(summary.mode) : null;

    if (overScreen) {
      overScreen.classList.toggle('is-new-best', Boolean(summary.isNewBest));
    }

    const kickerEl = $('over-kicker');
    if (kickerEl) {
      kickerEl.textContent = (modeCfg ? modeCfg.name : summary.mode.toUpperCase()) + ' · DANGER LINE BREACHED';
    }

    const scoreEl = $('over-score');
    const bestEl = $('over-best');
    const poppedEl = $('over-popped');
    const droppedEl = $('over-dropped');
    if (scoreEl) scoreEl.textContent = String(summary.score);
    if (bestEl) bestEl.textContent = String(summary.best);
    if (poppedEl) poppedEl.textContent = String(summary.bubblesPopped);
    if (droppedEl) droppedEl.textContent = String(summary.clustersDropped);

    if (global.BubbleHomeUI) {
      global.BubbleHomeUI.refresh();
    }
    if (global.BubbleScreens) {
      global.BubbleScreens.openOverlay('gameover');
    }
  }

  function startRun(modeId) {
    activeMode = modeId === 'swap' ? 'swap' : 'classic';
    hudCache = { mode: '', score: -1, best: -1, shotsLeft: -1, swapKey: '' };

    configureStaticModeUI(activeMode);
    if (global.BubbleScreens) {
      global.BubbleScreens.show('game');
    }
    if (global.BubbleGame) {
      global.BubbleGame.startRun(activeMode);
    }
  }

  function pauseGame() {
    if (!global.BubbleScreens || global.BubbleScreens.getCurrent() !== 'game') return;
    if (global.BubbleGame) {
      global.BubbleGame.pause();
    }
    global.BubbleScreens.openOverlay('pause');
  }

  function resumeGame() {
    if (!global.BubbleScreens || global.BubbleScreens.getCurrent() !== 'pause') return;
    global.BubbleScreens.closeOverlay();
    if (global.BubbleGame) {
      global.BubbleGame.resume();
    }
  }

  function restartGame() {
    startRun(activeMode);
  }

  function goHome() {
    if (global.BubbleGame) {
      global.BubbleGame.stop();
    }
    if (global.BubbleHomeUI) {
      global.BubbleHomeUI.refresh();
    }
    if (global.BubbleScreens) {
      global.BubbleScreens.show('home');
    }
  }

  function bindControls() {
    // Auto-blur clicked buttons and selects so keyboard gameplay never hits focused HUD buttons
    global.document.addEventListener('click', (e) => {
      const target = e.target && e.target.closest ? e.target.closest('button, select') : null;
      if (target) target.blur();
    });

    const swapBtn = $('btn-hud-swap');
    if (swapBtn) {
      swapBtn.addEventListener('click', () => {
        if (global.BubbleGame) global.BubbleGame.swapBubble();
      });
    }

    const hudMuteBtn = $('btn-hud-mute');
    if (hudMuteBtn) {
      hudMuteBtn.addEventListener('click', () => {
        toggleMute();
      });
    }

    const hudRestartBtn = $('btn-hud-restart');
    if (hudRestartBtn) {
      hudRestartBtn.addEventListener('click', () => {
        playTap();
        restartGame();
      });
    }

    const hudPauseBtn = $('btn-hud-pause');
    if (hudPauseBtn) {
      hudPauseBtn.addEventListener('click', () => {
        playTap();
        pauseGame();
      });
    }

    const hudHomeBtn = $('btn-hud-home');
    if (hudHomeBtn) {
      hudHomeBtn.addEventListener('click', () => {
        playTap();
        goHome();
      });
    }

    // Pause Modal Buttons
    const resumeBtn = $('btn-pause-resume');
    if (resumeBtn) {
      resumeBtn.addEventListener('click', () => {
        playTap();
        resumeGame();
      });
    }

    const pauseRestartBtn = $('btn-pause-restart');
    if (pauseRestartBtn) {
      pauseRestartBtn.addEventListener('click', () => {
        playTap();
        restartGame();
      });
    }

    const pauseHomeBtn = $('btn-pause-home');
    if (pauseHomeBtn) {
      pauseHomeBtn.addEventListener('click', () => {
        playTap();
        goHome();
      });
    }

    // Game Over Modal Buttons
    const overRetryBtn = $('btn-over-retry');
    if (overRetryBtn) {
      overRetryBtn.addEventListener('click', () => {
        playTap();
        restartGame();
      });
    }

    const overHomeBtn = $('btn-over-home');
    if (overHomeBtn) {
      overHomeBtn.addEventListener('click', () => {
        playTap();
        goHome();
      });
    }
  }

  function bindKeyboard() {
    global.addEventListener('keydown', (e) => {
      const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const current = global.BubbleScreens ? global.BubbleScreens.getCurrent() : 'home';

      // Global mute shortcut (M)
      if ((e.key === 'm' || e.key === 'M') && !e.repeat) {
        e.preventDefault();
        toggleMute();
        return;
      }

      // Pause / Resume (P / Escape)
      if ((e.key === 'p' || e.key === 'P' || e.key === 'Escape') && !e.repeat) {
        if (current === 'game') {
          e.preventDefault();
          pauseGame();
          return;
        }
        if (current === 'pause') {
          e.preventDefault();
          resumeGame();
          return;
        }
      }

      // Restart (R) in game, pause, or gameover
      if ((e.key === 'r' || e.key === 'R') && !e.repeat) {
        if (current === 'game' || current === 'pause' || current === 'gameover') {
          e.preventDefault();
          playTap();
          restartGame();
          return;
        }
      }

      if (current === 'home') {
        if (global.BubbleHomeUI) {
          global.BubbleHomeUI.handleKeyDown(e);
        }
        return;
      }

      if (current === 'gameover') {
        if ((e.key === 'Enter' || e.code === 'Space' || e.key === ' ') && !e.repeat) {
          e.preventDefault();
          const now = global.performance ? global.performance.now() : Date.now();
          if (now - gameOverShownAt >= FAIL_KEY_GUARD_MS) {
            playTap();
            restartGame();
          }
        }
        return;
      }

      if (current === 'game') {
        // Prevent any focused HUD button from hijacking Space/Enter/Arrow keys
        if (e.target && e.target.tagName && e.target.tagName.toUpperCase() === 'BUTTON') {
          e.target.blur();
        }
        if (global.BubbleGame) {
          global.BubbleGame.handleGameplayKeyDown(e);
        }
      }
    });

    global.addEventListener('keyup', (e) => {
      if (global.BubbleGame) {
        global.BubbleGame.handleGameplayKeyUp(e);
      }
    });
  }

  function bootstrap() {
    const canvas = $('game');
    const stageWrap = $('stage-wrap');

    if (global.BubbleGame && canvas && stageWrap) {
      global.BubbleGame.init(canvas, stageWrap, {
        onHudUpdate: handleHudUpdate,
        onGameOver: handleGameOver
      });
    }

    if (global.BubbleHomeUI) {
      global.BubbleHomeUI.init({
        onStart: startRun,
        onToggleMute: toggleMute
      });
    }

    bindControls();
    bindKeyboard();
    syncMuteButtons();

    if (global.BubbleScreens) {
      global.BubbleScreens.show('home');
    }
  }

  global.BubbleApp = {
    startRun,
    pauseGame,
    resumeGame,
    restartGame,
    goHome,
    toggleMute
  };

  global.document.addEventListener('DOMContentLoaded', bootstrap);
})(window);
