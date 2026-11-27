(function (global) {
  'use strict';

  /**
   * Screen & modal overlay controller.
   * Keeps #screen-game visible underneath pause/done overlays.
   */
  const SCREEN_IDS = {
    home: 'screen-home',
    game: 'screen-game',
    pause: 'screen-pause',
    done: 'screen-done'
  };

  let currentScreen = 'home';
  let toastTimer = null;

  function getEl(name) {
    return global.document.getElementById(SCREEN_IDS[name]);
  }

  function show(name) {
    Object.keys(SCREEN_IDS).forEach((key) => {
      const el = getEl(key);
      if (!el) return;
      if (key === name) {
        el.classList.add('active');
      } else if ((name === 'pause' || name === 'done') && key === 'game') {
        el.classList.add('active');
      } else {
        el.classList.remove('active');
      }
    });
    currentScreen = name;
  }

  function getCurrent() {
    return currentScreen;
  }

  function showToast(msg, durationMs) {
    const toast = global.document.getElementById('toast');
    if (!toast) return;
    toast.textContent = String(msg || '');
    toast.classList.add('active', 'show');

    if (toastTimer) {
      global.clearTimeout(toastTimer);
    }
    const duration = Math.max(800, Number(durationMs) || 2000);
    toastTimer = global.setTimeout(() => {
      toast.classList.remove('active', 'show');
      toastTimer = null;
    }, duration);
  }

  global.DanceArrowsScreens = {
    show,
    getCurrent,
    showToast
  };
})(window);
