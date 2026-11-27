(function (global) {
  'use strict';

  /**
   * Screen & overlay visibility controller using `.active` class toggling.
   * Supports nested modals with return-target history and toast notifications.
   */
  const SCREEN_IDS = {
    home: 'screen-home',
    playing: 'hud-game',
    shop: 'screen-shop',
    'level-select': 'screen-level-select',
    settings: 'screen-settings',
    pause: 'screen-pause',
    fail: 'screen-fail',
    victory: 'screen-victory',
    'gem-store': 'screen-gem-store',
    ad: 'screen-ad',
    themes: 'screen-themes',
    profile: 'screen-profile',
    quests: 'screen-quests',
    achievements: 'screen-achievements',
    stats: 'screen-stats'
  };

  let currentScreen = 'home';
  const modalStack = [];
  let toastTimer = null;

  function getScreenElement(name) {
    const id = SCREEN_IDS[name] || `screen-${name}`;
    return global.document.getElementById(id);
  }

  function deactivateAll() {
    Object.keys(SCREEN_IDS).forEach((name) => {
      const el = getScreenElement(name);
      if (el) {
        el.classList.remove('active');
      }
    });
  }

  function activateScreen(name) {
    deactivateAll();
    const el = getScreenElement(name);
    if (el) {
      el.classList.remove('hidden');
      el.classList.add('active');
    }
    currentScreen = name;
    return el;
  }

  function show(name) {
    modalStack.length = 0;
    return activateScreen(name);
  }

  function openModal(name, returnTo) {
    const backTarget = returnTo || currentScreen || 'home';
    const top = modalStack[modalStack.length - 1];
    if (!top || top.name !== name) {
      modalStack.push({ name, returnTo: backTarget });
    }
    return activateScreen(name);
  }

  function closeModal() {
    const popped = modalStack.pop();
    if (!popped) {
      if (currentScreen !== 'home' && currentScreen !== 'playing') {
        return show('home');
      }
      return getScreenElement(currentScreen);
    }

    const target = popped.returnTo || 'home';
    // Keep earlier stack entries if returning to an underlying modal, clear if back to base screen
    if (target === 'home' || target === 'playing') {
      modalStack.length = 0;
    }
    return activateScreen(target);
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

    const duration = Math.max(800, Number(durationMs) || 2400);
    toastTimer = global.setTimeout(() => {
      toast.classList.remove('active', 'show');
      toastTimer = null;
    }, duration);
  }

  global.DashWaveScreens = {
    show,
    openModal,
    closeModal,
    getCurrent,
    showToast
  };
})(window);
