(function (global) {
  'use strict';

  /**
   * Home screen controller: mode card selection, grid size selection (3x3, 4x4, 5x5),
   * live best records display, mute state sync, and keyboard navigation.
   */
  let initialized = false;
  let onStartCallback = null;

  function $(id) {
    return global.document.getElementById(id);
  }

  function playTap() {
    if (global.SlidingPuzzleAudio && typeof global.SlidingPuzzleAudio.playTap === 'function') {
      global.SlidingPuzzleAudio.playTap();
    }
  }

  function getSelectedMode() {
    return global.SlidingPuzzleStorage ? global.SlidingPuzzleStorage.getSelectedMode() : 'classic';
  }

  function getSelectedSize() {
    return global.SlidingPuzzleStorage ? global.SlidingPuzzleStorage.getSelectedSize() : 4;
  }

  function selectMode(modeId, playFeedback = true) {
    const cfg = global.SlidingPuzzleConfig;
    const mode = cfg ? cfg.normalizeMode(modeId) : (modeId === 'single' ? 'single' : 'classic');
    if (global.SlidingPuzzleStorage) {
      global.SlidingPuzzleStorage.setSelectedMode(mode);
    }
    if (playFeedback) playTap();
    refresh();
  }

  function selectSize(size, playFeedback = true) {
    const cfg = global.SlidingPuzzleConfig;
    const n = cfg ? cfg.normalizeSize(size) : Number(size);
    if (global.SlidingPuzzleStorage) {
      global.SlidingPuzzleStorage.setSelectedSize(n);
    }
    if (playFeedback) playTap();
    refresh();
  }

  function launchSelected(overrideMode) {
    const mode = overrideMode || getSelectedMode();
    const size = getSelectedSize();
    if (overrideMode && global.SlidingPuzzleStorage) {
      global.SlidingPuzzleStorage.setSelectedMode(overrideMode);
    }
    if (typeof onStartCallback === 'function') {
      onStartCallback({ mode, size });
    }
  }

  function syncMuteButtons() {
    const muted = global.SlidingPuzzleAudio ? global.SlidingPuzzleAudio.isMuted() : false;

    const homeMuteBtn = $('btn-home-mute');
    if (homeMuteBtn) {
      homeMuteBtn.classList.toggle('is-muted', muted);
      const iconEl = homeMuteBtn.querySelector('.mute-icon');
      const textEl = homeMuteBtn.querySelector('.mute-text');
      if (iconEl) iconEl.textContent = muted ? '🔇' : '🔊';
      if (textEl) textEl.textContent = muted ? 'MUTED' : 'SOUND ON';
    }

    const hudMuteBtn = $('btn-hud-mute');
    if (hudMuteBtn) {
      hudMuteBtn.classList.toggle('is-muted', muted);
      hudMuteBtn.textContent = muted ? '🔇' : '🔊';
    }

    const pauseMuteBtn = $('btn-pause-mute');
    if (pauseMuteBtn) {
      pauseMuteBtn.textContent = muted ? 'SOUND: OFF (M)' : 'SOUND: ON (M)';
    }
  }

  function refresh() {
    const mode = getSelectedMode();
    const size = getSelectedSize();
    const cfg = global.SlidingPuzzleConfig;
    const storage = global.SlidingPuzzleStorage;

    const cardClassic = $('card-classic');
    const cardSingle = $('card-single');
    const tagClassic = $('tag-classic');
    const tagSingle = $('tag-single');

    if (cardClassic) cardClassic.classList.toggle('is-selected', mode === 'classic');
    if (cardSingle) cardSingle.classList.toggle('is-selected', mode === 'single');
    if (tagClassic) tagClassic.textContent = mode === 'classic' ? 'SELECTED [1]' : 'SELECT [1]';
    if (tagSingle) tagSingle.textContent = mode === 'single' ? 'SELECTED [2]' : 'SELECT [2]';

    global.document.querySelectorAll('#screen-home .size-pill').forEach((btn) => {
      btn.classList.toggle('is-active', Number(btn.dataset.size) === size);
    });

    global.document.querySelectorAll('[data-best-size]').forEach((el) => {
      el.textContent = `${size}×${size}`;
    });

    ['classic', 'single'].forEach((m) => {
      const bestEl = $(`best-${m}`);
      if (!bestEl) return;
      const rec = storage ? storage.getBest(m, size) : null;
      if (!rec) {
        bestEl.textContent = '—';
      } else if (cfg) {
        bestEl.textContent = `${rec.m} moves · ${cfg.formatTime(rec.t)}`;
      } else {
        bestEl.textContent = `${rec.m} / ${rec.t}s`;
      }
    });

    syncMuteButtons();
  }

  function handleKeyDown(ev) {
    if (ev.key === '1') {
      ev.preventDefault();
      selectMode('classic');
      return true;
    }
    if (ev.key === '2') {
      ev.preventDefault();
      selectMode('single');
      return true;
    }
    if (ev.key === 'ArrowLeft') {
      ev.preventDefault();
      selectMode('classic');
      return true;
    }
    if (ev.key === 'ArrowRight') {
      ev.preventDefault();
      selectMode('single');
      return true;
    }
    if (ev.key === '3' || ev.key === '4' || ev.key === '5') {
      ev.preventDefault();
      selectSize(Number(ev.key));
      return true;
    }
    if (ev.key === 'Enter' || ev.key === ' ' || ev.code === 'Space') {
      ev.preventDefault();
      playTap();
      launchSelected();
      return true;
    }
    return false;
  }

  function init(options) {
    if (initialized) return;
    initialized = true;
    onStartCallback = options && options.onStart ? options.onStart : null;

    global.document.querySelectorAll('#screen-home .size-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectSize(Number(btn.dataset.size));
      });
    });

    const cardClassic = $('card-classic');
    if (cardClassic) {
      cardClassic.addEventListener('click', (ev) => {
        if (ev.target && ev.target.closest && ev.target.closest('button')) return;
        selectMode('classic');
      });
    }

    const cardSingle = $('card-single');
    if (cardSingle) {
      cardSingle.addEventListener('click', (ev) => {
        if (ev.target && ev.target.closest && ev.target.closest('button')) return;
        selectMode('single');
      });
    }

    const startClassicBtn = $('btn-start-classic');
    if (startClassicBtn) {
      startClassicBtn.addEventListener('click', () => {
        playTap();
        launchSelected('classic');
      });
    }

    const startSingleBtn = $('btn-start-single');
    if (startSingleBtn) {
      startSingleBtn.addEventListener('click', () => {
        playTap();
        launchSelected('single');
      });
    }

    refresh();
  }

  global.SlidingPuzzleHomeUI = {
    init,
    refresh,
    syncMuteButtons,
    handleKeyDown
  };
})(window);
