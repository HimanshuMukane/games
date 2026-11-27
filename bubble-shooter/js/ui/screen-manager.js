(function (global) {
  'use strict';

  /**
   * Screen & overlay manager for Home, Game Stage, Pause, and Game Over modals.
   */
  const BASE_IDS = {
    home: 'screen-home',
    game: 'screen-game'
  };

  const OVERLAY_IDS = {
    pause: 'screen-pause',
    gameover: 'screen-gameover'
  };

  let baseScreen = 'home';
  let activeOverlay = null;
  let toastTimer = null;

  function byId(id) {
    return global.document.getElementById(id);
  }

  function closeOverlay() {
    Object.keys(OVERLAY_IDS).forEach((key) => {
      const el = byId(OVERLAY_IDS[key]);
      if (el) el.classList.remove('active');
    });
    activeOverlay = null;
  }

  function show(name) {
    closeOverlay();
    Object.keys(BASE_IDS).forEach((key) => {
      const el = byId(BASE_IDS[key]);
      if (el) el.classList.toggle('active', key === name);
    });
    baseScreen = name in BASE_IDS ? name : 'home';
  }

  function openOverlay(name) {
    if (!(name in OVERLAY_IDS)) return;
    Object.keys(OVERLAY_IDS).forEach((key) => {
      const el = byId(OVERLAY_IDS[key]);
      if (el) el.classList.toggle('active', key === name);
    });
    activeOverlay = name;
  }

  function getCurrent() {
    return activeOverlay || baseScreen;
  }

  function showToast(msg, durationMs) {
    const toast = byId('toast');
    if (!toast) return;

    toast.textContent = String(msg || '');
    toast.classList.add('active', 'show');

    if (toastTimer) {
      global.clearTimeout(toastTimer);
    }

    const duration = Math.max(700, Number(durationMs) || 2000);
    toastTimer = global.setTimeout(() => {
      toast.classList.remove('active', 'show');
      toastTimer = null;
    }, duration);
  }

  global.BubbleScreens = {
    show,
    openOverlay,
    closeOverlay,
    getCurrent,
    showToast
  };
})(window);
