(function (global) {
  'use strict';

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

  function clearFocusTrap() {
    const active = global.document.activeElement;
    if (active && (active.tagName === 'BUTTON' || active.tagName === 'SELECT')) {
      active.blur();
    }
  }

  function setActive(id, enabled) {
    const el = getEl(id);
    if (el) el.classList.toggle('active', Boolean(enabled));
  }

  function show(name) {
    Object.values(MODAL_SCREENS).forEach((id) => setActive(id, false));
    Object.keys(BASE_SCREENS).forEach((key) => setActive(BASE_SCREENS[key], key === name));
    baseScreen = BASE_SCREENS[name] ? name : 'home';
    activeModal = null;
    clearFocusTrap();
  }

  function openModal(name) {
    if (!MODAL_SCREENS[name]) return;
    Object.keys(MODAL_SCREENS).forEach((key) => setActive(MODAL_SCREENS[key], key === name));
    activeModal = name;
    clearFocusTrap();
  }

  function closeModal() {
    Object.values(MODAL_SCREENS).forEach((id) => setActive(id, false));
    activeModal = null;
    clearFocusTrap();
  }

  function getCurrent() {
    return activeModal || baseScreen;
  }

  function showToast(msg, durationMs) {
    const toast = getEl('toast');
    if (!toast) return;
    toast.textContent = String(msg || '');
    toast.classList.add('show');

    if (toastTimer) {
      global.clearTimeout(toastTimer);
    }

    const duration = Math.max(900, Number(durationMs) || 2000);
    toastTimer = global.setTimeout(() => {
      toast.classList.remove('show');
      toastTimer = null;
    }, duration);
  }

  global.SudokuScreens = {
    show,
    openModal,
    closeModal,
    getCurrent,
    showToast
  };
})(window);
