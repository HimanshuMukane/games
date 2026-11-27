(function (global) {
  'use strict';

  /**
   * Main application controller:
   * orchestrates Home, Gameplay HUD, Pause, End-of-Round Result modal,
   * Rules modal, Mute toggles, and screen-aware keyboard shortcuts.
   */
  const RESULT_KEY_GUARD_MS = 280;

  let lastRoundData = null;
  let resultShownAt = 0;

  function $(id) {
    return global.document.getElementById(id);
  }

  function blurActiveElement() {
    const active = global.document.activeElement;
    if (active && typeof active.blur === 'function' && active !== global.document.body) {
      active.blur();
    }
  }

  function syncMuteUI() {
    if (!global.WordleStorage) return;
    const muted = global.WordleStorage.isMuted();

    if (global.WordleHomeUI) {
      global.WordleHomeUI.syncMuteButton();
    }

    const hudMuteBtn = $('btn-hud-mute');
    if (hudMuteBtn) {
      hudMuteBtn.classList.toggle('is-muted', muted);
      hudMuteBtn.setAttribute('aria-pressed', String(muted));
      const lbl = hudMuteBtn.querySelector('.hud-mute-label');
      if (lbl) lbl.textContent = muted ? 'MUTED' : 'SFX';
    }

    const pauseMuteBtn = $('btn-pause-mute');
    if (pauseMuteBtn) {
      pauseMuteBtn.textContent = muted ? 'SOUND: MUTED (M)' : 'SOUND: ON (M)';
      pauseMuteBtn.classList.toggle('btn-muted-active', muted);
    }
  }

  function toggleMute() {
    if (!global.WordleStorage) return;
    const muted = global.WordleStorage.toggleMuted();
    syncMuteUI();
    if (!muted && global.WordleAudio) {
      global.WordleAudio.playClick();
    }
    if (global.WordleScreens) {
      global.WordleScreens.showToast(muted ? 'Sound muted' : 'Sound enabled', 1000);
    }
  }

  function updateHud(modeId) {
    const id = modeId || (global.WordleGame ? global.WordleGame.getModeId() : 'classic');
    const isHard = id === 'hard';

    const modeBadge = $('hud-mode-badge');
    if (modeBadge) {
      modeBadge.textContent = isHard ? 'HARD WORDLE' : 'CLASSIC';
      modeBadge.classList.toggle('is-hard', isHard);
    }

    const hudStats = $('hud-stats');
    if (hudStats && global.WordleStorage) {
      const s = global.WordleStorage.getStats(id);
      const pct = global.WordleStorage.getWinRate(id);
      const hardCls = isHard ? ' is-hard' : '';
      hudStats.innerHTML =
        `<span class="hud-stat${hardCls}">Played<b>${s.p}</b></span>` +
        `<span class="hud-stat${hardCls}">Win %<b>${pct}</b></span>` +
        `<span class="hud-stat${hardCls}">Streak<b>${s.streak}</b></span>` +
        `<span class="hud-stat hud-stat-secondary${hardCls}">Best<b>${s.best}</b></span>`;
    }
  }

  function startGame(modeId) {
    const targetMode = modeId === 'hard' ? 'hard' : 'classic';
    lastRoundData = null;
    blurActiveElement();

    if (global.WordleStorage) {
      global.WordleStorage.setSelectedMode(targetMode);
    }
    if (global.WordleScreens) {
      global.WordleScreens.hideToast();
      global.WordleScreens.show('playing');
    }
    if (global.WordleGame) {
      global.WordleGame.newGame(targetMode);
    }
    updateHud(targetMode);
    syncMuteUI();
  }

  function startNextWord() {
    const modeId = global.WordleGame ? global.WordleGame.getModeId() : 'classic';
    lastRoundData = null;
    blurActiveElement();

    if (global.WordleScreens) {
      global.WordleScreens.hideToast();
      global.WordleScreens.show('playing');
    }
    if (global.WordleGame) {
      global.WordleGame.newGame(modeId);
    }
    updateHud(modeId);
  }

  function openPause() {
    if (!global.WordleScreens || global.WordleScreens.getCurrent() !== 'playing') return;
    blurActiveElement();
    const modeId = global.WordleGame ? global.WordleGame.getModeId() : 'classic';
    const pauseCard = $('pause-card');
    const pauseKicker = $('pause-kicker');
    if (pauseCard) pauseCard.classList.toggle('is-hard', modeId === 'hard');
    if (pauseKicker) {
      pauseKicker.textContent = modeId === 'hard' ? 'HARD WORDLE · PAUSED' : 'CLASSIC · PAUSED';
    }
    syncMuteUI();
    global.WordleScreens.openModal('pause');
  }

  function resumeGame() {
    if (!global.WordleScreens || global.WordleScreens.getModal() !== 'pause') return;
    blurActiveElement();
    global.WordleScreens.closeModal();
  }

  function returnToHome() {
    blurActiveElement();
    if (global.WordleGame) {
      global.WordleGame.abortRound();
    }
    if (global.WordleScreens) {
      global.WordleScreens.hideToast();
      global.WordleScreens.show('home');
    }
    if (global.WordleHomeUI) {
      global.WordleHomeUI.refresh();
    }
  }

  function renderResultModal(data) {
    if (!data || !global.WordleStorage) return;
    lastRoundData = data;
    resultShownAt = global.performance ? global.performance.now() : Date.now();

    const card = $('result-card');
    const bannerImg = $('result-banner-img');
    const kickerEl = $('result-kicker');
    const titleEl = $('result-title');
    const textEl = $('result-text');
    const distEl = $('result-dist');
    const statsRow = $('result-stats-row');
    const nextBtn = $('btn-result-next');

    const isWin = Boolean(data.won);
    const isHard = data.modeId === 'hard';
    const stats = global.WordleStorage.getStats(data.modeId);
    const winPct = global.WordleStorage.getWinRate(data.modeId);

    if (card) {
      card.classList.toggle('is-win', isWin);
      card.classList.toggle('is-lose', !isWin);
      card.classList.toggle('is-hard', isHard && !isWin);
    }

    if (bannerImg) {
      bannerImg.src = isWin ? 'assets/ui/victory.svg' : 'assets/ui/defeat.svg';
      bannerImg.alt = isWin ? 'Victory' : 'Round Over';
    }

    if (kickerEl) {
      const modeTag = isHard ? 'HARD WORDLE' : 'CLASSIC';
      kickerEl.textContent = isWin ? `${modeTag} · WORD CRACKED` : `${modeTag} · OUT OF GUESSES`;
    }

    if (titleEl) {
      titleEl.textContent = data.title;
    }

    if (textEl) {
      textEl.innerHTML = isWin
        ? `Solved in ${data.guessCount} of ${data.maxRows} guesses`
        : `The word was <b>${data.answer}</b>`;
    }

    if (statsRow) {
      statsRow.innerHTML =
        `<div class="result-stat-box"><span class="result-stat-val">${stats.p}</span><span class="result-stat-lbl">Played</span></div>` +
        `<div class="result-stat-box"><span class="result-stat-val">${winPct}%</span><span class="result-stat-lbl">Win %</span></div>` +
        `<div class="result-stat-box"><span class="result-stat-val">${stats.streak}</span><span class="result-stat-lbl">Streak</span></div>` +
        `<div class="result-stat-box"><span class="result-stat-val">${stats.best}</span><span class="result-stat-lbl">Best</span></div>`;
    }

    if (distEl) {
      const maxVal = Math.max(1, ...stats.dist);
      distEl.innerHTML = stats.dist
        .map((count, idx) => {
          const isHot = isWin && data.guessCount - 1 === idx;
          const width = Math.max(9, (count / maxVal) * 100);
          return (
            `<div class="drow">` +
            `<span class="dl">${idx + 1}</span>` +
            `<div class="dt${isHot ? ' hot' : ''}" style="width:${width}%">${count}</div>` +
            `</div>`
          );
        })
        .join('');
    }

    if (nextBtn) {
      nextBtn.className = isHard ? 'btn btn-gold btn-next-word' : 'btn btn-primary btn-next-word';
    }

    if (global.WordleScreens) {
      global.WordleScreens.openModal('result');
    }
  }

  function inspectBoardFromResult() {
    blurActiveElement();
    if (global.WordleScreens && global.WordleScreens.getModal() === 'result') {
      global.WordleScreens.closeModal();
    }
  }

  function reopenLastResult() {
    if (!lastRoundData) return;
    renderResultModal(lastRoundData);
  }

  function bindUiControls() {
    // HUD Controls (always blur + tabindex="-1" in HTML so Enter never re-clicks them)
    const hudHomeBtn = $('btn-hud-home');
    if (hudHomeBtn) {
      hudHomeBtn.addEventListener('click', () => {
        hudHomeBtn.blur();
        if (global.WordleAudio) global.WordleAudio.playClick();
        returnToHome();
      });
    }

    const hudMuteBtn = $('btn-hud-mute');
    if (hudMuteBtn) {
      hudMuteBtn.addEventListener('click', () => {
        hudMuteBtn.blur();
        toggleMute();
      });
    }

    const hudNewBtn = $('btn-hud-new');
    if (hudNewBtn) {
      hudNewBtn.addEventListener('click', () => {
        hudNewBtn.blur();
        if (global.WordleAudio) global.WordleAudio.playClick();
        startNextWord();
      });
    }

    const hudPauseBtn = $('btn-hud-pause');
    if (hudPauseBtn) {
      hudPauseBtn.addEventListener('click', () => {
        hudPauseBtn.blur();
        if (global.WordleAudio) global.WordleAudio.playClick();
        openPause();
      });
    }

    // Pause Modal Controls
    const pauseResumeBtn = $('btn-pause-resume');
    if (pauseResumeBtn) {
      pauseResumeBtn.addEventListener('click', () => {
        pauseResumeBtn.blur();
        if (global.WordleAudio) global.WordleAudio.playClick();
        resumeGame();
      });
    }

    const pauseRestartBtn = $('btn-pause-restart');
    if (pauseRestartBtn) {
      pauseRestartBtn.addEventListener('click', () => {
        pauseRestartBtn.blur();
        if (global.WordleAudio) global.WordleAudio.playClick();
        startNextWord();
      });
    }

    const pauseMuteBtn = $('btn-pause-mute');
    if (pauseMuteBtn) {
      pauseMuteBtn.addEventListener('click', () => {
        pauseMuteBtn.blur();
        toggleMute();
      });
    }

    const pauseRulesBtn = $('btn-pause-rules');
    if (pauseRulesBtn) {
      pauseRulesBtn.addEventListener('click', () => {
        pauseRulesBtn.blur();
        if (global.WordleAudio) global.WordleAudio.playClick();
        if (global.WordleScreens) global.WordleScreens.openModal('rules');
      });
    }

    const pauseHomeBtn = $('btn-pause-home');
    if (pauseHomeBtn) {
      pauseHomeBtn.addEventListener('click', () => {
        pauseHomeBtn.blur();
        if (global.WordleAudio) global.WordleAudio.playClick();
        returnToHome();
      });
    }

    // Result Modal Controls
    const resultInspectBtn = $('btn-result-inspect');
    if (resultInspectBtn) {
      resultInspectBtn.addEventListener('click', () => {
        resultInspectBtn.blur();
        if (global.WordleAudio) global.WordleAudio.playClick();
        inspectBoardFromResult();
      });
    }

    const resultHomeBtn = $('btn-result-home');
    if (resultHomeBtn) {
      resultHomeBtn.addEventListener('click', () => {
        resultHomeBtn.blur();
        if (global.WordleAudio) global.WordleAudio.playClick();
        returnToHome();
      });
    }

    const resultNextBtn = $('btn-result-next');
    if (resultNextBtn) {
      resultNextBtn.addEventListener('click', () => {
        resultNextBtn.blur();
        if (global.WordleAudio) global.WordleAudio.playClick();
        startNextWord();
      });
    }

    // Rules Modal Close
    const rulesCloseBtn = $('btn-rules-close');
    if (rulesCloseBtn) {
      rulesCloseBtn.addEventListener('click', () => {
        rulesCloseBtn.blur();
        if (global.WordleAudio) global.WordleAudio.playClick();
        if (global.WordleScreens) global.WordleScreens.closeModal();
      });
    }
  }

  function bindKeyboardShortcuts() {
    global.document.addEventListener('keydown', (ev) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;

      const screen = global.WordleScreens ? global.WordleScreens.getCurrent() : 'home';
      const key = ev.key;
      const upper = key.length === 1 ? key.toUpperCase() : key;

      // Rules Modal
      if (screen === 'rules') {
        if (key === 'Escape' || key === 'Enter' || key === ' ') {
          ev.preventDefault();
          if (global.WordleScreens) global.WordleScreens.closeModal();
        } else if (upper === 'M') {
          ev.preventDefault();
          toggleMute();
        }
        return;
      }

      // Home Screen
      if (screen === 'home') {
        if (key === '1') {
          ev.preventDefault();
          if (global.WordleHomeUI) global.WordleHomeUI.selectMode('classic', true);
        } else if (key === '2') {
          ev.preventDefault();
          if (global.WordleHomeUI) global.WordleHomeUI.selectMode('hard', true);
        } else if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown') {
          ev.preventDefault();
          if (global.WordleHomeUI) global.WordleHomeUI.toggleSelectedMode();
        } else if (key === 'Enter' || key === ' ') {
          ev.preventDefault();
          const selected = global.WordleStorage ? global.WordleStorage.getSelectedMode() : 'classic';
          if (global.WordleAudio) global.WordleAudio.playClick();
          startGame(selected);
        } else if (upper === 'M') {
          ev.preventDefault();
          toggleMute();
        } else if (key === '?') {
          ev.preventDefault();
          if (global.WordleScreens) global.WordleScreens.openModal('rules');
        }
        return;
      }

      // Pause Modal
      if (screen === 'pause') {
        if (key === 'Escape' || upper === 'P') {
          ev.preventDefault();
          resumeGame();
        } else if (upper === 'R' || key === 'F2') {
          ev.preventDefault();
          startNextWord();
        } else if (upper === 'M') {
          ev.preventDefault();
          toggleMute();
        } else if (upper === 'H') {
          ev.preventDefault();
          returnToHome();
        }
        return;
      }

      // Result Modal (Win / Game Over)
      if (screen === 'result') {
        if (key === 'Escape') {
          ev.preventDefault();
          inspectBoardFromResult();
        } else if (key === 'Enter' || key === ' ') {
          ev.preventDefault();
          const now = global.performance ? global.performance.now() : Date.now();
          if (now - resultShownAt >= RESULT_KEY_GUARD_MS) {
            startNextWord();
          }
        } else if (upper === 'M') {
          ev.preventDefault();
          toggleMute();
        } else if (upper === 'H') {
          ev.preventDefault();
          returnToHome();
        }
        return;
      }

      // Playing Screen (Active typing vs post-game board inspection)
      if (screen === 'playing') {
        if (global.WordleGame && global.WordleGame.isOver()) {
          if (key === 'Enter' || key === ' ' || upper === 'R' || key === 'F2') {
            ev.preventDefault();
            startNextWord();
          } else if (upper === 'M') {
            ev.preventDefault();
            toggleMute();
          } else if (key === 'Escape') {
            ev.preventDefault();
            openPause();
          }
          return;
        }

        if (key === 'Escape') {
          ev.preventDefault();
          openPause();
        } else if (key === 'F2') {
          ev.preventDefault();
          startNextWord();
        } else if (key === 'ArrowLeft') {
          ev.preventDefault();
          if (global.WordleGame) global.WordleGame.handleInput('ARROWLEFT');
        } else if (key === 'ArrowRight') {
          ev.preventDefault();
          if (global.WordleGame) global.WordleGame.handleInput('ARROWRIGHT');
        } else if (key === 'Enter') {
          ev.preventDefault();
          if (global.WordleGame) global.WordleGame.handleInput('ENTER');
        } else if (key === 'Backspace') {
          ev.preventDefault();
          if (global.WordleGame) global.WordleGame.handleInput('BACKSPACE');
        } else if (key === 'Delete') {
          ev.preventDefault();
          if (global.WordleGame) global.WordleGame.handleInput('DELETE');
        } else if (key === ' ') {
          ev.preventDefault();
        } else if (/^[A-Z]$/.test(upper)) {
          ev.preventDefault();
          if (global.WordleGame) global.WordleGame.handleInput(upper);
        }
      }
    });
  }

  function bootstrap() {
    if (global.WordleAudio) {
      global.WordleAudio.bindAutoUnlock();
    }

    if (global.WordleGame) {
      global.WordleGame.init({
        onStatsChange: (modeId) => {
          updateHud(modeId);
          if (global.WordleHomeUI) global.WordleHomeUI.refresh();
        },
        onRoundEnd: (data) => renderResultModal(data),
        onInspectResult: () => reopenLastResult(),
        onToast: (msg) => {
          if (global.WordleScreens) global.WordleScreens.showToast(msg, 1300);
        }
      });
    }

    if (global.WordleHomeUI) {
      global.WordleHomeUI.init({
        onStart: (modeId) => startGame(modeId),
        onToggleMute: () => toggleMute(),
        onOpenRules: () => {
          if (global.WordleScreens) global.WordleScreens.openModal('rules');
        }
      });
    }

    // Auto-blur any button/select that takes focus so Enter, Space and arrows
    // only ever drive the game, never a focused UI control.
    global.document.addEventListener('focusin', (ev) => {
      const target = ev.target;
      if (target && typeof target.blur === 'function' && target.matches && target.matches('button, select, [role="button"]')) {
        // Defer: Chrome ignores blur() called synchronously inside focusin
        global.setTimeout(() => target.blur(), 0);
      }
    });

    bindUiControls();
    bindKeyboardShortcuts();
    syncMuteUI();

    if (global.WordleScreens) {
      global.WordleScreens.show('home');
    }
  }

  global.WordleApp = {
    startGame,
    startNextWord,
    returnToHome,
    toggleMute
  };

  global.document.addEventListener('DOMContentLoaded', bootstrap);
})(window);
