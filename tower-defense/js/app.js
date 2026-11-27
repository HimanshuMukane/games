(function (global) {
  'use strict';

  const END_KEY_GUARD_MS = 380;

  let activeModeId = 'classic';
  let endShownAt = 0;

  function $(id) {
    return global.document.getElementById(id);
  }

  function playClick() {
    if (global.TowerDefenseAudio) global.TowerDefenseAudio.play('click');
  }

  function syncMuteButtons() {
    const muted = global.TowerDefenseAudio ? global.TowerDefenseAudio.isMuted() : false;

    const hudBtn = $('btn-mute');
    if (hudBtn) {
      hudBtn.classList.toggle('is-muted', muted);
      hudBtn.setAttribute('aria-pressed', String(muted));
      hudBtn.innerHTML = (muted ? 'MUTED' : 'SFX') + ' <kbd>M</kbd>';
    }

    const pauseBtn = $('btn-pause-mute');
    if (pauseBtn) {
      pauseBtn.textContent = (muted ? 'SFX: OFF' : 'SFX: ON') + ' [M]';
    }
  }

  function launchGame(modeId) {
    const cfg = global.TowerDefenseConfig.getModeConfig(modeId);
    activeModeId = cfg.id;

    if (global.TowerDefenseScreens) {
      global.TowerDefenseScreens.show('playing');
    }
    if (global.TowerDefenseGame) {
      global.TowerDefenseGame.startRun(activeModeId);
      global.requestAnimationFrame(() => global.TowerDefenseGame.fitStage());
    }
    syncMuteButtons();
  }

  function pauseGame() {
    if (!global.TowerDefenseScreens || global.TowerDefenseScreens.getCurrent() !== 'playing') return;
    if (global.TowerDefenseGame) {
      global.TowerDefenseGame.setPaused(true);
      const modeCfg = global.TowerDefenseConfig.getModeConfig(activeModeId);
      const label = $('pause-mode-label');
      if (label) {
        label.textContent = `${modeCfg.name} · WAVE ${global.TowerDefenseGame.getWave()} / 20`;
      }
    }
    global.TowerDefenseScreens.openModal('pause');
    syncMuteButtons();
  }

  function resumeGame() {
    if (!global.TowerDefenseScreens || global.TowerDefenseScreens.getCurrent() !== 'pause') return;
    global.TowerDefenseScreens.closeModal();
    if (global.TowerDefenseGame) {
      global.TowerDefenseGame.setPaused(false);
    }
  }

  function restartGame() {
    launchGame(activeModeId);
  }

  function returnToHome() {
    if (global.TowerDefenseGame) {
      global.TowerDefenseGame.stopToHome();
    }
    if (global.TowerDefenseHomeUI) {
      global.TowerDefenseHomeUI.refresh();
    }
    if (global.TowerDefenseScreens) {
      global.TowerDefenseScreens.show('home');
    }
  }

  function handleGameEnd(data) {
    endShownAt = global.performance ? global.performance.now() : Date.now();
    const isWin = Boolean(data && data.isWin);
    const modeCfg = global.TowerDefenseConfig.getModeConfig(data && data.modeId ? data.modeId : activeModeId);

    const card = $('end-modal-card');
    const img = $('end-art-img');
    const kicker = $('end-kicker');
    const title = $('end-title');
    const subtitle = $('end-subtitle');
    const recordPill = $('end-record-pill');
    const scoreEl = $('end-score');
    const bestEl = $('end-best');
    const waveEl = $('end-wave');
    const livesEl = $('end-lives');

    if (card) {
      card.classList.toggle('is-victory', isWin);
      card.classList.toggle('is-defeat', !isWin);
    }
    if (img) {
      img.src = isWin ? 'assets/ui/victory.svg' : 'assets/ui/defeat.svg';
      img.alt = isWin ? 'Victory Emblem' : 'Keep Breached Emblem';
    }
    if (kicker) {
      kicker.textContent = (isWin ? 'ALL 20 WAVES CLEARED' : 'THE KEEP HAS FALLEN') + ' · ' + modeCfg.shortLabel;
    }
    if (title) {
      title.textContent = isWin ? 'VICTORY!' : 'GAME OVER';
    }
    if (subtitle) {
      subtitle.textContent = isWin
        ? 'Your towers held the line against every assault.'
        : `The creeps broke through on Wave ${data.wave}.`;
    }
    if (recordPill) {
      recordPill.hidden = !data.improved;
    }
    if (scoreEl) scoreEl.textContent = String(data.score);
    if (bestEl) bestEl.textContent = String(data.best ? data.best.score : data.score);
    if (waveEl) waveEl.textContent = `${data.wave} / 20`;
    if (livesEl) livesEl.textContent = String(data.lives);

    if (global.TowerDefenseScreens) {
      global.TowerDefenseScreens.openModal('end');
    }
  }

  function bindAutoBlur() {
    global.document.addEventListener('click', (ev) => {
      const target = ev.target && ev.target.closest ? ev.target.closest('button, select') : null;
      if (target && typeof target.blur === 'function') {
        target.blur();
      }
    }, true);

    // Focused controls must never swallow Enter/Space/arrow keys meant for the game.
    global.document.addEventListener('focusin', (ev) => {
      const t = ev.target;
      const tag = t && t.tagName ? t.tagName.toUpperCase() : '';
      if ((tag === 'BUTTON' || tag === 'SELECT') && typeof t.blur === 'function') {
        t.blur();
      }
    }, true);
  }

  function bindClockArm() {
    global.addEventListener('pointerdown', () => {
      if (global.TowerDefenseScreens && global.TowerDefenseScreens.getCurrent() === 'playing' && global.TowerDefenseGame) {
        global.TowerDefenseGame.armClock();
      }
    }, { passive: true });
  }

  function bindControls() {
    const btnMute = $('btn-mute');
    const btnPause = $('btn-pause');
    const btnRestart = $('btn-restart');
    const btnHudHome = $('btn-hud-home');

    const btnResume = $('btn-resume');
    const btnPauseRestart = $('btn-pause-restart');
    const btnPauseMute = $('btn-pause-mute');
    const btnPauseHome = $('btn-pause-home');

    const btnEndHome = $('btn-end-home');
    const btnEndReplay = $('btn-end-replay');

    if (btnMute) {
      btnMute.addEventListener('click', () => {
        if (global.TowerDefenseAudio) global.TowerDefenseAudio.toggleMute();
      });
    }

    if (btnPause) {
      btnPause.addEventListener('click', () => {
        playClick();
        pauseGame();
      });
    }

    if (btnRestart) {
      btnRestart.addEventListener('click', () => {
        playClick();
        restartGame();
      });
    }

    if (btnHudHome) {
      btnHudHome.addEventListener('click', () => {
        playClick();
        returnToHome();
      });
    }

    if (btnResume) {
      btnResume.addEventListener('click', () => {
        playClick();
        resumeGame();
      });
    }

    if (btnPauseRestart) {
      btnPauseRestart.addEventListener('click', () => {
        playClick();
        restartGame();
      });
    }

    if (btnPauseMute) {
      btnPauseMute.addEventListener('click', () => {
        if (global.TowerDefenseAudio) global.TowerDefenseAudio.toggleMute();
      });
    }

    if (btnPauseHome) {
      btnPauseHome.addEventListener('click', () => {
        playClick();
        returnToHome();
      });
    }

    if (btnEndHome) {
      btnEndHome.addEventListener('click', () => {
        playClick();
        returnToHome();
      });
    }

    if (btnEndReplay) {
      btnEndReplay.addEventListener('click', () => {
        playClick();
        restartGame();
      });
    }
  }

  function bindKeyboard() {
    global.addEventListener('keydown', (ev) => {
      const tag = ev.target && ev.target.tagName ? ev.target.tagName.toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const screen = global.TowerDefenseScreens ? global.TowerDefenseScreens.getCurrent() : 'home';

      if (screen === 'home') {
        if (global.TowerDefenseHomeUI) {
          global.TowerDefenseHomeUI.handleKeyDown(ev);
        }
        return;
      }

      if (screen === 'pause') {
        const k = ev.key;
        if (k === 'p' || k === 'P' || k === 'Escape') {
          ev.preventDefault();
          playClick();
          resumeGame();
        } else if (k === 'r' || k === 'R') {
          ev.preventDefault();
          playClick();
          restartGame();
        } else if (k === 'm' || k === 'M') {
          ev.preventDefault();
          if (global.TowerDefenseAudio) global.TowerDefenseAudio.toggleMute();
        }
        return;
      }

      if (screen === 'end') {
        const k = ev.key;
        if (k === 'm' || k === 'M') {
          ev.preventDefault();
          if (global.TowerDefenseAudio) global.TowerDefenseAudio.toggleMute();
          return;
        }
        if (k === 'Escape') {
          ev.preventDefault();
          playClick();
          returnToHome();
          return;
        }
        if (k === 'Enter' || k === ' ' || ev.code === 'Space' || k === 'r' || k === 'R') {
          ev.preventDefault();
          const now = global.performance ? global.performance.now() : Date.now();
          if (now - endShownAt >= END_KEY_GUARD_MS) {
            playClick();
            restartGame();
          }
        }
        return;
      }

      if (screen !== 'playing' || !global.TowerDefenseGame) return;
      global.TowerDefenseGame.armClock();

      const k = ev.key;
      if (k === '1') {
        ev.preventDefault();
        global.TowerDefenseGame.selectBuild('arrow');
      } else if (k === '2') {
        ev.preventDefault();
        global.TowerDefenseGame.selectBuild('cannon');
      } else if (k === '3') {
        ev.preventDefault();
        global.TowerDefenseGame.selectBuild('frost');
      } else if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
        ev.preventDefault();
        global.TowerDefenseGame.moveCursor(-1, 0);
      } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
        ev.preventDefault();
        global.TowerDefenseGame.moveCursor(1, 0);
      } else if (k === 'ArrowUp' || k === 'w' || k === 'W') {
        ev.preventDefault();
        global.TowerDefenseGame.moveCursor(0, -1);
      } else if (k === 'ArrowDown' || k === 's' || k === 'S') {
        ev.preventDefault();
        global.TowerDefenseGame.moveCursor(0, 1);
      } else if (k === 'Enter' || k === ' ' || ev.code === 'Space') {
        ev.preventDefault();
        if (global.document.activeElement && typeof global.document.activeElement.blur === 'function') {
          global.document.activeElement.blur();
        }
        global.TowerDefenseGame.activateAtCursor();
      } else if (k === 'u' || k === 'U') {
        ev.preventDefault();
        global.TowerDefenseGame.upgradeSelected();
      } else if (k === 'x' || k === 'X' || k === 'Backspace' || k === 'Delete') {
        ev.preventDefault();
        global.TowerDefenseGame.sellSelected();
      } else if (k === 'n' || k === 'N') {
        ev.preventDefault();
        global.TowerDefenseGame.startWave();
      } else if (k === 'f' || k === 'F') {
        ev.preventDefault();
        global.TowerDefenseGame.cycleSpeed();
      } else if (k === 'p' || k === 'P') {
        ev.preventDefault();
        playClick();
        pauseGame();
      } else if (k === 'Escape') {
        ev.preventDefault();
        const cleared = global.TowerDefenseGame.clearSelectionOrBuild();
        if (!cleared) {
          playClick();
          pauseGame();
        }
      } else if (k === 'm' || k === 'M') {
        ev.preventDefault();
        if (global.TowerDefenseAudio) global.TowerDefenseAudio.toggleMute();
      } else if (k === 'r' || k === 'R') {
        ev.preventDefault();
        playClick();
        restartGame();
      }
    });
  }

  function bootstrap() {
    bindAutoBlur();
    bindClockArm();
    bindControls();
    bindKeyboard();

    if (global.TowerDefenseAudio) {
      global.TowerDefenseAudio.onChange(syncMuteButtons);
    }

    if (global.TowerDefenseHomeUI) {
      global.TowerDefenseHomeUI.init({
        onStart: launchGame
      });
    }

    if (global.TowerDefenseGame) {
      global.TowerDefenseGame.init({
        onEnd: handleGameEnd
      });
    }

    if (global.TowerDefenseScreens) {
      global.TowerDefenseScreens.show('home');
    }

    syncMuteButtons();
  }

  global.document.addEventListener('DOMContentLoaded', bootstrap);
})(window);
