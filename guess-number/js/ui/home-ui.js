(function (global) {
  'use strict';

  /**
   * Home screen controller: renders mode best scores, handles mode card selection
   * via click or keyboard (1/2, Left/Right, Enter/Space), and syncs mute state.
   */
  let initialized = false;
  let onStartModeCallback = null;

  function $(id) {
    return global.document.getElementById(id);
  }

  function playTap() {
    if (global.GuessNumberAudio && typeof global.GuessNumberAudio.tap === 'function') {
      global.GuessNumberAudio.tap();
    }
  }

  function getSelectedMode() {
    return global.GuessNumberStorage
      ? global.GuessNumberStorage.getSelectedMode()
      : 'classic';
  }

  function formatBest(best) {
    if (!best) return '—';
    return best === 1 ? '1 GUESS' : `${best} GUESSES`;
  }

  function syncMuteUI() {
    const muted = global.GuessNumberStorage ? global.GuessNumberStorage.isMuted() : false;
    const label = muted ? 'SOUND: OFF' : 'SOUND: ON';
    const icon = muted ? '🔇' : '🔊';

    const homeBtn = $('btn-home-mute');
    if (homeBtn) {
      homeBtn.textContent = `${icon} ${label}`;
      homeBtn.classList.toggle('is-muted', muted);
      homeBtn.setAttribute('aria-pressed', String(muted));
    }

    const hudBtn = $('btn-hud-mute');
    if (hudBtn) {
      hudBtn.textContent = icon;
      hudBtn.title = muted ? 'Unmute Sound (M)' : 'Mute Sound (M)';
      hudBtn.classList.toggle('is-muted', muted);
      hudBtn.setAttribute('aria-pressed', String(muted));
    }
  }

  function refresh() {
    const selected = getSelectedMode();
    const cardClassic = $('card-classic');
    const cardBlind = $('card-blind');

    if (cardClassic) {
      cardClassic.classList.toggle('is-selected', selected === 'classic');
      cardClassic.setAttribute('aria-selected', String(selected === 'classic'));
    }
    if (cardBlind) {
      cardBlind.classList.toggle('is-selected', selected === 'blind');
      cardBlind.setAttribute('aria-selected', String(selected === 'blind'));
    }

    if (global.GuessNumberStorage) {
      const bestClassicEl = $('home-best-classic');
      const bestBlindEl = $('home-best-blind');
      if (bestClassicEl) bestClassicEl.textContent = formatBest(global.GuessNumberStorage.getBest('classic'));
      if (bestBlindEl) bestBlindEl.textContent = formatBest(global.GuessNumberStorage.getBest('blind'));
    }

    syncMuteUI();
  }

  function selectMode(modeId, silent) {
    const normalized = modeId === 'blind' ? 'blind' : 'classic';
    if (global.GuessNumberStorage) {
      global.GuessNumberStorage.setSelectedMode(normalized);
    }
    if (!silent) playTap();
    refresh();
  }

  function toggleMode() {
    const current = getSelectedMode();
    selectMode(current === 'classic' ? 'blind' : 'classic');
  }

  function startMode(modeId) {
    const chosen = modeId === 'blind' ? 'blind' : 'classic';
    selectMode(chosen, true);
    playTap();
    if (typeof onStartModeCallback === 'function') {
      onStartModeCallback(chosen);
    }
  }

  function startSelected() {
    startMode(getSelectedMode());
  }

  function init(options) {
    onStartModeCallback = options && options.onStartMode ? options.onStartMode : null;
    if (initialized) {
      refresh();
      return;
    }
    initialized = true;

    const cardClassic = $('card-classic');
    const cardBlind = $('card-blind');
    const startClassicBtn = $('btn-start-classic');
    const startBlindBtn = $('btn-start-blind');
    const homeMuteBtn = $('btn-home-mute');

    if (cardClassic) {
      cardClassic.addEventListener('click', (ev) => {
        if (ev.target && ev.target.closest('button')) return;
        selectMode('classic');
      });
    }

    if (cardBlind) {
      cardBlind.addEventListener('click', (ev) => {
        if (ev.target && ev.target.closest('button')) return;
        selectMode('blind');
      });
    }

    if (startClassicBtn) {
      startClassicBtn.addEventListener('click', () => startMode('classic'));
    }

    if (startBlindBtn) {
      startBlindBtn.addEventListener('click', () => startMode('blind'));
    }

    if (homeMuteBtn) {
      homeMuteBtn.addEventListener('click', () => {
        if (global.GuessNumberStorage) {
          global.GuessNumberStorage.toggleMuted();
        }
        syncMuteUI();
        playTap();
      });
    }

    refresh();
  }

  global.GuessNumberHomeUI = {
    init,
    refresh,
    selectMode,
    toggleMode,
    startMode,
    startSelected,
    syncMuteUI
  };
})(window);
