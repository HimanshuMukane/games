(function (global) {
  'use strict';

  let initialized = false;
  let onStartCallback = null;
  let onMuteToggleCallback = null;

  function $(id) {
    return global.document.getElementById(id);
  }

  function playTap() {
    if (global.SudokuAudio) global.SudokuAudio.tap();
  }

  function formatBest(sec) {
    if (sec === null || sec === undefined) return '--:--';
    return global.SudokuConfig ? global.SudokuConfig.formatTime(sec) : String(sec);
  }

  function selectMode(modeId, playAudio) {
    if (!global.SudokuStorage) return;
    global.SudokuStorage.setSelectedMode(modeId);
    if (playAudio) playTap();
    refresh();
  }

  function cycleMode(dir) {
    const cfg = global.SudokuConfig;
    const storage = global.SudokuStorage;
    if (!cfg || !storage) return;
    const order = cfg.MODE_ORDER;
    const cur = storage.getSelectedMode();
    const idx = order.indexOf(cur);
    const next = order[(idx + dir + order.length) % order.length];
    selectMode(next, true);
  }

  function cycleDifficulty(dir) {
    const cfg = global.SudokuConfig;
    const storage = global.SudokuStorage;
    if (!cfg || !storage) return;
    const modeId = storage.getSelectedMode();
    const order = cfg.DIFFICULTY_ORDER;
    const cur = storage.getDifficulty(modeId);
    const idx = order.indexOf(cur);
    const next = order[(idx + dir + order.length) % order.length];
    storage.setDifficulty(modeId, next);
    playTap();
    refresh();
  }

  function startSelectedMode() {
    if (!global.SudokuStorage || !onStartCallback) return;
    const modeId = global.SudokuStorage.getSelectedMode();
    const diffKey = global.SudokuStorage.getDifficulty(modeId);
    playTap();
    onStartCallback(modeId, diffKey);
  }

  function refresh() {
    const storage = global.SudokuStorage;
    const cfg = global.SudokuConfig;
    if (!storage || !cfg) return;

    const selectedMode = storage.getSelectedMode();
    const totalWinsEl = $('home-total-wins');
    if (totalWinsEl) totalWinsEl.textContent = String(storage.getTotalWins());

    const muted = storage.isMuted();
    const muteIcon = $('home-mute-icon');
    const muteLabel = $('home-mute-label');
    if (muteIcon) muteIcon.textContent = muted ? '🔇' : '🔊';
    if (muteLabel) muteLabel.textContent = muted ? 'MUTED' : 'SFX ON';

    cfg.MODE_ORDER.forEach((modeId) => {
      const card = $(`card-${modeId}`);
      if (card) {
        card.classList.toggle('is-selected', selectedMode === modeId);
      }

      const activeDiff = storage.getDifficulty(modeId);
      const diffBtns = global.document.querySelectorAll(`.diff-btn[data-mode="${modeId}"]`);
      diffBtns.forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.diff === activeDiff);
      });

      cfg.DIFFICULTY_ORDER.forEach((diffKey) => {
        const bestEl = global.document.querySelector(`[data-best="${modeId}:${diffKey}"]`);
        if (bestEl) {
          const best = storage.getBestTime(modeId, diffKey);
          bestEl.textContent = formatBest(best);
          bestEl.classList.toggle('is-empty', best === null);
        }
      });
    });
  }

  function init(options) {
    if (initialized) return;
    initialized = true;
    onStartCallback = options && options.onStart ? options.onStart : null;
    onMuteToggleCallback = options && options.onMuteToggle ? options.onMuteToggle : null;

    // Mode card selection on click
    ['classic', 'strikes'].forEach((modeId) => {
      const card = $(`card-${modeId}`);
      if (card) {
        card.addEventListener('click', (e) => {
          if (e.target.closest('button')) return;
          selectMode(modeId, true);
        });
      }
    });

    // Difficulty pickers inside cards
    global.document.querySelectorAll('.diff-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const modeId = btn.dataset.mode;
        const diffKey = btn.dataset.diff;
        if (global.SudokuStorage) {
          global.SudokuStorage.setSelectedMode(modeId);
          global.SudokuStorage.setDifficulty(modeId, diffKey);
        }
        playTap();
        refresh();
        btn.blur();
      });
    });

    const startClassicBtn = $('btn-start-classic');
    if (startClassicBtn) {
      startClassicBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (global.SudokuStorage) global.SudokuStorage.setSelectedMode('classic');
        startClassicBtn.blur();
        startSelectedMode();
      });
    }

    const startStrikesBtn = $('btn-start-strikes');
    if (startStrikesBtn) {
      startStrikesBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (global.SudokuStorage) global.SudokuStorage.setSelectedMode('strikes');
        startStrikesBtn.blur();
        startSelectedMode();
      });
    }

    const muteBtn = $('btn-home-mute');
    if (muteBtn) {
      muteBtn.addEventListener('click', () => {
        muteBtn.blur();
        if (onMuteToggleCallback) onMuteToggleCallback();
      });
    }

    refresh();
  }

  global.SudokuHomeUI = {
    init,
    refresh,
    selectMode,
    cycleMode,
    cycleDifficulty,
    startSelectedMode
  };
})(window);
