(function (global) {
  'use strict';

  /**
   * Screen & overlay visibility controller.
   * Keeps the base gameplay screen visible beneath translucent modal overlays
   * (pause, gameover) while cleanly managing active screen state and toasts.
   */
  const BASE_SCREENS = ['home', 'play'];
  const MODAL_SCREENS = ['pause', 'gameover'];

  let currentBase = 'home';
  let activeModal = null;
  let toastTimer = null;

  function getEl(name) {
    return global.document.getElementById(`screen-${name}`);
  }

  function showBase(name) {
    if (!BASE_SCREENS.includes(name)) return null;

    BASE_SCREENS.forEach((screenName) => {
      const el = getEl(screenName);
      if (el) el.classList.toggle('active', screenName === name);
    });

    MODAL_SCREENS.forEach((modalName) => {
      const el = getEl(modalName);
      if (el) el.classList.remove('active');
    });

    currentBase = name;
    activeModal = null;
    return getEl(name);
  }

  function openModal(name) {
    if (!MODAL_SCREENS.includes(name)) return null;

    MODAL_SCREENS.forEach((modalName) => {
      const el = getEl(modalName);
      if (el) el.classList.toggle('active', modalName === name);
    });

    activeModal = name;
    return getEl(name);
  }

  function closeModal() {
    MODAL_SCREENS.forEach((modalName) => {
      const el = getEl(modalName);
      if (el) el.classList.remove('active');
    });
    activeModal = null;
    return getEl(currentBase);
  }

  function getCurrent() {
    return activeModal || currentBase;
  }

  function getBase() {
    return currentBase;
  }

  function showToast(msg, durationMs) {
    const toast = global.document.getElementById('toast');
    if (!toast) return;

    toast.textContent = String(msg || '');
    toast.classList.add('active', 'show');

    if (toastTimer) {
      global.clearTimeout(toastTimer);
    }

    const duration = Math.max(800, Number(durationMs) || 2200);
    toastTimer = global.setTimeout(() => {
      toast.classList.remove('active', 'show');
      toastTimer = null;
    }, duration);
  }

  global.MathBlocksScreens = {
    showBase,
    openModal,
    closeModal,
    getCurrent,
    getBase,
    showToast
  };
})(window);
