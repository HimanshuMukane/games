(function (global) {
  'use strict';

  /**
   * Home Screen mode selection & stats controller.
   * Supports click, 1/2 keys, Left/Right/A/D navigation, and Enter/Space start.
   */
  let selectedMode = 'classic';
  let onStartCallback = null;

  function getEl(id) {
    return global.document.getElementById(id);
  }

  function selectMode(modeId, announce) {
    selectedMode = modeId === 'chambers' ? 'chambers' : 'classic';
    if (global.ChainStorage) {
      global.ChainStorage.setSelectedMode(selectedMode);
    }
    updateSelectionUI();

    if (announce && global.ChainAudio) {
      global.ChainAudio.playCursorTick();
    }
  }

  function toggleMode(step) {
    const order = global.ChainModes ? global.ChainModes.MODE_ORDER : ['classic', 'chambers'];
    const idx = order.indexOf(selectedMode);
    const nextIdx = (idx + step + order.length) % order.length;
    selectMode(order[nextIdx], true);
  }

  function updateSelectionUI() {
    const classicCard = getEl('card-classic');
    const chambersCard = getEl('card-chambers');

    if (classicCard) {
      classicCard.classList.toggle('is-selected', selectedMode === 'classic');
    }
    if (chambersCard) {
      chambersCard.classList.toggle('is-selected', selectedMode === 'chambers');
    }
  }

  function refresh() {
    if (global.ChainStorage) {
      selectedMode = global.ChainStorage.getSelectedMode();
      const classicStats = global.ChainStorage.getModeStats('classic');
      const chambersStats = global.ChainStorage.getModeStats('chambers');

      const cBest = getEl('classic-best-score');
      const cLvl = getEl('classic-best-level');
      const cChain = getEl('classic-best-chain');
      if (cBest) cBest.textContent = String(classicStats.bestScore);
      if (cLvl) cLvl.textContent = String(classicStats.highestLevel);
      if (cChain) cChain.textContent = String(classicStats.bestChain);

      const chBest = getEl('chambers-best-score');
      const chLvl = getEl('chambers-best-level');
      const chChain = getEl('chambers-best-chain');
      if (chBest) chBest.textContent = String(chambersStats.bestScore);
      if (chLvl) chLvl.textContent = String(chambersStats.highestLevel);
      if (chChain) chChain.textContent = String(chambersStats.bestChain);
    }

    updateSelectionUI();
  }

  function startSelected() {
    if (typeof onStartCallback === 'function') {
      onStartCallback(selectedMode);
    }
  }

  function handleKeyDown(ev) {
    if (ev.key === '1') {
      ev.preventDefault();
      selectMode('classic', true);
      return true;
    }
    if (ev.key === '2') {
      ev.preventDefault();
      selectMode('chambers', true);
      return true;
    }
    if (ev.key === 'ArrowLeft' || ev.key === 'a' || ev.key === 'A') {
      ev.preventDefault();
      toggleMode(-1);
      return true;
    }
    if (ev.key === 'ArrowRight' || ev.key === 'd' || ev.key === 'D') {
      ev.preventDefault();
      toggleMode(1);
      return true;
    }
    if (ev.key === 'Enter' || ev.key === ' ' || ev.code === 'Space') {
      ev.preventDefault();
      if (global.ChainAudio) {
        global.ChainAudio.playClick();
      }
      startSelected();
      return true;
    }
    return false;
  }

  function init(opts) {
    onStartCallback = opts && opts.onStart ? opts.onStart : null;

    const classicCard = getEl('card-classic');
    const chambersCard = getEl('card-chambers');
    const startClassicBtn = getEl('btn-start-classic');
    const startChambersBtn = getEl('btn-start-chambers');

    if (classicCard) {
      classicCard.addEventListener('click', () => {
        selectMode('classic', true);
      });
      classicCard.addEventListener('dblclick', () => {
        selectMode('classic', false);
        if (global.ChainAudio) global.ChainAudio.playClick();
        startSelected();
      });
    }
    if (chambersCard) {
      chambersCard.addEventListener('click', () => {
        selectMode('chambers', true);
      });
      chambersCard.addEventListener('dblclick', () => {
        selectMode('chambers', false);
        if (global.ChainAudio) global.ChainAudio.playClick();
        startSelected();
      });
    }
    if (startClassicBtn) {
      startClassicBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        selectMode('classic', false);
        if (global.ChainAudio) global.ChainAudio.playClick();
        startSelected();
      });
    }
    if (startChambersBtn) {
      startChambersBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        selectMode('chambers', false);
        if (global.ChainAudio) global.ChainAudio.playClick();
        startSelected();
      });
    }

    refresh();
  }

  global.ChainHomeUI = {
    init,
    refresh,
    selectMode,
    handleKeyDown
  };
})(window);
