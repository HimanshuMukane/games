(function (global) {
  'use strict';

  /**
   * Controls base screen visibility (`home` / `game`) and modal overlays (`pause` / `gameover`).
   */
  const SCREENS = {
    home: 'screen-home',
    game: 'screen-game'
  };

  const MODALS = {
    pause: 'screen-pause',
    gameover: 'screen-gameover'
  };

  let activeScreen = 'home';
  let activeModal = null;
  let toastTimer = null;

  function $(id) {
    return global.document.getElementById(id);
  }

  function showScreen(name) {
    if (!SCREENS[name]) return;
    showModal(null);

    Object.keys(SCREENS).forEach((key) => {
      const el = $(SCREENS[key]);
      if (el) el.classList.toggle('active', key === name);
    });
    activeScreen = name;
  }

  function showModal(name) {
    Object.keys(MODALS).forEach((key) => {
      const el = $(MODALS[key]);
      if (el) el.classList.toggle('active', key === name);
    });
    activeModal = name && MODALS[name] ? name : null;
  }

  function getActiveScreen() {
    return activeScreen;
  }

  function getActiveModal() {
    return activeModal;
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
    toastTimer = global.setTimeout(() => {
      toast.classList.remove('active', 'show');
      toastTimer = null;
    }, duration);
  }

  global.PianoScreens = {
    showScreen,
    showModal,
    getActiveScreen,
    getActiveModal,
    showToast
  };
})(window);
