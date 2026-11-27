(function (global) {
  'use strict';

  /**
   * Screen & modal stack manager supporting Home, Playing stage, Pause, and End modals.
   */
  const SCREEN_IDS = {
    home: 'screen-home',
    playing: 'screen-play',
    pause: 'screen-pause',
    end: 'screen-end'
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
      if (el) {
        el.classList.toggle('active', key === name);
      }
    });
    currentScreen = name;
    return getEl(name);
  }

  function openModal(name) {
    const playEl = getEl('playing');
    if (playEl) playEl.classList.add('active');

    ['pause', 'end'].forEach((modalKey) => {
      const el = getEl(modalKey);
      if (el) {
        el.classList.toggle('active', modalKey === name);
      }
    });
    currentScreen = name;
    return getEl(name);
  }

  function closeModal() {
    ['pause', 'end'].forEach((modalKey) => {
      const el = getEl(modalKey);
      if (el) el.classList.remove('active');
    });
    const playEl = getEl('playing');
    if (playEl) playEl.classList.add('active');
    currentScreen = 'playing';
    return playEl;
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

    const duration = Math.max(900, Number(durationMs) || 2200);
    toastTimer = global.setTimeout(() => {
      toast.classList.remove('active', 'show');
      toastTimer = null;
    }, duration);
  }

  global.GuessNumberScreens = {
    show,
    openModal,
    closeModal,
    getCurrent,
    showToast
  };
})(window);
