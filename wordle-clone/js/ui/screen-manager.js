(function (global) {
  'use strict';

  /**
   * Manages base screens (`home`, `playing`) and overlay modals (`pause`, `result`, `rules`)
   * plus toast notifications. Keeps the active base screen visible behind blurred modals.
   */
  const BASE_IDS = {
    home: 'screen-home',
    playing: 'screen-play'
  };

  const MODAL_IDS = {
    pause: 'screen-pause',
    result: 'screen-result',
    rules: 'screen-rules'
  };

  let baseScreen = 'home';
  let activeModal = null;
  let toastTimer = null;

  function getEl(id) {
    return global.document.getElementById(id);
  }

  function syncVisibility() {
    Object.entries(BASE_IDS).forEach(([name, id]) => {
      const el = getEl(id);
      if (el) el.classList.toggle('active', name === baseScreen);
    });
    Object.entries(MODAL_IDS).forEach(([name, id]) => {
      const el = getEl(id);
      if (el) el.classList.toggle('active', name === activeModal);
    });
  }

  function show(name) {
    if (!Object.prototype.hasOwnProperty.call(BASE_IDS, name)) return;
    baseScreen = name;
    activeModal = null;
    syncVisibility();
  }

  function openModal(name) {
    if (!Object.prototype.hasOwnProperty.call(MODAL_IDS, name)) return;
    activeModal = name;
    syncVisibility();
  }

  function closeModal() {
    activeModal = null;
    syncVisibility();
  }

  function getCurrent() {
    return activeModal || baseScreen;
  }

  function getBase() {
    return baseScreen;
  }

  function getModal() {
    return activeModal;
  }

  function showToast(msg, durationMs) {
    const toast = getEl('toast');
    if (!toast) return;

    toast.textContent = String(msg || '');
    toast.classList.add('show');

    if (toastTimer) {
      global.clearTimeout(toastTimer);
    }

    const duration = Math.max(700, Number(durationMs) || 1400);
    toastTimer = global.setTimeout(() => {
      toast.classList.remove('show');
      toastTimer = null;
    }, duration);
  }

  function hideToast() {
    const toast = getEl('toast');
    if (toastTimer) {
      global.clearTimeout(toastTimer);
      toastTimer = null;
    }
    if (toast) toast.classList.remove('show');
  }

  global.WordleScreens = {
    show,
    openModal,
    closeModal,
    getCurrent,
    getBase,
    getModal,
    showToast,
    hideToast
  };
})(window);
