(function (global) {
  'use strict';

  /**
   * Manages base screens ('home', 'game') and overlay modals ('pause', 'victory', 'gameover')
   * so gameplay remains visible behind dimmed modals while preventing focus traps.
   */
  const BASE_SCREENS = {
    home: 'screen-home',
    game: 'screen-game'
  };

  const MODAL_SCREENS = {
    pause: 'screen-pause',
    victory: 'screen-victory',
    gameover: 'screen-gameover'
  };

  let currentBase = 'home';
  let currentModal = null;
  let modalOpenedAt = 0;
  let toastTimer = null;

  function blurActive() {
    const active = global.document.activeElement;
    if (active && typeof active.blur === 'function' && active !== global.document.body) {
      active.blur();
    }
  }

  function getEl(id) {
    return global.document.getElementById(id);
  }

  function closeModals() {
    Object.keys(MODAL_SCREENS).forEach((name) => {
      const el = getEl(MODAL_SCREENS[name]);
      if (el) el.classList.remove('active');
    });
    currentModal = null;
  }

  function showBase(name) {
    if (!BASE_SCREENS[name]) return null;
    closeModals();
    Object.keys(BASE_SCREENS).forEach((key) => {
      const el = getEl(BASE_SCREENS[key]);
      if (el) el.classList.remove('active');
    });

    const target = getEl(BASE_SCREENS[name]);
    if (target) target.classList.add('active');
    currentBase = name;
    blurActive();
    return target;
  }

  function openModal(name) {
    if (!MODAL_SCREENS[name]) return null;
    closeModals();
    const target = getEl(MODAL_SCREENS[name]);
    if (target) target.classList.add('active');
    currentModal = name;
    modalOpenedAt = global.performance ? global.performance.now() : Date.now();
    blurActive();
    return target;
  }

  function getActiveLayer() {
    return currentModal || currentBase;
  }

  function getModalAgeMs() {
    const now = global.performance ? global.performance.now() : Date.now();
    return now - modalOpenedAt;
  }

  function showToast(msg, durationMs) {
    const toast = getEl('toast');
    if (!toast) return;
    toast.textContent = String(msg || '');
    toast.classList.add('active', 'show');
    if (toastTimer) global.clearTimeout(toastTimer);
    toastTimer = global.setTimeout(() => {
      toast.classList.remove('active', 'show');
      toastTimer = null;
    }, Math.max(800, Number(durationMs) || 2200));
  }

  global.Game2048Screens = {
    showBase,
    openModal,
    closeModals,
    getActiveLayer,
    getModalAgeMs,
    showToast,
    blurActive
  };
})(window);
