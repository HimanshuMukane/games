(function (global) {
  'use strict';

  /**
   * Home screen mode selector (#screen-home) with Classic, Daily Sprint & Practice cards,
   * best score/tile displays, Practice undo rule picker, mute toggle, and keyboard nav.
   */
  const Config = global.Game2048Config;
  const Storage = global.Game2048Storage;
  const Audio = global.Game2048Audio;

  const MODE_ORDER = Config ? Config.MODE_ORDER : ['classic', 'daily', 'practice'];
  let selectedMode = 'classic';
  let onStartCallback = null;
  let onToggleMuteCallback = null;
  let initialized = false;

  function $(id) {
    return global.document.getElementById(id);
  }

  function formatTile(tile) {
    return tile && tile > 0 ? String(tile) : '—';
  }

  function selectMode(modeId, silent) {
    if (!MODE_ORDER.includes(modeId)) return;
    selectedMode = modeId;
    if (Storage) Storage.setSelectedMode(modeId);

    MODE_ORDER.forEach((id) => {
      const card = $(`card-${id}`);
      if (!card) return;
      const isSelected = id === selectedMode;
      card.classList.toggle('is-selected', isSelected);
      card.setAttribute('aria-selected', isSelected ? 'true' : 'false');
    });

    if (!silent && Audio) {
      Audio.playClick();
    }
  }

  function stepMode(delta) {
    const idx = MODE_ORDER.indexOf(selectedMode);
    const nextIdx = (idx + delta + MODE_ORDER.length) % MODE_ORDER.length;
    selectMode(MODE_ORDER[nextIdx], false);
  }

  function togglePracticeUndo() {
    if (!Storage) return;
    const current = Storage.getPracticeUndoLimit();
    const next = current === 'unlimited' ? '3' : 'unlimited';
    Storage.setPracticeUndoLimit(next);
    selectMode('practice', true);
    if (Audio) Audio.playClick();
    refresh();
  }

  function refresh() {
    if (!Storage || !Config) return;

    const today = Config.getUtcDateString();
    const classicRec = Storage.getModeRecord('classic', today);
    const dailyRec = Storage.getModeRecord('daily', today);
    const practiceRec = Storage.getModeRecord('practice', today);
    const practiceUndo = Storage.getPracticeUndoLimit();
    const muted = Storage.isMuted();
    const totalRuns = Storage.getTotalRuns();

    const cBestEl = $('home-classic-best');
    const cTileEl = $('home-classic-tile');
    if (cBestEl) cBestEl.textContent = String(classicRec.bestScore);
    if (cTileEl) cTileEl.textContent = formatTile(classicRec.bestTile);

    const dDateEl = $('home-daily-date');
    const dBestEl = $('home-daily-best');
    const dTileEl = $('home-daily-tile');
    if (dDateEl) dDateEl.textContent = `${today} UTC`;
    if (dBestEl) dBestEl.textContent = String(dailyRec.bestScore);
    if (dTileEl) dTileEl.textContent = formatTile(dailyRec.bestTile);

    const pBestEl = $('home-practice-best');
    const pTileEl = $('home-practice-tile');
    const pUndoEl = $('home-practice-undo');
    if (pBestEl) pBestEl.textContent = String(practiceRec.bestScore);
    if (pTileEl) pTileEl.textContent = formatTile(practiceRec.bestTile);
    if (pUndoEl) pUndoEl.textContent = practiceUndo === 'unlimited' ? 'UNLIMITED' : '3 UNDOS';

    const runsEl = $('home-runs-chip');
    if (runsEl) {
      runsEl.textContent = `${totalRuns} ${totalRuns === 1 ? 'RUN' : 'RUNS'} PLAYED`;
    }

    const muteBtn = $('btn-home-mute');
    if (muteBtn) {
      muteBtn.classList.toggle('is-muted', muted);
      const icon = muteBtn.querySelector('.mute-icon');
      const label = muteBtn.querySelector('.mute-label');
      if (icon) icon.textContent = muted ? '🔇' : '🔊';
      if (label) label.textContent = muted ? 'MUTED' : 'SOUND ON';
    }

    selectMode(selectedMode, true);
  }

  function launchMode(modeId) {
    const target = MODE_ORDER.includes(modeId) ? modeId : selectedMode;
    selectMode(target, true);
    if (Audio) {
      Audio.unlock();
      Audio.playClick();
    }
    if (typeof onStartCallback === 'function') {
      onStartCallback(target);
    }
  }

  function handleKeyDown(ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return false;
    const key = ev.key;

    if (key === '1') {
      ev.preventDefault();
      selectMode('classic', false);
      return true;
    }
    if (key === '2') {
      ev.preventDefault();
      selectMode('daily', false);
      return true;
    }
    if (key === '3') {
      ev.preventDefault();
      selectMode('practice', false);
      return true;
    }
    if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
      ev.preventDefault();
      stepMode(-1);
      return true;
    }
    if (key === 'ArrowRight' || key === 'd' || key === 'D') {
      ev.preventDefault();
      stepMode(1);
      return true;
    }
    if ((key === 'ArrowUp' || key === 'ArrowDown') && selectedMode === 'practice') {
      ev.preventDefault();
      togglePracticeUndo();
      return true;
    }
    if (key === 'Enter' || key === ' ' || ev.code === 'Space') {
      ev.preventDefault();
      launchMode(selectedMode);
      return true;
    }
    if (key === 'm' || key === 'M') {
      ev.preventDefault();
      if (typeof onToggleMuteCallback === 'function') onToggleMuteCallback();
      return true;
    }
    return false;
  }

  function init(options) {
    if (initialized) return;
    initialized = true;

    const opts = options || {};
    onStartCallback = opts.onStartMode || null;
    onToggleMuteCallback = opts.onToggleMute || null;

    if (opts.initialMode && MODE_ORDER.includes(opts.initialMode)) {
      selectedMode = opts.initialMode;
    } else if (Storage) {
      selectedMode = Storage.getSelectedMode();
    }

    MODE_ORDER.forEach((modeId) => {
      const card = $(`card-${modeId}`);
      if (card) {
        card.addEventListener('click', (ev) => {
          if (ev.target.closest('button')) return;
          selectMode(modeId, false);
        });
      }

      const startBtn = $(`btn-start-${modeId}`);
      if (startBtn) {
        startBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          startBtn.blur();
          launchMode(modeId);
        });
      }
    });

    const undoPrev = $('btn-undo-prev');
    const undoNext = $('btn-undo-next');
    if (undoPrev) {
      undoPrev.addEventListener('click', (ev) => {
        ev.stopPropagation();
        undoPrev.blur();
        togglePracticeUndo();
      });
    }
    if (undoNext) {
      undoNext.addEventListener('click', (ev) => {
        ev.stopPropagation();
        undoNext.blur();
        togglePracticeUndo();
      });
    }

    const muteBtn = $('btn-home-mute');
    if (muteBtn) {
      muteBtn.addEventListener('click', () => {
        muteBtn.blur();
        if (typeof onToggleMuteCallback === 'function') onToggleMuteCallback();
      });
    }

    refresh();
  }

  global.Game2048HomeUI = {
    init,
    refresh,
    selectMode,
    handleKeyDown
  };
})(window);
