(function (global) {
  'use strict';

  /**
   * Home Screen (#screen-home) mode chooser, high scores, and keyboard selection.
   */
  let selectedMode = 'classic';
  let onStartMode = null;
  let onToggleSound = null;
  let initialized = false;

  function $(id) {
    return global.document.getElementById(id);
  }

  function playClick() {
    if (global.PacmanAudio && typeof global.PacmanAudio.click === 'function') {
      global.PacmanAudio.click();
    }
  }

  function selectMode(modeId, silent) {
    const next = modeId === 'plus' ? 'plus' : 'classic';
    const changed = next !== selectedMode;
    selectedMode = next;

    if (global.PacmanStorage && typeof global.PacmanStorage.setSelectedMode === 'function') {
      global.PacmanStorage.setSelectedMode(selectedMode);
    }

    const classicCard = $('card-classic');
    const plusCard = $('card-plus');
    if (classicCard) classicCard.classList.toggle('is-selected', selectedMode === 'classic');
    if (plusCard) plusCard.classList.toggle('is-selected', selectedMode === 'plus');

    if (changed && !silent) {
      playClick();
    }
  }

  function stepMode(delta) {
    const order = global.PacmanModes ? global.PacmanModes.MODE_ORDER : ['classic', 'plus'];
    const idx = Math.max(0, order.indexOf(selectedMode));
    const nextIdx = (idx + delta + order.length) % order.length;
    selectMode(order[nextIdx]);
  }

  function startSelected() {
    if (typeof onStartMode === 'function') {
      onStartMode(selectedMode);
    }
  }

  function refresh() {
    if (!global.PacmanStorage) return;

    const bestClassicEl = $('best-classic');
    const bestPlusEl = $('best-plus');
    if (bestClassicEl) bestClassicEl.textContent = String(global.PacmanStorage.getHighScore('classic'));
    if (bestPlusEl) bestPlusEl.textContent = String(global.PacmanStorage.getHighScore('plus'));

    selectMode(selectedMode, true);
  }

  function init(options) {
    if (initialized) return;
    initialized = true;

    onStartMode = options && options.onStartMode;
    onToggleSound = options && options.onToggleSound;

    if (global.PacmanStorage) {
      selectedMode = global.PacmanStorage.getSelectedMode();
    }

    const classicCard = $('card-classic');
    const plusCard = $('card-plus');
    const startClassicBtn = $('btn-start-classic');
    const startPlusBtn = $('btn-start-plus');
    const muteBtn = $('btn-home-mute');

    if (classicCard) {
      classicCard.addEventListener('click', function (e) {
        if (e.target && e.target.closest('button')) return;
        selectMode('classic');
      });
    }

    if (plusCard) {
      plusCard.addEventListener('click', function (e) {
        if (e.target && e.target.closest('button')) return;
        selectMode('plus');
      });
    }

    if (startClassicBtn) {
      startClassicBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        startClassicBtn.blur();
        playClick();
        selectMode('classic', true);
        if (typeof onStartMode === 'function') onStartMode('classic');
      });
      startClassicBtn.addEventListener('focus', function () {
        selectMode('classic', true);
      });
    }

    if (startPlusBtn) {
      startPlusBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        startPlusBtn.blur();
        playClick();
        selectMode('plus', true);
        if (typeof onStartMode === 'function') onStartMode('plus');
      });
      startPlusBtn.addEventListener('focus', function () {
        selectMode('plus', true);
      });
    }

    if (muteBtn) {
      muteBtn.addEventListener('click', function () {
        muteBtn.blur();
        if (typeof onToggleSound === 'function') onToggleSound();
      });
    }

    refresh();
  }

  global.PacmanHomeUI = {
    init,
    refresh,
    selectMode,
    stepMode,
    startSelected
  };
})(window);
