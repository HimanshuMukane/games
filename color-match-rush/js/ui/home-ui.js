(function (global) {
  'use strict';

  let initialized = false;
  let onStartCallback = null;
  let onMuteToggleCallback = null;

  function $(id) {
    return global.document.getElementById(id);
  }

  function playClick() {
    if (global.ColorMatchAudio && typeof global.ColorMatchAudio.playClick === 'function') {
      global.ColorMatchAudio.playClick();
    }
  }

  function getSelectedMode() {
    return global.ColorMatchStorage ? global.ColorMatchStorage.getSelectedMode() : 'classic';
  }

  function selectMode(modeId, silent = false) {
    const normalized = modeId === 'reverse' ? 'reverse' : 'classic';
    if (global.ColorMatchStorage) {
      global.ColorMatchStorage.setSelectedMode(normalized);
    }
    if (!silent) playClick();
    refreshSelectionUI();
    return normalized;
  }

  function cycleMode(silent = false) {
    const next = getSelectedMode() === 'classic' ? 'reverse' : 'classic';
    return selectMode(next, silent);
  }

  function startMode(modeId) {
    const chosen = selectMode(modeId || getSelectedMode(), false);
    if (typeof onStartCallback === 'function') {
      onStartCallback(chosen);
    }
  }

  function refreshSelectionUI() {
    const selected = getSelectedMode();
    const classicCard = $('card-classic');
    const reverseCard = $('card-reverse');

    if (classicCard) {
      const active = selected === 'classic';
      classicCard.classList.toggle('is-selected', active);
      classicCard.setAttribute('data-selected', active ? 'true' : 'false');
    }
    if (reverseCard) {
      const active = selected === 'reverse';
      reverseCard.classList.toggle('is-selected', active);
      reverseCard.setAttribute('data-selected', active ? 'true' : 'false');
    }
  }

  function syncMuteUI() {
    const muted = global.ColorMatchStorage ? global.ColorMatchStorage.isMuted() : false;
    const homeSoundBtn = $('btn-home-sound');
    if (homeSoundBtn) {
      homeSoundBtn.classList.toggle('is-muted', muted);
      homeSoundBtn.textContent = muted ? 'SOUND: OFF' : 'SOUND: ON';
      homeSoundBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    }
  }

  function refresh() {
    if (global.ColorMatchStorage) {
      const classicStats = global.ColorMatchStorage.getModeStats('classic');
      const reverseStats = global.ColorMatchStorage.getModeStats('reverse');

      const cBest = $('classic-best');
      const cStreak = $('classic-streak');
      const rBest = $('reverse-best');
      const rStreak = $('reverse-streak');

      if (cBest) cBest.textContent = String(classicStats.bestScore);
      if (cStreak) cStreak.textContent = String(classicStats.bestStreak);
      if (rBest) rBest.textContent = String(reverseStats.bestScore);
      if (rStreak) rStreak.textContent = String(reverseStats.bestStreak);
    }

    refreshSelectionUI();
    syncMuteUI();
  }

  function bindCardInteractions(cardId, startBtnId, modeId) {
    const card = $(cardId);
    const startBtn = $(startBtnId);

    if (card) {
      card.addEventListener('click', (ev) => {
        if (ev.target.closest('button')) return;
        selectMode(modeId, false);
      });

      card.addEventListener('dblclick', (ev) => {
        if (ev.target.closest('button')) return;
        startMode(modeId);
      });
    }

    if (startBtn) {
      startBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        startMode(modeId);
      });
    }
  }

  function init(options) {
    onStartCallback = options && options.onStart ? options.onStart : null;
    onMuteToggleCallback = options && options.onToggleMute ? options.onToggleMute : null;

    if (initialized) {
      refresh();
      return;
    }
    initialized = true;

    bindCardInteractions('card-classic', 'btn-start-classic', 'classic');
    bindCardInteractions('card-reverse', 'btn-start-reverse', 'reverse');

    const homeSoundBtn = $('btn-home-sound');
    if (homeSoundBtn) {
      homeSoundBtn.addEventListener('click', () => {
        if (typeof onMuteToggleCallback === 'function') {
          onMuteToggleCallback();
        }
      });
    }

    refresh();
  }

  global.ColorMatchHomeUI = {
    init,
    refresh,
    selectMode,
    cycleMode,
    startMode,
    getSelectedMode,
    syncMuteUI
  };
})(window);
