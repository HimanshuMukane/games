(function (global) {
  'use strict';

  /**
   * Screen & modal visibility controller.
   * Keeps the underlying gameplay screen visible when a modal overlay is active.
   */
  const BASE_SCREENS = {
    home: 'screen-home',
    playing: 'screen-game'
  };

  const MODAL_SCREENS = {
    pause: 'screen-pause',
    fail: 'screen-fail',
    victory: 'screen-victory'
  };

  let baseScreen = 'home';
  let activeModal = null;
  let toastTimer = null;

  function getEl(id) {
    return global.document.getElementById(id);
  }

  function syncDom() {
    Object.keys(BASE_SCREENS).forEach((name) => {
      const el = getEl(BASE_SCREENS[name]);
      if (el) el.classList.toggle('active', baseScreen === name);
    });
    Object.keys(MODAL_SCREENS).forEach((name) => {
      const el = getEl(MODAL_SCREENS[name]);
      if (el) el.classList.toggle('active', activeModal === name);
    });
  }

  function show(name) {
    if (BASE_SCREENS[name]) {
      baseScreen = name;
      activeModal = null;
      syncDom();
    } else if (MODAL_SCREENS[name]) {
      activeModal = name;
      syncDom();
    }
  }

  function openModal(name) {
    if (!MODAL_SCREENS[name]) return;
    activeModal = name;
    syncDom();
  }

  function closeModal() {
    activeModal = null;
    syncDom();
  }

  function getCurrent() {
    return activeModal || baseScreen;
  }

  function getBase() {
    return baseScreen;
  }

  function showToast(msg, durationMs) {
    const toast = getEl('toast');
    if (!toast) return;

    toast.textContent = String(msg || '');
    toast.classList.add('show');

    if (toastTimer) {
      global.clearTimeout(toastTimer);
    }

    const duration = Math.max(800, Number(durationMs) || 2000);
    toastTimer = global.setTimeout(() => {
      toast.classList.remove('show');
      toastTimer = null;
    }, duration);
  }

  global.ChainScreens = {
    show,
    openModal,
    closeModal,
    getCurrent,
    getBase,
    showToast
  };
})(window);
