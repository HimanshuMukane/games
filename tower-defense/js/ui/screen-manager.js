(function (global) {
  'use strict';

  const SCREEN_IDS = {
    home: 'screen-home',
    playing: 'screen-game',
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
      if (el) el.classList.remove('active');
    });

    const target = getEl(name);
    if (target) target.classList.add('active');
    currentScreen = name;
    return target;
  }

  function openModal(modalName) {
    const gameEl = getEl('playing');
    if (gameEl) gameEl.classList.add('active');

    ['pause', 'end'].forEach((key) => {
      const el = getEl(key);
      if (el) el.classList.toggle('active', key === modalName);
    });

    currentScreen = modalName;
    return getEl(modalName);
  }

  function closeModal() {
    ['pause', 'end'].forEach((key) => {
      const el = getEl(key);
      if (el) el.classList.remove('active');
    });
    const gameEl = getEl('playing');
    if (gameEl) gameEl.classList.add('active');
    currentScreen = 'playing';
  }

  function getCurrent() {
    return currentScreen;
  }

  function showToast(msg, durationMs) {
    const toast = global.document.getElementById('toast');
    if (!toast) return;
    toast.textContent = String(msg || '');
    toast.classList.add('active', 'show');

    if (toastTimer) global.clearTimeout(toastTimer);
    toastTimer = global.setTimeout(() => {
      toast.classList.remove('active', 'show');
      toastTimer = null;
    }, Math.max(800, Number(durationMs) || 2200));
  }

  global.TowerDefenseScreens = {
    show,
    openModal,
    closeModal,
    getCurrent,
    showToast
  };
})(window);
