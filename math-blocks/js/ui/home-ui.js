(function (global) {
  'use strict';

  /**
   * Home Screen UI controller:
   * handles mode selection (Classic 2+ vs Chain 3+), best-score summaries,
   * sound mute toggle, and full keyboard/mouse mode activation.
   */
  let selectedMode = 'classic';
  let initialized = false;

  function $(id) {
    return global.document.getElementById(id);
  }

  function blurTarget(target) {
    if (target && typeof target.blur === 'function') {
      target.blur();
    }
  }

  function getModeOrder() {
    return global.MathBlocksConfig ? global.MathBlocksConfig.MODE_ORDER : ['classic', 'plus'];
  }

  function syncMuteUI() {
    const enabled = global.MathBlocksStorage ? global.MathBlocksStorage.isSfxEnabled() : true;
    const buttons = [
      $('btn-home-mute'),
      $('btn-play-mute')
    ];

    buttons.forEach((btn) => {
      if (!btn) return;
      btn.classList.toggle('is-muted', !enabled);
      btn.setAttribute('aria-pressed', String(!enabled));
      const icon = btn.querySelector('.mute-icon');
      const label = btn.querySelector('.mute-label') || btn.querySelector('.btn-hud-label');
      if (icon) icon.textContent = enabled ? '🔊' : '🔇';
      if (label) label.textContent = enabled ? 'SFX ON' : 'MUTED';
    });

    const pauseMute = $('btn-pause-mute');
    if (pauseMute) {
      pauseMute.textContent = enabled ? 'SOUND: ON (M)' : 'SOUND: MUTED (M)';
    }
  }

  function selectMode(modeId, silent) {
    const next = modeId === 'plus' ? 'plus' : 'classic';
    selectedMode = next;

    if (global.MathBlocksStorage) {
      global.MathBlocksStorage.setLastMode(next);
    }

    const classicCard = $('card-classic');
    const plusCard = $('card-plus');
    if (classicCard) classicCard.classList.toggle('is-selected', next === 'classic');
    if (plusCard) plusCard.classList.toggle('is-selected', next === 'plus');

    const cfg = global.MathBlocksConfig ? global.MathBlocksConfig.getModeConfig(next) : null;
    const labelEl = $('home-selected-label');
    if (labelEl && cfg) {
      labelEl.textContent = cfg.name;
    }

    if (!silent && global.MathBlocksAudio) {
      global.MathBlocksAudio.playUiClick();
    }
  }

  function stepMode(delta) {
    const order = getModeOrder();
    const idx = Math.max(0, order.indexOf(selectedMode));
    const nextIdx = (idx + delta + order.length) % order.length;
    selectMode(order[nextIdx], false);
  }

  function getSelectedMode() {
    return selectedMode;
  }

  function startSelectedMode() {
    if (global.MathBlocksApp && typeof global.MathBlocksApp.startMode === 'function') {
      global.MathBlocksApp.startMode(selectedMode);
    }
  }

  function refresh() {
    if (!global.MathBlocksStorage) return;

    const classicStats = global.MathBlocksStorage.getModeStats('classic');
    const plusStats = global.MathBlocksStorage.getModeStats('plus');
    const overallBest = global.MathBlocksStorage.getOverallBestScore();

    const overallEl = $('home-overall-best');
    if (overallEl) overallEl.textContent = String(overallBest);

    const bestClassicScore = $('best-score-classic');
    const bestClassicClears = $('best-clears-classic');
    if (bestClassicScore) bestClassicScore.textContent = String(classicStats.bestScore);
    if (bestClassicClears) bestClassicClears.textContent = String(classicStats.bestClears);

    const bestPlusScore = $('best-score-plus');
    const bestPlusClears = $('best-clears-plus');
    if (bestPlusScore) bestPlusScore.textContent = String(plusStats.bestScore);
    if (bestPlusClears) bestPlusClears.textContent = String(plusStats.bestClears);

    selectMode(selectedMode, true);
    syncMuteUI();
  }

  function init() {
    if (initialized) return;
    initialized = true;

    if (global.MathBlocksStorage) {
      selectedMode = global.MathBlocksStorage.getLastMode();
    }

    const classicCard = $('card-classic');
    const plusCard = $('card-plus');
    const startClassicBtn = $('btn-start-classic');
    const startPlusBtn = $('btn-start-plus');
    const homeMuteBtn = $('btn-home-mute');

    if (classicCard) {
      classicCard.addEventListener('click', (ev) => {
        if (ev.target && ev.target.closest('button')) return;
        selectMode('classic', false);
      });
      classicCard.addEventListener('dblclick', (ev) => {
        if (ev.target && ev.target.closest('button')) return;
        selectMode('classic', true);
        startSelectedMode();
      });
    }

    if (plusCard) {
      plusCard.addEventListener('click', (ev) => {
        if (ev.target && ev.target.closest('button')) return;
        selectMode('plus', false);
      });
      plusCard.addEventListener('dblclick', (ev) => {
        if (ev.target && ev.target.closest('button')) return;
        selectMode('plus', true);
        startSelectedMode();
      });
    }

    if (startClassicBtn) {
      startClassicBtn.addEventListener('click', (ev) => {
        blurTarget(ev.currentTarget);
        selectMode('classic', true);
        if (global.MathBlocksAudio) global.MathBlocksAudio.playUiClick();
        startSelectedMode();
      });
    }

    if (startPlusBtn) {
      startPlusBtn.addEventListener('click', (ev) => {
        blurTarget(ev.currentTarget);
        selectMode('plus', true);
        if (global.MathBlocksAudio) global.MathBlocksAudio.playUiClick();
        startSelectedMode();
      });
    }

    if (homeMuteBtn) {
      homeMuteBtn.addEventListener('click', (ev) => {
        blurTarget(ev.currentTarget);
        if (global.MathBlocksApp && typeof global.MathBlocksApp.toggleMute === 'function') {
          global.MathBlocksApp.toggleMute();
        }
      });
    }

    refresh();
  }

  global.MathBlocksHomeUI = {
    init,
    refresh,
    syncMuteUI,
    selectMode,
    stepMode,
    getSelectedMode,
    startSelectedMode
  };
})(window);
