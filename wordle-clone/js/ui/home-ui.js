(function (global) {
  'use strict';

  /**
   * Home Screen (#screen-home) controller:
   * renders per-mode stats, handles mode card selection (click, 1/2, Left/Right)
   * and sound mute sync.
   */
  let initialized = false;
  let onStartCallback = null;
  let onMuteCallback = null;
  let onRulesCallback = null;

  function $(id) {
    return global.document.getElementById(id);
  }

  function blurEl(el) {
    if (el && typeof el.blur === 'function') el.blur();
  }

  function renderModeStats(modeId) {
    if (!global.WordleStorage) return;
    const stats = global.WordleStorage.getStats(modeId);
    const winRate = global.WordleStorage.getWinRate(modeId);

    const pEl = $(`home-${modeId}-played`);
    const wEl = $(`home-${modeId}-winpct`);
    const sEl = $(`home-${modeId}-streak`);
    const bEl = $(`home-${modeId}-best`);

    if (pEl) pEl.textContent = String(stats.p);
    if (wEl) wEl.textContent = `${winRate}%`;
    if (sEl) sEl.textContent = String(stats.streak);
    if (bEl) bEl.textContent = String(stats.best);
  }

  function updateCardSelection(modeId) {
    const classicCard = $('card-classic');
    const hardCard = $('card-hard');
    if (classicCard) classicCard.classList.toggle('is-selected', modeId === 'classic');
    if (hardCard) hardCard.classList.toggle('is-selected', modeId === 'hard');
  }

  function selectMode(modeId, playSfx) {
    const normalized = modeId === 'hard' ? 'hard' : 'classic';
    if (global.WordleStorage) {
      global.WordleStorage.setSelectedMode(normalized);
    }
    updateCardSelection(normalized);
    if (playSfx && global.WordleAudio) {
      global.WordleAudio.playCursor();
    }
  }

  function toggleSelectedMode() {
    const current = global.WordleStorage ? global.WordleStorage.getSelectedMode() : 'classic';
    const next = current === 'classic' ? 'hard' : 'classic';
    selectMode(next, true);
  }

  function syncMuteButton() {
    const btn = $('btn-home-mute');
    if (!btn || !global.WordleStorage) return;
    const muted = global.WordleStorage.isMuted();
    btn.classList.toggle('btn-muted-active', muted);
    btn.setAttribute('aria-pressed', String(muted));
    const label = btn.querySelector('.mute-label');
    if (label) {
      label.textContent = muted ? 'MUTED' : 'SOUND: ON';
    }
  }

  function syncDictionaryMeta() {
    const el = $('home-dict-count');
    if (!el || !global.WordleWords) return;
    el.textContent = `${global.WordleWords.ANSWERS.length} ANSWERS · ${global.WordleWords.VALID.size.toLocaleString()} VALID WORDS`;
  }

  function refresh() {
    const selected = global.WordleStorage ? global.WordleStorage.getSelectedMode() : 'classic';
    updateCardSelection(selected);
    renderModeStats('classic');
    renderModeStats('hard');
    syncMuteButton();
    syncDictionaryMeta();
  }

  function init(opts) {
    if (initialized) return;
    initialized = true;

    if (opts && typeof opts === 'object') {
      onStartCallback = opts.onStart || null;
      onMuteCallback = opts.onToggleMute || null;
      onRulesCallback = opts.onOpenRules || null;
    }

    const classicCard = $('card-classic');
    const hardCard = $('card-hard');
    const startClassicBtn = $('btn-start-classic');
    const startHardBtn = $('btn-start-hard');
    const muteBtn = $('btn-home-mute');
    const rulesBtn = $('btn-home-rules');

    if (classicCard) {
      classicCard.addEventListener('click', () => {
        selectMode('classic', true);
      });
    }

    if (hardCard) {
      hardCard.addEventListener('click', () => {
        selectMode('hard', true);
      });
    }

    if (startClassicBtn) {
      startClassicBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        blurEl(startClassicBtn);
        selectMode('classic', false);
        if (global.WordleAudio) global.WordleAudio.playClick();
        if (typeof onStartCallback === 'function') onStartCallback('classic');
      });
    }

    if (startHardBtn) {
      startHardBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        blurEl(startHardBtn);
        selectMode('hard', false);
        if (global.WordleAudio) global.WordleAudio.playClick();
        if (typeof onStartCallback === 'function') onStartCallback('hard');
      });
    }

    if (muteBtn) {
      muteBtn.addEventListener('click', () => {
        blurEl(muteBtn);
        if (typeof onMuteCallback === 'function') onMuteCallback();
      });
    }

    if (rulesBtn) {
      rulesBtn.addEventListener('click', () => {
        blurEl(rulesBtn);
        if (global.WordleAudio) global.WordleAudio.playClick();
        if (typeof onRulesCallback === 'function') onRulesCallback();
      });
    }

    refresh();
  }

  global.WordleHomeUI = {
    init,
    refresh,
    selectMode,
    toggleSelectedMode,
    syncMuteButton
  };
})(window);
