(function (global) {
  'use strict';

  /**
   * Chain Reaction application controller:
   * - Coordinates Home, Gameplay HUD, Pause, Fail, and Victory modals
   * - Enforces zero focus traps via automatic button blur
   * - Routes keyboard controls safely per active screen
   */
  const MODAL_KEY_GUARD_MS = 350;
  let modalOpenedAt = 0;

  function getEl(id) {
    return global.document.getElementById(id);
  }

  function nowMs() {
    return global.performance ? global.performance.now() : Date.now();
  }

  function syncMuteButtons() {
    const muted = global.ChainStorage ? global.ChainStorage.isMuted() : false;
    const label = muted ? '🔇 SOUND OFF' : '🔊 SOUND ON';
    const icon = muted ? '🔇' : '🔊';

    const homeMute = getEl('btn-home-mute');
    if (homeMute) {
      homeMute.textContent = label;
      homeMute.classList.toggle('is-muted', muted);
      homeMute.setAttribute('aria-pressed', String(muted));
    }

    const hudMute = getEl('btn-hud-mute');
    if (hudMute) {
      hudMute.textContent = icon;
      hudMute.title = muted ? 'Unmute Sound (M)' : 'Mute Sound (M)';
      hudMute.classList.toggle('is-muted', muted);
      hudMute.setAttribute('aria-pressed', String(muted));
    }

    const pauseMute = getEl('btn-pause-mute');
    if (pauseMute) {
      pauseMute.textContent = muted ? 'UNMUTE SOUND (M)' : 'MUTE SOUND (M)';
      pauseMute.classList.toggle('is-muted', muted);
    }
  }

  function toggleMute() {
    if (!global.ChainStorage) return;
    const muted = global.ChainStorage.toggleMuted();
    syncMuteButtons();
    if (!muted && global.ChainAudio) {
      global.ChainAudio.ensureAudio();
      global.ChainAudio.playClick();
    }
    if (global.ChainScreens) {
      global.ChainScreens.showToast(muted ? 'Sound Muted' : 'Sound Enabled');
    }
  }

  function updateHUD(snap) {
    if (!snap) return;

    const modeCfg = global.ChainModes
      ? global.ChainModes.getModeConfig(snap.modeId)
      : { name: snap.modeId === 'chambers' ? 'REACTOR CHAMBERS' : 'CLASSIC' };

    const modePill = getEl('hud-mode-pill');
    if (modePill) {
      modePill.textContent = modeCfg.name;
      modePill.classList.toggle('is-chambers', snap.modeId === 'chambers');
    }

    const scoreEl = getEl('hud-score');
    const levelEl = getEl('hud-level');
    const movesEl = getEl('hud-moves');
    const chainEl = getEl('hud-chain');
    const bestEl = getEl('hud-best');
    const movesStat = getEl('hud-moves-stat');

    if (scoreEl) scoreEl.textContent = String(snap.score);
    if (levelEl) levelEl.textContent = String(snap.level);
    if (movesEl) movesEl.textContent = String(snap.moves);
    if (chainEl) chainEl.textContent = String(snap.bestChain);
    if (bestEl) bestEl.textContent = String(snap.bestScore);
    if (movesStat) movesStat.classList.toggle('is-low', snap.moves <= 2);

    const targetTxt = getEl('target-txt');
    const lvlScoreEl = getEl('target-score');
    const barEl = getEl('target-bar');

    if (targetTxt) targetTxt.textContent = `TARGET ${snap.target}`;
    if (lvlScoreEl) lvlScoreEl.textContent = String(snap.lvlScore);
    if (barEl) {
      const pct = Math.min(100, Math.round((100 * snap.lvlScore) / Math.max(1, snap.target)));
      barEl.style.width = `${pct}%`;
      barEl.classList.toggle('is-complete', snap.lvlScore >= snap.target);
    }
  }

  function startMode(modeId) {
    if (global.ChainScreens) {
      global.ChainScreens.show('playing');
    }
    if (global.ChainGame) {
      global.ChainGame.startMode(modeId);
    }
  }

  function handleLevelClear(data) {
    modalOpenedAt = nowMs();

    const titleEl = getEl('victory-title');
    const subtitleEl = getEl('victory-subtitle');
    const bonusEl = getEl('victory-bonus');
    const scoreEl = getEl('victory-score');
    const bestEl = getEl('victory-best');
    const chainEl = getEl('victory-chain');

    if (titleEl) titleEl.textContent = `LEVEL ${data.level} CLEARED`;
    if (subtitleEl) {
      subtitleEl.innerHTML = `Target ${data.target} reached with <strong>+${data.bonus}</strong> moves bonus.`;
    }
    if (bonusEl) bonusEl.textContent = `+${data.bonus}`;
    if (scoreEl) scoreEl.textContent = String(data.score);
    if (bestEl) bestEl.textContent = String(data.bestScore);
    if (chainEl) chainEl.textContent = String(data.bestChain);

    if (global.ChainHomeUI) global.ChainHomeUI.refresh();
    if (global.ChainScreens) global.ChainScreens.openModal('victory');
  }

  function handleGameOver(data) {
    modalOpenedAt = nowMs();

    const subtitleEl = getEl('fail-subtitle');
    const neededEl = getEl('fail-needed');
    const scoreEl = getEl('fail-score');
    const bestEl = getEl('fail-best');
    const chainEl = getEl('fail-chain');

    if (subtitleEl) {
      subtitleEl.innerHTML = `You needed <strong>${data.needed}</strong> more points on Level ${data.level}.`;
    }
    if (neededEl) neededEl.textContent = String(data.needed);
    if (scoreEl) scoreEl.textContent = String(data.score);
    if (bestEl) bestEl.textContent = String(data.bestScore);
    if (chainEl) chainEl.textContent = String(data.bestChain);

    if (global.ChainHomeUI) global.ChainHomeUI.refresh();
    if (global.ChainScreens) global.ChainScreens.openModal('fail');
  }

  function pauseGame() {
    if (!global.ChainScreens || global.ChainScreens.getCurrent() !== 'playing') return;
    if (global.ChainGame) global.ChainGame.setPaused(true);

    const snap = global.ChainGame ? global.ChainGame.getSnapshot() : null;
    const subtitleEl = getEl('pause-subtitle');
    if (subtitleEl && snap) {
      const modeName = snap.modeId === 'chambers' ? 'Reactor Chambers' : 'Classic';
      subtitleEl.textContent = `${modeName} · Level ${snap.level} · Score ${snap.score}`;
    }

    global.ChainScreens.openModal('pause');
  }

  function resumeGame() {
    if (!global.ChainScreens || global.ChainScreens.getCurrent() !== 'pause') return;
    global.ChainScreens.closeModal();
    if (global.ChainGame) global.ChainGame.setPaused(false);
  }

  function retryCurrentLevel() {
    if (!global.ChainGame) return;
    if (global.ChainScreens) global.ChainScreens.closeModal();
    global.ChainGame.retryLevel();
  }

  function goNextLevel() {
    if (!global.ChainGame) return;
    if (global.ChainScreens) global.ChainScreens.closeModal();
    global.ChainGame.nextLevel();
  }

  function restartFullGame() {
    if (!global.ChainGame) return;
    if (global.ChainScreens) global.ChainScreens.closeModal();
    global.ChainGame.restartGame();
  }

  function returnHome() {
    if (global.ChainGame) global.ChainGame.stopRun();
    if (global.ChainHomeUI) global.ChainHomeUI.refresh();
    if (global.ChainScreens) global.ChainScreens.show('home');
  }

  function bindAutoBlurGuard() {
    global.document.addEventListener('click', (ev) => {
      const target = ev.target && typeof ev.target.closest === 'function'
        ? ev.target.closest('button, select')
        : null;
      if (target && typeof target.blur === 'function') {
        target.blur();
      }
    });
  }

  function bindButtons() {
    const click = () => {
      if (global.ChainAudio) global.ChainAudio.playClick();
    };

    const bindings = [
      ['btn-home-mute', () => toggleMute()],
      ['btn-hud-mute', () => toggleMute()],
      ['btn-pause-mute', () => toggleMute()],
      ['btn-hud-retry', () => { click(); retryCurrentLevel(); }],
      ['btn-hud-pause', () => { click(); pauseGame(); }],
      ['btn-resume', () => { click(); resumeGame(); }],
      ['btn-pause-retry', () => { click(); retryCurrentLevel(); }],
      ['btn-pause-restart', () => { click(); restartFullGame(); }],
      ['btn-pause-home', () => { click(); returnHome(); }],
      ['btn-fail-retry', () => { click(); retryCurrentLevel(); }],
      ['btn-fail-restart', () => { click(); restartFullGame(); }],
      ['btn-fail-home', () => { click(); returnHome(); }],
      ['btn-victory-next', () => { click(); goNextLevel(); }],
      ['btn-victory-restart', () => { click(); restartFullGame(); }],
      ['btn-victory-home', () => { click(); returnHome(); }]
    ];

    for (let i = 0; i < bindings.length; i++) {
      const el = getEl(bindings[i][0]);
      if (el) {
        el.addEventListener('click', bindings[i][1]);
      }
    }
  }

  function bindKeyboard() {
    global.addEventListener('keydown', (ev) => {
      const tag = ev.target && ev.target.tagName ? ev.target.tagName.toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const current = global.ChainScreens ? global.ChainScreens.getCurrent() : 'home';
      const active = global.document.activeElement;
      const hasFocusedButton = Boolean(active && active.tagName === 'BUTTON');

      // Never allow focused HUD buttons to hijack gameplay keys during active play
      if (current === 'playing' && hasFocusedButton && typeof active.blur === 'function') {
        active.blur();
      }

      // Global Mute (M)
      if (ev.key === 'm' || ev.key === 'M') {
        ev.preventDefault();
        toggleMute();
        return;
      }

      // Home Screen Shortcuts
      if (current === 'home') {
        if (hasFocusedButton && (ev.key === 'Enter' || ev.key === ' ' || ev.code === 'Space')) {
          return;
        }
        if (global.ChainHomeUI) {
          global.ChainHomeUI.handleKeyDown(ev);
        }
        return;
      }

      // Pause / Resume Toggle (P / Esc)
      if (ev.key === 'p' || ev.key === 'P' || ev.key === 'Escape') {
        if (current === 'playing') {
          ev.preventDefault();
          pauseGame();
          return;
        }
        if (current === 'pause') {
          ev.preventDefault();
          resumeGame();
          return;
        }
      }

      // Active Gameplay Controls
      if (current === 'playing') {
        if (ev.key === 'ArrowUp' || ev.key === 'w' || ev.key === 'W') {
          ev.preventDefault();
          if (global.ChainGame) global.ChainGame.moveCursor(-1, 0);
          return;
        }
        if (ev.key === 'ArrowDown' || ev.key === 's' || ev.key === 'S') {
          ev.preventDefault();
          if (global.ChainGame) global.ChainGame.moveCursor(1, 0);
          return;
        }
        if (ev.key === 'ArrowLeft' || ev.key === 'a' || ev.key === 'A') {
          ev.preventDefault();
          if (global.ChainGame) global.ChainGame.moveCursor(0, -1);
          return;
        }
        if (ev.key === 'ArrowRight' || ev.key === 'd' || ev.key === 'D') {
          ev.preventDefault();
          if (global.ChainGame) global.ChainGame.moveCursor(0, 1);
          return;
        }
        if (ev.key === ' ' || ev.code === 'Space' || ev.key === 'Enter') {
          ev.preventDefault();
          if (global.ChainGame) global.ChainGame.dropAtCursor();
          return;
        }
        // R restarts current level ONLY during active play or fail modal
        if (ev.key === 'r' || ev.key === 'R') {
          ev.preventDefault();
          retryCurrentLevel();
          return;
        }
      }

      // Pause Modal Shortcuts
      if (current === 'pause') {
        if (!hasFocusedButton && (ev.key === ' ' || ev.code === 'Space' || ev.key === 'Enter')) {
          ev.preventDefault();
          resumeGame();
        }
        return;
      }

      // Fail Modal Shortcuts (Retry with R, Enter, or Space)
      if (current === 'fail') {
        if (ev.key === 'r' || ev.key === 'R') {
          ev.preventDefault();
          retryCurrentLevel();
          return;
        }
        if (!hasFocusedButton && (ev.key === ' ' || ev.code === 'Space' || ev.key === 'Enter')) {
          ev.preventDefault();
          if (nowMs() - modalOpenedAt >= MODAL_KEY_GUARD_MS) {
            retryCurrentLevel();
          }
        }
        return;
      }

      // Victory Modal Shortcuts (Next Level with Enter or Space; R is intentionally blocked!)
      if (current === 'victory') {
        if (!hasFocusedButton && (ev.key === ' ' || ev.code === 'Space' || ev.key === 'Enter')) {
          ev.preventDefault();
          if (nowMs() - modalOpenedAt >= MODAL_KEY_GUARD_MS) {
            goNextLevel();
          }
        }
      }
    });
  }

  function bootstrap() {
    if (global.ChainGame) {
      global.ChainGame.init({
        onUpdate: updateHUD,
        onLevelClear: handleLevelClear,
        onGameOver: handleGameOver
      });
    }

    if (global.ChainHomeUI) {
      global.ChainHomeUI.init({
        onStart: startMode
      });
    }

    bindAutoBlurGuard();
    bindButtons();
    bindKeyboard();
    syncMuteButtons();

    if (global.ChainScreens) {
      global.ChainScreens.show('home');
    }
  }

  global.ChainApp = {
    startMode,
    pauseGame,
    resumeGame,
    retryCurrentLevel,
    goNextLevel,
    restartFullGame,
    returnHome,
    toggleMute
  };

  global.document.addEventListener('DOMContentLoaded', bootstrap);
})(window);
