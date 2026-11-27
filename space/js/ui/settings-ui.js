(function (global) {
  'use strict';

  /**
   * Settings modal controller: syncs audio/visual toggles, volume slider,
   * and two-click save-data reset confirmation.
   */
  const RESET_CONFIRM_MS = 3500;

  let initialized = false;
  let resetArmed = false;
  let resetTimer = null;

  function $(id) {
    return global.document.getElementById(id);
  }

  function playClick() {
    if (global.DashWaveAudio && typeof global.DashWaveAudio.playClick === 'function') {
      global.DashWaveAudio.playClick();
    }
  }

  function applySettingsToSystems() {
    if (global.DashWaveAudio && typeof global.DashWaveAudio.syncSettings === 'function') {
      global.DashWaveAudio.syncSettings();
    }
    if (global.DashWaveGame && typeof global.DashWaveGame.applySettings === 'function') {
      global.DashWaveGame.applySettings();
    }
  }

  function syncFromStorage() {
    if (!global.DashWaveStorage) return;
    const settings = global.DashWaveStorage.getSettings();

    const sfxEl = $('set-sfx');
    const musicEl = $('set-music');
    const particlesEl = $('set-particles');
    const shakeEl = $('set-shake');
    const volumeEl = $('set-volume');

    if (sfxEl) sfxEl.checked = Boolean(settings.sfx);
    if (musicEl) musicEl.checked = Boolean(settings.music);
    if (particlesEl) particlesEl.checked = Boolean(settings.particles);
    if (shakeEl) shakeEl.checked = Boolean(settings.screenShake);
    if (volumeEl) volumeEl.value = String(Math.round((Number(settings.volume) || 0) * 100));
  }

  function disarmReset() {
    resetArmed = false;
    if (resetTimer) {
      global.clearTimeout(resetTimer);
      resetTimer = null;
    }
    const resetBtn = $('btn-reset-save');
    if (resetBtn) {
      resetBtn.textContent = 'RESET SAVE';
      resetBtn.classList.remove('is-armed');
    }
  }

  function handleSettingChange() {
    if (!global.DashWaveStorage) return;

    const sfxEl = $('set-sfx');
    const musicEl = $('set-music');
    const particlesEl = $('set-particles');
    const shakeEl = $('set-shake');
    const volumeEl = $('set-volume');

    const patch = {};
    if (sfxEl) patch.sfx = Boolean(sfxEl.checked);
    if (musicEl) patch.music = Boolean(musicEl.checked);
    if (particlesEl) patch.particles = Boolean(particlesEl.checked);
    if (shakeEl) patch.screenShake = Boolean(shakeEl.checked);
    if (volumeEl) {
      patch.volume = Math.min(1, Math.max(0, Number(volumeEl.value) / 100));
    }

    global.DashWaveStorage.updateSettings(patch);
    applySettingsToSystems();
  }

  function handleResetClick() {
    const resetBtn = $('btn-reset-save');
    if (!resetBtn) return;

    playClick();

    if (!resetArmed) {
      resetArmed = true;
      resetBtn.textContent = 'CONFIRM RESET?';
      resetBtn.classList.add('is-armed');

      if (resetTimer) global.clearTimeout(resetTimer);
      resetTimer = global.setTimeout(disarmReset, RESET_CONFIRM_MS);
      return;
    }

    disarmReset();

    if (global.DashWaveStorage && typeof global.DashWaveStorage.resetAll === 'function') {
      global.DashWaveStorage.resetAll();
    }

    syncFromStorage();
    applySettingsToSystems();

    if (global.DashWaveGame) {
      if (typeof global.DashWaveGame.refreshShip === 'function') {
        global.DashWaveGame.refreshShip();
      }
      if (typeof global.DashWaveGame.previewWorld === 'function') {
        global.DashWaveGame.previewWorld(1);
      }
    }
    if (global.DashWaveHomeUI && typeof global.DashWaveHomeUI.refresh === 'function') {
      global.DashWaveHomeUI.refresh();
    }
    if (global.DashWaveShopUI && typeof global.DashWaveShopUI.refresh === 'function') {
      global.DashWaveShopUI.refresh();
    }
    if (global.DashWaveMetaUI && typeof global.DashWaveMetaUI.refresh === 'function') {
      global.DashWaveMetaUI.refresh();
    }
    if (global.DashWaveScreens && typeof global.DashWaveScreens.showToast === 'function') {
      global.DashWaveScreens.showToast('Save data reset to defaults.');
    }
  }

  function open(returnTo) {
    disarmReset();
    syncFromStorage();
    if (global.DashWaveScreens) {
      global.DashWaveScreens.openModal('settings', returnTo);
    }
  }

  function initTabs() {
    const tabs = [
      { btn: $('tab-btn-gameplay'), panel: $('tab-panel-gameplay') },
      { btn: $('tab-btn-controls'), panel: $('tab-panel-controls') },
      { btn: $('tab-btn-account'), panel: $('tab-panel-account') }
    ];

    tabs.forEach(({ btn, panel }) => {
      if (!btn || !panel) return;
      btn.addEventListener('click', () => {
        playClick();
        tabs.forEach((t) => {
          if (t.btn) {
            t.btn.classList.remove('active');
            t.btn.setAttribute('aria-selected', 'false');
          }
          if (t.panel) {
            t.panel.classList.remove('active');
            t.panel.style.display = 'none';
          }
        });
        btn.classList.add('active');
        btn.setAttribute('aria-selected', 'true');
        panel.classList.add('active');
        panel.style.display = '';
      });
    });
  }

  function initCopySkid() {
    const copyBtn = $('btn-copy-skid');
    const skidEl = $('smash-skid-val');
    if (!copyBtn || !skidEl) return;

    copyBtn.addEventListener('click', () => {
      playClick();
      const text = skidEl.textContent.replace('SKID: ', '').trim();
      if (global.navigator && global.navigator.clipboard) {
        global.navigator.clipboard.writeText(text).catch(() => {});
      }
      if (global.DashWaveScreens) {
        global.DashWaveScreens.showToast('SKID copied to clipboard!');
      }
    });
  }

  function init() {
    if (initialized) return;
    initialized = true;

    initTabs();
    initCopySkid();

    ['set-sfx', 'set-music', 'set-particles', 'set-shake'].forEach((id) => {
      const el = $(id);
      if (el) {
        el.addEventListener('change', () => {
          handleSettingChange();
          playClick();
        });
      }
    });

    const volumeEl = $('set-volume');
    if (volumeEl) {
      volumeEl.addEventListener('input', handleSettingChange);
      volumeEl.addEventListener('change', playClick);
    }

    const resetBtn = $('btn-reset-save');
    if (resetBtn) {
      resetBtn.addEventListener('click', handleResetClick);
    }

    const doneBtn = $('btn-settings-done');
    if (doneBtn) {
      doneBtn.addEventListener('click', () => {
        playClick();
        disarmReset();
        if (global.DashWaveScreens) {
          global.DashWaveScreens.closeModal();
        }
      });
    }

    syncFromStorage();
    applySettingsToSystems();
  }

  global.DashWaveSettingsUI = {
    init,
    open,
    syncFromStorage
  };
})(window);
