(function (global) {
  'use strict';

  /**
   * Screen & modal visibility controller using `.active` class toggling.
   * Keeps #screen-play visible behind pause and game-over modals.
   */
  const BASE_SCREENS = {
    home: 'screen-home',
    play: 'screen-play'
  };

  const MODAL_SCREENS = {
    pause: 'screen-pause',
    gameover: 'screen-gameover'
  };

  let currentScreen = 'home';
  let toastTimer = null;

  function $(id) {
    return global.document.getElementById(id);
  }

  function blurActive() {
    const active = global.document.activeElement;
    if (active && typeof active.blur === 'function' && active !== global.document.body) {
      active.blur();
    }
  }

  function clearModals() {
    Object.values(MODAL_SCREENS).forEach(function (id) {
      const el = $(id);
      if (el) el.classList.remove('active');
    });
  }

  function show(name) {
    clearModals();
    Object.keys(BASE_SCREENS).forEach(function (key) {
      const el = $(BASE_SCREENS[key]);
      if (el) {
        el.classList.toggle('active', key === name);
      }
    });
    currentScreen = name;
    blurActive();
  }

  function openModal(name) {
    if (!MODAL_SCREENS[name]) return;
    const playEl = $(BASE_SCREENS.play);
    const homeEl = $(BASE_SCREENS.home);
    if (homeEl) homeEl.classList.remove('active');
    if (playEl) playEl.classList.add('active');

    clearModals();
    const modalEl = $(MODAL_SCREENS[name]);
    if (modalEl) modalEl.classList.add('active');
    currentScreen = name;
    blurActive();
  }

  function closeModal() {
    clearModals();
    const playEl = $(BASE_SCREENS.play);
    if (playEl) playEl.classList.add('active');
    currentScreen = 'play';
    blurActive();
  }

  function getCurrent() {
    return currentScreen;
  }

  function showToast(msg, durationMs) {
    const toast = $('toast');
    if (!toast) return;
    toast.textContent = String(msg || '');
    toast.classList.add('active', 'show');

    if (toastTimer) {
      global.clearTimeout(toastTimer);
    }

    const duration = Math.max(800, Number(durationMs) || 2000);
    toastTimer = global.setTimeout(function () {
      toast.classList.remove('active', 'show');
      toastTimer = null;
    }, duration);
  }

  global.PacmanScreens = {
    show,
    openModal,
    closeModal,
    getCurrent,
    blurActive,
    showToast
  };
})(window);
