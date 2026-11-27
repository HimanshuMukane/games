(function (global) {
  'use strict';

  const SCREEN_IDS = {
    home: 'screen-home',
    game: 'screen-game',
    pause: 'screen-pause',
    gameover: 'screen-gameover'
  };

  let currentScreen = 'home';
  let toastTimer = null;

  function getEl(name) {
    const id = SCREEN_IDS[name];
    return id ? global.document.getElementById(id) : null;
  }

  function blurActive() {
    const active = global.document.activeElement;
    if (active && typeof active.blur === 'function' && active !== global.document.body) {
      active.blur();
    }
  }

  function show(name) {
    blurActive();

    const isModal = name === 'pause' || name === 'gameover';
    Object.keys(SCREEN_IDS).forEach((key) => {
      const el = getEl(key);
      if (!el) return;
      const shouldBeActive = key === name || (isModal && key === 'game');
      el.classList.toggle('active', shouldBeActive);
    });

    currentScreen = name;
    return getEl(name);
  }

  function getCurrent() {
    return currentScreen;
  }

  function showToast(message, durationMs = 2000) {
    const toast = global.document.getElementById('toast');
    if (!toast) return;

    toast.textContent = String(message || '');
    toast.classList.add('active', 'show');

    if (toastTimer) {
      global.clearTimeout(toastTimer);
    }

    toastTimer = global.setTimeout(() => {
      toast.classList.remove('active', 'show');
      toastTimer = null;
    }, Math.max(700, Number(durationMs) || 2000));
  }

  global.ColorMatchScreens = {
    show,
    getCurrent,
    blurActive,
    showToast
  };
})(window);
