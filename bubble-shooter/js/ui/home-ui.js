(function (global) {
  'use strict';

  /**
   * Home screen mode selector controller:
   * handles best score display, mode card selection, mute toggle, and keyboard nav.
   */
  let initialized = false;
  let selectedMode = 'classic';
  let onStartCallback = null;
  let onToggleMuteCallback = null;

  function $(id) {
    return global.document.getElementById(id);
  }

  function playTap() {
    if (global.BubbleAudio && typeof global.BubbleAudio.tap === 'function') {
      global.BubbleAudio.tap();
    }
  }

  function selectMode(modeId, save) {
    selectedMode = modeId === 'swap' ? 'swap' : 'classic';
    if (save !== false && global.BubbleStorage) {
      global.BubbleStorage.setSelectedMode(selectedMode);
    }

    const classicCard = $('card-classic');
    const swapCard = $('card-swap');
    if (classicCard) {
      classicCard.classList.toggle('selected', selectedMode === 'classic');
      classicCard.setAttribute('aria-pressed', String(selectedMode === 'classic'));
    }
    if (swapCard) {
      swapCard.classList.toggle('selected', selectedMode === 'swap');
      swapCard.setAttribute('aria-pressed', String(selectedMode === 'swap'));
    }
  }

  function launchMode(modeId) {
    selectMode(modeId, true);
    if (typeof onStartCallback === 'function') {
      onStartCallback(selectedMode);
    }
  }

  function refresh() {
    if (global.BubbleStorage) {
      const classicBest = global.BubbleStorage.getBestScore('classic');
      const swapBest = global.BubbleStorage.getBestScore('swap');
      const classicEl = $('home-best-classic');
      const swapEl = $('home-best-swap');
      if (classicEl) classicEl.textContent = String(classicBest);
      if (swapEl) swapEl.textContent = String(swapBest);
    }
    selectMode(selectedMode, false);
  }

  function handleKeyDown(e) {
    if (e.key === '1') {
      e.preventDefault();
      playTap();
      selectMode('classic', true);
      return true;
    }
    if (e.key === '2') {
      e.preventDefault();
      playTap();
      selectMode('swap', true);
      return true;
    }
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      e.preventDefault();
      if (selectedMode !== 'classic') {
        playTap();
        selectMode('classic', true);
      }
      return true;
    }
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      e.preventDefault();
      if (selectedMode !== 'swap') {
        playTap();
        selectMode('swap', true);
      }
      return true;
    }
    if (e.key === 'Enter' || e.code === 'Space' || e.key === ' ') {
      const activeBtn = e.target && e.target.closest ? e.target.closest('button') : null;
      if (activeBtn && activeBtn.id === 'btn-home-mute') {
        return false;
      }
      e.preventDefault();
      if (!e.repeat) {
        playTap();
        launchMode(selectedMode);
      }
      return true;
    }
    return false;
  }

  function init(opts) {
    if (initialized) return;
    initialized = true;
    onStartCallback = opts && opts.onStart ? opts.onStart : null;
    onToggleMuteCallback = opts && opts.onToggleMute ? opts.onToggleMute : null;

    if (global.BubbleStorage) {
      selectedMode = global.BubbleStorage.getSelectedMode();
    }

    const classicCard = $('card-classic');
    const swapCard = $('card-swap');
    const startClassicBtn = $('btn-start-classic');
    const startSwapBtn = $('btn-start-swap');
    const muteBtn = $('btn-home-mute');

    if (classicCard) {
      classicCard.addEventListener('click', (e) => {
        if (e.target && e.target.closest && e.target.closest('button')) return;
        playTap();
        selectMode('classic', true);
      });
      classicCard.addEventListener('dblclick', (e) => {
        if (e.target && e.target.closest && e.target.closest('button')) return;
        playTap();
        launchMode('classic');
      });
    }

    if (swapCard) {
      swapCard.addEventListener('click', (e) => {
        if (e.target && e.target.closest && e.target.closest('button')) return;
        playTap();
        selectMode('swap', true);
      });
      swapCard.addEventListener('dblclick', (e) => {
        if (e.target && e.target.closest && e.target.closest('button')) return;
        playTap();
        launchMode('swap');
      });
    }

    if (startClassicBtn) {
      startClassicBtn.addEventListener('click', () => {
        playTap();
        launchMode('classic');
      });
    }

    if (startSwapBtn) {
      startSwapBtn.addEventListener('click', () => {
        playTap();
        launchMode('swap');
      });
    }

    if (muteBtn) {
      muteBtn.addEventListener('click', () => {
        if (typeof onToggleMuteCallback === 'function') {
          onToggleMuteCallback();
        }
      });
    }

    refresh();
  }

  global.BubbleHomeUI = {
    init,
    refresh,
    selectMode,
    handleKeyDown
  };
})(window);
