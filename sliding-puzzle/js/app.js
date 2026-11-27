(function (global) {
  'use strict';

  /**
   * Application coordinator: connects Home UI, SlidingPuzzleGame, HUD updates,
   * Pause/Victory overlays, zero-focus-trap auto-blur, and global keyboard routing.
   */
  const VICTORY_KEY_GUARD_MS = 280;
  let victoryShownAt = 0;

  function $(id) {
    return global.document.getElementById(id);
  }

  function playTap() {
    if (global.SlidingPuzzleAudio && typeof global.SlidingPuzzleAudio.playTap === 'function') {
      global.SlidingPuzzleAudio.playTap();
    }
  }

  function toggleMute() {
    if (!global.SlidingPuzzleAudio) return;
    const muted = global.SlidingPuzzleAudio.toggleMute();
    if (global.SlidingPuzzleHomeUI) {
      global.SlidingPuzzleHomeUI.syncMuteButtons();
    }
    if (global.SlidingPuzzleScreens) {
      global.SlidingPuzzleScreens.showToast(muted ? 'Sound Muted' : 'Sound Enabled', 1400);
    }
  }

  function syncHudFromState(state) {
    const cfg = global.SlidingPuzzleConfig;
    const modeCfg = cfg ? cfg.getModeConfig(state.mode) : { name: state.mode.toUpperCase(), allowHints: state.mode === 'classic', hintText: '' };

    const modeBadge = $('hud-mode-badge');
    if (modeBadge) {
      modeBadge.textContent = modeCfg.name;
      modeBadge.classList.toggle('is-single', state.mode === 'single');
    }

    global.document.querySelectorAll('.hud-size-btn').forEach((btn) => {
      btn.classList.toggle('is-active', Number(btn.dataset.size) === state.size);
    });

    const movesEl = $('hud-moves');
    if (movesEl) movesEl.textContent = String(state.moves);

    const timeEl = $('hud-time');
    if (timeEl) timeEl.textContent = cfg ? cfg.formatTime(state.seconds) : `${state.seconds}s`;

    const bestEl = $('hud-best');
    if (bestEl) {
      const rec = global.SlidingPuzzleStorage ? global.SlidingPuzzleStorage.getBest(state.mode, state.size) : null;
      bestEl.textContent = cfg ? cfg.formatBest(rec) : (rec ? `${rec.m}/${rec.t}` : '—');
    }

    const lockedEl = $('hud-locked');
    if (lockedEl) lockedEl.textContent = `${state.inPlace}/${state.maxInPlace}`;

    const hintBtn = $('btn-hint');
    if (hintBtn) {
      hintBtn.disabled = !modeCfg.allowHints || state.solved;
      hintBtn.innerHTML = modeCfg.allowHints
        ? 'HINT <kbd class="btn-kbd">H</kbd>'
        : 'ADJACENT ONLY';
    }

    const playHintText = $('play-hint-text');
    if (playHintText && modeCfg.hintText) {
      playHintText.textContent = modeCfg.hintText;
    }
  }

  function syncTimeOnly(seconds) {
    const cfg = global.SlidingPuzzleConfig;
    const timeEl = $('hud-time');
    if (timeEl) {
      timeEl.textContent = cfg ? cfg.formatTime(seconds) : `${seconds}s`;
    }
  }

  function startRun(options) {
    const cfg = global.SlidingPuzzleConfig;
    const mode = cfg ? cfg.normalizeMode(options && options.mode) : ((options && options.mode) || 'classic');
    const size = cfg ? cfg.normalizeSize(options && options.size) : ((options && options.size) || 4);

    if (global.SlidingPuzzleStorage) {
      global.SlidingPuzzleStorage.setSelectedMode(mode);
      global.SlidingPuzzleStorage.setSelectedSize(size);
    }

    if (global.SlidingPuzzleScreens) {
      global.SlidingPuzzleScreens.show('playing');
    }

    if (global.SlidingPuzzleGame) {
      global.SlidingPuzzleGame.newGame({ mode, size, playShuffleSound: Boolean(options && options.playShuffleSound) });
    }
  }

  function openPause() {
    if (!global.SlidingPuzzleScreens || global.SlidingPuzzleScreens.getCurrent() !== 'playing') return;
    if (!global.SlidingPuzzleGame) return;

    const state = global.SlidingPuzzleGame.getState();
    if (state.solved) return;

    global.SlidingPuzzleGame.pause();

    const cfg = global.SlidingPuzzleConfig;
    const modeCfg = cfg ? cfg.getModeConfig(state.mode) : { name: state.mode.toUpperCase() };

    const kickerEl = $('pause-mode-kicker');
    if (kickerEl) kickerEl.textContent = `${modeCfg.name} · ${state.size}×${state.size}`;

    const movesEl = $('pause-moves');
    if (movesEl) movesEl.textContent = String(state.moves);

    const timeEl = $('pause-time');
    if (timeEl) timeEl.textContent = cfg ? cfg.formatTime(state.seconds) : `${state.seconds}s`;

    if (global.SlidingPuzzleHomeUI) {
      global.SlidingPuzzleHomeUI.syncMuteButtons();
    }

    global.SlidingPuzzleScreens.show('pause');
  }

  function resumeGame() {
    if (!global.SlidingPuzzleScreens || global.SlidingPuzzleScreens.getCurrent() !== 'pause') return;
    global.SlidingPuzzleScreens.show('playing');
    if (global.SlidingPuzzleGame) {
      global.SlidingPuzzleGame.resume();
    }
  }

  function restartGame() {
    if (!global.SlidingPuzzleGame) return;
    const state = global.SlidingPuzzleGame.getState();
    startRun({ mode: state.mode, size: state.size, playShuffleSound: true });
  }

  function returnHome() {
    if (global.SlidingPuzzleGame) {
      global.SlidingPuzzleGame.stop();
    }
    if (global.SlidingPuzzleHomeUI) {
      global.SlidingPuzzleHomeUI.refresh();
    }
    if (global.SlidingPuzzleScreens) {
      global.SlidingPuzzleScreens.show('home');
    }
  }

  function handleWin(data) {
    if (!data) return;
    victoryShownAt = global.performance ? global.performance.now() : Date.now();

    const cfg = global.SlidingPuzzleConfig;
    const modeCfg = cfg ? cfg.getModeConfig(data.mode) : { name: data.mode.toUpperCase() };

    const kickerEl = $('victory-kicker');
    if (kickerEl) kickerEl.textContent = `${modeCfg.name} · ${data.size}×${data.size}`;

    const titleEl = $('victory-title');
    if (titleEl) titleEl.textContent = data.isNewBest ? 'NEW RECORD!' : 'SOLVED!';

    const subtitleEl = $('victory-subtitle');
    if (subtitleEl) {
      subtitleEl.textContent = data.isNewBest
        ? `Best efficiency on ${data.size}×${data.size} ${modeCfg.shortLabel || ''}!`
        : 'Every tile locked cleanly into sequence.';
    }

    const recordBadge = $('victory-record-badge');
    if (recordBadge) recordBadge.classList.toggle('hidden', !data.isNewBest);

    const vMoves = $('victory-moves');
    if (vMoves) vMoves.textContent = String(data.moves);

    const vTime = $('victory-time');
    if (vTime) vTime.textContent = cfg ? cfg.formatTime(data.seconds) : `${data.seconds}s`;

    const vBestMoves = $('victory-best-moves');
    if (vBestMoves) vBestMoves.textContent = data.best ? String(data.best.m) : String(data.moves);

    const vBestTime = $('victory-best-time');
    if (vBestTime) vBestTime.textContent = cfg ? cfg.formatTime(data.best ? data.best.t : data.seconds) : `${data.seconds}s`;

    if (global.SlidingPuzzleHomeUI) {
      global.SlidingPuzzleHomeUI.refresh();
    }
    if (global.SlidingPuzzleScreens) {
      global.SlidingPuzzleScreens.show('victory');
    }
  }

  function bindAutoBlur() {
    global.document.addEventListener('click', (ev) => {
      const btn = ev.target && ev.target.closest ? ev.target.closest('button') : null;
      if (btn && typeof btn.blur === 'function') {
        btn.blur();
      }
    });

    global.document.addEventListener('change', (ev) => {
      const sel = ev.target && ev.target.closest ? ev.target.closest('select') : null;
      if (sel && typeof sel.blur === 'function') {
        sel.blur();
      }
    });
  }

  function bindUiButtons() {
    const homeMute = $('btn-home-mute');
    if (homeMute) homeMute.addEventListener('click', toggleMute);

    const hudMute = $('btn-hud-mute');
    if (hudMute) hudMute.addEventListener('click', toggleMute);

    const pauseMute = $('btn-pause-mute');
    if (pauseMute) pauseMute.addEventListener('click', toggleMute);

    const hudHome = $('btn-hud-home');
    if (hudHome) {
      hudHome.addEventListener('click', () => {
        playTap();
        returnHome();
      });
    }

    global.document.querySelectorAll('.hud-size-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextSize = Number(btn.dataset.size);
        if (global.SlidingPuzzleGame && global.SlidingPuzzleGame.setSize(nextSize)) {
          if (global.SlidingPuzzleHomeUI) global.SlidingPuzzleHomeUI.refresh();
        }
      });
    });

    const hintBtn = $('btn-hint');
    if (hintBtn) {
      hintBtn.addEventListener('click', () => {
        if (global.SlidingPuzzleGame) {
          global.SlidingPuzzleGame.triggerHint();
        }
      });
    }

    const shuffleBtn = $('btn-shuffle');
    if (shuffleBtn) {
      shuffleBtn.addEventListener('click', () => {
        restartGame();
      });
    }

    const pauseBtn = $('btn-pause');
    if (pauseBtn) {
      pauseBtn.addEventListener('click', () => {
        playTap();
        openPause();
      });
    }

    const resumeBtn = $('btn-resume');
    if (resumeBtn) {
      resumeBtn.addEventListener('click', () => {
        playTap();
        resumeGame();
      });
    }

    const pauseRestartBtn = $('btn-pause-restart');
    if (pauseRestartBtn) {
      pauseRestartBtn.addEventListener('click', () => {
        restartGame();
      });
    }

    const pauseHomeBtn = $('btn-pause-home');
    if (pauseHomeBtn) {
      pauseHomeBtn.addEventListener('click', () => {
        playTap();
        returnHome();
      });
    }

    const victoryHomeBtn = $('btn-victory-home');
    if (victoryHomeBtn) {
      victoryHomeBtn.addEventListener('click', () => {
        playTap();
        returnHome();
      });
    }

    const victoryAgainBtn = $('btn-victory-again');
    if (victoryAgainBtn) {
      victoryAgainBtn.addEventListener('click', () => {
        restartGame();
      });
    }
  }

  function handleGameplayKeyDown(ev) {
    const key = ev.key;
    const lower = key.length === 1 ? key.toLowerCase() : key;

    // Never allow Space/Enter/Arrows to trigger focused HUD buttons during gameplay.
    const activeEl = global.document.activeElement;
    if (activeEl && activeEl.closest && activeEl.closest('#hud-game') && typeof activeEl.blur === 'function') {
      activeEl.blur();
    }
    if (key === ' ' || ev.code === 'Space' || key === 'Enter') {
      ev.preventDefault();
      return;
    }

    if (key === 'ArrowUp' || lower === 'w') {
      ev.preventDefault();
      global.SlidingPuzzleGame.moveDirection('up');
      return;
    }
    if (key === 'ArrowDown' || lower === 's') {
      ev.preventDefault();
      global.SlidingPuzzleGame.moveDirection('down');
      return;
    }
    if (key === 'ArrowLeft' || lower === 'a') {
      ev.preventDefault();
      global.SlidingPuzzleGame.moveDirection('left');
      return;
    }
    if (key === 'ArrowRight' || lower === 'd') {
      ev.preventDefault();
      global.SlidingPuzzleGame.moveDirection('right');
      return;
    }
    if (lower === 'h') {
      ev.preventDefault();
      global.SlidingPuzzleGame.triggerHint();
      return;
    }
    if (lower === 'r') {
      ev.preventDefault();
      restartGame();
      return;
    }
    if (key === '3' || key === '4' || key === '5') {
      ev.preventDefault();
      if (global.SlidingPuzzleGame.setSize(Number(key))) {
        if (global.SlidingPuzzleHomeUI) global.SlidingPuzzleHomeUI.refresh();
      }
      return;
    }
    if (lower === 'p' || key === 'Escape') {
      ev.preventDefault();
      openPause();
    }
  }

  function bindKeyboardShortcuts() {
    global.addEventListener('keydown', (ev) => {
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;

      const tag = ev.target && ev.target.tagName ? ev.target.tagName.toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const key = ev.key;
      const lower = key.length === 1 ? key.toLowerCase() : key;

      if (lower === 'm') {
        ev.preventDefault();
        toggleMute();
        return;
      }

      const current = global.SlidingPuzzleScreens ? global.SlidingPuzzleScreens.getCurrent() : 'home';

      if (current === 'home') {
        if (global.SlidingPuzzleHomeUI) {
          global.SlidingPuzzleHomeUI.handleKeyDown(ev);
        }
        return;
      }

      if (current === 'playing') {
        handleGameplayKeyDown(ev);
        return;
      }

      if (current === 'pause') {
        if (lower === 'p' || key === 'Escape' || key === 'Enter' || key === ' ' || ev.code === 'Space') {
          ev.preventDefault();
          playTap();
          resumeGame();
          return;
        }
        if (lower === 'r') {
          ev.preventDefault();
          restartGame();
        }
        return;
      }

      if (current === 'victory') {
        if (key === 'Enter' || key === ' ' || ev.code === 'Space' || lower === 'r') {
          ev.preventDefault();
          const now = global.performance ? global.performance.now() : Date.now();
          if (now - victoryShownAt >= VICTORY_KEY_GUARD_MS) {
            restartGame();
          }
          return;
        }
        if (key === 'Escape') {
          ev.preventDefault();
          playTap();
          returnHome();
        }
      }
    });
  }

  function bootstrap() {
    bindAutoBlur();

    if (global.SlidingPuzzleGame) {
      global.SlidingPuzzleGame.init({
        onStateChange: syncHudFromState,
        onTick: syncTimeOnly,
        onWin: handleWin
      });
    }

    if (global.SlidingPuzzleHomeUI) {
      global.SlidingPuzzleHomeUI.init({
        onStart: ({ mode, size }) => {
          startRun({ mode, size, playShuffleSound: true });
        }
      });
    }

    bindUiButtons();
    bindKeyboardShortcuts();

    if (global.SlidingPuzzleScreens) {
      global.SlidingPuzzleScreens.show('home');
    }
  }

  global.document.addEventListener('DOMContentLoaded', bootstrap);
})(window);
