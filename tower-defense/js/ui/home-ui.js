(function (global) {
  'use strict';

  let selectedMode = 'classic';
  let onStartCallback = null;
  let initialized = false;

  function $(id) {
    return global.document.getElementById(id);
  }

  function playClick() {
    if (global.TowerDefenseAudio) {
      global.TowerDefenseAudio.play('click');
    }
  }

  function formatBest(best) {
    const score = best && best.score ? best.score.toLocaleString() : '0';
    const wave = best && best.wave ? best.wave : 0;
    return `${score} PTS · WAVE ${wave}/20`;
  }

  function selectMode(modeId, silent) {
    selectedMode = modeId === 'siege' ? 'siege' : 'classic';
    if (global.TowerDefenseStorage) {
      global.TowerDefenseStorage.setSelectedMode(selectedMode);
    }

    const classicCard = $('card-classic');
    const siegeCard = $('card-siege');
    if (classicCard) classicCard.classList.toggle('is-selected', selectedMode === 'classic');
    if (siegeCard) siegeCard.classList.toggle('is-selected', selectedMode === 'siege');

    if (!silent) playClick();
  }

  function launchMode(modeId) {
    selectMode(modeId, true);
    if (typeof onStartCallback === 'function') {
      onStartCallback(selectedMode);
    }
  }

  function syncMuteUI() {
    const isMuted = global.TowerDefenseAudio ? global.TowerDefenseAudio.isMuted() : false;
    const btn = $('btn-home-mute');
    const label = $('home-mute-label');
    if (btn) {
      btn.classList.toggle('is-muted', isMuted);
      btn.setAttribute('aria-pressed', String(isMuted));
    }
    if (label) {
      label.textContent = isMuted ? 'SFX: OFF' : 'SFX: ON';
    }
  }

  function refresh() {
    if (global.TowerDefenseStorage) {
      const classicBest = global.TowerDefenseStorage.getBest('classic');
      const siegeBest = global.TowerDefenseStorage.getBest('siege');

      const elClassic = $('home-best-classic');
      const elSiege = $('home-best-siege');
      if (elClassic) elClassic.textContent = formatBest(classicBest);
      if (elSiege) elSiege.textContent = formatBest(siegeBest);

      selectedMode = global.TowerDefenseStorage.getSelectedMode();
    }

    selectMode(selectedMode, true);
    syncMuteUI();
  }

  function handleKeyDown(ev) {
    const key = ev.key;
    if (key === '1') {
      ev.preventDefault();
      selectMode('classic', false);
      return true;
    }
    if (key === '2') {
      ev.preventDefault();
      selectMode('siege', false);
      return true;
    }
    if (
      key === 'ArrowLeft' || key === 'ArrowRight' ||
      key === 'ArrowUp' || key === 'ArrowDown' ||
      key === 'a' || key === 'A' || key === 'd' || key === 'D'
    ) {
      ev.preventDefault();
      selectMode(selectedMode === 'classic' ? 'siege' : 'classic', false);
      return true;
    }
    if (key === 'Enter' || key === ' ' || ev.code === 'Space') {
      ev.preventDefault();
      playClick();
      launchMode(selectedMode);
      return true;
    }
    if (key === 'm' || key === 'M') {
      ev.preventDefault();
      if (global.TowerDefenseAudio) global.TowerDefenseAudio.toggleMute();
      return true;
    }
    return false;
  }

  function init(options) {
    if (initialized) return;
    initialized = true;
    onStartCallback = options && options.onStart ? options.onStart : null;

    const classicBtn = $('btn-start-classic');
    const siegeBtn = $('btn-start-siege');
    const classicCard = $('card-classic');
    const siegeCard = $('card-siege');
    const muteBtn = $('btn-home-mute');

    if (classicBtn) {
      classicBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        playClick();
        launchMode('classic');
      });
    }

    if (siegeBtn) {
      siegeBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        playClick();
        launchMode('siege');
      });
    }

    if (classicCard) {
      classicCard.addEventListener('click', () => selectMode('classic', false));
      classicCard.addEventListener('dblclick', () => {
        playClick();
        launchMode('classic');
      });
    }

    if (siegeCard) {
      siegeCard.addEventListener('click', () => selectMode('siege', false));
      siegeCard.addEventListener('dblclick', () => {
        playClick();
        launchMode('siege');
      });
    }

    if (muteBtn) {
      muteBtn.addEventListener('click', () => {
        if (global.TowerDefenseAudio) global.TowerDefenseAudio.toggleMute();
      });
    }

    if (global.TowerDefenseAudio) {
      global.TowerDefenseAudio.onChange(syncMuteUI);
    }

    refresh();
  }

  global.TowerDefenseHomeUI = {
    init,
    refresh,
    handleKeyDown,
    getSelectedMode: () => selectedMode
  };
})(window);
