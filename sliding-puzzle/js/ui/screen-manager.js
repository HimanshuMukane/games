(function (global) {
  'use strict';

  /**
   * Screen & modal visibility controller.
   * Keeps #screen-game visible beneath Pause and Victory modals for visual continuity.
   */
  const SCREEN_IDS = {
    home: 'screen-home',
    playing: 'screen-game',
    pause: 'screen-pause',
    victory: 'screen-victory'
  };

  let currentScreen = 'home';
  let toastTimer = null;

  function getEl(name) {
    const id = SCREEN_IDS[name];
    return id ? global.document.getElementById(id) : null;
  }

  function show(name) {
    Object.keys(SCREEN_IDS).forEach((key) => {
      const el = getEl(key);
      if (!el) return;

      const shouldKeepBoardVisible = key === 'playing' && (name === 'pause' || name === 'victory');
      el.classList.toggle('active', key === name || shouldKeepBoardVisible);
    });

    currentScreen = name;

    if (global.document.activeElement && typeof global.document.activeElement.blur === 'function') {
      global.document.activeElement.blur();
    }

    if (name === 'playing' && global.SlidingPuzzleGame && typeof global.SlidingPuzzleGame.updateBoardDimensions === 'function') {
      global.requestAnimationFrame(() => {
        global.SlidingPuzzleGame.updateBoardDimensions();
      });
    }

    return getEl(name);
  }

  function getCurrent() {
    return currentScreen;
  }

  function showToast(msg, durationMs = 2000) {
    const toast = global.document.getElementById('toast');
    if (!toast) return;

    toast.textContent = String(msg || '');
    toast.classList.add('active', 'show');

    if (toastTimer) {
      global.clearTimeout(toastTimer);
    }

    toastTimer = global.setTimeout(() => {
      toast.classList.remove('active', 'show');
      toastTimer = null;
    }, Math.max(800, Number(durationMs) || 2000));
  }

  global.SlidingPuzzleScreens = {
    show,
    getCurrent,
    showToast
  };
})(window);
