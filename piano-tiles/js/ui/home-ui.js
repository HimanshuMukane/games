(function (global) {
  'use strict';

  /**
   * Home Screen UI controller: mode selection cards, best score display,
   * mute state, and mode launch actions.
   */
  let initialized = false;
  let onStartCallback = null;
  let onToggleMuteCallback = null;

  function $(id) {
    return global.document.getElementById(id);
  }

  function getSelectedMode() {
    return global.PianoStorage ? global.PianoStorage.getSelectedMode() : 'classic';
  }

  function selectMode(modeId) {
    if (!global.PianoStorage) return 'classic';
    const next = global.PianoStorage.setSelectedMode(modeId);
    refresh();
    return next;
  }

  function cycleMode(dir) {
    const order = global.PianoModes ? global.PianoModes.MODE_ORDER : ['classic', 'offbeat'];
    const current = getSelectedMode();
    const idx = order.indexOf(current);
    const nextIdx = (idx + dir + order.length) % order.length;
    return selectMode(order[nextIdx]);
  }

  function refresh() {
    const storage = global.PianoStorage;
    const selected = getSelectedMode();

    const bestClassic = storage ? storage.getBest('classic') : 0;
    const bestOffbeat = storage ? storage.getBest('offbeat') : 0;
    const comboClassic = storage ? storage.getBestCombo('classic') : 0;
    const comboOffbeat = storage ? storage.getBestCombo('offbeat') : 0;
    const overallBest = storage ? storage.getOverallBest() : 0;
    const muted = storage ? storage.isMuted() : false;

    const classicBestEl = $('home-best-classic');
    if (classicBestEl) classicBestEl.textContent = String(bestClassic);

    const classicComboEl = $('home-combo-classic');
    if (classicComboEl) classicComboEl.textContent = `${comboClassic}x`;

    const offbeatBestEl = $('home-best-offbeat');
    if (offbeatBestEl) offbeatBestEl.textContent = String(bestOffbeat);

    const offbeatComboEl = $('home-combo-offbeat');
    if (offbeatComboEl) offbeatComboEl.textContent = `${comboOffbeat}x`;

    const overallEl = $('home-overall-best');
    if (overallEl) overallEl.textContent = String(overallBest);

    const cardClassic = $('card-classic');
    const cardOffbeat = $('card-offbeat');
    if (cardClassic) cardClassic.classList.toggle('is-selected', selected === 'classic');
    if (cardOffbeat) cardOffbeat.classList.toggle('is-selected', selected === 'offbeat');

    const footerDot = $('home-mode-dot');
    const footerLabel = $('home-mode-label');
    if (footerDot) footerDot.classList.toggle('is-offbeat', selected === 'offbeat');
    if (footerLabel) {
      footerLabel.textContent = selected === 'offbeat' ? 'SELECTED: OFFBEAT' : 'SELECTED: CLASSIC';
    }

    const muteBtn = $('btn-home-mute');
    if (muteBtn) {
      muteBtn.textContent = muted ? 'SOUND: OFF' : 'SOUND: ON';
      muteBtn.classList.toggle('is-muted', muted);
      muteBtn.setAttribute('aria-pressed', String(muted));
    }
  }

  function triggerStart(modeId) {
    const chosen = selectMode(modeId);
    if (typeof onStartCallback === 'function') {
      onStartCallback(chosen);
    }
  }

  function init(callbacks) {
    if (initialized) return;
    initialized = true;
    onStartCallback = callbacks && callbacks.onStart ? callbacks.onStart : null;
    onToggleMuteCallback = callbacks && callbacks.onToggleMute ? callbacks.onToggleMute : null;

    const cardClassic = $('card-classic');
    const cardOffbeat = $('card-offbeat');
    const startClassic = $('btn-start-classic');
    const startOffbeat = $('btn-start-offbeat');
    const muteBtn = $('btn-home-mute');

    if (cardClassic) {
      cardClassic.addEventListener('click', (ev) => {
        if (ev.target.closest('button')) return;
        if (global.PianoAudio) global.PianoAudio.playClick();
        selectMode('classic');
      });
    }

    if (cardOffbeat) {
      cardOffbeat.addEventListener('click', (ev) => {
        if (ev.target.closest('button')) return;
        if (global.PianoAudio) global.PianoAudio.playClick();
        selectMode('offbeat');
      });
    }

    if (startClassic) {
      startClassic.addEventListener('click', () => {
        if (global.PianoAudio) global.PianoAudio.playClick();
        triggerStart('classic');
      });
    }

    if (startOffbeat) {
      startOffbeat.addEventListener('click', () => {
        if (global.PianoAudio) global.PianoAudio.playClick();
        triggerStart('offbeat');
      });
    }

    if (muteBtn) {
      muteBtn.addEventListener('click', () => {
        if (typeof onToggleMuteCallback === 'function') {
          onToggleMuteCallback();
        }
      });
    }

    refresh();
  }

  global.PianoHomeUI = {
    init,
    refresh,
    selectMode,
    cycleMode,
    getSelectedMode
  };
})(window);
