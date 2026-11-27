(function (global) {
  'use strict';

  /**
   * 2048 Application Controller:
   * wires Home UI, Gameplay Engine, Screen/Modal overlays, HUD updates,
   * keyboard shortcuts, audio mute sync, and focus-trap prevention.
   */
  const MODAL_KEY_GUARD_MS = 250;

  const Config = global.Game2048Config;
  const Storage = global.Game2048Storage;
  const Audio = global.Game2048Audio;
  const Engine = global.Game2048Engine;
  const Screens = global.Game2048Screens;
  const HomeUI = global.Game2048HomeUI;

  const DIRECTION_KEYS = {
    ArrowUp: 0, w: 0, W: 0,
    ArrowRight: 1, d: 1, D: 1,
    ArrowDown: 2, s: 2, S: 2,
    ArrowLeft: 3, a: 3, A: 3
  };

  let activeMode = 'classic';

  function $(id) {
    return global.document.getElementById(id);
  }

  function syncMuteButtons() {
    const muted = Storage ? Storage.isMuted() : false;

    const hudMute = $('btn-hud-mute');
    if (hudMute) {
      hudMute.textContent = muted ? '🔇' : '🔊';
      hudMute.classList.toggle('is-muted', muted);
      hudMute.setAttribute('aria-label', muted ? 'Unmute Sound (M)' : 'Mute Sound (M)');
    }

    const pauseMute = $('btn-pause-mute');
    if (pauseMute) {
      pauseMute.textContent = muted ? 'SOUND: OFF [M]' : 'SOUND: ON [M]';
    }

    if (HomeUI) HomeUI.refresh();
  }

  function toggleMute() {
    if (!Storage) return;
    const muted = Storage.toggleMuted();
    if (!muted && Audio) {
      Audio.unlock();
      Audio.playClick();
    }
    if (Audio) Audio.syncMuteState();
    syncMuteButtons();
    if (Screens) {
      Screens.showToast(muted ? 'Sound Muted' : 'Sound Enabled', 1400);
    }
  }

  function updateHud(snap) {
    if (!snap) return;

    const badgeEl = $('hud-mode-badge');
    const scoreEl = $('hud-score');
    const bestEl = $('hud-best');
    const movesLabelEl = $('hud-moves-label');
    const movesEl = $('hud-moves');
    const movesBox = $('hud-moves-box');
    const undoBtn = $('btn-hud-undo');
    const statusEl = $('game-status');
    const pauseMetaEl = $('pause-mode-meta');

    if (badgeEl) {
      badgeEl.className = `hud-pill mode-${snap.mode}`;
      badgeEl.textContent = snap.mode === 'daily'
        ? `DAILY · ${snap.day.slice(5)}`
        : snap.modeLabel;
    }

    if (scoreEl) scoreEl.textContent = String(snap.score);
    if (bestEl) bestEl.textContent = snap.mode === 'practice' ? '—' : String(snap.best);

    if (snap.mode === 'daily') {
      const left = Math.max(0, (snap.maxMoves || 120) - snap.moves);
      if (movesLabelEl) movesLabelEl.textContent = 'LEFT';
      if (movesEl) movesEl.textContent = String(left);
      if (movesBox) movesBox.classList.toggle('is-low', left <= 15);
    } else {
      if (movesLabelEl) movesLabelEl.textContent = 'MOVES';
      if (movesEl) movesEl.textContent = String(snap.moves);
      if (movesBox) movesBox.classList.remove('is-low');
    }

    if (undoBtn) {
      const isPractice = snap.mode === 'practice';
      undoBtn.hidden = !isPractice;
      if (isPractice) {
        undoBtn.disabled = !snap.canUndo;
        const limitText = Number.isFinite(snap.undoLeft) ? snap.undoLeft : '∞';
        undoBtn.textContent = `UNDO (${limitText})`;
      }
    }

    if (statusEl) {
      if (snap.mode === 'daily') {
        const left = Math.max(0, (snap.maxMoves || 120) - snap.moves);
        statusEl.textContent = `${snap.day} UTC · Reach 1024 in 120 moves · ${left} left`;
      } else if (snap.mode === 'practice') {
        const limitText = Number.isFinite(snap.undoLeft) ? `${snap.undoLeft} undos left` : 'Unlimited undo';
        statusEl.textContent = `Practice (Unranked) · ${limitText} · ${snap.moves} moves`;
      } else {
        statusEl.textContent = snap.won
          ? `2048 forged! Keep pushing · ${snap.moves} moves`
          : `Reach 2048 · ${snap.moves} moves`;
      }
    }

    if (pauseMetaEl) {
      pauseMetaEl.textContent = `${snap.modeLabel} · Score ${snap.score} · ${snap.moves} moves`;
    }
  }

  function startMode(modeId) {
    activeMode = modeId || activeMode || 'classic';
    const undoLimit = Storage ? Storage.getPracticeUndoLimit() : '3';

    if (Screens) Screens.showBase('game');
    if (Engine) {
      Engine.startGame(activeMode, { undoLimit });
      global.requestAnimationFrame(() => {
        Engine.fitBoardToStage();
      });
    }
    if (Audio) {
      Audio.unlock();
      Audio.startBgm();
    }
    syncMuteButtons();
  }

  function restartRun() {
    if (Audio) Audio.playClick();
    startMode(activeMode);
  }

  function pauseRun() {
    if (!Screens || Screens.getActiveLayer() !== 'game') return;
    if (Engine) {
      const snap = Engine.getSnapshot();
      if (snap.gameEnded) return;
      Engine.setPaused(true);
      updateHud(Engine.getSnapshot());
    }
    if (Audio) {
      Audio.playClick();
      Audio.stopBgm();
    }
    Screens.openModal('pause');
  }

  function resumeRun() {
    if (!Screens || Screens.getActiveLayer() !== 'pause') return;
    Screens.closeModals();
    Screens.blurActive();
    if (Engine) Engine.setPaused(false);
    if (Audio) {
      Audio.playClick();
      Audio.startBgm();
    }
  }

  function returnToHome() {
    if (Audio) {
      Audio.playClick();
      Audio.stopBgm();
    }
    if (Engine) Engine.stopRun();
    if (HomeUI) HomeUI.refresh();
    if (Screens) Screens.showBase('home');
  }

  function handleWin(snap) {
    if (!Screens) return;

    const kickerEl = $('victory-kicker');
    const titleEl = $('victory-title');
    const subEl = $('victory-subtitle');
    const scoreEl = $('victory-score');
    const bestEl = $('victory-best');
    const tileEl = $('victory-tile');
    const movesEl = $('victory-moves');
    const keepBtn = $('btn-victory-keep');

    if (kickerEl) {
      kickerEl.textContent = snap.mode === 'daily' ? `${snap.day} DAILY CLEAR` : 'TARGET FORGED';
    }
    if (titleEl) {
      titleEl.textContent = snap.mode === 'daily' ? 'SPRINT COMPLETE!' : '2048 REACHED!';
    }
    if (subEl) {
      subEl.textContent = snap.mode === 'daily'
        ? `You forged ${snap.targetTile} in ${snap.moves} moves!`
        : `You forged ${snap.targetTile}! Keep going or start fresh.`;
    }
    if (scoreEl) scoreEl.textContent = String(snap.score);
    if (bestEl) bestEl.textContent = snap.mode === 'practice' ? '—' : String(snap.best);
    if (tileEl) tileEl.textContent = String(snap.peakTile || snap.targetTile);
    if (movesEl) movesEl.textContent = String(snap.moves);

    if (keepBtn) {
      keepBtn.hidden = !snap.allowKeepGoing;
    }

    Screens.openModal('victory');
  }

  function handleLose(snap) {
    if (!Screens) return;

    const kickerEl = $('gameover-kicker');
    const titleEl = $('gameover-title');
    const subEl = $('gameover-subtitle');
    const scoreEl = $('gameover-score');
    const bestEl = $('gameover-best');
    const tileEl = $('gameover-tile');
    const movesEl = $('gameover-moves');
    const undoBtn = $('btn-gameover-undo');

    const isOutOfMoves = Boolean(snap.outOfMoves);
    if (kickerEl) {
      kickerEl.textContent = isOutOfMoves ? '120-MOVE SPRINT LIMIT' : 'NO VALID MERGES';
    }
    if (titleEl) {
      titleEl.textContent = isOutOfMoves ? 'OUT OF MOVES' : 'GAME OVER';
    }
    if (subEl) {
      subEl.textContent = snap.mode === 'practice'
        ? 'No moves remain. Undo your last step or try again.'
        : isOutOfMoves
          ? `Reached ${snap.peakTile} before the 120-move limit.`
          : 'No legal slides remain on the board.';
    }

    if (scoreEl) scoreEl.textContent = String(snap.score);
    if (bestEl) bestEl.textContent = snap.mode === 'practice' ? '—' : String(snap.best);
    if (tileEl) tileEl.textContent = String(snap.peakTile);
    if (movesEl) movesEl.textContent = String(snap.moves);

    if (undoBtn) {
      const canUndoFromEnd = snap.mode === 'practice' && snap.undoLeft > 0 && snap.historyLength > 0;
      undoBtn.hidden = !canUndoFromEnd;
      if (canUndoFromEnd) {
        const leftText = Number.isFinite(snap.undoLeft) ? ` (${snap.undoLeft})` : '';
        undoBtn.textContent = `UNDO MOVE${leftText} [U]`;
      }
    }

    Screens.openModal('gameover');
  }

  function handleKeepGoing() {
    if (!Screens || !Engine) return;
    Screens.closeModals();
    Screens.blurActive();
    Engine.keepGoing();
    if (Audio) Audio.playClick();
  }

  function handleUndo() {
    if (!Engine || !Screens) return;
    const layer = Screens.getActiveLayer();
    if (layer === 'gameover') {
      if (Engine.undo()) {
        Screens.closeModals();
      }
      return;
    }
    if (layer === 'game') {
      Engine.undo();
    }
  }

  function bindUiControls() {
    const hudHome = $('btn-hud-home');
    const hudUndo = $('btn-hud-undo');
    const hudMute = $('btn-hud-mute');
    const hudRestart = $('btn-hud-restart');
    const hudPause = $('btn-hud-pause');

    if (hudHome) hudHome.addEventListener('click', () => { hudHome.blur(); returnToHome(); });
    if (hudUndo) hudUndo.addEventListener('click', () => { hudUndo.blur(); handleUndo(); });
    if (hudMute) hudMute.addEventListener('click', () => { hudMute.blur(); toggleMute(); });
    if (hudRestart) hudRestart.addEventListener('click', () => { hudRestart.blur(); restartRun(); });
    if (hudPause) hudPause.addEventListener('click', () => { hudPause.blur(); pauseRun(); });

    const pauseResume = $('btn-pause-resume');
    const pauseRestart = $('btn-pause-restart');
    const pauseMute = $('btn-pause-mute');
    const pauseHome = $('btn-pause-home');

    if (pauseResume) pauseResume.addEventListener('click', () => { pauseResume.blur(); resumeRun(); });
    if (pauseRestart) pauseRestart.addEventListener('click', () => { pauseRestart.blur(); restartRun(); });
    if (pauseMute) pauseMute.addEventListener('click', () => { pauseMute.blur(); toggleMute(); });
    if (pauseHome) pauseHome.addEventListener('click', () => { pauseHome.blur(); returnToHome(); });

    const victoryKeep = $('btn-victory-keep');
    const victoryRestart = $('btn-victory-restart');
    const victoryHome = $('btn-victory-home');

    if (victoryKeep) victoryKeep.addEventListener('click', () => { victoryKeep.blur(); handleKeepGoing(); });
    if (victoryRestart) victoryRestart.addEventListener('click', () => { victoryRestart.blur(); restartRun(); });
    if (victoryHome) victoryHome.addEventListener('click', () => { victoryHome.blur(); returnToHome(); });

    const gameoverUndo = $('btn-gameover-undo');
    const gameoverRetry = $('btn-gameover-retry');
    const gameoverHome = $('btn-gameover-home');

    if (gameoverUndo) gameoverUndo.addEventListener('click', () => { gameoverUndo.blur(); handleUndo(); });
    if (gameoverRetry) gameoverRetry.addEventListener('click', () => { gameoverRetry.blur(); restartRun(); });
    if (gameoverHome) gameoverHome.addEventListener('click', () => { gameoverHome.blur(); returnToHome(); });

    // Prevent any pointer-clicked button or select from holding focus and hijacking Space/Enter/Arrows
    global.document.addEventListener('click', (ev) => {
      const target = ev.target && ev.target.closest ? ev.target.closest('button, select') : null;
      if (target && ev.detail > 0) {
        target.blur();
      }
    }, true);
  }

  function handleKeyDown(ev) {
    const targetTag = ev.target && ev.target.tagName ? ev.target.tagName.toUpperCase() : '';
    if (targetTag === 'INPUT' || targetTag === 'TEXTAREA' || targetTag === 'SELECT') {
      return;
    }

    const layer = Screens ? Screens.getActiveLayer() : 'home';

    if (layer === 'home') {
      if (HomeUI) HomeUI.handleKeyDown(ev);
      return;
    }

    if (ev.ctrlKey || ev.metaKey || ev.altKey) {
      return;
    }

    const lower = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;

    if (layer === 'game') {
      if (ev.key in DIRECTION_KEYS) {
        ev.preventDefault();
        if (Screens) Screens.blurActive();
        if (Audio) Audio.unlock();
        if (Engine) Engine.inputDirection(DIRECTION_KEYS[ev.key]);
        return;
      }

      if (lower === 'u' || lower === 'z') {
        ev.preventDefault();
        handleUndo();
        return;
      }
      if (lower === 'r') {
        ev.preventDefault();
        restartRun();
        return;
      }
      if (lower === 'm') {
        ev.preventDefault();
        toggleMute();
        return;
      }
      if (lower === 'p' || ev.key === 'Escape') {
        ev.preventDefault();
        pauseRun();
        return;
      }
      if (lower === 'h' || ev.key === 'Home') {
        ev.preventDefault();
        returnToHome();
      }
      return;
    }

    if (layer === 'pause') {
      if (lower === 'p' || ev.key === 'Escape' || ev.key === 'Enter' || ev.key === ' ' || ev.code === 'Space') {
        ev.preventDefault();
        resumeRun();
        return;
      }
      if (lower === 'r') {
        ev.preventDefault();
        restartRun();
        return;
      }
      if (lower === 'm') {
        ev.preventDefault();
        toggleMute();
        return;
      }
      if (lower === 'h' || ev.key === 'Home') {
        ev.preventDefault();
        returnToHome();
      }
      return;
    }

    if (layer === 'victory') {
      if (ev.key === 'Enter' || ev.key === ' ' || ev.code === 'Space') {
        ev.preventDefault();
        if (Screens && Screens.getModalAgeMs() < MODAL_KEY_GUARD_MS) return;
        const snap = Engine ? Engine.getSnapshot() : null;
        if (snap && snap.allowKeepGoing) {
          handleKeepGoing();
        } else {
          restartRun();
        }
        return;
      }
      if (lower === 'r') {
        ev.preventDefault();
        restartRun();
        return;
      }
      if (lower === 'm') {
        ev.preventDefault();
        toggleMute();
        return;
      }
      if (lower === 'h' || ev.key === 'Home') {
        ev.preventDefault();
        returnToHome();
      }
      return;
    }

    if (layer === 'gameover') {
      if (lower === 'u' || lower === 'z') {
        ev.preventDefault();
        handleUndo();
        return;
      }
      if (ev.key === 'Enter' || ev.key === ' ' || ev.code === 'Space') {
        ev.preventDefault();
        if (Screens && Screens.getModalAgeMs() < MODAL_KEY_GUARD_MS) return;
        restartRun();
        return;
      }
      if (lower === 'r') {
        ev.preventDefault();
        restartRun();
        return;
      }
      if (lower === 'm') {
        ev.preventDefault();
        toggleMute();
        return;
      }
      if (lower === 'h' || ev.key === 'Home') {
        ev.preventDefault();
        returnToHome();
      }
    }
  }

  function resolveInitialModeParam() {
    try {
      const param = new global.URLSearchParams(global.location.search).get('mode');
      if (param === 'plus' || param === 'daily') return 'daily';
      if (param === 'practice') return 'practice';
      if (param === 'classic') return 'classic';
    } catch (_err) {
      // Ignore URLSearchParams errors.
    }
    return null;
  }

  function bootstrap() {
    const queryMode = resolveInitialModeParam();

    if (Engine) {
      Engine.init({
        onStateChange: updateHud,
        onWin: handleWin,
        onLose: handleLose
      });
    }

    if (HomeUI) {
      HomeUI.init({
        initialMode: queryMode,
        onStartMode: startMode,
        onToggleMute: toggleMute
      });
    }

    bindUiControls();
    syncMuteButtons();

    if (Screens) {
      Screens.showBase('home');
    }

    global.document.addEventListener('keydown', handleKeyDown);
  }

  global.Game2048App = {
    startMode,
    restartRun,
    pauseRun,
    resumeRun,
    returnToHome,
    toggleMute
  };

  global.document.addEventListener('DOMContentLoaded', bootstrap);
})(window);
